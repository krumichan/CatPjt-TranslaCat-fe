import {Wllama} from './assets/wllama.js';
import {identify, requestFor} from './metrics.js';

let llm, spec, mode, adapter, layers = '';
let counters = {submissions:0, dispatches:0};

// 内側の推論 Worker のテレメトリーだけを使う。描画と検出プローブは含めない。
function receive(...args) {
  if (args[0] === 'KV_WORK') {
    counters = args[1];
    if (counters.meta) adapter = counters.meta;
    return;
  }
  const line = args.map(String).join(' ');
  const match = line.match(/offloaded\s+(\d+\/\d+)\s+layers/i);
  if (match) layers = match[1];
}

// モデルと推論装置の状態を小さい値に限定して返す。
function state() {
  return {id:spec.id, mode, adapter, layers, buffer:counters.buffer};
}

// 1 Worker にモデルを一つだけロードする。CPU の自動分散はエンジンに委ねる。
async function load({file, device}) {
  const catalogue = await (await fetch('./models.json')).json();
  spec = await identify(file, catalogue);
  mode = device;
  if (!crossOriginIsolated) throw Error('01_start.cmd로 전용 창을 열어 주세요.');
  if (mode !== 'cpu' && mode !== 'gpu') throw Error('번역 장치를 선택하세요.');

  // アダプター検出と実際の GPU 使用は別々に判定する。
  if (mode === 'gpu') {
    const a = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
    const label = [a?.info?.description,a?.info?.architecture].join(' ');
    if (!a || a.info?.isFallbackAdapter || a.isFallbackAdapter ||
        /swiftshader|llvmpipe|warp\b|software|lavapipe|basic render/i.test(label)) {
      throw Error('하드웨어 WebGPU를 찾지 못했습니다. CPU 측정을 선택하세요.');
    }
  }

  const path = new URL('./assets/wllama.wasm', import.meta.url).href;
  llm = new Wllama({default:path}, {logger:{debug:receive, log:receive, info:receive, warn:receive, error:receive}});
  await llm.loadModel([file], {
    n_threads:2, n_gpu_layers:mode === 'cpu' ? 0 : 99, n_ctx:2048,
    n_batch:256, n_ubatch:128, warmup:false, n_parallel:1
  });
  return state();
}

// 出力テキストの最初の非空白と完了を測定し、当該リクエストの GPU 差分を返す。
async function run(input) {
  const options = requestFor(spec.id, input);
  const before = counters;
  const start = performance.now();
  let answer = '', first = null, reason = null;

  // どちらのテンプレートでも OpenAI 形式のストリームから可視テキストだけを集める。
  const onData = chunk => {
    const choice = chunk.choices?.[0];
    const part = choice?.delta?.content ?? choice?.text ?? '';
    if (part.trim() && first === null) first = performance.now() - start;
    answer += part;
    if (choice?.finish_reason) reason = choice.finish_reason;
  };
  const request = {...options, stream:true, onData};
  if (options.messages) await llm.createChatCompletion(request);
  else await llm.createCompletion(request);

  // エラー出力や上限打ち切りを正常な完了として計上しない。
  if (!answer.trim() || reason === 'length') throw Error('번역문이 비었거나 출력 한도에 도달했습니다.');
  return {...state(), answer:answer.trim(), first, ms:performance.now()-start,
    calls:counters.submissions-before.submissions, passes:counters.dispatches-before.dispatches};
}

// 読み込み失敗時も外側で Worker ごと破棄できるよう要求番号を維持する。
self.onmessage = async ({data:{id,action,data}}) => {
  try {
    const value = action === 'load' ? await load(data) : await run(data);
    postMessage({id,value});
  } catch (error) {
    postMessage({id,error:String(error.message || error).slice(0,300)});
  }
};
