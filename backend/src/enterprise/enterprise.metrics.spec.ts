import { describe, it, expect } from 'vitest';
import { percent, policyChanged, validPoint } from './enterprise.metrics.js';
describe('enterprise metrics',()=>{
  it('uses null for unavailable denominator',()=>{expect(percent(0,0)).toBeNull();expect(percent(1,3)).toBe(33.3)});
  it('distinguishes historical unknowns from actual policy changes',()=>{expect(policyChanged(null,[])).toBeNull();expect(policyChanged([],[])).toBe(false);expect(policyChanged([{id:1,type:'BRAND',version:'1'}],[{id:2,type:'BRAND',version:'2'}])).toBe(true)});
  it('compares policies independent of ordering',()=>{const p=[{id:1,type:'A',version:'1'},{id:2,type:'B',version:'1'}];expect(policyChanged(p,[...p].reverse())).toBe(false)});
  it('rejects invalid annotation coordinates',()=>{expect(validPoint(0,1)).toBe(true);expect(validPoint(-1,0)).toBe(false);expect(validPoint(NaN,0)).toBe(false);expect(validPoint('0',0)).toBe(false)});
});
