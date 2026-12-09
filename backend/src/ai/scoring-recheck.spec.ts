import {describe,it,expect} from 'vitest';
import {retrievePolicy} from './policy-retrieval.js';
import {shouldRecheck,reconcileAssessment,recheckUnavailable} from './scoring-recheck.js';
import {calibrate,type Assessment} from './scoring-rubric.js';
const doc={title:'Policy',version:'1'};
const parts=[{label:'Page 1',text:'Office hours are Monday to Friday.'},{label:'Page 2',text:'Guaranteed investment returns are prohibited in advertisements.'}];
const base:Assessment={verdict:'CLEAR_VIOLATION',coverage:'SUFFICIENT',observation:'Artwork claims guaranteed investment returns.',location:'Header',reason:'Explicit guarantee.',sourceQuote:'Guaranteed investment returns are prohibited',uncertainty:'',suggestedAction:'Remove the guarantee.'};
describe('final scoring quality',()=>{
 it('retrieves relevant policy excerpts without inventing text',()=>{const hits=retrievePolicy(parts,'masAdvertising','guaranteed investment returns');expect(hits[0].label).toBe('Page 2');expect(parts[1].text).toContain(hits[0].text)});
 it('limits retrieval and does not mix source documents',()=>{expect(retrievePolicy(null,'foreignLogo')).toEqual([]);expect(retrievePolicy(parts,'masAdvertising','',100).length).toBeLessThanOrEqual(4)});
 it('rechecks decisive assessments and actionable uncertainty',()=>{expect(shouldRecheck(base,doc,parts)).toBe(true);expect(shouldRecheck({...base,verdict:'COMPLIANT'},doc,parts)).toBe(true);expect(shouldRecheck({...base,verdict:'MINOR_CONCERN'},doc,parts)).toBe(false);expect(shouldRecheck({...base,sourceQuote:'nonexistent policy statement'},doc,parts)).toBe(true);expect(shouldRecheck({...base,coverage:'UNREADABLE'},doc,parts)).toBe(false);expect(shouldRecheck(base,undefined,null)).toBe(false)});
 it('never converts contradictory verdicts to a definitive score',()=>expect(reconcileAssessment(base,{...base,verdict:'COMPLIANT'},doc,parts).score).toBe(50));
 it('does not promote initially unverified fail on recheck',()=>expect(reconcileAssessment({...base,sourceQuote:'invalid quote'},base,doc,parts).score).toBe(50));
 it('retains verified agreement with specific feedback',()=>{const r=reconcileAssessment(base,base,doc,parts);expect(r.score).toBe(10);expect(r.reason).toContain('Suggested action: Remove the guarantee.');expect(r.reason).toContain('Location: Header')});
 it('downgrades definitive pass or fail consistently when independent recheck is unavailable',()=>{for(const verdict of ['COMPLIANT','CLEAR_VIOLATION'] as const){const result=recheckUnavailable(calibrate({...base,verdict},doc,parts));expect(result.score).toBe(50);expect(result.reason).toMatch(/^Human review required\./);expect(result.reason).not.toMatch(/^Likely (pass|fail)/);expect(result.uncertainty).toContain('Independent AI recheck unavailable')}});
 it('sends materially uncertain fail to review',()=>expect(calibrate({...base,uncertainty:'Permission may apply'},doc,parts).score).toBe(50));
});
