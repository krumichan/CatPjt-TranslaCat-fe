// PP-OCRv6 small, horizontal Japanese game text. All pixels stay in this worker.
import * as ort from './assets/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths=new URL('./assets/',self.location.href).href;
ort.env.wasm.numThreads=crossOriginIsolated?2:1;
ort.env.wasm.proxy=false;
let detector,recognizer,vocab;
const surface=new OffscreenCanvas(1,1);
const ctx=surface.getContext("2d",{willReadFrequently:true,alpha:false});
async function init(){
  const create=n=>ort.InferenceSession.create('./assets/PP-OCRv6_'+n+'_small.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  detector=await create('det');
  recognizer=await create('rec');
  vocab=await (await fetch('./assets/vocab.json')).json();
  return true;
}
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
async function infer(session,t){
  try {
    const out=await session.run({[session.inputNames[0]]:t});
    return out[session.outputNames[0]];
  }finally{t.dispose()}
}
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
async function recognize(im,b){
  const width=Math.max(16,Math.min(1800,Math.ceil(48*b.w/b.h)));
  const res=await infer(recognizer,tensor(im,b.x,b.y,b.w,b.h,width,48,Math.max(320,width)));
  try{
    const data=res.data,size=res.dims.at(-1);
    let text='',prev=-1,total=0,count=0;
    for(let start=0;start<data.length;start+=size){
      let idx=0,max=data[start];
      for(let i=1;i<size;i++)if(data[start+i]>max){idx=i;max=data[start+i]}
      if(idx!==0&&idx!==prev){text+=vocab[idx]||'';total+=max;count++}
      prev=idx
    }
    return {text:text.normalize('NFC').replace(/(?<=[ぁ-ヿ一-龯、。])\s+(?=[ぁ-ヿ一-龯、。])/gu,'').trim(),score:total/Math.max(1,count)}
  }finally{res.dispose()}
}
const cache=new Map();
function signature(im,b){
  const nw=Math.max(16,Math.min(320,Math.round(b.w))),nh=16;
  surface.width=nw;surface.height=nh;
  ctx.drawImage(im,b.x,b.y,b.w,b.h,0,0,nw,nh);
  const d=ctx.getImageData(0,0,nw,nh).data;
  let a=2166136261,c=1;
  for(let i=0;i<d.length;i+=4){a=Math.imul(a^(d[i+1]>>2),16777619);c=Math.imul(c^(d[i]+d[i+2]),31)}
  return b.w+':'+b.h+':'+a+':'+c
}
async function scan({im,full,skip,test}){
  const start=performance.now(),W=im.width,H=im.height;
  const scale=(!full && W<710 && H<420)?Math.min(3,1120/W,770/H):Math.min(1,1920/Math.max(W,H));
  const w=Math.max(32,Math.round(W*scale/32)*32),h=Math.max(32,Math.round(H*scale/32)*32);
  const pred=await infer(detector,tensor(im,0,0,W,H,w,h));
  const lines=boxes(pred.data,pred.dims[3],pred.dims[2],W,H);
  pred.dispose();
  let out=[];
  for(const b of lines){
    if(skip&&b.cx>=skip.x&&b.cx<=skip.x+skip.w&&b.cy>=skip.y&&b.cy<=skip.y+skip.h)continue;
    const hash=test?null:signature(im,b);
    let word=hash&&cache.get(hash);
    if(!word){
      word=await recognize(im,b);
      if(hash){
        cache.set(hash,word);
        if(cache.size>400)cache.delete(cache.keys().next().value);
      }
    }
    if(word.score>=(full?.73:.60)&&/[ぁ-ヿ一-龯々〆㐀-䶿]/u.test(word.text))out.push({...b,...word})
  }
  return {lines:out,ms:performance.now()-start,w:W,h:H}
}
self.onmessage=async ({data:{id,action,data}})=>{
 try{const value=action==='init'?await init():await scan(data);postMessage({id,value})}
 catch(e){postMessage({id,error:String(e.message||e)})}
 finally {data?.im?.close()}
};
