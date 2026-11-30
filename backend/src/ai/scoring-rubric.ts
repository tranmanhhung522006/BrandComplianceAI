import {z} from 'zod';
import {normalizeEvidence} from './evidence-validation.js';
export const assessmentSchema=z.object({
 verdict:z.enum(['CLEAR_VIOLATION','MATERIAL_VIOLATION','POTENTIAL_VIOLATION','INSUFFICIENT_EVIDENCE','MINOR_CONCERN','COMPLIANT','STRONGLY_COMPLIANT']),
 coverage:z.enum(['SUFFICIENT','PARTIAL','UNREADABLE']),
 observation:z.string(),reason:z.string(),sourceQuote:z.string(),uncertainty:z.string()
});
export const calibratedSchema=z.object({foreignLogo:assessmentSchema,brandCompliance:assessmentSchema,masAdvertising:assessmentSchema});
export type Assessment=z.infer<typeof assessmentSchema>;
export type SourcePart={label:string;text:string};
export type ScoringSource={title:string;version:string};
export const rubricVersion='4.0';
const points:Record<Assessment['verdict'],number>={CLEAR_VIOLATION:10,MATERIAL_VIOLATION:25,POTENTIAL_VIOLATION:40,INSUFFICIENT_EVIDENCE:50,MINOR_CONCERN:65,COMPLIANT:85,STRONGLY_COMPLIANT:95};
export function findEvidence(quote:string,parts:SourcePart[]|null){
 const normalized=normalizeEvidence(quote);
 if(normalized.length<12||normalized.length>600)return undefined;
 return parts?.find(p=>normalizeEvidence(p.text).includes(normalized));
}
export function calibrate(a:Assessment,source?:ScoringSource,parts:SourcePart[]|null=null){
 if(!source)return {score:50,reason:'The required campaign policy is absent. No policy-based verdict is possible.',ruleReference:'SOURCE_NOT_PROVIDED',sourceQuote:'',uncertainty:'Provide the missing policy and have a Checker review the artwork.'};
 const observation=a.observation.trim();
 const evidence=findEvidence(a.sourceQuote,parts);
 let score=points[a.verdict];
 const flags:string[]=[];
 if(!parts)flags.push('Independent source extraction unavailable; manual evidence verification required.');
 else if(!evidence)flags.push('No matching verbatim quotation in the applicable policy.');
 if(observation.length<10)flags.push('No sufficiently specific artwork observation.');
 if(a.coverage==='UNREADABLE')flags.push('Relevant artwork is unreadable.');
 if(score<=30&&(!evidence||observation.length<10||a.coverage==='UNREADABLE'))score=50;
 if(score>=71&&(!evidence||observation.length<10||a.coverage!=='SUFFICIENT'||a.uncertainty.trim())){score=50;flags.push('Insufficient coverage or unresolved uncertainty for a likely pass.');}
 const outcome=score<=30?'Likely fail':score<=70?'Human review required':'Likely pass';
 return {score,reason:[outcome+'.',observation?'Artwork: '+observation:'',a.reason.trim()?'Assessment: '+a.reason.trim():'',...flags].filter(Boolean).join(' '),ruleReference:source.title+' v'+source.version+(evidence?' · '+evidence.label:''),sourceQuote:evidence?a.sourceQuote.trim():'',uncertainty:[a.uncertainty.trim(),...flags].filter(Boolean).join(' ')};
}
