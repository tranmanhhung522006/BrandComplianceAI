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
