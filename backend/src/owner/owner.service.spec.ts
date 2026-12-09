import { describe, it, expect, vi } from 'vitest';
import { SYSTEM_OWNER_EMAIL } from '../auth/campaign-creation.js';
import { OwnerService } from './owner.service.js';

const owner = { id: 1, email: SYSTEM_OWNER_EMAIL, name: 'Owner' };
describe('System Owner workspace', () => {
  it('blocks non-owners on every endpoint before any database query', async () => {
    const count = vi.fn();
    const service = new OwnerService({ user: { count }, campaign: { count } } as never);
    const other = { id: 2, email: 'admin@example.invalid', name: 'Admin' };
    await expect(service.overview(other)).rejects.toThrow('System Owner access required');
    await expect(service.users(other)).rejects.toThrow('System Owner access required');
    await expect(service.campaigns(other)).rejects.toThrow('System Owner access required');
    expect(count).not.toHaveBeenCalled();
  });
  it('reads only safe directory fields and maps global owner separately from campaign roles', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 1, name: 'Owner', email: SYSTEM_OWNER_EMAIL, createdAt: new Date(), _count: { campaignMemberships: 1, campaignsOwned: 1 } }]);
    const service = new OwnerService({ user: { count: vi.fn().mockResolvedValue(1), findMany }, campaignMember: { groupBy: vi.fn().mockResolvedValue([{ userId: 1, role: 'ADMIN' }]) } } as never);
    const result = await service.users(owner, '2', 'owner');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20, select: { id: true, name: true, email: true, createdAt: true, _count: { select: { campaignMemberships: true, campaignsOwned: true } } } }));
    expect(result.items[0]).toMatchObject({ isSystemOwner: true, roles: ['ADMIN'], membershipCount: 1 });
  });
  it('allows portfolio visibility without granting management of legacy campaigns', async () => {
    const row = { id: 3, name: 'Legacy', ownerId: 2, owner: { id: 2, email: 'legacy@example.invalid', name: null }, members: [], _count: { members: 1, assets: 2, complianceDocuments: 3 } };
    const service = new OwnerService({ campaign: { count: vi.fn().mockResolvedValue(1), findMany: vi.fn().mockResolvedValue([row]) } } as never);
    const result = await service.campaigns(owner);
    expect(result.items[0]).toMatchObject({ canOpen: false, canManage: false, assets: 2 });
  });
});
