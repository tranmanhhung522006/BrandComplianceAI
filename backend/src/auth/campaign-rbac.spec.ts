import {describe,it,expect,vi} from 'vitest';
import {CampaignsService} from '../campaigns/campaigns.service.js';
import {AssetsService} from '../assets/assets.service.js';
describe('campaign service boundaries',()=>{
 it('rejects Maker and Checker creation before any write',async()=>{for(const role of ['MAKER','CHECKER']){const tx=vi.fn();const prisma={user:{findUnique:vi.fn().mockResolvedValue({id:1,email:'unauthorized@example.invalid',campaignMemberships:[{role}]})},$transaction:tx};const service=new CampaignsService(prisma as never);await expect(service.create('Unauthorized campaign',1)).rejects.toThrow('Only authorized Admins');expect(tx).not.toHaveBeenCalled()}});
 it('owner Admin cannot create artwork even in own campaign',async()=>{const create=vi.fn();const prisma={campaign:{findUnique:vi.fn().mockResolvedValue({id:2,ownerId:1,archivedAt:null,members:[{userId:1,role:'ADMIN'}]})},asset:{create}};const service=new AssetsService(prisma as never,{} as never,{} as never,{} as never);await expect(service.create('Artwork',2,1)).rejects.toThrow('Only Maker');expect(create).not.toHaveBeenCalled()});
 it('explicit Maker can create artwork in assigned active campaign',async()=>{const create=vi.fn().mockResolvedValue({id:3});const prisma={campaign:{findUnique:vi.fn().mockResolvedValue({id:2,ownerId:9,archivedAt:null,members:[{userId:1,role:'MAKER'}]})},asset:{create}};const service=new AssetsService(prisma as never,{} as never,{} as never,{} as never);await expect(service.create('Artwork',2,1)).resolves.toEqual({id:3});expect(create).toHaveBeenCalledOnce()});
});
