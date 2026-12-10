import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

import { ParagraphWritingSmartPage } from "@/components/language-learning/writing/paragraph/ParagraphWritingSmartPage";
import ko from "../../../../../../../messages/ko/writingParagraph.json";
import ja from "../../../../../../../messages/ja/writingParagraph.json";
import learning from "../../../../../../../messages/learning/writingParagraph.json";
import en from "../../../../../../../messages/en/writingParagraph.json";

export const dynamic = "force-dynamic";

/** 로컬 검수 플래그가 설정된 주소에서만 문단 작문 화면을 연다. 현재 화면 언어의 검수 메시지를 주입한다. */
export default async function ParagraphWritingRoutePage({
    params,
}: {
    params: Promise<{ locale: string }>;
}) {
    // 명시적으로 켠 로컬 QA 경로에서만 노출한다. 기존 Writing 진입점은 바꾸지 않는다.
    const host = (await headers()).get("host") ?? "";
    const hostname = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0];
    if (process.env.WRITING_PARAGRAPH_QA !== "true" ||
        !["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
        notFound();
    }

    const { locale } = await params;
    const messages = await getMessages();
    const paragraphMessages = locale === "ja" ? ja : locale === "en" ? en : locale === "learning" ? learning : ko;
    return (
        <NextIntlClientProvider messages={{ ...messages, ...paragraphMessages }}>
            <ParagraphWritingSmartPage />
        </NextIntlClientProvider>
    );
}
