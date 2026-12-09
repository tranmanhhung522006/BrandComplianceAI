import { describe, it, expect, vi } from 'vitest';
import { ReviewsService } from '../reviews/reviews.service.js';
import { ScoringService } from '../scoring/scoring.service.js';
import { CampaignsService } from '../campaigns/campaigns.service.js';
import { ReleasesService } from '../releases/releases.service.js';

const check = {id: 10, score: 20};
const campaign = {ownerId: 1, archivedAt: null, members: [{userId: 2, role: 'CHECKER'}]};
function reviewSetup(overrides: Record<string, unknown> = {}) {
  const version = { id: 9, status: 'IN_REVIEW', uploadedById: 3, assignedCheckerId: null,
    asset: { campaign }, aiCheckResults: [check], ...overrides };
  const tx = vi.fn();
  const service = new ReviewsService({assetVersion:{findUnique:vi.fn().mockResolvedValue(version)}, user:{findUnique:vi.fn().mockResolvedValue({id:2,email:'checker@example.invalid',name:null})}, $transaction:tx} as never);
  return {service,tx};
}
describe('review workflow boundaries', () => {
  it('rejects another assigned Checker even within the same campaign', async () => {
    const {service,tx}=reviewSetup({assignedCheckerId:4});
    await expect(service.submitReview(9,2,'APPROVED',undefined,[{aiCheckResultId:10,decision:'OVERRIDE_PASS',comment:'Evidence verified'}])).rejects.toThrow('assigned to another Checker');
    expect(tx).not.toHaveBeenCalled();
  });
  it('requires a recorded decision for every AI finding', async () => {
    const {service,tx}=reviewSetup();
    await expect(service.submitReview(9,2,'APPROVED')).rejects.toThrow('decision is required for every AI check');
    expect(tx).not.toHaveBeenCalled();
  });
  it('rejects approval that accepts a failing AI check', async () => {
    const {service,tx}=reviewSetup();
    await expect(service.submitReview(9,2,'APPROVED',undefined,[{aiCheckResultId:10,decision:'ACCEPT_AI'}])).rejects.toThrow('Resolve failed checks');
    expect(tx).not.toHaveBeenCalled();
  });
  it('requires a reason for an override', async () => {
    const {service,tx}=reviewSetup();
    await expect(service.submitReview(9,2,'APPROVED',undefined,[{aiCheckResultId:10,decision:'OVERRIDE_PASS'}])).rejects.toThrow('Override comment is required');
    expect(tx).not.toHaveBeenCalled();
  });
  it('queues only unassigned or personally assigned reviews', async () => {
    const findMany=vi.fn().mockResolvedValue([]);
    const service=new ReviewsService({campaignMember:{findMany:vi.fn().mockResolvedValue([{campaignId:5}])},assetVersion:{findMany}} as never);
    await service.getReviewQueue(2);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({OR:[{assignedCheckerId:null},{assignedCheckerId:2}]})}));
  });
});
describe('scoring recovery', () => {
  it('prevents Checker from starting a new scoring job', async () => {
    const tx=vi.fn();
    const service=new ScoringService({assetVersion:{findUnique:vi.fn().mockResolvedValue({id:9,status:'DRAFT',asset:{campaign}})},$transaction:tx} as never,{} as never,{} as never);
    await expect(service.startScoring(9,2)).rejects.toThrow('Only Maker, Admin or campaign Owner');
    expect(tx).not.toHaveBeenCalled();
  });
  it('prevents bypassing retry limit by starting a second job', async () => {
    const tx=vi.fn();
    const service=new ScoringService({assetVersion:{findUnique:vi.fn().mockResolvedValue({id:9,status:'DRAFT',asset:{campaign:{...campaign,members:[{role:'MAKER'}]}}})},scoringJob:{findFirst:vi.fn().mockResolvedValue({id:7,status:'FAILED',retryCount:3})},$transaction:tx} as never,{} as never,{} as never);
    await expect(service.startScoring(9,2)).rejects.toThrow('Use retry for an existing scoring job');
    expect(tx).not.toHaveBeenCalled();
  });
});
describe('release boundaries', () => {
  it('rejects release before human approval', async () => {
    const tx=vi.fn();
    const service=new ReleasesService({assetVersion:{findUnique:vi.fn().mockResolvedValue({id:9,status:'IN_REVIEW',asset:{campaign:{...campaign,members:[{role:'ADMIN'}]}}})},$transaction:tx} as never,{} as never);
    await expect(service.releaseVersion(9,2)).rejects.toThrow('Only APPROVED versions');
    expect(tx).not.toHaveBeenCalled();
  });
});
describe('checker removal', () => {
  it('clears pending assignments when removing a Checker and preserves campaign audit event', async () => {
    const updateMany=vi.fn().mockResolvedValue({count:1}), deleteMember=vi.fn(), audit=vi.fn();
    const prisma={campaign:{findUnique:vi.fn().mockResolvedValue({id:5,ownerId:1,archivedAt:null,members:[{userId:1,role:'ADMIN'}]})},campaignMember:{findFirst:vi.fn().mockResolvedValue({id:7,userId:2,role:'CHECKER',user:{email:'checker@example.invalid'}})},$transaction:vi.fn(async (callback:(tx:unknown)=>Promise<unknown>)=>callback({campaignMember:{delete:deleteMember},assetVersion:{updateMany},auditLog:{create:audit}}))};
    const service=new CampaignsService(prisma as never);
    await service.removeMember(5,7,1);
    expect(updateMany).toHaveBeenCalledWith({where:{assignedCheckerId:2,status:'IN_REVIEW',asset:{campaignId:5}},data:{assignedCheckerId:null}});
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({action:'CAMPAIGN_MEMBER_REMOVED',entityType:'Campaign',entityId:5})}));
  });
});

