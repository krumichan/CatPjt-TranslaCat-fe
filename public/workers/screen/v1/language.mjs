const hangul = /\p{Script=Hangul}/u;
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const han = /\p{Script=Han}/u;

// 각 인식기에서 실제 언어를 뒷받침하는 문자만 센다. 기호·숫자·영문은 근거가 아니다.
function evidence(candidate, language) {
    if (!candidate?.text || !Number.isFinite(candidate.score)) return null;
    const letters = Array.from(candidate.text).filter(char => /\p{L}/u.test(char));
    let specific = 0;
    let ideographs = 0;
    for (const char of letters) {
        if ((language === "ko" ? hangul : kana).test(char)) specific++;
        else if (language === "ja" && han.test(char)) ideographs++;
    }

    // 한자만 있는 UI 문구도 일본어 후보로 유지하되, 잘 읽힌 한글보다 우선하지 않는다.
    const count = specific + ideographs;
    const coverage = count / Math.max(letters.length, 1);
    const strength = candidate.score + (specific ? 0.025 : 0) + Math.min(count, 4) * 0.005;
    return { ...candidate, language, count, coverage, strength };
}

/** 동일한 검출 상자의 두 후보 중 하나를 선택한다. 근거가 부족한 HUD 문구는 제외한다. */
export function chooseReading(candidates, full) {
    const choices = [evidence(candidates.ja, "ja"), evidence(candidates.ko, "ko")].filter(Boolean);
    const threshold = full ? 0.73 : 0.60;
    const eligible = choices.filter(item => item.count > 0 && item.score >= threshold);
    eligible.sort((a, b) => b.strength - a.strength);
    const top = eligible[0];
    if (!top) return null;

    // 다른 모델이 영문만 높은 확률로 읽으면 한 글자 오인식으로 번역을 시작하지 않는다.
    if (choices.some(item => !item.count && item.score > top.score + 0.06) &&
        (top.coverage < 0.5 || top.count === 1)) return null;
    return { text: top.text, score: top.score, language: top.language };
}
