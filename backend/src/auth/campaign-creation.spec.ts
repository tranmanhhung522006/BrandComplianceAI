import {describe,it,expect,vi} from 'vitest';
import {canCreateCampaign, SYSTEM_OWNER_EMAIL} from './campaign-creation.js';
describe('single System Owner authority',()=>{
 it('allows the default owner even with no environment configuration',()=>{
   vi.stubEnv('CAMPAIGN_ADMIN_EMAILS','');
   try {expect(canCreateCampaign(SYSTEM_OWNER_EMAIL)).toBe(true);expect(canCreateCampaign('  '+SYSTEM_OWNER_EMAIL.toUpperCase()+' ')).toBe(true)} finally {vi.unstubAllEnvs()}
 });
 it('denies every other account, including entries in the obsolete allowlist',()=>{
   vi.stubEnv('CAMPAIGN_ADMIN_EMAILS','admin@example.com,other@example.com');
   try {for(const email of ['admin@example.com','other@example.com','',SYSTEM_OWNER_EMAIL+'.attacker.invalid'])expect(canCreateCampaign(email)).toBe(false)} finally {vi.unstubAllEnvs()}
 });
});
