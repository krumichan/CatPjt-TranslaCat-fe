import { LearningPlanWorkspace } from "@/components/language-learning/settings/LearningPlanWorkspace";

/** ホームの自動出題リンクを含め、共通ページの初期表示だけを切り替える。 */
export default async function LearningPlansRoute({
    searchParams,
}: {
    searchParams: Promise<{ mode?: string | string[] }>;
}) {
    const params = await searchParams;
    return <LearningPlanWorkspace initialMode={params.mode === "translacat" ? "translacat" : "web"} />;
}
