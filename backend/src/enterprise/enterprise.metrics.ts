export const statuses = ['DRAFT','SCORING','IN_REVIEW','APPROVED','REJECTED','RELEASED'] as const;
export function percent(n: number, d: number): number | null { return d ? Math.round(n / d * 1000) / 10 : null; }
export function policyChanged(snapshot: unknown, current: {id: number; type: string; version: string}[]): boolean | null {
  if (!Array.isArray(snapshot)) return null;
  const key = (x: {id: number; type: string; version: string}) => JSON.stringify([x.type,x.id,x.version]);
  if(snapshot.some(x=>!x||typeof x.id!=='number'||typeof x.type!=='string'||typeof x.version!=='string')) return null;
  return JSON.stringify(snapshot.map(key).sort()) !== JSON.stringify(current.map(key).sort());
}
export function validPoint(x: unknown, y: unknown) {
  return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1;
}
