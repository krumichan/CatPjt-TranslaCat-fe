import { Mascot } from "./Mascot";
import { catScene } from "./mascots";

/** 장식용 그림은 로컬 스프라이트에서만 불러오고 읽을 이름은 인접 텍스트로 제공한다. */
export function ServiceArt({ name, className }: { name: string; className?: string }) {
    const scene = catScene(name);
    if (scene) return <Mascot scene={scene} className={className} />;

    // 듣기 전용 헤드폰을 홈 타일과 순서 편집 화면에 같은 크기로 그린다.
    if (name === "tc-listening") {
        return (
            <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
                <circle cx="24" cy="24" r="22" fill="#e8e4ff" />
                <path d="M9 29v-6a15 15 0 0 1 30 0v6" stroke="#4c3998" strokeWidth="4" fill="none" />
                <rect x="6" y="22" width="11" height="16" rx="5" fill="#7362df" />
                <rect x="31" y="22" width="11" height="16" rx="5" fill="#7362df" />
                <path d="M21 26v5m4-9v12m4-9v5" stroke="#5142b2" strokeWidth="2" strokeLinecap="round" />
            </svg>
        );
    }

    return (
        <svg className={className} aria-hidden="true" focusable="false">
            <use href={`/images/service-art.svg#${name}`} width="100%" height="100%" />
        </svg>
    );
}
