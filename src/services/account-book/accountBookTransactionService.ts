import { apiClient } from "@/lib/apiClient";
import {
    AccountBookReceiptAnalysisResponse,
    AccountBookStoreSuggestion,
    AccountBookTransaction,
    AccountBookTransactionCreateRequest,
    AccountBookTransactionListRequest,
    AccountBookTransactionListResponse,
    AccountBookTransactionMonthOption,
    AccountBookTransactionUpdateRequest,
    ReceiptAnalysisMode,
    ReceiptBatchRegistrationRequest,
    ReceiptRegistrationCandidate,
    ReceiptConversion,
    TransactionType,
    ReceiptRuntimeIdentity,
} from "@/types/accountBook";
import { ResponseDto } from "@/types/common";
import { resizeReceiptImage } from "@/utils/account-book/resizeReceiptImage";
import { ReceiptRegistrationRejected } from "@/utils/account-book/receipt-review/submission";

// 운영에서는 다중 영수증 Vision 분석이 35초를 넘겨도 BE가 정상 응답한다.
// BE/프록시의 300초 이상 제한보다 짧게 두되, 관측된 121초 응답을 기다린다.
const RECEIPT_ANALYSIS_TIMEOUT_MS = 180_000;

export const accountBookTransactionService = {
    async receiptRuntimePreflight(accountBookId: number): Promise<ReceiptRuntimeIdentity> {
        const response = await apiClient(`/account-books/${accountBookId}/transactions/receipt-runtime-preflight`);
        if (!response.ok)
            throw new Error("Receipt runtime preflight failed.");
        return ((await response.json()) as ResponseDto<ReceiptRuntimeIdentity>).body;
    },
    async analyzeReceipt(
        accountBookId: number,
        file: File,
        analysisMode: ReceiptAnalysisMode = "VISION_ONLY",
        signal?: AbortSignal
    ): Promise<AccountBookReceiptAnalysisResponse> {
        if (signal?.aborted)
            throw new DOMException("Receipt analysis canceled", "AbortError");
        const resizedFile = await resizeReceiptImage(file);
        if (signal?.aborted)
            throw new DOMException("Receipt analysis canceled", "AbortError");
        if (resizedFile.size > 5 * 1024 * 1024) {
            throw new Error("Receipt image is too large.");
        }
        const formData = new FormData();
        formData.append("file", resizedFile);
        formData.append("analysisMode", analysisMode);
        const requestController = new AbortController();
        const cancel = () => requestController.abort(signal?.reason);
        signal?.addEventListener("abort", cancel, { once: true });
        const timeoutId = window.setTimeout(
            () => requestController.abort(new DOMException("Receipt analysis timed out", "TimeoutError")),
            RECEIPT_ANALYSIS_TIMEOUT_MS
        );
        let response: Response;
        try {
            response = await apiClient(
                `/account-books/${accountBookId}/transactions/receipt-analysis`,
                {
                    method: "POST",
                    body: formData,
                    signal: requestController.signal,
                }
            );
        } finally {
            window.clearTimeout(timeoutId);
            signal?.removeEventListener("abort", cancel);
        }
        if (!response.ok) {
            throw new Error("Failed to analyze receipt.");
        }
        const data = (await response.json()) as ResponseDto<AccountBookReceiptAnalysisResponse>;
        return data.body;
    },
    async previewReceiptConversion(accountBookId: number, request: ReceiptRegistrationCandidate): Promise<ReceiptConversion> {
        const response = await apiClient(
            `/account-books/${accountBookId}/transactions/receipt-conversion`,
            {
                method: "POST",
                body: JSON.stringify(request),
            }
        );
        if (!response.ok)
            throw new Error("Failed to preview receipt conversion.");
        return ((await response.json()) as ResponseDto<ReceiptConversion>).body;
    },
    /** 등록 결과가 요청 건수와 일치해야 확정한다. 전송 오류나 불완전한 응답은 같은 키로만 재시도한다. */
    async registerReceiptBatch(accountBookId: number, request: ReceiptBatchRegistrationRequest, idempotencyKey: string): Promise<AccountBookTransaction[]> {
        const response = await apiClient(
            `/account-books/${accountBookId}/transactions/receipt-batch`,
            {
                method: "POST",
                body: JSON.stringify(request),
                headers: { "Idempotency-Key": idempotencyKey },
            }
        );
        // 입력 검증 실패만 수정 가능한 거절로 본다. 409나 게이트웨이 오류는 결과를 단정할 수 없다.
        if (response.status === 400 || response.status === 422)
            throw new ReceiptRegistrationRejected("Invalid receipt batch.");
        if (!response.ok)
            throw new Error("Failed to register receipt batch.");

        const { body } = (await response.json()) as ResponseDto<AccountBookTransaction[]>;
        if (!Array.isArray(body) || body.length !== request.receipts.length)
            throw new Error("Incomplete receipt registration response.");
        return body;
    },
    async listStoreSuggestions(accountBookId: number, type: TransactionType, keyword?: string): Promise<AccountBookStoreSuggestion[]> {
        const searchParams = new URLSearchParams();
        searchParams.set("type", type);
        if (keyword?.trim()) {
            searchParams.set("keyword", keyword.trim());
        }
        const queryString = searchParams.toString();
        const response = await apiClient(
            `/account-books/${accountBookId}/transactions/stores/suggestions${queryString ? `?${queryString}` : ""}`,
            { method: "GET" }
        );
        if (!response.ok) {
            throw new Error("Failed to get store suggestions.");
        }
        const data = (await response.json()) as ResponseDto<AccountBookStoreSuggestion[]>;
        return data.body ?? [];
    },
    async listTransactions(accountBookId: number, request: AccountBookTransactionListRequest): Promise<AccountBookTransactionListResponse> {
        // 차트 조회는 서버 PageableDto의 1부터 시작하는 중첩 페이지 계약에 맞춘다.
        const { page, size, ...filters } = request;
        const body = request.chartFilter
            ? { ...filters, pagination: { page: page + 1, size, pagingYn: true } }
            : request;

        const response = await apiClient(
            `/account-books/${accountBookId}/transactions`,
            {
                method: "POST",
                body: JSON.stringify(body),
            }
        );
        if (!response.ok) {
            throw new Error("Failed to load account book transactions.");
        }
        const data = (await response.json()) as ResponseDto<AccountBookTransactionListResponse>;
        return data.body;
    },
    async listTransactionMonths(accountBookId: number): Promise<AccountBookTransactionMonthOption[]> {
        const response = await apiClient(`/account-books/${accountBookId}/transactions/months`, {
            method: "GET",
        });
        if (!response.ok) {
            throw new Error("Failed to get transaction months.");
        }
        const data = (await response.json()) as ResponseDto<AccountBookTransactionMonthOption[]>;
        return data.body ?? [];
    },
    async createTransaction(accountBookId: number, request: AccountBookTransactionCreateRequest): Promise<AccountBookTransaction> {
        const response = await apiClient(
            `/account-books/${accountBookId}/transactions/register`,
            {
                method: "POST",
                body: JSON.stringify(request),
            }
        );
        if (!response.ok) {
            throw new Error("Failed to create transaction.");
        }
        const data = (await response.json()) as ResponseDto<AccountBookTransaction>;
        return data.body;
    },
    async updateTransaction(accountBookId: number, transactionId: number, request: AccountBookTransactionUpdateRequest): Promise<AccountBookTransaction> {
        const response = await apiClient(
            `/account-books/${accountBookId}/transactions/${transactionId}`,
            {
                method: "PUT",
                body: JSON.stringify(request),
            }
        );
        if (!response.ok) {
            throw new Error("Failed to update transaction.");
        }
        const data = (await response.json()) as ResponseDto<AccountBookTransaction>;
        return data.body;
    },
    async deleteTransaction(accountBookId: number, transactionId: number): Promise<boolean> {
        const response = await apiClient(`/account-books/${accountBookId}/transactions/${transactionId}`, {
            method: "DELETE",
        });
        if (!response.ok) {
            throw new Error("Failed to delete transaction.");
        }
        const data = (await response.json()) as ResponseDto<boolean>;
        return data.body;
    },
};
