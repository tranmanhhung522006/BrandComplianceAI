import { ShieldCheck } from "lucide-react"

// A neutral workspace frame. No account, role, or protected data is rendered
// until RequireAuth has an authoritative user from the server.
export function SessionWorkspace() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900" aria-busy="true" aria-label="Loading workspace">
      <aside className="fixed inset-y-0 left-0 hidden w-[260px] border-r border-slate-200 bg-white lg:block">
        <div className="flex h-20 items-center gap-3 border-b border-slate-100 px-5">
          <div className="flex size-10 items-center justify-center rounded-xl bg-blue-600"><ShieldCheck className="size-5 text-white" /></div>
          <div><p className="text-sm font-semibold">Brand Compliance</p><p className="text-xs text-slate-500">AI Review Platform</p></div>
        </div>
        <div className="space-y-5 px-6 py-8" aria-hidden="true">
          {[1,2,3,4].map(i => <div key={i} className="h-3 w-32 rounded bg-slate-200 motion-safe:animate-pulse" />)}
        </div>
      </aside>
      <div className="lg:pl-[260px]">
        <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-6 lg:px-8">
          <div><p className="text-sm text-slate-500">Brand Compliance AI</p><p className="font-semibold">Overview</p></div>
          <span role="status" className="flex items-center gap-2 text-xs text-slate-500"><span className="size-2 rounded-full bg-blue-500 motion-safe:animate-pulse" />Connecting</span>
        </header>
        <section className="mx-auto max-w-[1500px] space-y-6 p-6 lg:p-8" aria-hidden="true">
          <div className="h-8 w-52 rounded bg-slate-200 motion-safe:animate-pulse" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1,2,3,4].map(i => <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white p-5"><div className="h-3 w-24 rounded bg-slate-200 motion-safe:animate-pulse" /><div className="mt-4 h-7 w-14 rounded bg-slate-100 motion-safe:animate-pulse" /></div>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {[1,2].map(i => <div key={i} className="h-64 space-y-5 rounded-xl border border-slate-200 bg-white p-5"><div className="h-4 w-32 rounded bg-slate-200 motion-safe:animate-pulse" />{[1,2,3].map(j => <div key={j} className="h-8 rounded bg-slate-100 motion-safe:animate-pulse" />)}</div>)}
          </div>
        </section>
      </div>
    </main>
  )
}
