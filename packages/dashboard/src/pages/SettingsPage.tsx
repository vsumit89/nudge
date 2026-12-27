import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { OrgSettings } from '@nudge/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { BudgetCard } from '../components/BudgetCard';
import { MembersCard } from '../components/MembersCard';
import { Loading } from '../components/Loading';
import { Page } from '../components/Page';
import { PageTitle } from '../components/PageTitle';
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
      <Page>
        <PageTitle title={me.org?.name ?? 'Settings'} />
        {error ? <p role="alert" className="text-destructive">{error}</p> : <Loading label="loading settings" />}
      </Page>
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

  return (
    <Page className="gap-7">
      <PageTitle
        title={me.org?.name ?? 'Settings'}
        actions={
          <span role="status" className="font-mono text-[13px]">
            {error ? (
              <span className="text-destructive">{error}</span>
            ) : (
              savedToast && (
                <span className="inline-flex animate-card-in items-center gap-1.5 text-success">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  settings saved
                </span>
              )
            )}
          </span>
        }
      >
        Who&apos;s here, what Nudge tells you, and what it may spend.
      </PageTitle>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <MembersCard />

        <fieldset disabled={!isAdmin} className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Notifications</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div>
                <label htmlFor="slack" className="mb-1.5 block font-mono text-xs text-muted-foreground">
                  slack channel
                </label>
                <Input
                  id="slack"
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

          <BudgetCard
            budget={settings.budget}
            onChange={(budget) => setSettings({ ...settings, budget })}
            onSave={(budget) => saveSettings({ budget })}
          />
        </fieldset>
      </div>
    </Page>
  );
}
