/* Shared by the overview and by every sector: who is called first, and duty days in a row. */
export const CALL_ORDER = [['EOS', 'EOS'], ['AVLB', 'Available'], ['ASBY', 'Airport standby'], ['SBY', 'Standby'], ['RLH', 'Rest day (RLH)'], ['LATER', 'On a later flight'], ['DONE', 'Already flew that day'], ['NONE', 'No activity known that day']];

/* The day of the flight joins the duty days before it and after it.
   before: number of duty days just before; after: 'duty' | 'rest' | 'free' (EOS, available) | null (not known), day by day.
   6 days then 1 RLH, or 7 days then 2 RLH, is respected: nothing to report. */
export function dutyRun(before, after, S) {
  const max = S.maxConsecDutyDays, ext = max + 1, need2 = S.restAfterExtended || 2;
  let k = 0; while (after[k] === 'duty') k++;
  const n = before + 1 + k; if (n < max) return null;
  if (n > ext) return { lvl: 'no', n, t: `would make ${n} duty days in a row (max ${ext}, then ${need2} RLH)` };
  const need = n === ext ? need2 : 1, next = Array.from({ length: need }, (_, i) => after[k + i] ?? null);
  if (next.every(x => x === 'rest')) return { lvl: 'ok', n, t: `duty day ${n} in a row, then ${need} RLH: rule respected` };
  if (next.includes('duty')) return { lvl: 'no', n, t: `would make ${n} duty days in a row without ${need} RLH after` };
  return { lvl: 'warn', n, t: `${n} duty days in a row: ${need} RLH needed after` };
}
/* lowest flight hours first; hours not known go last */
export const byHours = (a, b) => (a ?? 1e9) - (b ?? 1e9);
