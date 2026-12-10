import { useState } from "react";
import { useTranslations } from "next-intl";
import { useAccountBookDetailRevalidation } from "../useAccountBookDetailRevalidation";
import { useAccountBookTransactionQueries } from "./useAccountBookTransactionQueries";
import { accountBookTransactionService } from "@/services/account-book/accountBookTransactionService";
import { toTransactionCreateRequest, toTransactionUpdateRequest } from "@/utils/account-book/detail/transactionRequest";
import type {
    AccountBookTransaction,
    CreateTransactionFormValues,
    TransactionFilterType,
    ReceiptAnalysisMode,
    ReceiptRegistrationCandidate,
    ReceiptBatchRegistrationRequest,
} from "@/types/accountBook";

type Params = {
    accountBookId: number;
    selectedMonth: string;
    onCloseCreateModal: () => void;
    onChangeSelectedMonth: (value: string) => void;
};

/** 한 가계부의 거래 필터·폼 상태와 조회·저장 작업을 연결한다. 저장·삭제가 실패하면 안내를 표시하고 폼으로 오류를 돌려준다. */
export function useAccountBookTransactionController({
    accountBookId,
    selectedMonth,
    onCloseCreateModal,
    onChangeSelectedMonth,
}: Params) {
    const t = useTranslations("AccountBook.detail");
    const revalidation = useAccountBookDetailRevalidation({
        accountBookId,
        selectedMonth,
    });
    const [keyword, setKeyword] = useState("");
    const [filterType, setFilterType] = useState<TransactionFilterType>("ALL");
    const [transactionPage, setTransactionPage] = useState(0);
    const [editingTransaction, setEditingTransaction] = useState<AccountBookTransaction | null>(null);
    const [detailTransaction, setDetailTransaction] = useState<AccountBookTransaction | null>(null);
    const [deletingTransaction, setDeletingTransaction] = useState<AccountBookTransaction | null>(null);
    const transactionKeyword = keyword.trim();
    const queries = useAccountBookTransactionQueries({
        accountBookId,
        selectedMonth,
        transactionPage,
        filterType,
        transactionKeyword,
    });
    const {
        mutateTransactions,
        mutateTransactionMonthOptions,
        mutateCategories
    } = queries;


    // 필터마다 전체 페이지 수가 다르므로 조건을 바꾼 뒤 첫 페이지에서 조회를 시작한다.
    const handleChangeFilterType = (value: TransactionFilterType) => {
        setFilterType(value);
        setTransactionPage(0);
    };

    const handleChangeKeyword = (value: string) => {
        setKeyword(value);
        setTransactionPage(0);
    };

    const handleChangeSelectedMonth = (value: string) => {
        onChangeSelectedMonth(value);
        setTransactionPage(0);
    };

    const handleAnalyzeReceipt = (file: File, analysisMode: ReceiptAnalysisMode, signal?: AbortSignal) => accountBookTransactionService.analyzeReceipt(
        accountBookId,
        file,
        analysisMode,
        signal
    );

    const handleCreateTransaction = async (values: CreateTransactionFormValues) => {
        try {
            await accountBookTransactionService.createTransaction(accountBookId, toTransactionCreateRequest(values));
            await revalidation.revalidateTransactionRelated();
        } catch (error) {
            console.error(error);
            alert(t("transaction.messages.createFailed"));
            throw error;
        }
    };

    // 서버가 반환한 거래를 현재 캐시에 먼저 반영하고 그 거래를 참조하는 목록과 요약을 다시 읽는다.
    const handleUpdateTransaction = async (transactionId: number, values: CreateTransactionFormValues) => {
        try {
            const updatedTransaction = await accountBookTransactionService.updateTransaction(accountBookId, transactionId, toTransactionUpdateRequest(values));

            // 확정한 행만 현재 페이지의 같은 ID에 교체한다. 서버 계산이 필요한 관련 정보는 이후 갱신한다.
            await mutateTransactions(
                (currentData) => {
                    if (!currentData) {
                        return currentData;
                    }

                    return {
                        ...currentData,
                        page: {
                            ...currentData.page,
                            content: currentData.page.content.map((transaction) => transaction.id === updatedTransaction.id
                                ? updatedTransaction
                                : transaction),
                        },
                    };
                },
                false
            );
            await revalidation.revalidateTransactionRelated();
        } catch (error) {
            console.error(error);
            alert(t("transaction.messages.updateFailed"));
            throw error;
        }
    };

    // 삭제 대상을 캡처해 서버에서 지운 뒤 현재 페이지와 관련 집계를 갱신한다. 고정비 거래이면 생성 후보도 다시 본다.
    const handleDeleteTransaction = async () => {
        if (!deletingTransaction) {
            return;
        }
        const targetTransaction = deletingTransaction;
        try {
            await accountBookTransactionService.deleteTransaction(accountBookId, targetTransaction.id);
            await mutateTransactions(
                (currentData) => {
                    if (!currentData) {
                        return currentData;
                    }

                    return {
                        ...currentData,
                        page: {
                            ...currentData.page,
                            content: currentData.page.content.filter((transaction) => transaction.id !== targetTransaction.id),
                            page: {
                                ...currentData.page.page,
                                totalElements: Math.max(currentData.page.page.totalElements - 1, 0),
                            },
                        },
                    };
                },
                false
            );

            // 삭제가 확인됐으므로 대화상자를 닫고 집계를 갱신한다. 이후에는 최초 대상의 종류로 후속 작업을 판단한다.
            setDeletingTransaction(null);
            await revalidation.revalidateTransactionRelated();
            if (targetTransaction.sourceType === "FIXED_COST") {
                await revalidation.revalidateFixedCostGenerationTargets();
            }
        } catch (error) {
            console.error(error);
            alert(t("transaction.messages.deleteFailed"));
            throw error;
        }
    };

    const handleCloseForm = () => {
        onCloseCreateModal();
        setEditingTransaction(null);
    };

    const handleSubmitForm = async (values: CreateTransactionFormValues, transactionId?: number) => {
        if (editingTransaction && transactionId) {
            await handleUpdateTransaction(transactionId, values);
            setEditingTransaction(null);
            return;
        }
        await handleCreateTransaction(values);
        onCloseCreateModal();
        await mutateTransactionMonthOptions((currentData) => currentData, true);
    };

    const handlePreviewReceiptConversion = (candidate: ReceiptRegistrationCandidate) => accountBookTransactionService.previewReceiptConversion(accountBookId, candidate);

    const handleSubmitReceiptBatch = async (request: ReceiptBatchRegistrationRequest, idempotencyKey: string) => {
        await accountBookTransactionService.registerReceiptBatch(accountBookId, request, idempotencyKey);
        // Registration succeeded: a refresh failure must not offer a duplicate retry.
        await Promise.allSettled([
            revalidation.revalidateTransactionRelated(),
            mutateTransactionMonthOptions((currentData) => currentData, true),
        ]);
    };

    const handleEditDetail = (transaction: AccountBookTransaction) => {
        setDetailTransaction(null);
        setEditingTransaction(transaction);
    };

    const handleCloseDetail = () => setDetailTransaction(null);
    const handleCloseDelete = () => setDeletingTransaction(null);

    const handleRetryCategories = () => {
        void mutateCategories();
    };

    return {
        ...queries,
        keyword,
        filterType,
        transactionPage,
        setTransactionPage,
        editingTransaction,
        setEditingTransaction,
        detailTransaction,
        setDetailTransaction,
        deletingTransaction,
        setDeletingTransaction,
        handleChangeKeyword,
        handleChangeFilterType,
        handleChangeSelectedMonth,
        handleAnalyzeReceipt,
        handlePreviewReceiptConversion,
        handleSubmitReceiptBatch,
        handleCloseForm,
        handleSubmitForm,
        handleEditDetail,
        handleCloseDetail,
        handleCloseDelete,
        handleDeleteTransaction,
        handleRetryCategories,
    };
}
