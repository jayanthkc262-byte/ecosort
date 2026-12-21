// Run browser inference on local, decoded RGBA samples with no network requests.
import {readFile} from 'node:fs/promises'
import {inference,preprocess} from './docs/engine/classifier.mjs'
globalThis.fetch=async url=>{
  if (url.protocol!=='file:') throw Error('Expected a local model asset')
  return new Response(await readFile(url))
}
let input=''
for await (const chunk of process.stdin) input+=chunk
const results={}
for(const photo of JSON.parse(input)){
  const pixels=await readFile(photo.path)
  results[photo.name]=await inference(preprocess(pixels,photo.width,photo.height))
}
console.log(JSON.stringify(results))
