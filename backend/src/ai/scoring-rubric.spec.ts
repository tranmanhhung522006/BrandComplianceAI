import {describe,it,expect} from 'vitest';
import {calibrate,type Assessment} from './scoring-rubric.js';
const policy={title:'Claims',version:'1'};
const parts=[{label:'Page 2',text:'Guaranteed returns are prohibited unless explicitly approved.'}];
const base:Assessment={verdict:'CLEAR_VIOLATION',coverage:'SUFFICIENT',observation:'Artwork says guaranteed returns.',reason:'Contradicts policy.',sourceQuote:'Guaranteed returns are prohibited',uncertainty:''};
describe('calibrated scoring',()=>{
 it('gives supported clear violation 10 and a real page',()=>{const r=calibrate(base,policy,parts);expect(r.score).toBe(10);expect(r.ruleReference).toContain('Page 2')});
 it('blocks fabricated or wrong-source quotes',()=>expect(calibrate({...base,sourceQuote:'All financial ads are banned'},policy,parts).score).toBe(50));
 it('blocks missing source and unextractable PDF',()=>{expect(calibrate(base).score).toBe(50);expect(calibrate(base,policy,null).score).toBe(50)});
 it('blocks unreadable asset',()=>expect(calibrate({...base,coverage:'UNREADABLE'},policy,parts).score).toBe(50));
 it('requires coverage for pass',()=>{expect(calibrate({...base,verdict:'COMPLIANT',coverage:'PARTIAL'},policy,parts).score).toBe(50);expect(calibrate({...base,verdict:'COMPLIANT'},policy,parts).score).toBe(85)});
 it('keeps uncertain case advisory',()=>expect(calibrate({...base,verdict:'POTENTIAL_VIOLATION'},policy,parts).score).toBe(40));
});

describe('conditional restrictions',()=>{
 const logo={...base,verdict:'NOT_APPLICABLE' as const,observation:'All visible marks belong to the supplied first-party brand; no third-party marks are present.',location:'Header, main artwork and footer',reason:'The authorization requirement is conditional on the presence of third-party marks.',sourceQuote:'Third-party logos require authorization before release.',suggestedAction:''};
 const logoParts=[{label:'Document text',text:logo.sourceQuote}];
 it('supports a scoped non-trigger finding with verified policy evidence',()=>{const r=calibrate(logo,policy,logoParts);expect(r.score).toBe(85);expect(r.reason).toContain('Conditional restriction is not triggered')});
 it('does not pass missing policy, missing quote, ambiguous marks or partial coverage',()=>{expect(calibrate(logo).score).toBe(50);expect(calibrate(logo,policy,null).score).toBe(50);expect(calibrate({...logo,uncertainty:'One logo is unreadable'},policy,logoParts).score).toBe(50);expect(calibrate({...logo,coverage:'PARTIAL'},policy,logoParts).score).toBe(50)});
});
