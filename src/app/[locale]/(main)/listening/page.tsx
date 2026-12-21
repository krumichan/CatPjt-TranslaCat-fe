import { notFound } from "next/navigation";

import { RadioLibrary } from "@/features/listening/RadioLibrary";

/** 공개 음성판을 기본으로 열고 관리자의 음성 변경은 별도 서버에서 인증한다. */
export default function ListeningPage() {
    if (process.env.NEXT_PUBLIC_LISTENING_ENABLED === "false") notFound();
    return <RadioLibrary />;
}
