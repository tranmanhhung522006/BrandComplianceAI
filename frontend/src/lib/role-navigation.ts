import type { CampaignRole } from "../types/dashboard"

export type NavigationKey = "overview" | "campaigns" | "users" | "assets" | "upload" | "reviews" | "releases" | "compliance" | "audit"
export type NavigationItem = {key:NavigationKey;name:string;path:string;end?:boolean}
export function roleNavigation(owner:boolean,roles:readonly CampaignRole[]):NavigationItem[] {
  if(owner) return [
    {key:"overview",name:"Overview",path:"/owner",end:true},
    {key:"campaigns",name:"Campaigns",path:"/campaigns"},
    {key:"users",name:"User Directory",path:"/owner/users"},
    {key:"assets",name:"Assets",path:"/assets"},
    {key:"upload",name:"Upload Artwork",path:"/upload"},
    {key:"reviews",name:"Reviews",path:"/reviews"},
    {key:"releases",name:"Release Queue",path:"/admin/releases"},
    {key:"compliance",name:"Compliance",path:"/admin/compliance"},
    {key:"audit",name:"Audit & Governance",path:"/admin/audit"},
  ]
  const items:NavigationItem[]=[
    {key:"overview",name:"Overview",path:"/",end:true},
    {key:"campaigns",name:"Campaigns",path:"/campaigns"},
  ]
  const maker=roles.includes("MAKER"),checker=roles.includes("CHECKER"),admin=roles.includes("ADMIN")
  if(maker) {
    if(!admin) items.push({key:"assets",name:"My Assets",path:"/assets"})
    items.push({key:"upload",name:"Upload Artwork",path:"/upload"})
  }
  if(checker) items.push({key:"reviews",name:"Reviews",path:"/reviews"})
  if(admin) items.push(
    {key:"assets",name:"Assets",path:"/assets"},
    {key:"releases",name:"Release Queue",path:"/admin/releases"},
    {key:"compliance",name:"Compliance",path:"/admin/compliance"},
    {key:"audit",name:"Audit & Governance",path:"/admin/audit"},
  )
  return items
}
