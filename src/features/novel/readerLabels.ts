const ko = {
    repairWaiting: "진행 중인 번역이 끝나면 실패한 문장만 복구합니다.",
    audioSection: "회차 음성 듣기", sourceAll: "원문 전체 읽기", translationAll: "번역문 전체 읽기", source: "일본어 원문", translation: "한국어 번역", parallel: "대조 보기",
    pause: "일시정지", resume: "재생", replay: "처음부터 다시 재생", rewind: "10초 뒤로", forward: "10초 앞으로", seek: "재생 위치", preparedTo: "준비된 음성", stop: "정지", speed: "낭독 속도", follow: "읽는 문장 따라가기",
    listeningMode: "낭독 모드", closeListening: "낭독 모드 닫기", listenLanguage: "낭독 언어", originalAudio: "원문", translatedAudio: "번역문", playOnce: "한 번 재생", repeatEpisode: "회차 반복",
    voiceUnavailable: "선택한 낭독 보이스를 사용할 수 없습니다. 소설 개인 설정에서 다른 보이스를 선택할 수 있습니다.",
    preparedAudioMissing: "이 회차의 Qwen 음성이 아직 준비되지 않았습니다.",
    audioServiceUnavailable: "음성 서버에서 새 음성을 준비할 수 없습니다. 잠시 후 다시 시도해 주세요.",
    audioBusy: "음성 요청이 몰렸습니다. 잠시 후 이어서 재생할 수 있습니다.", jumpToSentence: "이 문장부터 이어 읽기", estimatedTime: "예상 낭독 시간",
    disclosure: "AI 생성 음성",
    translate: "전체 번역 시작", retryTranslation: "실패한 부분 다시 번역", retry: "다시 시도", loading: "원문을 불러오는 중", translating: "번역 중", complete: "전체 번역 완료", progress: "번역 완료 문장",
    sourceOnly: "원문 · 번역 대기", failed: "번역 실패 · 원문", refused: "번역이 거절되어 재시도할 수 없습니다", loadError: "원문을 불러오지 못했습니다.", translationError: "번역 상태를 확인하지 못했습니다. 표시된 본문은 유지됩니다.",
    audioError: "음성을 재생하지 못했습니다. 번역 상태·네트워크·브라우저 재생 허용을 확인하고 다시 시도하세요.", audioIdle: "원문 또는 번역문 전체 읽기를 선택하세요", preparing: "음성 준비 중", playing: "낭독 중", paused: "일시정지됨", waitingTranslation: "다음 번역 문장 대기 중", ended: "낭독 완료", view: "본문 보기",
    progressivePartial: "확정된 문장은 보존됩니다. 실패한 문장을 선택하거나 미완료 부분을 이어 번역하세요.",
    repair: "이 문장 다시 번역", repairRemaining: "미완료 부분 이어 번역", repairing: "문장 복구 중", repairDelayed: "복구가 지연되고 있습니다. 기다리거나 작업을 중지할 수 있습니다.", cancelJob: "작업 중지", repairDone: "복구 저장 완료", repairError: "복구 요청 오류",
    recoveredEpisode: "최초 번역 시도의 실패 기록은 유지되며, 필요한 부분을 복구해 회차가 완성됐습니다.",
};
const ja: typeof ko = {
    repairWaiting: "進行中の翻訳が終わり次第、失敗した文だけを復旧します。",
    audioSection: "エピソードの音声", sourceAll: "原文を全文再生", translationAll: "翻訳を全文再生", source: "日本語原文", translation: "韓国語訳", parallel: "対訳表示",
    pause: "一時停止", resume: "再生", replay: "最初から再生", rewind: "10秒戻る", forward: "10秒進む", seek: "再生位置", preparedTo: "準備済みの音声", stop: "停止", speed: "読み上げ速度", follow: "読み上げ中の文を追従",
    listeningMode: "読み上げモード", closeListening: "読み上げモードを閉じる", listenLanguage: "読み上げ言語", originalAudio: "原文", translatedAudio: "翻訳", playOnce: "一度だけ再生", repeatEpisode: "エピソードを繰り返す",
    voiceUnavailable: "選択した声を使用できません。小説設定で別の声を選択できます。",
    preparedAudioMissing: "この話のQwen音声はまだ準備されていません。",
    audioServiceUnavailable: "音声サーバーで新しい音声を準備できません。しばらくしてから再試行してください。",
    audioBusy: "音声リクエストが混み合っています。少し待って再試行できます。", jumpToSentence: "この文から続けて再生", estimatedTime: "推定再生時間",
    disclosure: "AI生成音声",
    translate: "全文翻訳を開始", retryTranslation: "失敗部分を再翻訳", retry: "再試行", loading: "原文を読み込み中", translating: "翻訳中", complete: "全文翻訳完了", progress: "翻訳済みの文",
    sourceOnly: "原文 · 翻訳待ち", failed: "翻訳失敗 · 原文", refused: "翻訳が拒否されたため再試行できません", loadError: "原文を読み込めませんでした。", translationError: "翻訳状態を確認できませんでした。表示済みの本文は保持されます。",
    audioError: "音声を再生できませんでした。翻訳・ネットワーク・ブラウザーの再生許可を確認して再試行してください。", audioIdle: "原文または翻訳の全文再生を選んでください", preparing: "音声を準備中", playing: "読み上げ中", paused: "一時停止中", waitingTranslation: "次の翻訳文を待機中", ended: "読み上げ完了", view: "本文表示",
    progressivePartial: "確定済みの文は保持します。失敗した文を選択するか、未完了部分を続けて翻訳してください。",
    repair: "この文を再翻訳", repairRemaining: "未完了部分を続けて翻訳", repairing: "文を復旧中", repairDelayed: "復旧に時間がかかっています。待機またはジョブの停止ができます。", cancelJob: "ジョブを停止", repairDone: "復旧の保存完了", repairError: "復旧リクエストエラー",
    recoveredEpisode: "最初の翻訳試行の失敗記録は保持され、必要な部分の復旧によりこの話が完成しました。",
};
const en: typeof ko = {
    repairWaiting: "When the current translation finishes, only failed sentences will be retried.",
    audioSection: "Episode audio", sourceAll: "Read all source text", translationAll: "Read all translation", source: "Japanese source", translation: "Korean translation", parallel: "Side by side",
    pause: "Pause", resume: "Play", replay: "Replay from the beginning", rewind: "Back 10 seconds", forward: "Forward 10 seconds", seek: "Playback position", preparedTo: "Audio ready", stop: "Stop", speed: "Playback speed", follow: "Follow the current sentence",
    listeningMode: "Listening mode", closeListening: "Close listening mode", listenLanguage: "Narration language", originalAudio: "Source", translatedAudio: "Translation", playOnce: "Play once", repeatEpisode: "Repeat episode",
    voiceUnavailable: "This voice is unavailable. You can choose another voice in novel settings.",
    preparedAudioMissing: "Qwen audio has not been prepared for this episode.",
    audioServiceUnavailable: "The audio service is unavailable. Please try again later.",
    audioBusy: "Audio requests are busy. You can try again in a moment.", jumpToSentence: "Continue reading from this sentence", estimatedTime: "Estimated playback time",
    disclosure: "AI-generated audio",
    translate: "Translate the episode", retryTranslation: "Retry failed sections", retry: "Try again", loading: "Loading source text", translating: "Translating", complete: "Translation complete", progress: "Sentences translated",
    sourceOnly: "Source · awaiting translation", failed: "Translation failed · source", refused: "Translation was refused and cannot be retried", loadError: "Could not load the source text.", translationError: "Could not check translation status. The displayed text is preserved.",
    audioError: "Could not play audio. Check the translation, network and browser playback permission, then try again.", audioIdle: "Choose to read all source text or all translation", preparing: "Preparing audio", playing: "Playing", paused: "Paused", waitingTranslation: "Waiting for the next translated sentence", ended: "Playback complete", view: "Reading view",
    progressivePartial: "Completed sentences are preserved. Select a failed sentence or continue translating the unfinished sections.",
    repair: "Retranslate this sentence", repairRemaining: "Continue unfinished sections", repairing: "Recovering sentences", repairDelayed: "Recovery is taking longer than expected. You can wait or stop the job.", cancelJob: "Stop the job", repairDone: "Recovery saved", repairError: "Recovery request failed",
    recoveredEpisode: "The initial translation failure record is preserved. Recovery completed the remaining sections of this episode.",
};
export const readerLabels = (locale: string, targetLanguage: "ko" | "en" = "ko") => {
    const labels = locale === "en" ? en : locale === "ja" ? ja : ko;
    return targetLanguage === "en" ? { ...labels, translation: locale === "en" ? "English translation" : locale === "ja" ? "英語訳" : "영어 번역" } : labels;
};

/** 서버의 음성 준비 실패와 기기의 재생 실패를 구분한다. */
export function playbackErrorLabel(code: string, labels: ReturnType<typeof readerLabels>) {
    if (code === "AUDIO_QUEUE_FULL") return labels.audioBusy;
    if (code === "NOVEL_VOICE_UNAVAILABLE") return labels.voiceUnavailable;
    if (code === "NOVEL_QWEN_AUDIO_NOT_PREPARED") return labels.preparedAudioMissing;
    if (code.startsWith("NOVEL_SHARED_TTS_") || code === "NOVEL_HTTP_503"
        || code === "NOVEL_AUDIO_STORE_UNAVAILABLE" || code === "NOVEL_SERVICE_UNAVAILABLE") {
        return labels.audioServiceUnavailable;
    }
    return labels.audioError;
}
