import { useCallback, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { analysisLocale } from "@/utils/account-book/spendingAnalysis";
import TransactionList from "@/components/account-book/detail/transaction-list/TransactionList";
import type { TransactionViewMode } from "@/components/account-book/detail/transaction-list/TransactionViewToggle";
import TransactionDetailModal from "@/components/account-book/detail/modal/TransactionDetailModal";
import ExpenseRankingTransactionListDialog from "@/components/account-book/detail/ranking-chart/ExpenseRankingTransactionListDialog";
import type { AccountBookTransaction, CurrencyCode } from "@/types/accountBook";
import type { SpendingAnalysisFinding } from "@/types/accountBookAnalysis";

type Props = { finding: SpendingAnalysisFinding; currencyCode: CurrencyCode; generatedAt: string; historical?: boolean; portalTarget: HTMLElement; onClose: () => void };

/** 선택한 분석 결과의 현재 또는 이전 근거 거래 목록을 읽기 전용으로 연다.
 * 호출자의 모달 컨테이너 안에 표시하고 상세를 닫으면 저장된 목록으로 돌아온다.
 */
export default function SpendingAnalysisEvidenceModal({ finding, currencyCode, generatedAt, historical = false, portalTarget, onClose }: Props) {
    const t = useTranslations("AccountBook.detail.spendingAnalysis");
    const locale = analysisLocale(useLocale());
    const [detail, setDetail] = useState<AccountBookTransaction | null>(null);
    const [viewMode, setViewMode] = useState<TransactionViewMode>("CARD");

    // 이력 보기에서 근거가 없으면 빈 목록을 유지해 현재 기간의 거래와 섞이지 않게 한다.
    const transactions = historical ? finding.historicalTransactions ?? [] : finding.evidenceTransactions;
    const closeDetail = useCallback(() => setDetail(null), [setDetail]);

    // 분석 생성 시각은 스냅샷의 값으로 표시하고 파싱하지 못한 원본 표시는 유지한다.
    const generatedDate = new Date(generatedAt);
    const formattedDate = Number.isFinite(generatedDate.getTime())
        ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(generatedDate)
        : generatedAt;

    // 분석 당시의 검증된 거래 스냅샷만 재사용하며 편집·삭제 핸들러를 전달하지 않는다.
    if (detail) return <TransactionDetailModal transaction={detail} currencyCode={currencyCode} portalTarget={portalTarget} onClose={closeDetail} />;

    return (
        <ExpenseRankingTransactionListDialog title={t(historical ? "historicalEvidenceTitle" : "evidenceTitle", { title: finding.title })}
            summary={t("evidenceSnapshot", { generatedAt: formattedDate })} portalTarget={portalTarget} onClose={onClose}>
            <TransactionList transactions={transactions} currencyCode={currencyCode}
                viewMode={viewMode} onChangeViewMode={setViewMode} onClickDetailTransaction={setDetail}
                totalElements={transactions.length} page={0} totalPages={1} onChangePage={() => { }} />
        </ExpenseRankingTransactionListDialog>
    );
}
