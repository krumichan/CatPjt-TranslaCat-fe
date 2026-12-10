import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@/hooks/useQuery";
import { accountBookDetailQueryKeys } from "../accountBookDetailQueryKeys";
import { accountBookCategoryService } from "@/services/account-book/accountBookCategoryService";
import { accountBookTransactionService } from "@/services/account-book/accountBookTransactionService";
import { parseSelectedMonthValue } from "@/utils/account-book/detail/month";
import type { TransactionFilterType } from "@/types/accountBook";

type Params = {
    accountBookId: number;
    selectedMonth: string;
    transactionPage: number;
    filterType: TransactionFilterType;
    transactionKeyword: string;
};

/** 가계부 ID·선택 월·페이지·유형·검색어에 해당하는 거래와 편집용 목록, 캐시 갱신 함수와 오류 상태를 반환한다. */
export function useAccountBookTransactionQueries({
    accountBookId,
    selectedMonth,
    transactionPage,
    filterType,
    transactionKeyword,
}: Params) {
    const t = useTranslations("AccountBook.detail");
    const { data: transactionMonthOptions = [], mutate: mutateTransactionMonthOptions, } = useQuery({
        keys: accountBookDetailQueryKeys.transactionMonths(accountBookId),
        fetcher: (_, accountBookId) => accountBookTransactionService.listTransactionMonths(accountBookId),
        config: {
            revalidateOnMount: true,
            revalidateIfStale: true,
        },
    });

    // 목록 키에 모든 필터를 포함한다. 동일한 값에서 요청을 만들고 전체 월·유형 표식은 서버의 생략 쿼리로 바꾼다.
    const {
        data: transactionResponse,
        isLoading: isTransactionLoading,
        isError: transactionQueryError,
        mutate: mutateTransactions,
    } = useQuery({
        keys: accountBookDetailQueryKeys.transactions(
            accountBookId,
            selectedMonth,
            transactionPage,
            filterType,
            transactionKeyword
        ),
        fetcher: (
            _,
            accountBookId,
            selectedMonthValue,
            page,
            type,
            keywordValue
        ) => {
            const parsedMonth = parseSelectedMonthValue(selectedMonthValue);
            return accountBookTransactionService.listTransactions(
                accountBookId,
                {
                    year: parsedMonth?.year,
                    month: parsedMonth?.month,
                    page,
                    size: 20,
                    type: type === "ALL" ? undefined : type,
                    keyword: keywordValue || undefined,
                }
            );
        },
        config: {
            revalidateOnMount: true,
            revalidateIfStale: true,
            dedupingInterval: 2000,
        },
    });

    // 편집 후보의 조회 상태는 거래 목록과 분리해 카테고리 오류가 거래 목록의 상태를 가리지 않게 한다.
    const {
        data: categoryOptions = [],
        isLoading: isCategoryLoading,
        isError: categoryQueryError,
        mutate: mutateCategories
    } = useQuery({
        keys: accountBookDetailQueryKeys.categories(accountBookId),
        fetcher: (_, accountBookId) => accountBookCategoryService.listCategories(accountBookId),
        config: {
            revalidateOnMount: true,
            revalidateIfStale: true,
        },
    });
    const { data: storeOptions = [] } = useQuery({
        keys: accountBookDetailQueryKeys.storeSuggestions(accountBookId, "EXPENSE"),
        fetcher: (_, accountBookId, type) => accountBookTransactionService.listStoreSuggestions(accountBookId, type),
        config: {
            revalidateOnMount: true,
            revalidateIfStale: true,
        },
    });
    const { data: incomeSourceOptions = [] } = useQuery({
        keys: accountBookDetailQueryKeys.storeSuggestions(accountBookId, "INCOME"),
        fetcher: (_, accountBookId, type) => accountBookTransactionService.listStoreSuggestions(accountBookId, type),
        config: {
            revalidateOnMount: true,
            revalidateIfStale: true,
        },
    });

    // 아직 가져오는 중인지, 조회가 실패했는지, 실제로 빈 목록인지 화면에서 따로 표시한다.
    const categoryOptionsStatus = isCategoryLoading ? "loading" as const
        : categoryQueryError ? "error" as const
            : categoryOptions.length ? "ready" as const : "empty" as const;
    const transactions = useMemo(() => {
        return transactionResponse?.page.content ?? [];
    }, [transactionResponse?.page.content]);
    const transactionTotalPages = transactionResponse?.page.page.totalPages ?? 0;
    const transactionError = transactionQueryError
        ? t("transaction.loadError")
        : null;

    return {
        transactionMonthOptions,
        mutateTransactionMonthOptions,
        isTransactionLoading,
        mutateTransactions,
        categoryOptions,
        categoryOptionsStatus,
        mutateCategories,
        storeOptions,
        incomeSourceOptions,
        transactions,
        transactionTotalPages,
        transactionError,
    };
}
