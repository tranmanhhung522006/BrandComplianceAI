import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react"
import { Link, Navigate } from "react-router-dom"
import { ArrowRight, FileImage, FolderKanban, Plus, RefreshCw, Rocket, Search, Users } from "lucide-react"
import {useWorkspace} from "@/context/WorkspaceContext"
import { useAuth, WORDPRESS_SSO_ENABLED } from "@/context/AuthContext"
import { Button } from "@/components/ui/button"
import { MetricCard } from "@/components/dashboard/MetricCard"
import { ownerApi, type OwnerPage, type DirectoryUser, type PortfolioCampaign } from "@/services/owner-api"

type View = "overview" | "users"
const titles: Record<View, string> = { overview: "Overview", users: "User directory" }
const descriptions: Record<View, string> = {
  overview: "Monitor application activity across all campaigns.",
  users: "Find synchronized application accounts and their campaign assignments.",
}
const statuses = ["DRAFT", "SCORING", "IN_REVIEW", "APPROVED", "REJECTED", "RELEASED"]
const roleLabels = ["MAKER", "CHECKER", "ADMIN"]
const number = (value: number) => value.toLocaleString()
const date = (value: string | null) => value ? new Date(value).toLocaleDateString() : "—"
const panel = "min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm"
const th = "whitespace-nowrap px-4 py-3 text-left text-xs font-semibold text-slate-500"
const td = "px-4 py-3 text-sm"
const linkClass = "inline-flex items-center gap-1.5 font-medium text-blue-600 hover:underline"
const pill = "inline-flex rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600"
const inputClass = "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"

function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let live = true
    setLoading(true)
    setError("")
    void load(controller.signal).then(result => { if (live) setData(result) })
      .catch(err => { if (live) { setData(null); setError(err instanceof Error ? err.message : "Unable to load data.") } })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false; controller.abort() }
  }, [load, revision])
  return { data, error, loading, refresh: () => setRevision(value => value + 1) }
}

function PageHeading({view, refresh, loading}: {view: View; refresh: () => void; loading: boolean}) {
  return <header className="flex flex-wrap items-start justify-between gap-4">
    <div><p className="text-sm font-medium text-blue-600">Owner workspace</p><h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{titles[view]}</h2><p className="mt-2 text-sm text-slate-500">{descriptions[view]}</p></div>
    <div className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={refresh} disabled={loading}><RefreshCw className={"size-4 "+(loading ? "animate-spin" : "")}/>Refresh</Button>
      {view !== "users" && <Link className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700" to="/campaigns/new"><Plus className="size-4"/>New campaign</Link>}
    </div>
  </header>
}
function ResultState({loading,error,retry,children}: {loading:boolean;error:string;retry:()=>void;children:ReactNode}) {
  if (error) return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error} <button className="ml-2 underline" onClick={retry}>Retry</button></div>
  if (loading) return <div role="status" className={panel+" p-6 text-sm text-slate-500"}>Loading data…</div>
  return <>{children}</>
}
function Distribution({title,description,labels,counts}: {title:string;description:string;labels:string[];counts:Record<string,number>}) {
  const total = labels.reduce((sum, label) => sum + (counts[label] ?? 0), 0)
  return <section className={panel+" p-5"}><h3 className="font-semibold">{title}</h3><p className="mt-1 text-xs text-slate-500">{description}</p><div className="mt-5 space-y-4">{labels.map(label => {
    const count = counts[label] ?? 0
    return <div key={label}><div className="mb-1.5 flex justify-between gap-2 text-sm"><span className="text-slate-600">{label.replaceAll("_"," ")}</span><span className="font-medium tabular-nums">{number(count)}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{width: total ? (100*count/total)+"%" : "0%"}}/></div></div>
  })}</div></section>
}
function Overview() {
  const resource = useResource(ownerApi.overview)
  const data = resource.data
  const {available}=useWorkspace()
  const [portfolioRevision,setPortfolioRevision]=useState(0)
  function refresh() {resource.refresh();setPortfolioRevision(v=>v+1)}
  return <><PageHeading view="overview" {...resource} refresh={refresh}/><ResultState loading={resource.loading} error={resource.error} retry={resource.refresh}>{data && <>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard title="Application accounts" value={number(data.users)} description="Synchronized accounts" icon={Users}/>
      <MetricCard title="Active campaigns" value={number(data.activeCampaigns)} description={number(data.archivedCampaigns)+" archived"} icon={FolderKanban}/>
      <MetricCard title="Artwork assets" value={number(data.assets)} description={number(data.versions)+" recorded versions"} icon={FileImage}/>
      <MetricCard title="Released versions" value={number(data.releases)} description={number(data.reviews)+" recorded review decisions"} icon={Rocket}/>
    </div>
  </>}</ResultState>
    <section className={panel+" p-4"}><h3 className="mb-3 text-sm font-semibold">Campaign tools</h3>{available.length>0&&<nav aria-label="Campaign tools" className="flex flex-wrap gap-x-5 gap-y-3 text-sm">
        {available.includes("MAKER")&&<>{!available.includes("ADMIN")&&<Link className={linkClass} to="/assets">My assets</Link>}<Link className={linkClass} to="/upload">Upload artwork</Link></>}
        {available.includes("CHECKER")&&<Link className={linkClass} to="/reviews">Reviews</Link>}
        {available.includes("ADMIN")&&<><Link className={linkClass} to="/assets">Assets</Link><Link className={linkClass} to="/admin/releases">Release queue</Link><Link className={linkClass} to="/admin/compliance">Compliance</Link><Link className={linkClass} to="/admin/audit">Audit &amp; governance</Link></>}
      </nav>}</section>
    <Portfolio key={portfolioRevision}/>
    <details className={panel+" p-4"}><summary className="cursor-pointer text-sm font-medium">More statistics</summary><div className="mt-4 space-y-4">
      {data&&<><p className="text-sm text-slate-600">{number(data.policies)} active policy documents</p><div className="grid gap-4 lg:grid-cols-2">
        <Distribution title="Version status" description="All recorded versions, including history." labels={statuses} counts={Object.fromEntries(data.statuses.map(s=>[s.status,s.count]))}/>
        <Distribution title="Campaign assignments" description="Membership counts, not unique users." labels={roleLabels} counts={Object.fromEntries(data.memberships.map(s=>[s.role,s.count]))}/>
      </div></>}
    </div></details>
  </>
}

