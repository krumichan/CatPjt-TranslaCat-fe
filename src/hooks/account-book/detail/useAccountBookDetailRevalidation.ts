import { useSWRConfig } from "swr";
import { accountBookDetailQueryKeys } from "@/hooks/account-book/detail/accountBookDetailQueryKeys";
import { parseSelectedMonthValue } from "@/utils/account-book/detail/month";

type UseAccountBookDetailRevalidationArgs = {
    accountBookId: number;
    selectedMonth: string;
};

// SWR 키가 지정 데이터 종류와 현재 가계부에 속하는지 판단해 다른 가계부의 캐시를 건드리지 않게 한다.
function isAccountBookKey(
    key: unknown,
    prefix: string,
    accountBookId: number
): boolean {
    return Array.isArray(key) && key[0] === prefix && key[1] === accountBookId;
}

/** 가계부 변경 후 다시 읽어야 할 캐시 갱신 함수를 구성한다. 월 단위 갱신은 실제 연월이 선택된 경우에만 실행한다. */
export function useAccountBookDetailRevalidation({
    accountBookId,
    selectedMonth,
}: UseAccountBookDetailRevalidationArgs) {
    const { mutate } = useSWRConfig();
    const selectedYearMonth = parseSelectedMonthValue(selectedMonth);

    const revalidateAccountBookDetail = () =>
        mutate(accountBookDetailQueryKeys.detail(accountBookId));

    const revalidateSummary = () =>
        mutate(accountBookDetailQueryKeys.summary(accountBookId, selectedMonth));

    const revalidateMonthlyGoal = () => {
        if (!selectedYearMonth) {
            return Promise.resolve();
        }

        return mutate(
            accountBookDetailQueryKeys.monthlyGoal(
                accountBookId,
                selectedYearMonth.year,
                selectedYearMonth.month
            )
        );
    };

    const revalidateTransactionMonths = () =>
        mutate(accountBookDetailQueryKeys.transactionMonths(accountBookId));

    const revalidateFixedCosts = () =>
        mutate(accountBookDetailQueryKeys.fixedCosts(accountBookId));

    const revalidateCategoryOptions = () =>
        mutate(accountBookDetailQueryKeys.categories(accountBookId));

    const revalidateStoreOptions = () =>
        Promise.all([
            mutate(accountBookDetailQueryKeys.storeSuggestions(accountBookId, "EXPENSE")),
            mutate(accountBookDetailQueryKeys.storeSuggestions(accountBookId, "INCOME")),
        ]);

    const revalidateFixedCostGenerationTargets = () => {
        if (!selectedYearMonth) {
            return Promise.resolve();
        }

        return mutate(
            accountBookDetailQueryKeys.fixedCostGenerationTargets(
                accountBookId,
                selectedYearMonth.year,
                selectedYearMonth.month
            )
        );
    };

    const revalidateTransactions = () =>
        mutate((key) =>
            isAccountBookKey(key, "account-book-transactions", accountBookId)
        );

    const revalidateCharts = () =>
        Promise.all([
            mutate((key) =>
                isAccountBookKey(key, "account-book-monthly-chart", accountBookId)
            ),
            mutate((key) =>
                isAccountBookKey(
                    key,
                    "account-book-category-ranking-chart",
                    accountBookId
                )
            ),
            mutate((key) =>
                isAccountBookKey(
                    key,
                    "account-book-store-ranking-chart",
                    accountBookId
                )
            ),
        ]);

    // 거래 저장이 끝난 상태에서 거래·합계·선택지·차트·분석 지문을 함께 갱신한다.
    const revalidateTransactionRelated = async () => {
        await Promise.all([
            revalidateTransactions(),
            revalidateSummary(),
            revalidateMonthlyGoal(),
            revalidateTransactionMonths(),
            revalidateCategoryOptions(),
            revalidateStoreOptions(),
            revalidateCharts(),
            // 거래 변경 뒤에는 저비용 지문만 갱신하고 AI 분석을 자동 재실행하지 않는다.
            mutate((key) => isAccountBookKey(key, "account-book-spending-analysis-snapshot", accountBookId)),
        ]);
    };

    // 고정비 설정만 변경한 뒤 목록과 선택지, 월별 생성 후보를 갱신한다.
    const revalidateFixedCostRelated = async () => {
        await Promise.all([
            revalidateFixedCosts(),
            revalidateCategoryOptions(),
            revalidateStoreOptions(),
            revalidateFixedCostGenerationTargets(),
        ]);
    };

    // 월 고정비가 실제 거래로 만들어지면 생성 후보와 거래에서 파생된 캐시를 모두 갱신한다.
    const revalidateAfterFixedCostTransactionGeneration = async () => {
        await Promise.all([
            revalidateFixedCostGenerationTargets(),
            revalidateTransactionRelated(),
        ]);
    };

    return {
        selectedYearMonth,
        revalidateAccountBookDetail,
        revalidateSummary,
        revalidateMonthlyGoal,
        revalidateTransactionMonths,
        revalidateFixedCosts,
        revalidateCategoryOptions,
        revalidateStoreOptions,
        revalidateFixedCostGenerationTargets,
        revalidateTransactions,
        revalidateCharts,
        revalidateTransactionRelated,
        revalidateFixedCostRelated,
        revalidateAfterFixedCostTransactionGeneration,
    };
}
