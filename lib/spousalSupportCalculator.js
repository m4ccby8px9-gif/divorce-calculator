// Santa Clara temporary spousal support guideline, as Xspouse applies it:
// 40% of the payor's net income minus 50% of the payee's net income plus the
// child support the payee receives. Child support is NOT also subtracted from
// the payor's net. Checked against two Xspouse 2026 printouts (lands within
// about $20-30/month).
export function calculateTemporarySpousalSupport({
    highEarnerNet,
    lowEarnerNet,
    childSupport = 0,
  }) {
    const raw = 0.40 * highEarnerNet - 0.50 * (lowEarnerNet + childSupport);
    return Math.round(Math.max(0, raw));
  }
