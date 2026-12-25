import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { OrgSettings } from '@nudge/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { MembersCard } from '../components/MembersCard';
import { api } from '../api';
import { useSession } from '../session';

export function SettingsPage() {
  const [settings, setSettings] = useState<OrgSettings | null>(null);
  const { me, isAdmin } = useSession();
  const [error, setError] = useState('');
  const [savedToast, setSavedToast] = useState(false);

  const load = () => {
    api.getSettings().then(setSettings).catch((err: Error) => setError(err.message));
  };

  useEffect(() => {
    load();
  }, []);

  if (!settings) {
    return (
      <main className="mx-auto max-w-[1280px] px-8 py-12 text-muted-foreground">
        {error || 'Loading settings…'}
      </main>
    );
  }

  const saveSettings = async (patch: Partial<OrgSettings>) => {
    setError('');
    try {
      setSettings(await api.updateSettings(patch));
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const pct =
    settings.budget.monthlyLimitUsd > 0
      ? Math.min(100, (settings.budget.usedThisMonthUsd / settings.budget.monthlyLimitUsd) * 100)
      : 0;

  return (
    <main className="mx-auto max-w-[1280px] px-8 py-7 pb-14 max-md:px-4">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="font-display text-[36px] font-bold tracking-tight">{me.org?.name}</h1>
        {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
        {savedToast && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-success-tint px-3 py-1.5 text-xs font-medium text-success transition-all">
            <Check className="h-3.5 w-3.5" />
            Settings saved
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <MembersCard />

        <fieldset disabled={!isAdmin} className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">Notifications</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div>
                <label className="mb-1.5 block text-xs text-muted-foreground">Slack channel</label>
                <Input
                  value={settings.notifications.slackChannel}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      notifications: {
                        ...settings.notifications,
                        slackChannel: e.target.value,
                      },
                    })
                  }
                  onBlur={() => saveSettings({ notifications: settings.notifications })}
                  className="font-mono"
                />
              </div>

              {[
                { key: 'onPrReady', label: 'When a PR is ready to review' },
                { key: 'onNeedsHuman', label: 'When a request goes to a person' },
                { key: 'onEveryRun', label: 'Every run, for debugging' },
              ].map((item) => (
                <label key={item.key} className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <Checkbox
                    checked={
                      settings.notifications[
                        item.key as keyof typeof settings.notifications
                      ] as boolean
                    }
                    onCheckedChange={(checked) =>
                      saveSettings({
                        notifications: {
                          ...settings.notifications,
                          [item.key]: Boolean(checked),
                        },
                      })
                    }
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">Budget</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div>
                <label className="mb-1.5 block text-xs text-muted-foreground">
                  Monthly limit ($)
                </label>
                <Input
                  type="number"
                  min={10}
                  value={settings.budget.monthlyLimitUsd}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      budget: {
                        ...settings.budget,
                        monthlyLimitUsd: Number(e.target.value) || 0,
                      },
                    })
                  }
                  onBlur={() => saveSettings({ budget: settings.budget })}
                  className="font-mono"
                />
              </div>

              <div>
                <div className="mb-1.5 text-xs text-muted-foreground">Used this month</div>
                <Progress value={pct} />
                <div className="mt-1.5 text-xs text-muted-foreground">
                  ${settings.budget.usedThisMonthUsd.toFixed(2)} of $
                  {settings.budget.monthlyLimitUsd}
                </div>
              </div>
            </CardContent>
          </Card>
        </fieldset>
      </div>
    </main>
  );
}
