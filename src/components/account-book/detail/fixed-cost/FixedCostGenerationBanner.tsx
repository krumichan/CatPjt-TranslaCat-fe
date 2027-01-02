import { useState } from "react";
import { Check, Loader2, Repeat } from "lucide-react";
import { useTranslations } from "next-intl";
import {
    AccountBookFixedCostGenerationTargetsResponse,
    CurrencyCode,
} from "@/types/accountBook";
import { Surface } from "@/components/common/Surface";
import { useAmountFormatter } from "@/components/account-book/AccountBookCurrencyProvider";
import { sumDecimalAmounts } from "@/utils/account-book/decimalMoney";

type FixedCostGenerationBannerProps = {
    generationTargets?: AccountBookFixedCostGenerationTargetsResponse;
    currencyCode: CurrencyCode;
    isLoading?: boolean;
    onClickGenerate: () => void | Promise<void>;
};

/** 선택 월에 고정비 생성 후보가 있으면 건수와 합계를 표시한다. 작업 중에는 생성 버튼을 비활성화한다. */
export default function FixedCostGenerationBanner({
    generationTargets,
    currencyCode,
    isLoading = false,
    onClickGenerate,
}: FixedCostGenerationBannerProps) {
    const formatAmount = useAmountFormatter();
    const t = useTranslations("AccountBook.detail.fixedCost.generation");

    if (!generationTargets || generationTargets.count === 0) {
        return null;
    }

    // 후보가 있을 때만 금액을 저장 정밀도로 합산해 화면 통화 형식으로 표시한다.
    const totalAmount = sumDecimalAmounts(
        generationTargets.targets.map((target) => target.amount)
    );

    const period = t("title", {
        year: generationTargets.year,
        month: generationTargets.month,
        count: generationTargets.count,
    });
    const summary = t("description", { amount: formatAmount(totalAmount, currencyCode) });

    // 열어 둔 확인창에서 다른 월이나 변경된 후보를 뜻하지 않도록 대상을 기준으로 초기화한다.
    const previewKey = JSON.stringify([currencyCode, generationTargets]);
    return (
        <section className="b-recurring-banner">
            <Repeat size={20} aria-hidden />
            <div>
                <p className="font-bold">{period}</p>
                <p>{summary}</p>
                {isLoading && <p role="status">{t("messages.generating")}</p>}
            </div>
            <GenerationPreview
                key={previewKey}
                generationTargets={generationTargets}
                currencyCode={currencyCode}
                isLoading={isLoading}
                onClickGenerate={onClickGenerate}
                period={period}
                summary={summary}
            />
        </section>
    );
}

type GenerationPreviewProps = FixedCostGenerationBannerProps & {
    generationTargets: AccountBookFixedCostGenerationTargetsResponse;
    period: string;
    summary: string;
};

/** 선택 월 전체를 확인한 뒤에만 기존 거래 생성 함수를 호출한다. */
function GenerationPreview({
    generationTargets,
    currencyCode,
    isLoading,
    onClickGenerate,
    period,
    summary,
}: GenerationPreviewProps) {
    const t = useTranslations("AccountBook.detail.fixedCost");
    const formatAmount = useAmountFormatter();
    const [open, setOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const busy = isLoading || submitting;
    const label = t(busy ? "generation.actions.generating" : "generation.actions.generate");

    // 서버 처리 중에는 확인창을 닫거나 같은 요청을 다시 실행하지 않는다.
    const dismiss = () => {
        if (!busy) setOpen(false);
    };

    // 생성과 목록 새로고침은 호출자가 담당한다. 실패해도 다시 시도할 수 있게 잠금을 해제한다.
    const confirm = async () => {
        if (busy) return;

        setSubmitting(true);
        try {
            await onClickGenerate();
            setOpen(false);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <>
            <button type="button" className="tc-btn tc-fill" aria-haspopup="dialog"
                disabled={busy} onClick={() => setOpen(true)}>
                {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
                {label}
            </button>
            {open && (
                <Surface title={t("generation.actions.generate")} className="b-recurring-preview"
                    busy={busy} onDismiss={dismiss}>
                    <p>{period}</p>
                    <ul>
                        {generationTargets.targets.map((target) => (
                            <li key={target.fixedCostId}>
                                <span>{target.title}</span>
                                <strong>{formatAmount(target.amount, currencyCode)}</strong>
                            </li>
                        ))}
                    </ul>
                    <p>{summary}</p>
                    <footer className="tc-dialog-actions">
                        <button type="button" className="tc-btn" disabled={busy} onClick={dismiss}>
                            {t("modal.actions.cancel")}
                        </button>
                        <button type="button" className="tc-btn tc-fill" disabled={busy} onClick={confirm}>
                            <Check size={16} aria-hidden />{label}
                        </button>
                    </footer>
                </Surface>
            )}
        </>
    );
}
