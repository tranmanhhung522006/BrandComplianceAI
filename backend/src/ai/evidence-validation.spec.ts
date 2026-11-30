import { describe, it, expect } from 'vitest';
import { quoteExists, validateEvidence } from './evidence-validation.js';
describe('source evidence', () => {
 it('matches whitespace-normalized literal quotations', () => expect(quoteExists('No guaranteed returns', 'Rules: No guaranteed\n returns.')).toBe(true));
 it('downgrades fabricated fail evidence', () => expect(validateEvidence(20,'Fabricated source quote','No guaranteed returns')).toEqual({score:50,quote:'',verified:false}));
 it('does not label unavailable PDF text as verified', () => expect(validateEvidence(10,'No guaranteed returns',null).score).toBe(50));
 it('preserves supported fail', () => expect(validateEvidence(20,'No guaranteed returns','No guaranteed returns.').score).toBe(20));
 it('rejects trivial quotes', () => expect(quoteExists('no','No guaranteed returns')).toBe(false));
});
