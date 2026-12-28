"use client";

import { SessionWorkspace } from "./SessionWorkspace";

/** 사진 촬영·파일 입력과 OCR·번역·단어장 저장을 한 화면에 연결한다. */
export function CameraTranslationWorkspace({ sessionId }: { sessionId: string }) {
    return <SessionWorkspace key={sessionId} sessionId={sessionId} />;
}
