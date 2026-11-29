import type {ReleaseRecord} from "@/services/enterprise-api"
export function downloadCsv(filename:string,rows:string[][]){
  const safe=(v:string)=>'"'+(/^[\s]*[=+@-]/.test(v)?"'"+v:v).replaceAll('"','""')+'"'
  const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(safe).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}))
  const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function printReport(title:string,rows:string[][]){
  const w=window.open("","_blank")
  if(!w){window.alert("Allow pop-ups to print the report.");return}
  w.opener=null
  const d=w.document
  d.title=title
  const style=d.createElement("style");style.textContent="body{font:14px Arial,sans-serif;color:#18283a;margin:36px;max-width:850px}h1{font-size:26px}h2{font-size:15px;text-transform:uppercase;letter-spacing:.1em;color:#42536a}table{border-collapse:collapse;width:100%}td{padding:12px 8px;border-bottom:1px solid #d9e0e6;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}td:first-child{font-weight:bold;width:30%}tr{break-inside:avoid}@media print{button{display:none}body{margin:12mm}}";d.head.append(style)
  const add=(tag:string,value:string)=>{const el=d.createElement(tag);el.textContent=value;d.body.append(el);return el}
  add("h2","BrandComplianceAI · Internal record");add("h1",title);add("p","Generated "+new Date().toLocaleString())
  const table=d.createElement("table");d.body.append(table)
  for(const row of rows){const tr=table.insertRow();for(const v of row)tr.insertCell().textContent=v}
  const button=add("button","Print / Save as PDF");button.addEventListener("click",()=>w.print());w.focus();w.print()
}
export function printRelease(r:ReleaseRecord){
  const rows=[["Release ID",String(r.release.id)],["Artwork",r.asset],["Version",String(r.version)],["Filename",r.fileName],["Released by",r.release.releasedBy.name??r.release.releasedBy.email],["Release time",r.release.releasedAt],["Release note",r.release.note??"—"],["Recorded SHA-256",r.recordedSha256??"Legacy / unavailable"],["Checker",r.review?(r.review.checker.name??r.review.checker.email):"Historical review unavailable"],["Reviewed at",r.review?.createdAt??"—"],["Review comment",r.review?.comment??"—"]]
  for(const c of r.review?.checkDecisions??[]){const a=c.aiCheckResult;rows.push([a.checkType,c.decision+" · AI score "+a.score+"/100\n"+a.reason+"\nRule: "+(a.ruleReference??"—")+"\nEvidence: "+(a.sourceQuote??"—")+"\nModel: "+(a.modelName??"—")+"\nChecker: "+(c.comment??"—")+"\nPolicy snapshot: "+JSON.stringify(a.scoringJob.policySnapshot??"Legacy / unavailable")])}
  rows.push(["Disclaimer",r.disclaimer]);printReport("Compliance release record",rows)
}
