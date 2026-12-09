import { useState } from "react"
import { Button } from "@/components/ui/button"
import { getCampaignMembers, type TeamUser } from "@/services/team-api"
import { enterprise } from "@/services/enterprise-api"

export function CheckerAssignment({campaignId,versionId,uploaderId,assignedId,onSaved}:{
  campaignId:number;versionId:number;uploaderId:number;assignedId:number|null;onSaved:()=>Promise<void>
}) {
  const [open,setOpen]=useState(false),[people,setPeople]=useState<TeamUser[]>([]),[choice,setChoice]=useState(assignedId??0)
  const [loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState("")
  const [saved,setSaved]=useState(false)
  async function load() {
    setLoading(true);setError("")
    try {
      const team=await getCampaignMembers(campaignId)
      setPeople(team.members.filter(m=>m.role==="CHECKER"&&m.userId!==uploaderId).map(m=>m.user))
      setSaved(false)
    } catch(e) {setError(e instanceof Error?e.message:"Unable to load Checkers.")}
    finally {setLoading(false)}
  }
  async function save() {
    setSaving(true);setError("");setSaved(false)
    try {
      await enterprise.assign(versionId,choice||null)
      setSaved(true)
      await onSaved()
    } catch(e) {setError(e instanceof Error?e.message:"Unable to assign Checker. Refresh before retrying.")}
    finally {setSaving(false)}
  }
  return <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">Checker assignment</h3><p className="mt-1 text-xs text-slate-500">{assignedId?"Assigned to a Checker":"Unassigned · any eligible Checker can review"}</p></div>
      <Button size="sm" variant="outline" disabled={saving} onClick={()=>{setOpen(v=>!v);if(!open){setChoice(assignedId??0);void load()}}}>{open?"Close":"Assign Checker"}</Button>
    </div>
    {open&&<div className="mt-3 space-y-2">
      {error&&<p role="alert" className="text-sm text-red-600">{error} {!saving&&<button type="button" className="underline" onClick={()=>void load()}>Reload Checkers</button>}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Assigned Checker" className="h-10 min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm" disabled={loading||saving} value={choice} onChange={e=>{setChoice(Number(e.target.value));setSaved(false)}}>
          <option value={0}>Unassigned</option>
          {choice!==0&&!people.some(p=>p.id===choice)&&<option value={choice} disabled>Current Checker (#{choice})</option>}
          {people.map(p=><option key={p.id} value={p.id}>{p.name||p.email}</option>)}
        </select>
        <Button disabled={loading||saving||choice===(assignedId??0)||(choice!==0&&!people.some(p=>p.id===choice))} onClick={()=>void save()}>{saving?"Saving…":"Save"}</Button>
      </div>
      {loading&&<p className="text-xs text-slate-500">Loading Checkers…</p>}
      {!loading&&!error&&!people.length&&<p className="text-xs text-slate-500">No eligible Checkers. Add a Checker in the campaign team first.</p>}
      {saved&&<p role="status" className="text-xs text-emerald-700">Assignment saved.</p>}
    </div>}
  </section>
}
