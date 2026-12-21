const labels = {
    "title":["일본어 듣기","日本語リスニング","Japanese listening"],
    "description":["라디오, 짧은 대화와 연속극을 자막과 함께 들어요.","ラジオや短い会話、連続ドラマを字幕付きで楽しめます。","Listen to radio, short conversations and serial dramas with captions."],
    "home":["전체","すべて","All"],
    "radio":["라디오","ラジオ","Radio"],
    "shorts":["쇼츠","ショート","Shorts"],
    "world":["일본의 하루","日本の一日","A day in Japan"],
    "drama":["드라마","ドラマ","Drama"],
    "rewind":["다시 듣기","聞き直す","Rewind"],
    "saved":["보관함","保存済み","Library"],
    "insights":["듣기 기록","記録","Insights"],
    "loading":["불러오는 중…","読み込み中…","Loading…"],
    "empty":["재생할 대사가 없어요. 듣다가 표시한 대사가 여기에 모여요.","再生できる台詞がありません。聞きながら台詞を追加できます。","Nothing to play yet. Mark a line as you listen."],
    "failure":["불러오지 못했어요. 잠시 후 다시 시도해 주세요.","読み込めませんでした。もう一度お試しください。","Could not load. Please try again."],
    "retry":["다시 시도","再試行","Try again"],
    "saveFailed":["저장되지 않았어요. 다시 시도해 주세요.","保存できませんでした。もう一度お試しください。","Changes were not saved. Please try again."],
    "unavailable":["음원 또는 기기 음성을 재생할 수 없어요.","音源または端末の音声を再生できません。","Recording or device voice unavailable."],
    "device":["기기 음성 미리듣기","端末音声で試聴","Device voice preview"],
    "captions":["자막","字幕","Captions"],
    "ja":["일본어","日本語","Japanese"],
    "dual":["일본어 + 한국어","日本語 + 韓国語","Japanese + Korean"],
    "delay":["1초 뒤에 표시","1秒後に表示","1 second delay"],
    "tap":["눌러서 보기","タップで表示","Tap to reveal"],
    "off":["무자막","字幕なし","No captions"],
    "reading":["읽는 법","読み方","Reading"],
    "speed":["속도","速度","Speed"],
    "mode":["재생 방식","再生モード","Playback"],
    "normal":["연속 듣기","連続再生","Continuous"],
    "repeat":["한 문장 반복","一文リピート","Loop line"],
    "sandwich":["일본어 → 한국어 → 일본어","日本語 → 韓国語 → 日本語","Japanese → Korean → Japanese"],
    "slow":["원속 → 천천히 → 원속","通常 → ゆっくり → 通常","Normal → Slow → Normal"],
    "help":["뭐라고 했지?","何て言った？","What was that?"],
    "continue":["이어서 듣기","続きを聞く","Resume"],
    "explain":["뜻과 표현","意味と表現","Meaning"],
    "replay":["다시 재생","もう一度","Replay"],
    "slower":["천천히","ゆっくり","Slow"],
    "previous":["이전 대사","前の台詞","Previous line"],
    "next":["다음 대사","次の台詞","Next line"],
    "listen":["재생","再生","Play"],
    "pause":["일시정지","一時停止","Pause"],
    "list":["재생 목록","再生リスト","Queue"],
    "reveal":["자막 보기","字幕を表示","Show captions"],
    "hide":["자막 가리기","字幕を隠す","Hide captions"],
    "transcript":["전체 대본","台本","Transcript"],
    "recent":["최근 대사","最近の台詞","Recent lines"],
    "clear":["저장 기록 모두 지우기","記録をすべて削除","Delete all marks"],
    "confirm":["보관함과 다시 듣기 기록을 모두 지울까요?","保存済みと聞き直しの記録を全て削除しますか？","Delete all saved and rewind marks?"],
    "stats":["직접 다시 듣기로 표시한 대사 수","聞き直しに追加した台詞数","Lines you marked for review"],
    "login":["로그인 후 이용할 수 있어요.","ログインが必要です。","Sign in to listen."],
    "nextStory":["다음 회차","次のエピソード","Next episode"]
} as const;

/** 학습 모드에서는 일본어 화면 안내를 사용하고 대사 번역은 한국어로 유지한다. */
export function listeningCopy(locale: string) {
    const index = locale === "ko" ? 0 : locale === "en" ? 2 : 1;
    return (key: keyof typeof labels) => labels[key][index];
}

export type Copy = ReturnType<typeof listeningCopy>;
