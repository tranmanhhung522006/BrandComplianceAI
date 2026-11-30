import {CampaignRole} from '../generated/prisma/enums.js';
export function canCreateCampaign(email:string,roles:readonly string[],allowlist=process.env.CAMPAIGN_ADMIN_EMAILS??''):boolean{
 const allowed=allowlist.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
 return roles.includes(CampaignRole.ADMIN)||allowed.includes(email.trim().toLowerCase());
}
