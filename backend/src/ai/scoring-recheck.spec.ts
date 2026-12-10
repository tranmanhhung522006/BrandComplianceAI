import {describe,it,expect,vi} from 'vitest';
import {LlmGatewayService,scoringModelOptions,scoringImageDetail} from './llm-gateway.service.js';
import {retrievePolicy} from './policy-retrieval.js';
import {shouldRecheck,reconcileAssessment,recheckUnavailable} from './scoring-recheck.js';
import {calibrate,type Assessment} from './scoring-rubric.js';
const doc={title:'Policy',version:'1'};
const parts=[{label:'Page 1',text:'Office hours are Monday to Friday.'},{label:'Page 2',text:'Guaranteed investment returns are prohibited in advertisements.'}];
const base:Assessment={verdict:'CLEAR_VIOLATION',coverage:'SUFFICIENT',observation:'Artwork claims guaranteed investment returns.',location:'Header',reason:'Explicit guarantee.',sourceQuote:'Guaranteed investment returns are prohibited',uncertainty:'',suggestedAction:'Remove the guarantee.'};
describe('final scoring quality',()=>{
 it('retrieves relevant policy excerpts without inventing text',()=>{const hits=retrievePolicy(parts,'masAdvertising','guaranteed investment returns');expect(hits[0].label).toBe('Page 2');expect(parts[1].text).toContain(hits[0].text)});
 it('limits retrieval and does not mix source documents',()=>{expect(retrievePolicy(null,'foreignLogo')).toEqual([]);expect(retrievePolicy(parts,'masAdvertising','',100).length).toBeLessThanOrEqual(4)});
 it('rechecks decisive assessments and actionable uncertainty',()=>{expect(shouldRecheck(base,doc,parts)).toBe(true);expect(shouldRecheck({...base,verdict:'COMPLIANT'},doc,parts)).toBe(true);expect(shouldRecheck({...base,verdict:'MINOR_CONCERN'},doc,parts)).toBe(true);expect(shouldRecheck({...base,sourceQuote:'nonexistent policy statement'},doc,parts)).toBe(true);expect(shouldRecheck({...base,coverage:'UNREADABLE'},doc,parts)).toBe(false);expect(shouldRecheck(base,undefined,null)).toBe(false)});
 it('never converts contradictory verdicts to a definitive score',()=>expect(reconcileAssessment(base,{...base,verdict:'COMPLIANT'},doc,parts).score).toBe(50));
 it('repairs citation-only defects when both assessments agree',()=>expect(reconcileAssessment({...base,sourceQuote:'invalid quote'},base,doc,parts).score).toBe(10));
 it('does not promote a genuine unresolved concern',()=>expect(reconcileAssessment({...base,verdict:'INSUFFICIENT_EVIDENCE',uncertainty:'Approval evidence missing'},base,doc,parts).score).toBe(50));
 it('keeps concrete findings in a real disagreement',()=>{const r=reconcileAssessment(base,{...base,verdict:'COMPLIANT',observation:'The text is a warning, not a promise.'},doc,parts);expect(r.score).toBe(50);expect(r.reason).toContain('The text is a warning, not a promise.');expect(r.reason).toContain(base.observation)});
 it('resolves a verified conditional scope-only review without waiving real uncertainty',()=>{
 const text='Third-party logos require authorization before release.';
 const scopeParts=[{label:'Document text',text}];
 const first:Assessment={...base,verdict:'INSUFFICIENT_EVIDENCE',observation:'No third-party logos are visible in any region.',reason:'Authorization was not provided.',sourceQuote:text,uncertainty:'Authorization not supplied'};
 const second={...first,verdict:'NOT_APPLICABLE' as const,reason:'No third-party logo triggers the requirement.',uncertainty:'',resolutionType:'SCOPE' as const,resolutionReason:'No third-party logo is present, so authorization is not required by this conditional rule.',resolutionQuote:text};
 expect(reconcileAssessment(first,second,doc,scopeParts).score).toBe(85);
 expect(reconcileAssessment({...first,coverage:'PARTIAL'},second,doc,scopeParts).score).toBe(50);
 expect(reconcileAssessment({...first,verdict:'POTENTIAL_VIOLATION'},second,doc,scopeParts).score).toBe(50);
 expect(reconcileAssessment(first,{...second,resolutionQuote:'invented authorization clause'},doc,scopeParts).score).toBe(50);
 expect(reconcileAssessment(first,{...second,uncertainty:'Mark identity unclear'},doc,scopeParts).score).toBe(50);
 });
 it('retains a specific review score on recheck timeout',()=>expect(recheckUnavailable(calibrate({...base,verdict:'POTENTIAL_VIOLATION'},doc,parts)).score).toBe(40));
 it('uses high reasoning and original detail for GPT-6.2, without sending reasoning to GPT-4',()=>{expect(scoringModelOptions('gpt-6.2-sol')).toEqual({reasoning:{effort:'high'}});expect(scoringImageDetail('gpt-6.2-sol')).toBe('original');expect(scoringModelOptions('gpt-4.1')).toEqual({});expect(scoringImageDetail('gpt-4.1')).toBe('high')});
 it('retains verified agreement with specific feedback',()=>{const r=reconcileAssessment(base,base,doc,parts);expect(r.score).toBe(10);expect(r.reason).toContain('Suggested action: Remove the guarantee.');expect(r.reason).toContain('Location: Header')});
 it('downgrades definitive pass or fail consistently when independent recheck is unavailable',()=>{for(const verdict of ['COMPLIANT','CLEAR_VIOLATION'] as const){const result=recheckUnavailable(calibrate({...base,verdict},doc,parts));expect(result.score).toBe(50);expect(result.reason).toMatch(/^Human review required\./);expect(result.reason).not.toMatch(/^Likely (pass|fail)/);expect(result.uncertainty).toContain('AI verification unavailable')}});
 it('sends materially uncertain fail to review',()=>expect(calibrate({...base,uncertainty:'Permission may apply'},doc,parts).score).toBe(50));
});

