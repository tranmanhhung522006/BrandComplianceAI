import { canCreateCampaign, hasOwnerWorkflowAccess } from '../auth/campaign-creation.js';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  AssetVersionStatus,
  CampaignRole,
  CheckDecision,
  ReviewDecision,
} from '../generated/prisma/enums.js';

import {
  PrismaService,
} from '../prisma/prisma.service.js';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async submitReview(
    assetVersionId: number,
    checkerId: number,
    decision: string,
    comment?: string,
    checkDecisions?: {
      aiCheckResultId: number;
      decision: string;
      comment?: string;
    }[],
    actorEmail?: string,
  ) {
    if (
      !Number.isInteger(
        assetVersionId,
      ) ||
      assetVersionId <= 0
    ) {
      throw new BadRequestException(
        'assetVersionId must be a positive integer',
      );
    }

    if (
      decision !==
        ReviewDecision.APPROVED &&
      decision !==
        ReviewDecision.REJECTED
    ) {
      throw new BadRequestException(
        'Decision must be APPROVED or REJECTED',
      );
    }

    if (
      decision ===
        ReviewDecision.REJECTED &&
      !comment?.trim()
    ) {
      throw new BadRequestException(
        'A rejection comment is required',
      );
    }

    const version =
      await this.prisma.assetVersion.findUnique({
        where: {
          id:
            assetVersionId,
        },

        include: {
          asset: {
            include: {
              campaign: {
                include: {
                  members: {
                    where: {
                      userId:
                        checkerId,
                    },
                  },
                },
              },
            },
          },

          aiCheckResults:
            true,
        },
      });

    if (!version) {
      throw new NotFoundException(
        'Asset version not found',
      );
    }

    if (
      version.asset.campaign.archivedAt
    ) {
      throw new BadRequestException(
        'Archived campaign is read-only. Restore it before reviewing asset versions.',
      );
    }

    if (
      version.status !==
      AssetVersionStatus.IN_REVIEW
    ) {
      throw new BadRequestException(
        `Only IN_REVIEW versions can be reviewed. Current status: ${version.status}`,
      );
    }

    const ownerWorkflow = hasOwnerWorkflowAccess(actorEmail, checkerId, version.asset.campaign.ownerId);
    const selfReview = version.uploadedById === checkerId;
    if (selfReview && !ownerWorkflow) {
      throw new ForbiddenException(
        'Maker who uploaded this version cannot be the checker',
      );
    }

    const membership =
      version.asset.campaign.members[0];

    if (
      !ownerWorkflow && membership?.role !== CampaignRole.CHECKER
    ) {
      throw new ForbiddenException(
        'Only a Checker assigned to this campaign can review this version',
      );
    }

    if (!ownerWorkflow && version.assignedCheckerId != null && version.assignedCheckerId !== checkerId) {
      throw new ForbiddenException('This review is assigned to another Checker');
    }

    // The review record must cover every AI finding. No silent overrides.
    if (!Array.isArray(checkDecisions) || checkDecisions.length !== version.aiCheckResults.length || !version.aiCheckResults.length) {
      throw new BadRequestException('A decision is required for every AI check');
    }

    const checker =
      await this.prisma.user.findUnique({
        where: {
          id:
            checkerId,
        },

        select: {
          id:
            true,

          email:
            true,

          name:
            true,
        },
      });

    if (!checker) {
      throw new NotFoundException(
        'Checker user not found',
      );
    }

    if (checkDecisions) {
      const seenCheckIds =
        new Set<number>();

      for (
        const item
        of checkDecisions
      ) {
        if (
          seenCheckIds.has(
            item.aiCheckResultId,
          )
        ) {
          throw new BadRequestException(
            `AI check ${item.aiCheckResultId} was submitted more than once`,
          );
        }

        seenCheckIds.add(
          item.aiCheckResultId,
        );

        const aiCheck =
          version.aiCheckResults.find(
            (check) =>
              check.id ===
              item.aiCheckResultId,
          );

        if (!aiCheck) {
          throw new BadRequestException(
            `AI check ${item.aiCheckResultId} does not belong to this version`,
          );
        }

        if (
          item.decision !==
            CheckDecision.ACCEPT_AI &&
          item.decision !==
            CheckDecision.OVERRIDE_PASS &&
          item.decision !==
            CheckDecision.OVERRIDE_FAIL
        ) {
          throw new BadRequestException(
            'Invalid check decision',
          );
        }

        if (
          item.decision !==
            CheckDecision.ACCEPT_AI &&
          !item.comment?.trim()
        ) {
          throw new BadRequestException(
            `Override comment is required for AI check ${item.aiCheckResultId}`,
          );
        }
      }
    }

    if (decision === ReviewDecision.APPROVED && checkDecisions.some(item => {
      const result = version.aiCheckResults.find(check => check.id === item.aiCheckResultId);
      return item.decision === CheckDecision.OVERRIDE_FAIL ||
        (item.decision === CheckDecision.ACCEPT_AI && result !== undefined && result.score <= 30);
    })) {
      throw new BadRequestException('Resolve failed checks with a documented override before approving');
    }

    const nextStatus =
      decision ===
      ReviewDecision.APPROVED
        ? AssetVersionStatus.APPROVED
        : AssetVersionStatus.REJECTED;

    return this.prisma.$transaction(
      async (tx) => {
        const claimedVersion =
          await tx.assetVersion.updateMany({
            where: {
              id:
                assetVersionId,

              status:
                AssetVersionStatus.IN_REVIEW,
              ...(ownerWorkflow ? {
                asset: { campaign: { archivedAt: null, ownerId: checkerId } },
              } : {
                uploadedById: { not: checkerId },
                OR: [{ assignedCheckerId: null }, { assignedCheckerId: checkerId }],
                asset: { campaign: { archivedAt: null, members: { some: { userId: checkerId, role: CampaignRole.CHECKER } } } },
              }),
            },

            data: {
              status:
                nextStatus,
            },
          });

        if (
          claimedVersion.count !==
          1
        ) {
          throw new BadRequestException(
            'Review is no longer available. Refresh the queue.',
          );
        }

        const review =
          await tx.review.create({
            data: {
              assetVersionId,

              checkerId,

              decision:
                decision as
                  ReviewDecision,

              comment:
                comment?.trim() ||
                null,
            },
          });

        if (checkDecisions) {
          for (
            const item
            of checkDecisions
          ) {
            await tx.reviewCheckDecision.create({
              data: {
                reviewId:
                  review.id,

                aiCheckResultId:
                  item.aiCheckResultId,

                decision:
                  item.decision as
                    CheckDecision,

                comment:
                  item.comment?.trim() ||
                  null,
              },
            });
          }
        }

        const updatedVersion =
          await tx.assetVersion.findUnique({
            where: {
              id:
                assetVersionId,
            },
          });

        const action =
          decision ===
          ReviewDecision.APPROVED
            ? 'CHECKER_APPROVED'
            : 'CHECKER_REJECTED';

        const auditLog =
          await tx.auditLog.create({
            data: {
              action,

              entityType:
                'AssetVersion',

              entityId:
                assetVersionId,

              userId:
                checkerId,

              details:
                JSON.stringify({
                  reviewId:
                    review.id,

                  checkerId:
                    checker.id,

                  checkerName:
                    checker.name,

                  checkerEmail:
                    checker.email,
                  ownerWorkflow,
                  selfReview,
                  previousAssignedCheckerId: version.assignedCheckerId,

                  decision,

                  comment:
                    comment?.trim() ||
                    null,

                  fromStatus:
                    AssetVersionStatus.IN_REVIEW,

                  toStatus:
                    nextStatus,

                  checkDecisions:
                    checkDecisions ??
                    [],
                }),
            },
          });

        return {
          message:
            'Review submitted successfully',

          review: {
            ...review,

            checker,
          },

          version:
            updatedVersion,

          auditLog,
        };
      },
    );
  }

  async getMyReviewHistory(checkerId: number, actorEmail?: string) {
    return this.prisma.review.findMany({where:{checkerId,assetVersion:{asset:{campaign:{OR:[{members:{some:{userId:checkerId,role:CampaignRole.CHECKER}}},...(actorEmail && canCreateCampaign(actorEmail)?[{ownerId:checkerId}]:[])]}}}},select:{id:true,decision:true,comment:true,createdAt:true,assetVersion:{select:{id:true,versionNumber:true,asset:{select:{id:true,name:true,campaign:{select:{id:true,name:true}}}}}}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:100});
  }

  async getReviewQueue(
    checkerId: number,
    actorEmail?: string,
  ) {
    const ownerWorkflow = !!actorEmail && canCreateCampaign(actorEmail);
    const memberships =
      await this.prisma.campaignMember.findMany({
        where: {
          userId:
            checkerId,

          role:
            CampaignRole.CHECKER,

          campaign: {
            archivedAt:
              null,
          },
        },

        select: {
          campaignId:
            true,
        },
      });

    const campaignIds =
      memberships.map(
        (membership) =>
          membership.campaignId,
      );

    if (!ownerWorkflow && campaignIds.length === 0) {
      return [];
    }

    const queue =
      await this.prisma.assetVersion.findMany({
        where: {
          status:
            AssetVersionStatus.IN_REVIEW,

          ...(ownerWorkflow ? { OR: [
            { asset: { campaign: { ownerId: checkerId, archivedAt: null } } },
            { uploadedById: { not: checkerId }, OR: [{ assignedCheckerId: null }, { assignedCheckerId: checkerId }],
              asset: { campaignId: { in: campaignIds }, campaign: { archivedAt: null, members: { some: { userId: checkerId, role: CampaignRole.CHECKER } } } } },
          ] } : {
            uploadedById: { not: checkerId },
            OR: [{ assignedCheckerId: null }, { assignedCheckerId: checkerId }],
            asset: { campaignId: { in: campaignIds }, campaign: { archivedAt: null, members: { some: { userId: checkerId, role: CampaignRole.CHECKER } } } },
          }),
        },

        include: {
          asset: {
            include: {
              campaign:
                true,
            },
          },

          uploadedBy: {
            select: {
              id:
                true,

              email:
                true,

              name:
                true,
            },
          },

          aiCheckResults: {
            orderBy: {
              createdAt:
                'asc',
            },
          },
        },

        orderBy: {
          createdAt:
            'asc',
        },
      });

    return queue.sort(
      (a, b) => {
        const aDeadline =
          a.asset.campaign.deadline
            ?.getTime() ??
          Number.POSITIVE_INFINITY;

        const bDeadline =
          b.asset.campaign.deadline
            ?.getTime() ??
          Number.POSITIVE_INFINITY;

        if (
          aDeadline !==
          bDeadline
        ) {
          return (
            aDeadline -
            bDeadline
          );
        }

        return (
          a.createdAt.getTime() -
          b.createdAt.getTime()
        );
      },
    );
  }

  async getVersionReviews(
    assetVersionId: number,
    userId: number,
  ) {
    if (
      !Number.isInteger(
        assetVersionId,
      ) ||
      assetVersionId <= 0
    ) {
      throw new BadRequestException(
        'assetVersionId must be a positive integer',
      );
    }

    const version =
      await this.prisma.assetVersion.findUnique({
        where: {
          id:
            assetVersionId,
        },

        select: {
          id:
            true,

          asset: {
            select: {
              campaign: {
                select: {
                  ownerId:
                    true,

                  members: {
                    where: {
                      userId,
                    },

                    select: {
                      id:
                        true,
                    },
                  },
                },
              },
            },
          },
        },
      });

    if (!version) {
      throw new NotFoundException(
        'Asset version not found',
      );
    }

    const campaign =
      version.asset.campaign;

    const isOwner =
      campaign.ownerId ===
      userId;

    const isMember =
      campaign.members.length >
      0;

    if (
      !isOwner &&
      !isMember
    ) {
      throw new ForbiddenException(
        'You do not have access to this version',
      );
    }

    return this.prisma.review.findMany({
      where: {
        assetVersionId,
      },

      include: {
        checker: {
          select: {
            id:
              true,

            email:
              true,

            name:
              true,
          },
        },

        checkDecisions: {
          include: {
            aiCheckResult:
              true,
          },

          orderBy: {
            createdAt:
              'asc',
          },
        },
      },

      orderBy: {
        createdAt:
          'asc',
      },
    });
  }
}