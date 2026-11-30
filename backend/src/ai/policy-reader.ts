import {Worker} from 'node:worker_threads';
import type {SourcePart} from './scoring-rubric.js';
export function readPolicy(bytes:Buffer,filename:string):Promise<SourcePart[]|null>{
 return new Promise(resolve=>{
  let worker:Worker;try{worker=new Worker(new URL('./policy-extractor.worker.js',import.meta.url),{workerData:{bytes,filename},resourceLimits:{maxOldGenerationSizeMb:96,maxYoungGenerationSizeMb:24}})}catch{resolve(null);return}
  let done=false;
  const finish=(parts:SourcePart[]|null)=>{if(done)return;done=true;clearTimeout(timer);void worker.terminate().catch(()=>{});resolve(parts)};
  const timer=setTimeout(()=>finish(null),12000);
  worker.once('message',parts=>finish(Array.isArray(parts)?parts:null));worker.once('error',()=>finish(null));worker.once('exit',()=>finish(null));
 });
}
