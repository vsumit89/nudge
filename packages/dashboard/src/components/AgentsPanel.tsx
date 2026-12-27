import { useState } from 'react';
import type { RepoRecord } from '@nudge/shared';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AgentsImport } from './AgentsImport';
import { MarkdownEditor } from './MarkdownEditor';
import { MarkdownView } from './MarkdownView';

type View = 'markdown' | 'styled';

/** One repo's AGENTS.md: write it as markdown, or read it styled. */
export function AgentsPanel({
  repo,
  text,
  readOnly,
  onChange,
}: {
  repo: RepoRecord;
  text: string;
  readOnly: boolean;
  onChange: (next: string) => void;
}) {
  const [view, setView] = useState<View>(readOnly ? 'styled' : 'markdown');
  return (
    <Card role="region" aria-label="AGENTS.md">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft py-2 pl-[18px] pr-2">
        <h2 className="flex min-w-0 items-baseline gap-2.5 font-mono text-[13px]">
          AGENTS.md <span className="truncate font-normal text-muted-foreground">{repo.id}</span>
        </h2>
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList aria-label="View AGENTS.md as">
            <TabsTrigger value="markdown">Markdown</TabsTrigger>
            <TabsTrigger value="styled">Styled</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {!readOnly && repo.codeHost && !text.trim() && <AgentsImport repoId={repo.id} onLoad={onChange} />}
      {view === 'markdown' ? (
        <MarkdownEditor
          value={text}
          onChange={onChange}
          tokens={repo.tokens}
          readOnly={readOnly}
          label="AGENTS.md"
          placeholder="Tell the agent how your team works. Type / for headings, lists and ready-made sections."
        />
      ) : (
        <div className="min-h-[420px] px-[18px] pb-10 pt-5">
          {text.trim() ? (
            <MarkdownView text={text} />
          ) : (
            <p className="text-[15px] text-muted-foreground">Nothing written yet.</p>
          )}
        </div>
      )}
    </Card>
  );
}
