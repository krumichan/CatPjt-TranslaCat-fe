import { useQuery } from "@/hooks/useQuery";
import { accountBookListQueryKeys } from "@/hooks/account-book/list/accountBookListQueryKeys";
import { currencyService } from "@/services/currency/currencyService";

/** 영수증 검토에서 선택 가능한 통화, 로딩·실패 상태와 수동 재시도를 반환한다. 표시 후보는 영문 대문자 세 글자 코드만 포함한다. */
export function useReceiptCurrencyOptions() {
    // 가계부 생성 화면과 같은 지원 통화 캐시를 사용한다. 후보 조회가 사용자의 선택을 바꾸지는 않는다.
    const { data = [], isLoading, isError, mutate } = useQuery({
        keys: accountBookListQueryKeys.currencies(),
        fetcher: () => currencyService.list(),
        config: { dedupingInterval: 5000, shouldRetryOnError: false },
    });


    // 공유 캐시에는 서버 응답을 그대로 두고 검토 화면에 넘기는 목록만 통화 코드 형태로 좁힌다.
    return {
        currencies: data.filter((currency) => /^[A-Z]{3}$/.test(currency.code)),
        isLoading,
        failed: Boolean(isError),
        retry: () => void mutate().catch(() => undefined),
    };
}
