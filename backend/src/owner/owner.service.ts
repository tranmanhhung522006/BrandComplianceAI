import { ForbiddenException, Injectable } from '@nestjs/common';
import { canCreateCampaign } from '../auth/campaign-creation.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

const PAGE_SIZE = 20;
function pageNumber(value?: string) {
  const page = Number(value ?? '1');
  return Number.isInteger(page) && page > 0 && page <= 100000 ? page : 1;
}
function searchTerm(value?: string) { return typeof value === 'string' ? value.trim().slice(0, 120) : ''; }

@Injectable()
export class OwnerService {
  constructor(private readonly prisma: PrismaService) {}

  private requireOwner(user: AuthenticatedUser) {
    if (!user || !canCreateCampaign(user.email)) throw new ForbiddenException('System Owner access required');
  }

  async overview(user: AuthenticatedUser) {
    this.requireOwner(user);
    const [users, activeCampaigns, archivedCampaigns, assets, versions, reviews, releases, policies, statuses, memberships] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.campaign.count({ where: { archivedAt: null } }),
      this.prisma.campaign.count({ where: { archivedAt: { not: null } } }),
      this.prisma.asset.count(),
      this.prisma.assetVersion.count(),
      this.prisma.review.count(),
      this.prisma.release.count(),
      this.prisma.complianceDocument.count({ where: { isActive: true } }),
      this.prisma.assetVersion.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.campaignMember.groupBy({ by: ['role'], _count: { _all: true } }),
    ]);
    return { users, activeCampaigns, archivedCampaigns, assets, versions, reviews, releases, policies,
      statuses: statuses.map(row => ({ status: row.status, count: row._count._all })),
      memberships: memberships.map(row => ({ role: row.role, count: row._count._all })),
    };
  }

  async users(user: AuthenticatedUser, rawPage?: string, rawSearch?: string) {
    this.requireOwner(user);
    const page = pageNumber(rawPage);
    const q = searchTerm(rawSearch);
    const where = q ? { OR: [{ email: { contains: q, mode: 'insensitive' as const } }, { name: { contains: q, mode: 'insensitive' as const } }] } : {};
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
        select: { id: true, name: true, email: true, createdAt: true, _count: { select: { campaignMemberships: true, campaignsOwned: true } } },
      }),
    ]);
    const roles = rows.length ? await this.prisma.campaignMember.groupBy({ by: ['userId', 'role'], where: { userId: { in: rows.map(row => row.id) } } }) : [];
    return { page, pageSize: PAGE_SIZE, total, items: rows.map(row => ({
      id: row.id, name: row.name, email: row.email, createdAt: row.createdAt,
      isSystemOwner: canCreateCampaign(row.email), membershipCount: row._count.campaignMemberships,
      ownedCount: row._count.campaignsOwned, roles: roles.filter(role => role.userId === row.id).map(role => role.role),
    })) };
  }

  async campaigns(user: AuthenticatedUser, rawPage?: string, rawSearch?: string, status?: string) {
    this.requireOwner(user);
    const page = pageNumber(rawPage);
    const q = searchTerm(rawSearch);
    const where = {
      ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}),
      ...(status === 'active' ? { archivedAt: null } : status === 'archived' ? { archivedAt: { not: null } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.campaign.count({ where }),
      this.prisma.campaign.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
        select: { id: true, name: true, deadline: true, archivedAt: true, createdAt: true, ownerId: true,
          owner: { select: { id: true, name: true, email: true } },
          members: { where: { userId: user.id }, select: { role: true } },
          _count: { select: { members: true, assets: true, complianceDocuments: true } },
        },
      }),
    ]);
    return { page, pageSize: PAGE_SIZE, total, items: rows.map(row => ({
      id: row.id, name: row.name, deadline: row.deadline, archivedAt: row.archivedAt, createdAt: row.createdAt, owner: row.owner,
      members: row._count.members, assets: row._count.assets, policyDocuments: row._count.complianceDocuments,
      canOpen: row.ownerId === user.id || row.members.length > 0,
      canManage: row.ownerId === user.id || row.members.some(member => member.role === 'ADMIN'),
    })) };
  }
}
