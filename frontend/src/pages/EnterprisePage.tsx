import {useCallback,useEffect,useState} from "react"
import {Link,useSearchParams} from "react-router-dom"
import {enterprise,workflowStatuses} from "@/services/enterprise-api"
import type {Campaign,Overview,Asset,Status} from "@/services/enterprise-api"
import {ReviewStudio} from "@/components/enterprise/ReviewStudio"
import {printReport,downloadCsv} from "@/components/enterprise/report"
import "./enterprise.css"

const labels:Record<Status,string>={DRAFT:"Draft",SCORING:"AI scoring",IN_REVIEW:"In review",APPROVED:"Approved",REJECTED:"Rejected",RELEASED:"Released"}
const tabs=["Analytics","Workflow","AI governance","Policy impact","Notifications","Reports"] as const
type Tab=typeof tabs[number]
const date=(value:string|null)=>value?new Date(value).toLocaleString():"Not set"
const number=(n:number|null)=>n===null?"—":n.toLocaleString()
const message=(e:unknown)=>e instanceof Error?e.message:"Request failed"

export function EnterprisePage(){
  const [params,setParams]=useSearchParams()
  const [campaigns,setCampaigns]=useState<Campaign[]>([])
  const [campaign,setCampaign]=useState(0)
  const [page,setPage]=useState(1)
  const [tab,setTab]=useState<Tab>("Analytics")
  const [data,setData]=useState<Overview|null>(null)
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState("")
  const [refresh,setRefresh]=useState(0)
  const [filter,setFilter]=useState("")
  const [onlyChanged,setOnlyChanged]=useState(false)
  const studioId=Number(params.get("version"))
  useEffect(()=>{let live=true;enterprise.campaigns().then(rows=>{if(live){setCampaigns(rows);setCampaign(rows.find(c=>!c.archivedAt)?.id??rows[0]?.id??0);setLoading(false)}}).catch(e=>{if(live){setError(message(e));setLoading(false)}});return()=>{live=false}},[])
  useEffect(()=>{if(!campaign)return;let live=true;setLoading(true);setData(null);setError("");enterprise.overview(campaign,page).then(d=>{if(live)setData(d)}).catch(e=>{if(live)setError(message(e))}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[campaign,page,refresh])
  const reload=useCallback(()=>setRefresh(v=>v+1),[])
  async function act(fn:()=>Promise<unknown>){setBusy(true);setError("");try{await fn();reload()}catch(e){setError(message(e))}finally{setBusy(false)}}
  if(Number.isInteger(studioId)&&studioId>0)return <ReviewStudio key={studioId} id={studioId} onBack={()=>setParams({})}/>
  const visible=data?.assets.filter(a=>a.name.toLowerCase().includes(filter.toLowerCase()))??[]
  const choose=(asset:Asset)=>{if(asset.latest)setParams({version:String(asset.latest.id)})}
  const summaryRows=data?Object.entries(data.statusCounts).map(([key,count])=>[labels[key as Status],String(count)]):[]
  return <main className="ent-workspace">
    <header className="ent-header"><div><p className="ent-eyebrow">Compliance operations</p><h1>Enterprise workspace</h1><p>Campaign insights, governance and review controls.</p></div><button onClick={reload} disabled={loading||busy}>Refresh</button></header>
    <div className="ent-toolbar"><label>Campaign<select value={campaign} onChange={e=>{setCampaign(Number(e.target.value));setPage(1);setFilter("")}}>{!campaigns.length&&<option value={0}>No accessible campaigns</option>}{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}{c.archivedAt?" (archived)":""}</option>)}</select></label>{data&&<span className="ent-muted">{data.campaign.archivedAt?"Archived · read only":"Active"} · Deadline: {date(data.campaign.deadline)}</span>}</div>
    <nav className="ent-tabs" aria-label="Enterprise sections">{tabs.map(t=><button key={t} aria-current={tab===t?"page":undefined} onClick={()=>setTab(t)}>{t}</button>)}</nav>
    {error&&<p role="alert" className="ent-error">{error}</p>}
    {loading&&<p role="status" className="ent-panel">Loading campaign data…</p>}
    {!loading&&!data&&!error&&<p className="ent-panel">Create or join a campaign to see operational insights.</p>}
    {data&&<>
    {tab==="Analytics"&&<>
      <div className="ent-kpis">{[["Assets",data.assetCount],["All versions",data.totalVersions],["In review",data.statusCounts.IN_REVIEW],["Released versions",data.statusCounts.RELEASED]].map(([label,value])=><div className="ent-panel" key={label}><p>{label}</p><strong>{value}</strong></div>)}</div>
      <section className="ent-panel"><h2>Version distribution</h2><p className="ent-muted">All historical versions, not only the latest per asset.</p>{workflowStatuses.map(s=><div className="ent-bar" key={s}><span>{labels[s]}</span><progress value={data.statusCounts[s]} max={Math.max(1,data.totalVersions)}/><b>{data.statusCounts[s]}</b></div>)}</section>
      <section className="ent-panel"><h2>Mean AI score by check</h2>{data.byCategory.length===0?<p>No scored checks.</p>:data.byCategory.map(c=><div className="ent-bar" key={c.type}><span>{c.type.replaceAll("_"," ")}</span><progress max={100} value={c.average??0}/><b>{c.average?.toFixed(1)??"—"} ({c.count})</b></div>)}<p className="ent-muted">Scores are advisory, not regulatory decisions.</p></section>
    </>}
    {tab==="Workflow"&&<>
      <div className="ent-toolbar"><label>Filter assets on this page<input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search asset"/></label><span>Latest version per asset · page {page}</span></div>
      <div className="ent-board">{workflowStatuses.map(s=><section key={s} className="ent-lane"><h2>{labels[s]} <small>{visible.filter(a=>a.latest?.status===s).length}</small></h2>{visible.filter(a=>a.latest?.status===s).map(a=><article className="ent-task" key={a.id}><Link to={"/assets/"+a.id}>{a.name}</Link><p>v{a.latest?.versionNumber} · {date(a.latest?.updatedAt??null)}</p><button onClick={()=>choose(a)}>Open studio</button>{s==="IN_REVIEW"&&data.campaign.canAssign&&a.latest&&<label>Assigned Checker<select disabled={busy} value={a.latest.assignedCheckerId??""} onChange={e=>void act(()=>enterprise.assign(a.latest!.id,e.target.value?Number(e.target.value):null))}><option value="">Unassigned</option>{data.checkers.filter(c=>c.id!==a.latest?.uploadedById).map(c=><option key={c.id} value={c.id}>{c.name??c.email}</option>)}</select></label>}{a.latest?.assignedChecker&&<p>Assigned: {a.latest.assignedChecker.name??a.latest.assignedChecker.email}</p>}</article>)}</section>)}</div>
      {visible.filter(a=>!a.latest).length>0&&<section className="ent-panel"><h2>Awaiting first upload</h2>{visible.filter(a=>!a.latest).map(a=><p key={a.id}><Link to={"/assets/"+a.id}>{a.name}</Link></p>)}</section>}
      <p className="ent-muted">Workflow transitions remain controlled by the original Maker–Checker–Admin actions.</p>
    </>}
    {tab==="AI governance"&&<>
      <div className="ent-kpis">{[["Human-reviewed checks",data.reviewedChecks],["Overrides",data.overrides],["Override rate",data.overrideRate===null?"—":data.overrideRate+"%"],["Completed jobs",data.completedJobs]].map(([l,v])=><div className="ent-panel" key={l}><p>{l}</p><strong>{v}</strong></div>)}</div>
      <section className="ent-panel"><h2>Recorded token usage</h2><div className="ent-kpis"><div>Input <strong>{number(data.inputTokens)}</strong></div><div>Output <strong>{number(data.outputTokens)}</strong></div><div>Coverage <strong>{data.usageRecordedJobs}/{data.completedJobs}</strong></div></div><p>Historical jobs without telemetry are excluded. Override rate is not model accuracy.</p></section>
      <section className="ent-panel"><h2>Check performance</h2>{data.byCategory.map(c=><div className="ent-bar" key={c.type}><span>{c.type.replaceAll("_"," ")}</span><progress max={100} value={c.average??0}/><b>{c.average?.toFixed(1)??"—"}</b></div>)}<p className="ent-muted">No new AI requests are made by this dashboard.</p></section>
    </>}
    {tab==="Policy impact"&&<>
      <section className="ent-panel"><h2>Active policy sources</h2>{data.activePolicies.length===0&&<p>No active policies.</p>}{data.activePolicies.map(p=><div className="ent-line" key={p.id}><b>{p.title}</b><span>{p.type} · v{p.version}</span></div>)}</section>
      <section className="ent-panel"><h2>Latest artwork impact</h2><label className="ent-check"><input type="checkbox" checked={onlyChanged} onChange={e=>setOnlyChanged(e.target.checked)}/>Only changed sources</label>{visible.filter(a=>a.latest&&(!onlyChanged||a.latest.policyChanged===true)).map(a=><div key={a.id} className="ent-line"><button onClick={()=>choose(a)}>{a.name} · v{a.latest?.versionNumber}</button><span className={a.latest?.policyChanged?"ent-warning":""}>{a.latest?.policyChanged===null?"Unknown / legacy":a.latest?.policyChanged?"Review recommended":"Sources unchanged"}</span></div>)}<p className="ent-muted">Compares document identities against the completed scoring snapshot; does not alter approvals or trigger rescoring.</p></section>
    </>}
    {tab==="Notifications"&&<>
      <section className="ent-panel"><h2>Campaign deadline</h2><p>{date(data.campaign.deadline)}{!data.campaign.archivedAt&&data.campaign.deadline&&new Date(data.campaign.deadline).getTime()<Date.now()?" · Overdue":""}</p><p>{data.statusCounts.IN_REVIEW} versions in review · {data.statusCounts.APPROVED} awaiting release</p></section>
      <section className="ent-panel"><h2>Your recent notifications</h2>{!data.notifications.length&&<p>No notifications.</p>}{data.notifications.map(n=><div className="ent-line" key={n.id}><div><b>{n.title}</b><p>{n.message}</p><small>{date(n.createdAt)}</small></div>{!n.isRead&&<button disabled={busy} onClick={()=>void act(()=>enterprise.read(n.id))}>Mark read</button>}</div>)}</section>
    </>}
    {tab==="Reports"&&<>
      <section className="ent-panel"><h2>Campaign summary</h2><p>Export all-version status totals without additional AI usage.</p><div className="ent-actions"><button onClick={()=>downloadCsv("campaign-"+campaign+".csv",[["Status","Count"],...summaryRows])}>Download CSV</button><button onClick={()=>printReport("Campaign summary",[[data.campaign.name,"All version totals"],...summaryRows,["Reviewed checks",String(data.reviewedChecks)],["Override rate",String(data.overrideRate??"Unavailable")]])}>Print / Save PDF</button></div></section>
      <section className="ent-panel"><h2>Released artwork records (latest versions)</h2>{visible.filter(a=>a.latest?.status==="RELEASED").map(a=><div className="ent-line" key={a.id}><span>{a.name} · v{a.latest?.versionNumber}</span><button onClick={()=>choose(a)}>Release record</button></div>)}<p className="ent-muted">Open the studio to select older released versions.</p></section>
    </>}
    {["Workflow","Policy impact","Reports"].includes(tab)&&<div className="ent-toolbar"><button disabled={page<=1||loading} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} / {Math.max(1,Math.ceil(data.assetCount/50))}</span><button disabled={page*50>=data.assetCount||loading} onClick={()=>setPage(p=>p+1)}>Next</button></div>}
    </>}
  </main>
}
