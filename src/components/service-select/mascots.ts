// 홈·메뉴의 축약 이름과 서비스 머리글 이름은 같은 그림으로 연결한다.
const scenes = {
    station: "home", "tm-paper": "document", "tm-photo": "camera",
    "tm-sound": "voice", "t-night": "novel", "t-market": "study",
    "tc-money": "accountbook", "tm-speak": "chat", "tm-pals": "friends",
    "tc-home": "home", "tc-friends": "friends", "tc-listening": "listening",
    "tc-board": "board", "tm-post": "board", "tc-support": "support",
    "tm-help": "support", "tm-admin": "support", "tm-hello": "welcome",
    "tm-toon": "webtoon", "tm-user": "settings", "tm-guide": "guide",
    "focus-photo": "camera", "focus-audio": "voice", "tc-camera": "camera",
    "tc-voice": "voice", "tc-doc": "document", "tc-comic": "webtoon",
    "tc-book": "novel", "tc-lesson": "study", "tc-chat": "chat",
    "tc-words": "wordbook", "tm-cards": "wordbook",
} as const;

export type CatScene = typeof scenes[keyof typeof scenes];
export type CatStyle = "white" | "ink";

/** 등록된 삽화 이름만 로컬 리소스에 연결한다. */
export function catScene(art: string): CatScene | undefined {
    return Object.hasOwn(scenes, art) ? scenes[art as keyof typeof scenes] : undefined;
}
