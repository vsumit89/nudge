import type { Currency, RunRecord } from '@nudge/shared';

export const CURRENCY_SYMBOL: Record<Currency, string> = { USD: '$', INR: '₹' };

/** One run can cost less than a cent, and "$0.00" would read as free. */
export function formatMoney(amount: number, currency: Currency): string {
  const symbol = CURRENCY_SYMBOL[currency];
  if (amount > 0 && amount < 0.0001) return `under ${symbol}0.0001`;
  return `${symbol}${amount.toFixed(amount > 0 && amount < 0.1 ? 4 : 2)}`;
}

export const formatTokens = (count: number): string => (count < 1000 ? `${count}` : `${Math.round(count / 1000)}k`);

export function runCost(run: Pick<RunRecord, 'tokensIn' | 'tokensOut' | 'cost' | 'currency' | 'costKnown'>): string {
  const cost = run.costKnown && run.currency ? formatMoney(run.cost, run.currency) : 'cost unknown';
  return `${formatTokens(run.tokensIn + run.tokensOut)} tokens · ${cost}`;
}
