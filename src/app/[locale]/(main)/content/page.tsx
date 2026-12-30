import { notFound } from "next/navigation";

import { ContentPage } from "@/features/content/ContentPage";
import { CONTENT_ENABLED } from "@/features/content/model";

/** 메뉴가 꺼진 배포에서는 직접 주소로도 입력 화면을 열지 않는다. */
export default function Page() {
    if (!CONTENT_ENABLED) notFound();
    return <ContentPage />;
}
