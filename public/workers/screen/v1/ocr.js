// 일본어와 한국어는 같은 검출 결과를 사용한다. 픽셀은 해당 워커 밖으로 전송하지 않는다.
import * as ort from "./assets/ort.wasm.min.mjs";
import { chooseReading, clearerReading } from "./language.mjs";

ort.env.wasm.wasmPaths = new URL("./assets/", self.location.href).href;
ort.env.wasm.numThreads = crossOriginIsolated ? 2 : 1;
ort.env.wasm.proxy = false;

const assets = {
    ja: ["PP-OCRv6_rec_small.onnx", "vocab.json"],
    ko: ["korean_PP-OCRv5_rec_mobile.onnx", "ko-vocab.json"],
};
const surface = new OffscreenCanvas(1, 1);
const ctx = surface.getContext("2d", { willReadFrequently: true, alpha: false });
const cache = new Map();
let detector;
let recognizers;

// 검출기와 문자 인식기 모두 같은 브라우저 WASM 런타임에서 실행한다.
function create(file) {
    return ort.InferenceSession.create("./assets/" + file, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
    });
}

// 자동 모드에서만 인식기를 두 개 준비한다. 언어를 바꾸면 호출자가 워커를 교체한다.
async function init({ language = "auto" } = {}) {
    if (!["ja", "ko", "auto"].includes(language)) throw Error("Invalid OCR language");
    detector = await create("PP-OCRv6_det_small.onnx");
    recognizers = [];
    for (const lang of language === "auto" ? ["ja", "ko"] : [language]) {
        const [file, dictionary] = assets[lang];
        const response = await fetch("./assets/" + dictionary);
        if (!response.ok) throw Error("Missing OCR characters");
        const vocab = await response.json();
        const model = await create(file);
        recognizers.push({ lang, model, vocab });
    }
    return true;
}

// 검출기와 인식기에 공통인 BGR 정규화를 한 번만 적용한다.
function tensor(image,x,y,w,h,width,height,padded=width){
  surface.width=width;surface.height=height;
  ctx.imageSmoothingQuality="high";ctx.drawImage(image,x,y,w,h,0,0,width,height);
  const d=ctx.getImageData(0,0,width,height).data,size=height*padded;
  const data=new Float32Array(size*3);
  for(let j=0,k=0;j<height;j++){
    for(let i=0,a=j*padded;i<width;i++,k+=4,a++){
      data[a]=d[k+2]/127.5-1;data[size+a]=d[k+1]/127.5-1;data[2*size+a]=d[k]/127.5-1;
    }
  }
  return new ort.Tensor('float32',data,[1,3,height,padded]);
}

// 입력 텐서는 기본적으로 이 함수가 해제한다. 인식기 간에 공유하는 경우 호출자가 정리한다.
async function infer(session,t,owned=true){
  try {
    const out=await session.run({[session.inputNames[0]]:t});
    return out[session.outputNames[0]];
  }finally{if(owned)t.dispose()}
}

// 붙어 있는 검출 픽셀을 묶어 원본 영상의 글자 상자로 되돌린다.
function boxes(probs,w,h,W,H){
  const mask=new Uint8Array(w*h),fifo=new Int32Array(w*h),out=[];
  for(let y=1;y<h;y++)for(let x=1,p=y*w+1;x<w;x++,p++)
    if(probs[p]>.30)mask[p]=mask[p-w]=mask[p-1]=mask[p-w-1]=1;
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    mask[i]=0;let n=1,top=h,left=w,bot=0,right=0,k=0,score=0;
    fifo[0]=i;
    while(k<n){
      let p=fifo[k++],x=p%w,y=(p/w)|0;
      score+=probs[p];
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bot=Math.max(bot,y);
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
        const q=p+a*w+b;
        if(mask[q]&&x+b>=0&&x+b<w){fifo[n++]=q;mask[q]=0}
      }
    }
    const bw=right-left+1,bh=bot-top+1;
    if(bw<5||bh<3||n<13||score/n<.31||bw<bh*.5||bw*bh>w*h*.94)continue;
    const m=Math.max(2,.78*bw*bh/(bw+bh));
    const x=Math.max(0,Math.floor((left-m)*W/w)),y=Math.max(0,Math.floor((top-m)*H/h));
    const ww=Math.min(W,Math.ceil((right+m+2)*W/w))-x,hh=Math.min(H,Math.ceil((bot+m+2)*H/h))-y;
    out.push({x,y,w:ww,h:hh,cx:(x+ww/2)/W,cy:(y+hh/2)/H})
  }
  return out.sort((a,b)=>a.y-b.y||a.x-b.x)
}

// CTC 중복과 blank를 제거한다. 한국어 띄어쓰기는 원문대로 유지한다.
function decode(output, vocab, lang) {
    const data = output.data;
    const size = output.dims.at(-1);
    if (size !== vocab.length) throw Error("OCR character count mismatch: " + lang + " " + size);
    let text = "", previous = -1, total = 0, count = 0;
    for (let start = 0; start < data.length; start += size) {
        let token = 0;
        for (let i = 1; i < size; i++) {
            if (data[start + i] > data[start + token]) token = i;
        }
        if (token !== 0 && token !== previous) {
            text += vocab[token];
            total += data[start + token];
            count++;
        }
        previous = token;
    }

    text = text.normalize("NFC").trim();
    if (lang === "ja") text = text.replace(/(?<=[ぁ-ヿ一-龯、。])\s+(?=[ぁ-ヿ一-龯、。])/gu, "");
    return { text, score: total / Math.max(1, count) };
}

