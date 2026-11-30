import SpinLoader from "@/components/common/SpinLoader";

const panelSizes = {
    reader: ["min-h-48", "min-h-96"],
    catalog: ["min-h-48", "min-h-64"],
    more: ["min-h-24"],
} as const;

/** 본문과 목록에서 읽을 공간을 확보하고, 남은 결과만 기다릴 때는 작은 패널을 사용한다. */
export default function NovelLoadingPanels({ label, variant }: {
    label: string;
    variant: keyof typeof panelSizes;
}) {
    return <div role="status" data-testid="novel-loading" data-variant={variant} className="space-y-8">
        <span className="sr-only">{label}</span>
        {panelSizes[variant].map(size => <div key={size} aria-hidden="true"
            className={`relative overflow-hidden rounded-2xl bg-slate-100 dark:bg-black/20 ${size}`}>
            <SpinLoader isLoading size={variant === "more" ? "md" : "lg"} />
        </div>)}
    </div>;
}