function SearchBox({draft,setDraft,submit,placeholder}: {draft:string;setDraft:(value:string)=>void;submit:(event:FormEvent)=>void;placeholder:string}) {
  return <form onSubmit={submit} className="flex min-w-0 flex-1 flex-wrap gap-2 sm:flex-nowrap"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 size-4 text-slate-400"/><input aria-label={placeholder} placeholder={placeholder} className={inputClass+" pl-9"} maxLength={120} value={draft} onChange={e=>setDraft(e.target.value)}/></div><Button type="submit" variant="outline">Search</Button></form>
}
function Pagination<T>({data,setPage}: {data:OwnerPage<T>;setPage:(value:number)=>void}) {
  const pages = Math.max(1, Math.ceil(data.total/data.pageSize))
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4 text-xs text-slate-500"><span>{number(data.total)} results · Page {data.page} of {pages}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={data.page<=1} onClick={()=>setPage(data.page-1)}>Previous</Button><Button size="sm" variant="outline" disabled={data.page>=pages} onClick={()=>setPage(data.page+1)}>Next</Button></div></div>
}
function Directory() {
  const [page,setPage] = useState(1), [draft,setDraft] = useState(""), [q,setQ] = useState("")
  const load = useCallback((signal:AbortSignal)=>ownerApi.users(page,q,signal),[page,q])
  const resource = useResource(load)
  const submit = (event:FormEvent)=>{event.preventDefault();setPage(1);setQ(draft.trim())}
  const data = resource.data
  return <><PageHeading view="users" {...resource}/><section className={panel+" space-y-3 p-4"}><div className="flex flex-wrap items-center gap-3"><SearchBox draft={draft} setDraft={setDraft} submit={submit} placeholder="Search by name or email"/>{WORDPRESS_SSO_ENABLED && <a className={linkClass+" px-2 py-2 text-sm"} href="/wp-admin/users.php" target="_blank" rel="noopener noreferrer">WordPress users <ArrowRight className="size-4"/></a>}</div><p className="text-xs text-slate-500">Accounts appear here after application synchronization. WordPress account administration requires separate WordPress permissions.</p></section>
    <ResultState loading={resource.loading} error={resource.error} retry={resource.refresh}>{data && <section className={panel}><div className="overflow-x-auto"><table className="w-full min-w-[720px]"><thead className="border-b border-slate-100 bg-slate-50"><tr>{["Account","System role","Campaign roles","Assignments","Owned campaigns","Joined"].map(h=><th key={h} scope="col" className={th}>{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{data.items.map((row:DirectoryUser)=><tr key={row.id}><td className={td}><p className="font-medium">{row.name || "Unnamed user"}</p><p className="mt-1 break-all text-xs text-slate-500">{row.email}</p></td><td className={td}>{row.isSystemOwner?<span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">OWNER</span>:<span className="text-slate-500">Member</span>}</td><td className={td}><div className="flex flex-wrap gap-1">{row.roles.length?row.roles.map(role=><span key={role} className={pill}>{role}</span>):<span className="text-slate-500">Unassigned</span>}</div></td><td className={td+" tabular-nums"}>{row.membershipCount}</td><td className={td+" tabular-nums"}>{row.ownedCount}</td><td className={td+" whitespace-nowrap"}>{date(row.createdAt)}</td></tr>)}</tbody></table>{!data.items.length&&<p className="p-8 text-center text-sm text-slate-500">No matching accounts.</p>}</div><Pagination data={data} setPage={setPage}/></section>}</ResultState></>
}
function Portfolio() {
  const [page,setPage] = useState(1), [draft,setDraft] = useState(""), [q,setQ] = useState(""), [status,setStatus] = useState("all")
  const load = useCallback((signal:AbortSignal)=>ownerApi.campaigns(page,q,status,signal),[page,q,status])
  const resource = useResource(load), data = resource.data
  const submit = (event:FormEvent)=>{event.preventDefault();setPage(1);setQ(draft.trim())}
  return <><header className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-lg font-semibold">Campaign overview</h3><p className="mt-1 text-sm text-slate-500">All campaigns in the system.</p></div><Link className={linkClass+" text-sm"} to="/campaigns">Manage campaigns <ArrowRight className="size-4"/></Link></header><section className={panel+" flex flex-wrap gap-3 p-4"}><SearchBox draft={draft} setDraft={setDraft} submit={submit} placeholder="Search campaigns"/><select aria-label="Campaign status" className={inputClass+" sm:w-44"} value={status} onChange={e=>{setPage(1);setStatus(e.target.value)}}><option value="all">All campaigns</option><option value="active">Active</option><option value="archived">Archived</option></select></section>
    <ResultState loading={resource.loading} error={resource.error} retry={resource.refresh}>{data && <section className={panel}><div className="overflow-x-auto"><table className="w-full min-w-[890px]"><thead className="border-b border-slate-100 bg-slate-50"><tr>{["Campaign","Owner","Status","Deadline","Members","Assets","Documents","Actions"].map(h=><th key={h} scope="col" className={th}>{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{data.items.map((row:PortfolioCampaign)=><tr key={row.id}><td className={td}><p className="font-medium">{row.name}</p><p className="mt-1 text-xs text-slate-500">#{row.id}</p></td><td className={td}><p>{row.owner.name||row.owner.email}</p>{row.owner.name&&<p className="mt-1 break-all text-xs text-slate-500">{row.owner.email}</p>}</td><td className={td}><span className={row.archivedAt?pill:"rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"}>{row.archivedAt?"Archived":"Active"}</span></td><td className={td+" whitespace-nowrap"}>{date(row.deadline)}</td><td className={td}>{row.members}</td><td className={td}>{row.assets}</td><td className={td}>{row.policyDocuments}</td><td className={td}><div className="flex flex-wrap gap-3">{row.canOpen?<Link className={linkClass} to={"/campaigns/"+row.id}>Open <ArrowRight className="size-3.5"/></Link>:<span className="text-xs text-slate-500">Overview only</span>}{row.canManage&&!row.archivedAt&&<Link className={linkClass} to={"/campaigns/"+row.id+"/team"}>Team</Link>}</div></td></tr>)}</tbody></table>{!data.items.length&&<p className="p-8 text-center text-sm text-slate-500">No matching campaigns.</p>}</div><Pagination data={data} setPage={setPage}/></section>}</ResultState></>
}

export function OwnerWorkspacePage({view}: {view: View}) {
  const {user} = useAuth()
  if (!user?.canCreateCampaign) return <Navigate to="/" replace/>
  return <div className="mx-auto max-w-[1500px] space-y-6 p-4 sm:p-6 lg:p-8">{view === "overview" ? <Overview/> : <Directory/>}</div>
}
