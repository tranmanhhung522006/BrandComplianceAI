import { authenticatedFetch } from "@/services/session-client"

const base = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "")
export const workflowStatuses = ["DRAFT","SCORING","IN_REVIEW","APPROVED","REJECTED","RELEASED"] as const
export type Status = typeof workflowStatuses[number]
export type Person = {id:number; name:string|null; email:string}
export type Campaign = {id:number; name:string; deadline:string|null; archivedAt:string|null}
export type Version = {id:number;versionNumber:number;fileName:string;mimeType:string|null;status:Status;createdAt:string;updatedAt:string;uploadedById:number;sha256:string|null;assignedCheckerId:number|null;assignedChecker:Person|null}
export type Asset = {id:number;name:string;latest:(Version & {policyChanged:boolean|null})|null}
export type Notice = {id:number;title:string;message:string;isRead:boolean;createdAt:string}
export type Annotation = {id:number;x:number;y:number;body:string;createdAt:string;author:Person}
export type Overview = {campaign:Campaign & {canAssign:boolean};page:number;assetCount:number;totalVersions:number;statusCounts:Record<Status,number>;reviewedChecks:number;overrides:number;overrideRate:number|null;completedJobs:number;usageRecordedJobs:number;inputTokens:number|null;outputTokens:number|null;activePolicies:{id:number;type:string;version:string;title:string;sha256:string|null}[];checkers:Person[];notifications:Notice[];byCategory:{type:string;average:number|null;count:number}[];assets:Asset[]}
export type Studio = {id:number;assetId:number;name:string;versions:Version[];annotations:Annotation[];canAnnotate:boolean;canReview:boolean}
export type Integrity = {expected:string|null;observed:string;status:"MATCH"|"MISMATCH"|"LEGACY_UNKNOWN"}
export type ReleaseRecord = {asset:string;version:number;fileName:string;recordedSha256:string|null;disclaimer:string;release:{id:number;releasedAt:string;note:string|null;releasedBy:Person};review:null|{id:number;createdAt:string;comment:string|null;checker:Person;checkDecisions:{decision:string;comment:string|null;aiCheckResult:{checkType:string;score:number;reason:string;ruleReference:string|null;sourceQuote:string|null;modelName:string|null;scoringJob:{policySnapshot:unknown;actualModel:string|null}}}[]}}
async function request<T>(path:string, method="GET", body?:unknown):Promise<T> {
  const response=await authenticatedFetch(base+"/enterprise"+path,{method,credentials:"include",cache:"no-store",headers:body===undefined?{}:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)})
  if(!response.ok) throw new Error("Request failed ("+response.status+"). "+(await response.text()).slice(0,500))
  return response.json() as Promise<T>
}
export const enterprise={
  campaigns:()=>request<Campaign[]>("/campaigns"),
  overview:(id:number,page:number)=>request<Overview>("/campaigns/"+id+"?page="+page),
  version:(id:number)=>request<Studio>("/versions/"+id),
  annotate:(id:number,x:number,y:number,body:string)=>request<Annotation>("/versions/"+id+"/annotations","POST",{x,y,body}),
  assign:(id:number,checkerId:number|null)=>request<{assignedCheckerId:number|null}>("/versions/"+id+"/assignment","PATCH",{checkerId}),
  read:(id:number)=>request<{updated:number}>("/notifications/"+id+"/read","PATCH"),
  integrity:(id:number)=>request<Integrity>("/versions/"+id+"/integrity"),
  release:(id:number)=>request<ReleaseRecord>("/versions/"+id+"/release-record"),
  async artwork(id:number,signal:AbortSignal){
    const response=await authenticatedFetch(base+"/assets/versions/"+id+"/file",{credentials:"include",cache:"no-store",signal})
    if(!response.ok) throw new Error("Artwork unavailable ("+response.status+")")
    const blob=await response.blob()
    if(!/^image\/(png|jpeg|webp|gif)$|^application\/pdf$/.test(blob.type)) throw new Error("Unsupported artwork format")
    return URL.createObjectURL(blob)
  }
}
