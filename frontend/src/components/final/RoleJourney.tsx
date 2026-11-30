import {useAuth} from "@/context/AuthContext"
import {Link} from "react-router-dom"
import {Upload, ClipboardCheck, ShieldCheck, ArrowRight} from "lucide-react"
export function RoleJourney(){
 const {hasRole}=useAuth()
 const steps=[{name:"Maker",detail:"Upload artwork · track revisions",to:"/assets",action:"Open assets",active:hasRole("MAKER"),Icon:Upload},{name:"Checker",detail:"Review AI evidence · decide",to:"/reviews",action:"Review queue",active:hasRole("CHECKER"),Icon:ClipboardCheck},{name:"Admin",detail:"Verify approved artwork · release",to:"/admin/releases",action:"Release queue",active:hasRole("ADMIN"),Icon:ShieldCheck}]
 return <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h3 className="font-semibold">Approval workflow</h3><p className="mt-1 text-sm text-slate-500">Upload → automatic AI screening → human review → controlled release.</p><div className="mt-4 grid gap-3 md:grid-cols-3">{steps.map(({Icon,...s},i)=><div key={s.name} className={"rounded-xl border p-4 "+(s.active?"border-blue-200 bg-blue-50/40":"border-slate-200")}><div className="flex items-center gap-2"><Icon className="size-5 text-blue-600"/><strong className="text-sm">{i+1}. {s.name}</strong>{s.active&&<span className="ml-auto text-xs text-blue-700">Your role</span>}</div><p className="mt-2 text-xs text-slate-500">{s.detail}</p>{s.active&&<Link to={s.to} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-700">{s.action}<ArrowRight className="size-4"/></Link>}</div>)}</div></section>
}
