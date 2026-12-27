import type { Currency, OrgSettings } from '@nudge/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CURRENCY_SYMBOL, formatMoney } from '@/lib/cost';
import { Meter } from './Meter';

type Budget = OrgSettings['budget'];

const NAMES: Record<Currency, string> = { USD: '$ dollars', INR: '₹ rupees' };

/** What's been spent this month, and where to stop. Costs stay in the currency each model charges in. */
export function BudgetCard({
  budget,
  onChange,
  onSave,
}: {
  budget: Budget;
  onChange: (budget: Budget) => void;
  onSave: (budget: Budget) => void;
}) {
  const { currency, monthlyLimit: limit, usedThisMonth } = budget;
  const used = usedThisMonth[currency] ?? 0;
  const others = (Object.entries(usedThisMonth) as [Currency, number][]).filter(([c, cost]) => c !== currency && cost > 0);
  const label = 'mb-1.5 block font-mono text-xs text-muted-foreground';

  return (
    <Card>
      <CardHeader>
        <CardTitle>Budget</CardTitle>
      </CardHeader>
      <div className="flex flex-col gap-2.5 border-b border-line-soft p-[18px]">
        <span className="flex items-baseline gap-2">
          {/* In the text font, so both symbols look the same whether or not Doto has them. */}
          <span className="text-2xl text-violet-text">{CURRENCY_SYMBOL[currency]}</span>
          <span className="font-display text-[40px] font-black leading-none text-violet-text">{used.toFixed(2)}</span>
          <span className="text-sm">
            of {CURRENCY_SYMBOL[currency]}
            {limit}
          </span>
        </span>
        <Meter value={limit > 0 ? used / limit : 0} label={`${formatMoney(used, currency)} of ${CURRENCY_SYMBOL[currency]}${limit} used`} />
        <span className="font-mono text-xs text-muted-foreground">used this month</span>
        {others.map(([c, cost]) => (
          <span key={c} className="text-[13px] text-marker">
            Also {formatMoney(cost, c)}, which this limit doesn&apos;t count.
          </span>
        ))}
      </div>
      <CardContent className="grid grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="limit" className={label}>
            monthly limit
          </label>
          <Input
            id="limit"
            type="number"
            min={0}
            value={limit}
            onChange={(e) => onChange({ ...budget, monthlyLimit: Number(e.target.value) || 0 })}
            onBlur={() => onSave(budget)}
            className="font-mono"
          />
        </div>
        <div>
          <label htmlFor="currency" className={label}>
            currency
          </label>
          <Select value={currency} onValueChange={(c) => onSave({ ...budget, currency: c as Currency })}>
            <SelectTrigger id="currency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(NAMES) as Currency[]).map((c) => (
                <SelectItem key={c} value={c}>
                  {NAMES[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