describe('bounded batch recheck',()=>{
 const types=['FOREIGN_LOGO_POLICY','BRAND_GUIDELINE','MAS_RULES'];
 const documents=types.map((documentType,i)=>({id:i+1,documentType,title:'Policy '+i,version:'1',openaiFileId:'file-'+i,sha256:null}));
 const assessment={foreignLogo:base,brandCompliance:{...base,verdict:'COMPLIANT' as const},masAdvertising:base};
 function setup(){
  const gateway=new LlmGatewayService({getActiveDocuments:vi.fn().mockResolvedValue(documents)} as never,{} as never);
  const response={model:'gpt-6.2-sol',output_parsed:assessment,usage:{input_tokens:100,output_tokens:20}};
  const parse=vi.fn().mockResolvedValue(response);
  Object.assign(gateway,{openai:{responses:{parse}},extractEvidence:vi.fn().mockResolvedValue(parts)});
  return {gateway,parse,response};
 }
 it('checks all eligible categories in only two total requests and sums usage',async()=>{
  vi.stubEnv('OPENAI_API_KEY','test-key-not-used');vi.stubEnv('OPENAI_MODEL','gpt-6.2-sol');vi.stubEnv('AI_SELECTIVE_RECHECK','true');
  try{
   const {gateway,parse}=setup();
   const result=await gateway.scoreAssetCompliance({kind:'image',imageDataUrl:'data:image/png;base64,AA=='},1);
   expect(parse).toHaveBeenCalledTimes(2);
   for(const [request] of parse.mock.calls){
    expect(request.reasoning).toEqual({effort:'high'});
    expect(request.input[0].content.find((x:{type:string})=>x.type==='input_image').detail).toBe('original');
   }
   const second=parse.mock.calls[1][0].input[0].content;
   expect(second.filter((x:{type:string})=>x.type==='input_file').map((x:{file_id:string})=>x.file_id)).toEqual(['file-0','file-1','file-2']);
   expect(result).toMatchObject({inputTokens:200,outputTokens:40,foreignLogo:{score:10},brandCompliance:{score:85},masAdvertising:{score:10}});
  }finally{vi.unstubAllEnvs()}
 });
 it('falls back to human review for every eligible check if the second request fails',async()=>{
  vi.stubEnv('OPENAI_API_KEY','test-key-not-used');vi.stubEnv('AI_SELECTIVE_RECHECK','true');
  try{
   const {gateway,parse,response}=setup();
   parse.mockReset().mockResolvedValueOnce(response).mockRejectedValueOnce(new Error('provider timeout'));
   const result=await gateway.scoreAssetCompliance({kind:'image',imageDataUrl:'data:image/png;base64,AA=='},1);
   expect(parse).toHaveBeenCalledTimes(2);
   expect(result).toMatchObject({inputTokens:null,outputTokens:null,foreignLogo:{score:50},brandCompliance:{score:50},masAdvertising:{score:50}});
  }finally{vi.unstubAllEnvs()}
 });
 it('retains the single request mode when recheck is explicitly disabled',async()=>{
  vi.stubEnv('OPENAI_API_KEY','test-key-not-used');vi.stubEnv('AI_SELECTIVE_RECHECK','false');
  try{
   const {gateway,parse}=setup();
   const result=await gateway.scoreAssetCompliance({kind:'image',imageDataUrl:'data:image/png;base64,AA=='},1);
   expect(parse).toHaveBeenCalledTimes(1);
   expect(result).toMatchObject({inputTokens:100,outputTokens:20});
  }finally{vi.unstubAllEnvs()}
 });
});
