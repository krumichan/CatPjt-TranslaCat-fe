const hangul = /\p{Script=Hangul}/u;
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const han = /\p{Script=Han}/u;

// 분수와 한 덩어리로 붙은 진행 표시만 구분한다. 단위·조사나 원문의 숫자 자체는 고치지 않는다.
function progressSpacing(text, language) {
    const separated = text.replace(/(?<=[\p{Script=Hangul}\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}])(?=[0-9０-９]+[/／][0-9０-９]+)/gu, " ");
    if (language !== "ko") return separated;
    return separated.replace(/([0-9０-９]+[/／][0-9０-９]+)(?=획득|수집|처치|완료|달성|진행|사용|도착|발견)/gu, "$1 ");
}

/** 짧은 재인식은 한 글자의 모양만 불확실할 때 허용한다. 수량과 언어가 변한 대안은 채택하지 않는다. */
export function clearerReading(original, alternative) {
    if (!alternative || alternative.language !== original.language || alternative.score < original.score + 0.025) {
        return original;
    }
    const prior = Array.from(original.text);
    const next = Array.from(alternative.text);
    if (prior.length !== next.length) return original;
    const changed = prior.filter((char, i) => char !== next[i]);
    if (changed.length !== 1) return original;
    const index = prior.findIndex((char, i) => char !== next[i]);
    const script = original.language === "ko" ? hangul : /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
    return script.test(prior[index]) && script.test(next[index]) ? alternative : original;
}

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
    return { text: progressSpacing(top.text, top.language), score: top.score, language: top.language };
}
