import { notFound } from "next/navigation";

import { Listening } from "@/features/listening/Listening";

/** 전용 서비스와 Core 경로가 준비된 배포에서만 듣기 화면을 연다. */
export default function ListeningPage() {
    if (process.env.NEXT_PUBLIC_LISTENING_ENABLED !== "true") notFound();
    return <Listening />;
}
