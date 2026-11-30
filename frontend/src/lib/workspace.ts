import type {CampaignRole} from "@/types/dashboard"
export function workspaceForPath(path:string):CampaignRole|null{
 if(path==="/reviews"||path.startsWith("/reviews/"))return "CHECKER"
 if(path.startsWith("/admin/"))return "ADMIN"
 if(path==="/upload"||path==="/assets/new")return "MAKER"
 return null
}
export function chooseWorkspace(roles:CampaignRole[],preferred:unknown,route:CampaignRole|null):CampaignRole|null{
 if(route&&roles.includes(route))return route
 if(roles.some(r=>r===preferred))return preferred as CampaignRole
 // Creating a campaign grants additional rights, but must not force a Maker into Admin.
 return (["MAKER","CHECKER","ADMIN"] as const).find(r=>roles.includes(r))??null
}
