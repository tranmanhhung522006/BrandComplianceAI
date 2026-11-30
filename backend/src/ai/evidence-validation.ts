// Text-only verification deliberately fails closed for unextractable documents.
export function normalizeEvidence(text: string): string {
  return text.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase();
}
export function quoteExists(quote: string, source: string): boolean {
  const q = normalizeEvidence(quote);
  return q.length >= 12 && normalizeEvidence(source).includes(q);
}
export function validateEvidence(score: number, quote: string, source: string | null) {
  const verified = source !== null && quoteExists(quote, source);
  return { score: score <= 30 && !verified ? 50 : score, quote: verified ? quote : '', verified };
}
