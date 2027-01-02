// 번역 힌트는 원문에서 찾은 용례만 다룬다. 이전 대사나 다른 영역의 문장은 받지 않는다.
const idioms = [
    ["腕に覚えがある", "실력에 자신이 있다"], ["腕に覚えのある", "실력에 자신 있는"],
    ["腕に覚えがあれば", "실력에 자신이 있다면"], ["手を貸してくれ", "도와줘"],
    ["足を引っ張る", "발목을 잡다"],
];
const terms = [
    ["回復薬", "회복약"], ["宝箱", "보물 상자"], ["経験値", "경험치"],
    ["戦闘不能", "전투 불능"], ["所持品", "소지품"],
    ["冒険者", "모험가"], ["装備品", "장비"], ["進行度", "진행도"],
    ["討伐", "토벌"], ["クエスト", "퀘스트"], ["報酬", "보상"],
];

const casual = /(?:てくれ|でくれ|くれよ|するなよ|だぞ|だぜ|行け|だよ|だな|だろ|るぞ|こうぜ|待ってろ)$/u;
const polite = /(?:ください|ました|ます|ますか|ません|でしょう|です|ですか|ましょう)$/u;

/** 현재 언어와 모델에 맞는 용어를 최대 네 개 선택한다. 모호한 어미는 모델에 맡긴다. */
export function translationHints(id, source, language) {
    const ending = source.trim().replace(/[！!。？?.…」』"’]+$/u, "");

    // 한국어 요청에 일본어 경어를 강제하면 짧은 메뉴에 불필요한 높임말이 붙는다.
    if (language === "ko") {
        if (id === "game") {
            return { pairs: source.includes("던전") ? [["던전", "ダンジョン"]] : [], style: "" };
        }
        const pairs = /(?:[아어해] ?줘|할게|갈게|가자|마라|거야|있어|없어)$/u.test(ending)
            ? terms.filter(([, ko]) => source.includes(ko)).slice(0, 4).map(([ja, ko]) => [ko, ja])
            : [];
        return { pairs, style: "" };
    }

    // Anyder의 자동 존댓말 지정은 원문에 없는 말끝을 추가할 수 있어 관용 표현에만 힌트를 준다.
    const vocabulary = id === "game" ? idioms : [...idioms, ...terms];
    const pairs = vocabulary.filter(([word]) => source.includes(word)).slice(0, 4);
    let style = "";
    if (casual.test(ending) && (id !== "game" || pairs.length)) style = "반말";
    else if (id !== "game" && pairs.length && polite.test(ending)) style = "존댓말";
    return { pairs, style };
}
