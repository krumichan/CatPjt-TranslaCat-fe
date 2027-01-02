// 認識文字を変えてしまう制御用区切りだけを無害化する。
function plain(text) {
  return text.replaceAll('<｜','＜｜').replaceAll('<|','＜|')
    .replace(/<(end_of_turn|start_of_turn|eos|bos|\/s)>/g, '＜$1＞');
}

/** 日韓どちらの方向でも本文を一度だけ渡し、翻訳先の文体指定のみを適用する。 */
export function requestFor(id, { text, language = "ja", terms = [], tone = "" }) {
  if (language !== "ja" && language !== "ko") throw Error("Unsupported source language");
  const from = language === "ko" ? "Korean" : "Japanese";
  const to = language === "ko" ? "Japanese" : "Korean";
  const source = plain(text);
  const useTone = language === "ja" && tone;
  const options = {
    temperature: 0, top_k: 1,
    max_tokens: Math.min(512, Math.max(96, [...source].length * 3)),
  };

  // Anyder の翻訳先ラベル末尾には空白や改行を追加しない。
  if (id === "game") {
    const style = useTone ? "Style: " + tone + "\n" : "";
    const glossary = terms.length
      ? "Glossary:\n" + terms.map(([a, b]) => a + " => " + b).join("\n") + "\n\n"
      : "";
    return {
      ...options, top_p: 1, repeat_penalty: 1, frequency_penalty: 0.30, repeat_last_n: 16,
      prompt: style + glossary + `Translate this from ${from} to ${to}:\n${from}: ${source}\n${to}:`,
      stop: ["<end_of_turn>", "<eos>", "</s>"],
    };
  }

  // Hy-MT3 は GGUF のテンプレートを使い、出力言語だけを切り替える。
  const hint = terms.length
    ? "Use the following terminology:\n" + terms.map(([a, b]) => a + " = " + b).join("\n") + "\n\n"
    : "";
  const register = useTone ? "Use the Korean speech style " + tone + ". " : "";
  const content = hint + register +
    `Translate the following text into ${to}. Output only the translation without any explanation:\n${source}`;
  return { ...options, repeat_penalty: 1.05, messages: [{ role: "user", content }] };
}

/** 既知のソフトウェア実装と識別不能な機器は、実機確認済みに含めない。 */
export function gpuChecked(s) {
  const a = s?.adapter;
  const name = [a?.vendor, a?.architecture, a?.description].filter(Boolean).join(' ').trim();
  return s?.mode === 'gpu' && !!name && !a.fallback && !a.isFallbackAdapter
    && !/swiftshader|llvmpipe|warp\b|software|lavapipe|basic render|softpipe/i.test(name)
    && s.calls > 0 && s.passes > 0 && !/^0\//.test(s.layers || '');
}

/** 完了した計測行だけを昇順に並べ、中央値または最近順位の上位値を返す。 */
export function quantile(values, p = 0.5) {
  const sorted = values.filter(Number.isFinite).sort((a,b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  if (p === 0.5 && sorted.length % 2 === 0) return (sorted[middle-1] + sorted[middle]) / 2;
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
}

/** 失敗回数を保持し、未測定の数値をゼロにしない。 */
export function summarize(rows) {
  const ok = rows.filter(r => r.ok);
  const times = ok.map(r => r.elapsed);
  return {
    completed:ok.length, gpu:ok.filter(r => r.verified).length,
    first:quantile(ok.map(r => r.first)), median:quantile(times), p95:quantile(times, .95),
    reading:quantile(rows.map(r => r.readMs)), total:quantile(ok.map(r => r.total)),
    correct:rows.filter(r => r.match).length,
  };
}

/** 外部ファイル選択時に GGUF と登録名を照合する。厳密な SHA 照合は取得ツールが担う。 */
export async function identify(file, catalogue) {
  const name = file.name.toLowerCase().replace(/ \(\d+\)(?=\.gguf$)/, '');
  const spec = catalogue.find(m => m.file.toLowerCase() === name);
  if (!spec || Math.abs(file.size/1e9 - spec.size) > .012 ||
      await file.slice(0,4).text() !== 'GGUF') {
    throw Error('정식 파일명과 용량을 확인하세요. 02_models.cmd로 받은 GGUF를 사용하세요.');
  }
  return spec;
}