import { SYSTEM_OWNER_EMAIL, hasOwnerWorkflowAccess } from './campaign-creation.js';
import { AssetsService } from '../assets/assets.service.js';
import { EnterpriseService } from '../enterprise/enterprise.service.js';

describe('System Owner full workflow exception', () => {
  const ownedCampaign = {id:5, ownerId:1, archivedAt:null, members:[{userId:1,role:'ADMIN'}]};
  it('requires both the configured authenticated email and campaign ownership', () => {
    expect(hasOwnerWorkflowAccess(SYSTEM_OWNER_EMAIL,1,1)).toBe(true);
    expect(hasOwnerWorkflowAccess(SYSTEM_OWNER_EMAIL,1,2)).toBe(false);
    expect(hasOwnerWorkflowAccess('admin@example.invalid',1,1)).toBe(false);
    expect(hasOwnerWorkflowAccess(undefined,1,1)).toBe(false);
  });
  it('creates and uploads artwork without Maker membership and queues scoring', async () => {
    const createAsset=vi.fn().mockResolvedValue({id:8});
    const createVersion=vi.fn().mockResolvedValue({id:9,assetId:8,versionNumber:1});
    const db={campaign:{findUnique:vi.fn().mockResolvedValue(ownedCampaign)},asset:{create:createAsset,findUnique:vi.fn().mockResolvedValue({id:8,campaign:ownedCampaign})},assetVersion:{findFirst:vi.fn().mockResolvedValue(null),create:createVersion}};
    const scoring={startScoring:vi.fn().mockResolvedValue({version:{id:9,status:'SCORING'},job:{id:10}})};
    const service=new AssetsService(db as never,{log:vi.fn()} as never,scoring as never,{save:vi.fn().mockResolvedValue('assets/test.png')} as never);
    await expect(service.create('Artwork',5,1,undefined,SYSTEM_OWNER_EMAIL)).resolves.toMatchObject({id:8});
    const buffer=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
    await expect(service.createVersion(8,1,{buffer,size:buffer.length,mimetype:'image/png',originalname:'test.png'} as never,SYSTEM_OWNER_EMAIL)).resolves.toMatchObject({version:{id:9,status:'SCORING'}});
    expect(scoring.startScoring).toHaveBeenCalledWith(9);
    expect(createVersion).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({uploadedById:1,status:'DRAFT'})}));
  });
  it('can approve own artwork, including a review previously assigned to someone else, with audit evidence', async () => {
    const version={id:9,status:'IN_REVIEW',uploadedById:1,assignedCheckerId:4,asset:{campaign:ownedCampaign},aiCheckResults:[{id:10,score:95}]};
    const claim=vi.fn().mockResolvedValue({count:1}),audit=vi.fn().mockImplementation(async x=>x);
    const tx={assetVersion:{updateMany:claim,findUnique:vi.fn().mockResolvedValue({id:9,status:'APPROVED'})},review:{create:vi.fn().mockResolvedValue({id:20})},reviewCheckDecision:{create:vi.fn()},auditLog:{create:audit}};
    const db={assetVersion:{findUnique:vi.fn().mockResolvedValue(version)},user:{findUnique:vi.fn().mockResolvedValue({id:1,email:SYSTEM_OWNER_EMAIL,name:'Owner'})},$transaction:vi.fn(async (callback:(client:unknown)=>Promise<unknown>)=>callback(tx))};
    const service=new ReviewsService(db as never);
    await expect(service.submitReview(9,1,'APPROVED',undefined,[{aiCheckResultId:10,decision:'ACCEPT_AI'}],SYSTEM_OWNER_EMAIL)).resolves.toMatchObject({version:{status:'APPROVED'}});
    expect(claim).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({status:'IN_REVIEW',asset:{campaign:{archivedAt:null,ownerId:1}}})}));
    const details=JSON.parse(audit.mock.calls[0][0].data.details);
    expect(details).toMatchObject({ownerWorkflow:true,selfReview:true,previousAssignedCheckerId:4});
    await expect(service.submitReview(9,1,'APPROVED',undefined,[{aiCheckResultId:10,decision:'ACCEPT_AI'}],'admin@example.invalid')).rejects.toThrow('Maker who uploaded');
  });
  it('keeps mandatory overrides and archive protection for System Owner', async () => {
    const {service,tx}=reviewSetup({uploadedById:1,asset:{campaign:ownedCampaign}});
    await expect(service.submitReview(9,1,'APPROVED',undefined,[{aiCheckResultId:10,decision:'ACCEPT_AI'}],SYSTEM_OWNER_EMAIL)).rejects.toThrow('Resolve failed checks');
    expect(tx).not.toHaveBeenCalled();
    const archived=reviewSetup({uploadedById:1,asset:{campaign:{...ownedCampaign,archivedAt:new Date()}}});
    await expect(archived.service.submitReview(9,1,'APPROVED',undefined,[{aiCheckResultId:10,decision:'OVERRIDE_PASS',comment:'Evidence verified'}],SYSTEM_OWNER_EMAIL)).rejects.toThrow('Archived campaign');
  });
  it('includes owned campaigns in review queue even without Checker membership', async () => {
    const findMany=vi.fn().mockResolvedValue([]);
    const service=new ReviewsService({campaignMember:{findMany:vi.fn().mockResolvedValue([])},assetVersion:{findMany}} as never);
    await service.getReviewQueue(1,SYSTEM_OWNER_EMAIL);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({OR:expect.arrayContaining([{asset:{campaign:{ownerId:1,archivedAt:null}}}])})}));
  });
  it('permits Owner image annotations on their own pending artwork', async () => {
    const version={id:9,assetId:8,status:'IN_REVIEW',uploadedById:1,mimeType:'image/png',assignedCheckerId:null,asset:{campaign:ownedCampaign}};
    const db={assetVersion:{findFirst:vi.fn().mockResolvedValue(version),findMany:vi.fn().mockResolvedValue([version])},reviewAnnotation:{findMany:vi.fn().mockResolvedValue([])}};
    const service=new EnterpriseService(db as never,{} as never);
    await expect(service.version(9,1,SYSTEM_OWNER_EMAIL)).resolves.toMatchObject({canReview:true,canAnnotate:true});
    await expect(service.version(9,1,'admin@example.invalid')).resolves.toMatchObject({canReview:false,canAnnotate:false});
  });
});
