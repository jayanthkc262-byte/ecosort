import * as ort from './runtime.mjs';

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;

export const labels = ['cardboard', 'glass', 'metal', 'paper', 'plastic', 'trash'];
const side = 224;
const mean = [0.485, 0.456, 0.406];
const sd = [0.229, 0.224, 0.225];
let loading;

async function read(name, zipped) {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw Error('Failed to load model asset '+name);
  if (!zipped) return response.arrayBuffer();
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export function ready() {
  if (!loading) loading = Promise.all([read('wasm.bin',true),read('mobile.bin',true),read('head.bin',false)])
    .then(async ([runtime,features,head])=>{
      ort.env.wasm.wasmBinary = new Uint8Array(runtime);
      const session = await ort.InferenceSession.create(new Uint8Array(features),{
        executionProviders:['wasm'],graphOptimizationLevel:'all'
      });
      return {session,params:new Float64Array(head)};
    }).catch(err=>{loading=null;throw err;});
  return loading;
}

// Separable, antialiased bilinear interpolation as in the Python preprocessing.
function coefficients(n){
  const scale=n/side, support=Math.max(1,scale);
  return Array.from({length:side},(_,i)=>{
    const center=(i+0.5)*scale;
    const lo=Math.max(0,Math.floor(center-support+0.5));
    const hi=Math.min(n,Math.floor(center+support+0.5));
    const w=[];
    let sum=0;
    for(let k=lo;k<hi;k++) {
      const v=Math.max(0,1-Math.abs((k+0.5-center)/support));
      w.push(v);sum+=v;
    }
    return {lo,weights:w.map(a=>a/sum)};
  });
}
export function preprocess(rgba,w,h) {
  const col=coefficients(w), row=coefficients(h);
  const temp=new Uint8Array(h*side*3);
  const pixels=side*side, data=new Float32Array(pixels*6);
  for(let y=0;y<h;y++)for(let x=0;x<side;x++){
    const {lo,weights}=col[x];
    let src=4*(y*w+lo), dst=(y*side+x)*3;
    for(let c=0;c<3;c++) {
      let a=0;
      for(let j=0;j<weights.length;j++) a+=rgba[src+c+j*4]*weights[j];
      temp[dst+c]=Math.round(a);
    }
  }
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const {lo,weights}=row[y];
    let src=(lo*side+x)*3;
    for(let c=0;c<3;c++){
      let a=0;
      for(let j=0;j<weights.length;j++) a+=temp[src+c+side*3*j]*weights[j];
      const v=(Math.round(a)/255-mean[c])/sd[c];
      data[c*pixels+y*side+x]=v;
      data[(3+c)*pixels+y*side+(side-1-x)]=v;
    }
  }
  return data;
}

export async function inference(batch) {
  const {session,params}=await ready();
  const input=new ort.Tensor('float32',batch,[2,3,side,side]);
  const result=await session.run({input});
  const f=result[session.outputNames[0]].data;
  const logits=labels.map((_,k)=>{
    let z=params[7680+k];
    for(let j=0;j<1280;j++) z+=params[k*1280+j]*(f[j]+f[1280+j])*0.5;
    return z/params[7686];
  });
  const mx=Math.max(...logits);
  const e=logits.map(z=>Math.exp(z-mx));
  const sum=e.reduce((a,b)=>a+b,0);
  if (!Number.isFinite(sum)) throw Error('Invalid model output');
  const scores=Object.fromEntries(labels.map((label,i)=>[label,e[i]/sum]));
  const label=labels[logits.indexOf(mx)], score=scores[label];
  return {scores,label,score,decision:score<.8?'pending':'accepted'};
}

export async function predict(blob){
  let img;
  try {img=await createImageBitmap(blob,{imageOrientation:'from-image'});}
  catch {throw Error('invalid');}
  const w=img.width,h=img.height;
  if (w*h>16000000||Math.min(w,h)<32){img.close();throw Error('size');}
  const surface=document.createElement('canvas');
  surface.width=w; surface.height=h;
  const ctx=surface.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(img,0,0);
  img.close();
  const rgba=ctx.getImageData(0,0,w,h).data;
  surface.width=surface.height=1;
  return inference(preprocess(rgba,w,h));
}
