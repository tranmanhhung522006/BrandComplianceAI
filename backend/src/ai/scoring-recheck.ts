import {calibrate,type Assessment,type ScoringSource,type SourcePart} from './scoring-rubric.js';
const band=(score:number)=>score<=30?'FAIL':score<=70?'REVIEW':'PASS';
const modelBand=(a:Assessment)=>['CLEAR_VIOLATION','MATERIAL_VIOLATION'].includes(a.verdict)?'FAIL':['COMPLIANT','STRONGLY_COMPLIANT','NOT_APPLICABLE'].includes(a.verdict)?'PASS':'REVIEW';

export function shouldRecheck(a:Assessment,source:ScoringSource|undefined,parts:SourcePart[]|null):boolean{
 return !!source&&!!parts?.length&&a.coverage!=='UNREADABLE';
}

export function recheckUnavailable(result:ReturnType<typeof calibrate>){
 const note='AI verification unavailable; human review required.';
 const score=band(result.score)==='REVIEW'?result.score:50;
 return {...result,score,reason:'Human review required.\n'+result.reason.replace(/^(Likely pass|Likely fail|Human review required)\.\s*/,''),uncertainty:[result.uncertainty,note].filter(Boolean).join(' ')};
}

export function reconcileAssessment(first:Assessment,second:Assessment,source:ScoringSource|undefined,parts:SourcePart[]|null){
 const original=calibrate(first,source,parts),reviewed=calibrate(second,source,parts);
 const firstBand=band(original.score),secondBand=band(reviewed.score);
 // Recover a citation/format-only defect when both analyses agree on the verdict band.
 // Never treat absent material evidence, unresolved uncertainty or a contrary finding
 // as a mere formatting defect.
 if(firstBand==='REVIEW'&&secondBand!=='REVIEW'&&modelBand(first)===modelBand(second)&&
    first.coverage==='SUFFICIENT'&&!first.uncertainty.trim()&&first.observation.trim().length>=10&&
    !!first.location?.trim()&&!original.sourceQuote&&!!reviewed.sourceQuote){
  return {...reviewed,reason:reviewed.reason+'\nVerification: The second assessment resolved a missing or invalid policy citation.'};
 }
 if(firstBand==='REVIEW'&&secondBand==='REVIEW'){
  // Preserve the specific unresolved issue instead of replacing it with a generic disagreement.
  const result=reviewed.sourceQuote||!original.sourceQuote?reviewed:original;
  return {...result,reason:result.reason+'\nVerification: Human review remains necessary.'};
 }
 if(firstBand!==secondBand||modelBand(first)!==modelBand(second)){
  return {...original,score:50,reason:[
   'Human review required.',
   'Initial finding: '+first.observation.trim()+' — '+first.reason.trim(),
   'Verification finding: '+second.observation.trim()+' — '+second.reason.trim(),
   'Assessment: The evidence does not establish a consistent definitive result.',
   'Suggested action: '+(second.suggestedAction?.trim()||first.suggestedAction?.trim()||'Check the differing findings against the cited policy.')
  ].join('\n'),uncertainty:[first.uncertainty.trim(),second.uncertainty.trim(),'The assessments differ; a human decision is required.'].filter(Boolean).join(' ')};
 }
 const result=firstBand==='PASS'?(original.score<=reviewed.score?original:reviewed):(original.score>=reviewed.score?original:reviewed);
 return {...result,reason:result.reason+'\nVerification: Both assessments agree on the score band.'};
}
