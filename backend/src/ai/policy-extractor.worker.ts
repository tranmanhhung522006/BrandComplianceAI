import {parentPort,workerData} from 'node:worker_threads';
import {extractPolicy} from './policy-extraction.js';
const {bytes,filename}=workerData as {bytes:Uint8Array;filename:string};
try{parentPort?.postMessage(await extractPolicy(bytes,filename))}catch{parentPort?.postMessage(null)}
