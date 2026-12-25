import { Mascot } from "./Mascot";
import { catScene } from "./mascots";

/** 장식용 그림은 로컬 스프라이트에서만 불러오고 읽을 이름은 인접 텍스트로 제공한다. */
export function ServiceArt({ name, className }: { name: string; className?: string }) {
    const scene = catScene(name);
    if (scene) return <Mascot scene={scene} className={className} />;

    return (
        <svg className={className} aria-hidden="true" focusable="false">
            <use href={`/images/service-art.svg#${name}`} width="100%" height="100%" />
        </svg>
    );
}
