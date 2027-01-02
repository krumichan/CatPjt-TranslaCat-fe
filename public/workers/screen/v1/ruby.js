import './assets/kuromoji.js';
let tok,dict,pat;
const kana=s=>s.replace(/[ァ-ヶ]/gu,c=>String.fromCodePoint(c.charCodeAt(0)-96));
function split(t,reading){
 const h=kana(reading||'');
 if(!/[一-龯々〆㐀-䶿]/u.test(t)||!h||!/^[ぁ-ゖーゝゞ]+$/u.test(h))return [[t,'']];
 const p=t.split(/([一-龯々〆㐀-䶿]+)/u);
 if(p.length>15||!/^[一-龯々〆ぁ-ヿ㐀-䶿]+$/u.test(t))return [[t,h]];
 const m=h.match(new RegExp('^'+p.map((v,i)=>i%2?'(.+?)':kana(v)).join('')+'$','u'));
 return m?p.map((v,i)=>[v,i%2?m[(i+1)/2]:'']).filter(a=>a[0]):[[t,h]]
}
function read(line){
 const result=[];
 for(const sub of line.split(pat)){
  if(!sub)continue;
  if(dict.has(sub)){result.push(...split(sub,dict.get(sub)));continue}
  for(const t of tok.tokenize(sub))result.push(...split(t.surface_form,t.reading))
 }
 return result.map(p=>p[0]).join('')===line?result:[[line,'']];
}
self.onmessage=async({data:{id,action,data}})=>{
 try{
  let value=true;
  if(action==='init'){
   dict=new Map(data);
   pat=new RegExp('('+[...dict.keys()].sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&')).join('|')+')','gu');
   tok=await new Promise((ok,fail)=>self.kuromoji.builder({dicPath:'./assets/dict/'}).build((e,t)=>e?fail(e):ok(t)))
  }else value=data.map(read);
  postMessage({id,value});
 }catch(e){postMessage({id,error:String(e.message||e)})}
};
