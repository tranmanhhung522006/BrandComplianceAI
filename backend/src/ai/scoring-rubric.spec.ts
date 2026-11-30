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
