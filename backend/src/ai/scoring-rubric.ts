import {z} from 'zod';
import {normalizeEvidence} from './evidence-validation.js';
export const assessmentSchema=z.object({
 verdict:z.enum(['CLEAR_VIOLATION','MATERIAL_VIOLATION','POTENTIAL_VIOLATION','INSUFFICIENT_EVIDENCE','MINOR_CONCERN','COMPLIANT','STRONGLY_COMPLIANT','NOT_APPLICABLE']),
 coverage:z.enum(['SUFFICIENT','PARTIAL','UNREADABLE']),
 observation:z.string(),reason:z.string(),sourceQuote:z.string(),uncertainty:z.string()
});
const detailedAssessmentSchema=assessmentSchema.extend({location:z.string(),suggestedAction:z.string()});
export const calibratedSchema=z.object({foreignLogo:detailedAssessmentSchema,brandCompliance:detailedAssessmentSchema,masAdvertising:detailedAssessmentSchema});
const verificationAssessmentSchema=detailedAssessmentSchema.extend({
 resolutionType:z.enum(['NONE','SCOPE','CITATION']),
 resolutionReason:z.string(),
 resolutionQuote:z.string()
});
export const verificationSchema=z.object({foreignLogo:verificationAssessmentSchema,brandCompliance:verificationAssessmentSchema,masAdvertising:verificationAssessmentSchema});
export type VerificationAssessment=z.infer<typeof verificationAssessmentSchema>;
export type Assessment=z.infer<typeof assessmentSchema>&{location?:string;suggestedAction?:string};
export type SourcePart={label:string;text:string};
export type ScoringSource={title:string;version:string};
export const rubricVersion='5.2';
const points:Record<Assessment['verdict'],number>={CLEAR_VIOLATION:10,MATERIAL_VIOLATION:25,POTENTIAL_VIOLATION:40,INSUFFICIENT_EVIDENCE:50,MINOR_CONCERN:65,COMPLIANT:85,STRONGLY_COMPLIANT:95,NOT_APPLICABLE:85};
export function findEvidence(quote:string,parts:SourcePart[]|null){
 const normalized=normalizeEvidence(quote);
 if(normalized.length<12||normalized.length>600)return undefined;
 return parts?.find(p=>normalizeEvidence(p.text).includes(normalized));
}
export function calibrate(a:Assessment,source?:ScoringSource,parts:SourcePart[]|null=null){
 if(!source)return {score:50,reason:'The required campaign policy is absent. No policy-based verdict is possible.',ruleReference:'SOURCE_NOT_PROVIDED',sourceQuote:'',uncertainty:'Provide the missing policy and have a Checker review the artwork.'};
 const observation=a.observation.trim();
 const location=a.location?.trim().slice(0,240)??'';
 const suggestion=a.suggestedAction?.trim().slice(0,600)??'';
 const evidence=findEvidence(a.sourceQuote,parts);
 let score=points[a.verdict];
 const flags:string[]=[];
 if(!parts)flags.push('Independent source extraction unavailable; manual evidence verification required.');
 else if(!evidence)flags.push('No matching verbatim quotation in the applicable policy.');
 if(observation.length<10)flags.push('No sufficiently specific artwork observation.');
 if(a.coverage==='UNREADABLE')flags.push('Relevant artwork is unreadable.');
 if(score<=30&&a.uncertainty.trim()){score=50;flags.push('Unresolved material uncertainty prevents a definitive violation finding.');}
 if(score<=30&&(!evidence||observation.length<10||a.coverage==='UNREADABLE'||(a.location!==undefined&&!location)))score=50;
 if(score>=71&&(!evidence||observation.length<10||(a.location!==undefined&&!location)||a.coverage!=='SUFFICIENT'||a.uncertainty.trim())){score=50;flags.push('Insufficient coverage or unresolved uncertainty for a likely pass.');}
 const outcome=score<=30?'Likely fail':score<=70?'Human review required':'Likely pass';
 return {score,reason:[outcome+'.',a.verdict==='NOT_APPLICABLE'&&score>=71?'Scope: Conditional restriction is not triggered by the inspected artwork.':'',observation?'Artwork: '+observation:'',location?'Location: '+location:'',a.reason.trim()?'Assessment: '+a.reason.trim():'',score<=70&&suggestion?'Suggested action: '+suggestion:'',...flags].filter(Boolean).join('\n'),ruleReference:source.title+' v'+source.version+(evidence?' · '+evidence.label:''),sourceQuote:evidence?a.sourceQuote.trim():'',uncertainty:[a.uncertainty.trim(),...flags].filter(Boolean).join(' ')};
}
