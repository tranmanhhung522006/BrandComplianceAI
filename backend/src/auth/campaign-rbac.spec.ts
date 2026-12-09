import {describe,it,expect,vi} from 'vitest';
import {SYSTEM_OWNER_EMAIL} from './campaign-creation.js';
import {CampaignsService} from '../campaigns/campaigns.service.js';
import {AssetsService} from '../assets/assets.service.js';
describe('campaign service boundaries',()=>{
 it('rejects unlisted Maker, Checker, delegated Admin and new account before any write',async()=>{for(const role of ['MAKER','CHECKER','ADMIN',null]){const tx=vi.fn();const prisma={user:{findUnique:vi.fn().mockResolvedValue({id:1,email:'unauthorized@example.invalid',campaignMemberships:role?[{role}]:[]})},$transaction:tx};const service=new CampaignsService(prisma as never);await expect(service.create('Unauthorized campaign',1)).rejects.toThrow('Campaign creation requires explicit system permission');expect(tx).not.toHaveBeenCalled()}});
 it('owner Admin cannot create artwork even in own campaign',async()=>{const create=vi.fn();const prisma={campaign:{findUnique:vi.fn().mockResolvedValue({id:2,ownerId:1,archivedAt:null,members:[{userId:1,role:'ADMIN'}]})},asset:{create}};const service=new AssetsService(prisma as never,{} as never,{} as never,{} as never);await expect(service.create('Artwork',2,1)).rejects.toThrow('Only Maker');expect(create).not.toHaveBeenCalled()});
 it('explicit Maker can create artwork in assigned active campaign',async()=>{const create=vi.fn().mockResolvedValue({id:3});const prisma={campaign:{findUnique:vi.fn().mockResolvedValue({id:2,ownerId:9,archivedAt:null,members:[{userId:1,role:'MAKER'}]})},asset:{create}};const service=new AssetsService(prisma as never,{} as never,{} as never,{} as never);await expect(service.create('Artwork',2,1)).resolves.toEqual({id:3});expect(create).toHaveBeenCalledOnce()});
});

describe('owner-only governance',()=>{
 function setup(targetRole='ADMIN',actorRole='ADMIN',archivedAt:Date|null=null){
   const tx=vi.fn().mockResolvedValue({id:2});
   const prisma={campaign:{findUnique:vi.fn().mockResolvedValue({id:2,ownerId:1,archivedAt,members:[{userId:1,role:'ADMIN'},{userId:2,role:actorRole}]})},campaignMember:{findFirst:vi.fn().mockResolvedValue({id:7,campaignId:2,userId:3,role:targetRole,user:{id:3,email:'member@example.com'}})},$transaction:tx};
   return {service:new CampaignsService(prisma as never),tx};
 }
 it('delegated Admin cannot appoint or promote Admin',async()=>{
   const {service,tx}=setup('MAKER');
   await expect(service.addMember(2,2,'member@example.com','ADMIN')).rejects.toThrow('Only the campaign owner');
   await expect(service.updateMemberRole(2,7,2,'ADMIN')).rejects.toThrow('Only the campaign owner');
   expect(tx).not.toHaveBeenCalled();
 });
 it('delegated Admin cannot demote or remove Admin',async()=>{
   const {service,tx}=setup();
   await expect(service.updateMemberRole(2,7,2,'CHECKER')).rejects.toThrow('Only the campaign owner');
   await expect(service.removeMember(2,7,2)).rejects.toThrow('Only the campaign owner');
   expect(tx).not.toHaveBeenCalled();
 });
 it('delegated Admin cannot archive or restore',async()=>{
   const active=setup(), archived=setup('ADMIN','ADMIN',new Date());
   await expect(active.service.archiveCampaign(2,2)).rejects.toThrow('Only the campaign owner');
   await expect(archived.service.restoreCampaign(2,2)).rejects.toThrow('Only the campaign owner');
   expect(active.tx).not.toHaveBeenCalled();expect(archived.tx).not.toHaveBeenCalled();
 });
 it('Owner may archive and delegated Admin may update Maker to Checker',async()=>{
   const owner=setup(), admin=setup('MAKER');
   await expect(owner.service.archiveCampaign(2,1)).resolves.toMatchObject({message:'Campaign archived successfully'});
   await expect(admin.service.updateMemberRole(2,7,2,'CHECKER')).resolves.toEqual({id:2});
   expect(owner.tx).toHaveBeenCalledOnce();expect(admin.tx).toHaveBeenCalledOnce();
 });
 it('default System Owner without membership receives Owner ADMIN membership',async()=>{
   vi.stubEnv('CAMPAIGN_ADMIN_EMAILS','');
   try {
     const create=vi.fn().mockResolvedValue({id:2,name:'Campaign',ownerId:1});
     const audit=vi.fn();
     const tx=vi.fn(async (callback:(client:unknown)=>Promise<unknown>)=>callback({campaign:{create},auditLog:{create:audit}}));
     const prisma={user:{findUnique:vi.fn().mockResolvedValue({id:1,email:SYSTEM_OWNER_EMAIL})},$transaction:tx};
     await expect(new CampaignsService(prisma as never).create('Campaign',1)).resolves.toMatchObject({ownerId:1});
     expect(create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({ownerId:1,members:{create:{userId:1,role:'ADMIN'}}})}));
     expect(audit).toHaveBeenCalledOnce();
   } finally {vi.unstubAllEnvs();}
 });
});
