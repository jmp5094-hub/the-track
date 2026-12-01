// Presentation only. Stored odds are total-return multipliers and must remain
// untouched for settlement. Fractional racing odds describe profit / stake.
const SHORT_ODDS = [[1,100],[1,50],[1,20],[1,10],[1,5],[1,4],[1,3],[2,5],[1,2],[3,5],[4,5],[1,1],[6,5],[5,4],[7,5],[3,2],[8,5],[7,4],[9,5],[2,1]];
export const ODDS_NOTE = 'Odds are rounded for display. Payouts use the exact pool and include your stake.';

export function fractionalOdds(multiplier) {
  if (multiplier == null || multiplier === '' || !Number.isFinite(Number(multiplier)) || Number(multiplier) < 1) return null;
  const profit = Number(multiplier) - 1;
  if (profit === 0) return {numerator:0,denominator:1};
  let numerator, denominator;
  if (profit < .01) {
    numerator = 1; denominator = Math.round(1 / profit);
  } else if (profit <= 2) {
    [numerator,denominator] = SHORT_ODDS.reduce((best,pair) =>
      Math.abs(pair[0]/pair[1]-profit) <= Math.abs(best[0]/best[1]-profit)+1e-12 ? pair : best);
  } else if (profit <= 5) {
    numerator = Math.round(profit * 2); denominator = 2;
    if (numerator % 2 === 0) { numerator /= 2; denominator = 1; }
  } else {
    numerator = Math.round(profit); denominator = 1;
  }
  return {numerator,denominator};
}

export function formatOdds(multiplier,empty='—') {
  const odds = fractionalOdds(multiplier);
  return odds ? `${odds.numerator}-${odds.denominator}` : empty;
}

export function spokenOdds(multiplier) {
  const odds = fractionalOdds(multiplier);
  if (!odds) return 'unbacked';
  if (odds.numerator === 0) return 'stake returned';
  if (odds.numerator === odds.denominator) return 'even money';
  return `${odds.numerator} to ${odds.denominator}`;
}