// 두 모델의 결과 텐서를 동시에 유지하지 않는다.
async function recognize(im, box, full, language) {
    const width = Math.max(16, Math.min(1800, Math.ceil(48 * box.w / box.h)));
    const input = tensor(im, box.x, box.y, box.w, box.h, width, 48, Math.max(320, width));
    const candidates = {};
    try {
        for (const { lang, model, vocab } of recognizers) {
            if (language && language !== lang) continue;
            const result = await infer(model, input, false);
            try {
                candidates[lang] = decode(result, vocab, lang);
            } finally {
                result.dispose();
            }
        }
    } finally {
        input.dispose();
    }
    return chooseReading(candidates, full);
}

// 글자 영역의 색과 모양이 같은 경우 언어 판정 결과까지 다시 사용한다.
function signature(im,b){
  const nw=Math.max(16,Math.min(320,Math.round(b.w))),nh=16;
  surface.width=nw;surface.height=nh;
  ctx.drawImage(im,b.x,b.y,b.w,b.h,0,0,nw,nh);
  const d=ctx.getImageData(0,0,nw,nh).data;
  let a=2166136261,c=1;
  for(let i=0;i<d.length;i+=4){a=Math.imul(a^(d[i+1]>>2),16777619);c=Math.imul(c^(d[i]+d[i+2]),31)}
  return b.w+':'+b.h+':'+a+':'+c
}

// 원본 픽셀 좌표로 검출하며 메모리 반환은 예외가 난 경우에도 보장한다.
async function detect(im, scale) {
    const w = Math.max(32, Math.round(im.width * scale / 32) * 32);
    const h = Math.max(32, Math.round(im.height * scale / 32) * 32);
    const prediction = await infer(detector, tensor(im, 0, 0, im.width, im.height, w, h));
    try {
        return boxes(prediction.data, prediction.dims[3], prediction.dims[2], im.width, im.height);
    } finally {
        prediction.dispose();
    }
}

// 저해상도 메뉴에서 테두리를 잘못 잡았을 때 같은 언어 인식기로 여백을 바꿔 다시 읽는다.
async function refine(im, box, full, first) {
    let best = first;
    for (const inset of [1, -1]) {
        const x = Math.max(0, box.x + inset);
        const y = Math.max(0, box.y + inset);
        const w = Math.min(im.width, box.x + box.w - inset) - x;
        const h = Math.min(im.height, box.y + box.h - inset) - y;
        if (w < 5 || h < 5) continue;
        const candidate = await recognize(im, { x, y, w, h }, full, first.language);
        const better = clearerReading(first, candidate);
        if (better.score > best.score) best = better;
    }
    return best;
}

// 지정 영역 경계에 걸친 글자가 전체 화면 번역으로도 전달되지 않게 한다.
async function readBoxes(im, lines, full, skip, generation) {
    const out = [];
    let retries = 3;
    for (const box of lines) {
        if (skip && box.x - 1 < (skip.x + skip.w) * im.width && box.x + box.w + 1 > skip.x * im.width &&
            box.y - 1 < (skip.y + skip.h) * im.height && box.y + box.h + 1 > skip.y * im.height) continue;

        // 같은 지문이라도 영역을 교체한 뒤에는 이전 캐시에서 원문을 가져오지 않는다.
        const hash = generation + (full ? ":full:" : ":focus:") + signature(im, box);
        if (!cache.has(hash)) {
            let result = await recognize(im, box, full);
            if (result && result.score < 0.95 && box.h <= 28 && result.text.length <= 8 && retries > 0) {
                retries--;
                result = await refine(im, box, full, result);
            }
            cache.set(hash, result);
            if (cache.size > 400) cache.delete(cache.keys().next().value);
        }
        const word = cache.get(hash);
        if (word) out.push({ ...box, ...word });
    }
    return out;
}

// 고해상도 전체 화면은 기존 상한을 유지하고 저해상도에서 검출이 전부 빠졌을 때만 확대한다.
async function scan({ im, full, skip, generation }) {
    const start = performance.now();
    const W = im.width, H = im.height;
    const scale = !full && W < 710 && H < 420 ? Math.min(3, 1120 / W, 770 / H) : Math.min(1, 1920 / Math.max(W, H));
    const lines = await detect(im, scale);
    let out = await readBoxes(im, lines, full, skip, generation);

    // 작은 메뉴가 한두 개뿐인 화면에서만 검출 재시도를 허용한다.
    if (full && !skip && !out.length && lines.length <= 2 && W <= 960 && H <= 600) {
        out = await readBoxes(im, await detect(im, 1.5), full, skip, generation);
    }
    return { lines: out, ms: performance.now() - start, w: W, h: H };
}

// 호출 성공 여부와 무관하게 전송받은 비트맵은 이곳에서 닫는다.
self.onmessage = async ({ data: { id, action, data } }) => {
    try {
        const value = action === "init" ? await init(data) : await scan(data);
        postMessage({ id, value });
    } catch (error) {
        postMessage({ id, error: String(error.message || error) });
    } finally {
        data?.im?.close();
    }
};
