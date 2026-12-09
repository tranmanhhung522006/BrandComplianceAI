import { hasOwnerWorkflowAccess } from '../auth/campaign-creation.js';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { percent, policyChanged, validPoint, statuses } from './enterprise.metrics.js';

const person = { id: true, name: true, email: true } as const;
const versionSelect = { id:true, versionNumber:true, fileName:true, mimeType:true, status:true, createdAt:true, updatedAt:true, uploadedById:true, sha256:true, assignedCheckerId:true, assignedChecker:{select:person} } as const;
@Injectable()
export class EnterpriseService {
  constructor(private readonly db: PrismaService, private readonly storage: StorageService) {}
  private scope(userId: number) { return { OR: [{ownerId:userId},{members:{some:{userId}}}] }; }
  private async campaign(id:number,userId:number) {
    const c=await this.db.campaign.findFirst({where:{id,...this.scope(userId)},select:{id:true,name:true,ownerId:true,archivedAt:true,deadline:true,members:{where:{userId},select:{role:true}}}});
    if(!c) throw new NotFoundException('Campaign unavailable');
    return c;
  }
  private async accessibleVersion(id:number,userId:number) {
    const v=await this.db.assetVersion.findFirst({where:{id,asset:{campaign:this.scope(userId)}},select:{...versionSelect,fileUrl:true,assetId:true,asset:{select:{id:true,name:true,campaignId:true,campaign:{select:{ownerId:true,archivedAt:true,members:{where:{userId},select:{role:true}}}}}}}});
    if(!v) throw new NotFoundException('Version unavailable');
    return v;
  }
  async campaigns(userId:number) {
    return this.db.campaign.findMany({where:this.scope(userId),select:{id:true,name:true,archivedAt:true,deadline:true},orderBy:{id:'desc'},take:200});
  }
  async overview(id:number,userId:number,rawPage?:string) {
    const c=await this.campaign(id,userId);
    const page=rawPage===undefined?1:Number(rawPage);
    if(!Number.isInteger(page)||page<1||page>10000) throw new BadRequestException('Invalid page');
    const where={asset:{campaignId:id}};
    const [counts,assets,total,documents,reviewGroups,jobs,notifications,checkers,assetCount,byCategory]=await Promise.all([
      this.db.assetVersion.groupBy({by:['status'],where,_count:{_all:true}}),
      this.db.asset.findMany({where:{campaignId:id},select:{id:true,name:true,versions:{orderBy:{versionNumber:'desc'},take:1,select:{...versionSelect,scoringJobs:{where:{status:'COMPLETED'},orderBy:{id:'desc'},take:1,select:{policySnapshot:true}}}}},orderBy:{id:'desc'},skip:(page-1)*50,take:50}),
      this.db.assetVersion.count({where}),
      this.db.complianceDocument.findMany({where:{campaignId:id,isActive:true},orderBy:{createdAt:'desc'},select:{id:true,documentType:true,version:true,title:true,sha256:true}}),
      this.db.reviewCheckDecision.groupBy({by:['decision'],where:{review:{assetVersion:where}},_count:{_all:true}}),
      this.db.scoringJob.aggregate({where:{assetVersion:where,status:'COMPLETED'},_sum:{inputTokens:true,outputTokens:true},_count:{_all:true,inputTokens:true}}),
      this.db.notification.findMany({where:{campaignId:id,userId},orderBy:{createdAt:'desc'},take:50,select:{id:true,title:true,message:true,isRead:true,createdAt:true}}),
      this.db.campaignMember.findMany({where:{campaignId:id,role:'CHECKER'},select:{user:{select:person}}}),
      this.db.asset.count({where:{campaignId:id}}),
      this.db.aiCheckResult.groupBy({by:['checkType'],where:{assetVersion:where},_avg:{score:true},_count:{_all:true}})
    ]);
    const active=documents.filter((d,i)=>documents.findIndex(x=>x.documentType===d.documentType)===i).map(d=>({id:d.id,type:d.documentType,version:d.version,title:d.title,sha256:d.sha256}));
    const reviewed=reviewGroups.reduce((n,r)=>n+r._count._all,0);
    const overrides=reviewGroups.filter(r=>r.decision!=='ACCEPT_AI').reduce((n,r)=>n+r._count._all,0);
    const statusCounts=Object.fromEntries(statuses.map(s=>[s,counts.find(x=>x.status===s)?._count._all??0]));
    return { campaign:{id:c.id,name:c.name,archivedAt:c.archivedAt,deadline:c.deadline,canAssign:!c.archivedAt&&(c.ownerId===userId||c.members[0]?.role==='ADMIN')},
      page,assetCount,totalVersions:total,statusCounts,reviewedChecks:reviewed,overrides,overrideRate:percent(overrides,reviewed),
      completedJobs:jobs._count._all,usageRecordedJobs:jobs._count.inputTokens,inputTokens:jobs._sum.inputTokens,outputTokens:jobs._sum.outputTokens,
      activePolicies:active,checkers:checkers.map(x=>x.user),notifications,byCategory:byCategory.map(x=>({type:x.checkType,average:x._avg.score,count:x._count._all})),
      assets:assets.map(a=>({id:a.id,name:a.name,latest:a.versions[0]?{...a.versions[0],scoringJobs:undefined,policyChanged:policyChanged(a.versions[0].scoringJobs[0]?.policySnapshot,active)}:null}))
    };
  }
  async version(id:number,userId:number,actorEmail?:string) {
    const v=await this.accessibleVersion(id,userId);
    const [versions,annotations]=await Promise.all([
      this.db.assetVersion.findMany({where:{assetId:v.assetId},select:versionSelect,orderBy:{versionNumber:'desc'},take:100}),
      this.db.reviewAnnotation.findMany({where:{assetVersionId:id},select:{id:true,x:true,y:true,body:true,createdAt:true,author:{select:person}},orderBy:{id:'desc'},take:200})
    ]);
    const ownerWorkflow=hasOwnerWorkflowAccess(actorEmail,userId,v.asset.campaign.ownerId);
    const canReview=!v.asset.campaign.archivedAt&&v.status==='IN_REVIEW'&&(ownerWorkflow||(v.uploadedById!==userId&&v.asset.campaign.members[0]?.role==='CHECKER'&&(v.assignedCheckerId===null||v.assignedCheckerId===userId)));
    return {id,assetId:v.assetId,name:v.asset.name,versions,annotations,canReview,canAnnotate:canReview&&Boolean(v.mimeType?.startsWith('image/'))};
  }
  async annotate(id:number,userId:number,raw:unknown,actorEmail?:string) {
    const v=await this.accessibleVersion(id,userId);
    const ownerWorkflow=hasOwnerWorkflowAccess(actorEmail,userId,v.asset.campaign.ownerId);
    if(v.asset.campaign.archivedAt||v.status!=='IN_REVIEW'||(!ownerWorkflow&&(v.uploadedById===userId||v.asset.campaign.members[0]?.role!=='CHECKER'||(v.assignedCheckerId!==null&&v.assignedCheckerId!==userId)))||!v.mimeType?.startsWith('image/')) throw new ForbiddenException('Only an eligible Checker can annotate an image in review');
    const b=raw as {x?:unknown;y?:unknown;body?:unknown}|null;
    if(!b||!validPoint(b.x,b.y)||typeof b.body!=='string'||!b.body.trim()||b.body.trim().length>1000) throw new BadRequestException('Invalid annotation');
    const body=b.body.trim();
    return this.db.$transaction(async tx=>{
      const eligible=await tx.assetVersion.findFirst({where:{id,status:'IN_REVIEW',...(ownerWorkflow?{asset:{campaign:{archivedAt:null,ownerId:userId}}}:{uploadedById:{not:userId},OR:[{assignedCheckerId:null},{assignedCheckerId:userId}],asset:{campaign:{archivedAt:null,members:{some:{userId,role:'CHECKER'}}}}})}});
      if(!eligible) throw new ForbiddenException('Review no longer available');
      const count=await tx.reviewAnnotation.count({where:{assetVersionId:id}});
      if(count>=200) throw new BadRequestException('Annotation limit reached');
      const a=await tx.reviewAnnotation.create({data:{assetVersionId:id,authorId:userId,x:b.x as number,y:b.y as number,body},include:{author:{select:person}}});
      await tx.auditLog.create({data:{action:'REVIEW_ANNOTATION_ADDED',entityType:'AssetVersion',entityId:id,userId,details:JSON.stringify({annotationId:a.id})}});
      return a;
    },{isolationLevel:'Serializable'});
  }
  async assign(id:number,userId:number,raw:unknown) {
    const v=await this.accessibleVersion(id,userId);
    const c=v.asset.campaign;
    if(c.archivedAt||!(c.ownerId===userId||c.members[0]?.role==='ADMIN')||v.status!=='IN_REVIEW') throw new ForbiddenException('Only owner or Admin may assign a pending review');
    const b=raw as {checkerId?:unknown}|null;
    const checkerId=b?.checkerId;
    if(checkerId!==null&&(typeof checkerId!=='number'||!Number.isInteger(checkerId)||checkerId<=0||checkerId===v.uploadedById)) throw new BadRequestException('Invalid Checker');
    return this.db.$transaction(async tx=>{
      if(checkerId!==null&&!await tx.campaignMember.findFirst({where:{campaignId:v.asset.campaignId,userId:checkerId,role:'CHECKER'}})) throw new BadRequestException('Checker is not assigned to campaign');
      if(v.assignedCheckerId===checkerId) return {assignedCheckerId:checkerId};
      const claim=await tx.assetVersion.updateMany({where:{id,status:'IN_REVIEW',assignedCheckerId:v.assignedCheckerId,asset:{campaign:{archivedAt:null,OR:[{ownerId:userId},{members:{some:{userId,role:'ADMIN'}}}]}}},data:{assignedCheckerId:checkerId}});
      if(claim.count!==1) throw new ForbiddenException('Assignment no longer available');
      await tx.auditLog.create({data:{action:'CHECKER_ASSIGNED',entityType:'AssetVersion',entityId:id,userId,details:JSON.stringify({checkerId})}});
      if(checkerId!==null) await tx.notification.create({data:{userId:checkerId,campaignId:v.asset.campaignId,assetId:v.assetId,assetVersionId:id,type:'REVIEW_ASSIGNED',title:'Review assigned',message:'Review '+v.asset.name+' v'+v.versionNumber}});
      return {assignedCheckerId:checkerId};
    },{isolationLevel:'Serializable'});
  }
  async markRead(id:number,userId:number) {
    const result=await this.db.notification.updateMany({where:{id,userId,campaign:this.scope(userId),isRead:false},data:{isRead:true,readAt:new Date()}});
    return {updated:result.count};
  }
  async integrity(id:number,userId:number) {
    const v=await this.accessibleVersion(id,userId);
    const hash=createHash('sha256').update(await this.storage.read(v.fileUrl)).digest('hex');
    return {expected:v.sha256,observed:hash,status:!v.sha256?'LEGACY_UNKNOWN':hash===v.sha256?'MATCH':'MISMATCH'};
  }
  async releaseRecord(id:number,userId:number) {
    const v=await this.accessibleVersion(id,userId);
    if(v.status!=='RELEASED') throw new BadRequestException('Release record requires a released version');
    const release=await this.db.release.findUnique({where:{assetVersionId:id},select:{id:true,releasedAt:true,note:true,releasedBy:{select:person}}});
    if(!release) throw new NotFoundException('Release unavailable');
    const review=await this.db.review.findFirst({where:{assetVersionId:id,decision:'APPROVED'},orderBy:{id:'desc'},select:{id:true,createdAt:true,comment:true,checker:{select:person},checkDecisions:{select:{decision:true,comment:true,aiCheckResult:{select:{checkType:true,score:true,reason:true,ruleReference:true,sourceQuote:true,modelName:true,scoringJob:{select:{policySnapshot:true,actualModel:true}}}}}}}});
    return {asset:v.asset.name,version:v.versionNumber,fileName:v.fileName,release,review,recordedSha256:v.sha256,disclaimer:'Internal release evidence only; not regulatory certification. Legacy fingerprints may be unavailable.'};
  }
}
