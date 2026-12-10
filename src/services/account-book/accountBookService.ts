import { apiClient } from "@/lib/apiClient";
import {
    AccountBook,
    AccountBookSearchCondition,
    AccountBookSummaryResponse,
    AccountBookUpdateRequest,
    CreateAccountBookRequest,
} from "@/types/accountBook";
import { ResponseDto } from "@/types/common";

/** 검색어와 카테고리를 URL 쿼리로 인코딩한다. 유효한 입력이 없으면 경로에 붙일 문자열은 비어 있다. */
function buildSearchParams(condition?: AccountBookSearchCondition) {
    const params = new URLSearchParams();

    if (condition?.keyword?.trim()) {
        params.set("keyword", condition.keyword.trim());
    }

    if (condition?.category?.trim()) {
        params.set("category", condition.category.trim());
    }

    // 공백 필드를 걷어낸 뒤 쿼리를 만들고, 조건이 없으면 물음표도 붙이지 않는다.
    const queryString = params.toString();
    return queryString ? `?${queryString}` : "";
}

export const accountBookService = {
    /** 가계부 ID의 상세를 반환한다. 찾을 수 없거나 서버가 거절한 요청은 HTTP 예외로 전달한다. */
    async get(accountBookId: number): Promise<AccountBook> {
        const response = await apiClient(`/account-books/${accountBookId}`, {
            method: "GET",
        });

        if (!response.ok) {
            throw new Error("Failed to get account book.");
        }

        const data = (await response.json()) as ResponseDto<AccountBook>;
        return data.body;
    },

    /** 가계부의 월별 또는 서버 기본 범위 요약을 조회한다. 기간을 받으면 연과 월을 함께 보내며 실패는 예외다. */
    async getSummary(
        accountBookId: number,
        condition?: {
            year: number;
            month: number;
        }
    ): Promise<AccountBookSummaryResponse> {
        const searchParams = new URLSearchParams();

        // 연·월을 모두 생략하면 서버가 기본 기간을 선택한다. 반쪽짜리 기간은 보내지 않는다.
        if (condition) {
            searchParams.set("year", String(condition.year));
            searchParams.set("month", String(condition.month));
        }

        const queryString = searchParams.toString();

        const response = await apiClient(
            `/account-books/${accountBookId}/summary${queryString ? `?${queryString}` : ""
            }`,
            {
                method: "GET",
            }
        );

        if (!response.ok) {
            throw new Error("Failed to get account book summary.");
        }

        const data =
            (await response.json()) as ResponseDto<AccountBookSummaryResponse>;

        return data.body;
    },

    /** 검색 조건에 맞는 가계부 목록을 반환한다. 성공 본문만 빈 배열로 대체하며 HTTP 실패는 전달한다. */
    async list(condition?: AccountBookSearchCondition): Promise<AccountBook[]> {
        const response = await apiClient(
            `/account-books${buildSearchParams(condition)}`,
            {
                method: "GET",
            }
        );

        if (!response.ok) {
            throw new Error("Failed to load account books.");
        }

        const data = (await response.json()) as ResponseDto<AccountBook[]>;
        return data.body ?? [];
    },

    /** 가계부를 등록하고 서버가 반환한 신규 레코드를 받는다. 성공하지 못한 응답은 예외로 처리한다. */
    async register(request: CreateAccountBookRequest): Promise<AccountBook> {
        const response = await apiClient("/account-books", {
            method: "POST",
            body: JSON.stringify(request),
        });

        if (!response.ok) {
            throw new Error("Failed to create account book.");
        }

        const data = (await response.json()) as ResponseDto<AccountBook>;
        return data.body;
    },

    /** ID가 가리키는 가계부를 수정하고 반영된 레코드를 반환한다. HTTP 실패는 예외로 전달한다. */
    async update(
        accountBookId: number,
        request: AccountBookUpdateRequest
    ): Promise<AccountBook> {
        const response = await apiClient(`/account-books/${accountBookId}`, {
            method: "PUT",
            body: JSON.stringify(request),
        });

        if (!response.ok) {
            throw new Error("Failed to update account book.");
        }

        const data = (await response.json()) as ResponseDto<AccountBook>;
        return data.body;
    },

    /** 가계부 삭제를 요청한다. 성공 응답의 삭제 여부는 그대로 반환하고 HTTP 실패는 예외다. */
    async remove(accountBookId: number): Promise<boolean> {
        const response = await apiClient(`/account-books/${accountBookId}`, {
            method: "DELETE",
        });

        if (!response.ok) {
            throw new Error("Failed to delete account book.");
        }

        const data = (await response.json()) as ResponseDto<boolean>;
        return data.body;
    },
};
