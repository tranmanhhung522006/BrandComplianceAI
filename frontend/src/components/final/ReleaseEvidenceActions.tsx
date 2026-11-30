import {useState} from "react"
import {enterprise} from "@/services/enterprise-api"
import {printRelease} from "@/components/enterprise/report"
export function ReleaseEvidenceActions({versionId,released=false}:{versionId:number;released?:boolean}){
 const [result,setResult]=useState(""),[busy,setBusy]=useState(false)
 async function run(report:boolean){setBusy(true);setResult("");try{if(report){printRelease(await enterprise.release(versionId));setResult("Release record loaded.")}else{const v=await enterprise.integrity(versionId);setResult(v.status==="MATCH"?"File fingerprint matches.":v.status==="MISMATCH"?"File mismatch — do not release.":"Legacy file: fingerprint not recorded.")}}catch(e){setResult(e instanceof Error?e.message:"Request failed")}finally{setBusy(false)}}
 return <div className="my-2 min-w-0"><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-50" onClick={()=>void run(false)}>Verify file</button>{released&&<button type="button" disabled={busy} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-50" onClick={()=>void run(true)}>Release record / PDF</button>}</div>{result&&<p role="status" className="mt-2 max-w-sm break-words text-xs text-slate-600">{result}</p>}</div>
}
