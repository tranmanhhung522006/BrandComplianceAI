export function hiddenCampaignKey(userId:number){return 'bca.hidden-campaigns.v1.'+userId}
export function readHiddenCampaigns(raw:string|null):number[]{try{const v:unknown=JSON.parse(raw??'[]');return Array.isArray(v)?[...new Set(v.filter((x):x is number=>Number.isSafeInteger(x)&&x>0))]:[]}catch{return []}}
export function toggleCampaignVisibility(ids:number[],id:number):number[]{if(!Number.isSafeInteger(id)||id<=0)return ids;return ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]}
