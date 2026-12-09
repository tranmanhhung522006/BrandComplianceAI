import {calibrate,findEvidence,type Assessment,type ScoringSource,type SourcePart} from './scoring-rubric.js';
const band=(score:number)=>score<=30?'FAIL':score<=70?'REVIEW':'PASS';
const modelBand=(a:Assessment)=>['CLEAR_VIOLATION','MATERIAL_VIOLATION'].includes(a.verdict)?'FAIL':['COMPLIANT','STRONGLY_COMPLIANT'].includes(a.verdict)?'PASS':'REVIEW';
// Recheck both likely passes and likely failures: a verified quote is not proof
// that the model interpreted the visual evidence or the policy exception correctly.
export function shouldRecheck(a:Assessment,source:ScoringSource|undefined,parts:SourcePart[]|null):boolean{
 if(!source||!parts?.length||a.coverage==='UNREADABLE'||a.verdict==='INSUFFICIENT_EVIDENCE')return false;
 return modelBand(a)!=='REVIEW'||a.verdict==='POTENTIAL_VIOLATION';
}

export function recheckUnavailable(result:ReturnType<typeof calibrate>){
 const note='Independent AI recheck unavailable; human review required.';
 return {...result,score:50,reason:'Human review required.\n'+result.reason.replace(/^(Likely pass|Likely fail|Human review required)\.\s*/,''),uncertainty:[result.uncertainty,note].filter(Boolean).join(' ')};
}

export function reconcileAssessment(first:Assessment,second:Assessment,source:ScoringSource|undefined,parts:SourcePart[]|null){
 const original=calibrate(first,source,parts),reviewed=calibrate(second,source,parts);
 // No automatic promotion to PASS/FAIL from ambiguous or conflicting assessments.
 if(modelBand(first)!==modelBand(second)||band(original.score)!==band(reviewed.score)){
  return {...original,score:50,reason:'Human review required.\nArtwork: '+first.observation.trim()+'\nAssessment: Independent AI assessments disagree or evidence quality changed. Verify the artwork and applicable policy.\nSuggested action: Resolve the discrepancy with a Checker before release.',uncertainty:[original.uncertainty,'AI recheck disagreed; manual decision required.'].filter(Boolean).join(' ')};
 }
 if(band(original.score)==='REVIEW')return {...original,uncertainty:[original.uncertainty,'Selective AI recheck did not establish a definitive outcome.'].filter(Boolean).join(' ')};
 const result=band(original.score)==='PASS'?(original.score<=reviewed.score?original:reviewed):(original.score>=reviewed.score?original:reviewed);
 return {...result,reason:result.reason+'\nVerification: AI recheck agreed on the score band.'};
}
