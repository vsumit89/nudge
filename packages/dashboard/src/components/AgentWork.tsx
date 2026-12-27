import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AgentLog } from '@/lib/use-request';
import { ChatPanel } from './ChatPanel';
import { SandboxLog } from './SandboxLog';

/** The open tab has a background and no border, so nothing moves when you switch. */
const TAB =
  'ml-0 h-10 border-0 bg-transparent px-[18px] focus-visible:text-violet-text focus-visible:ring-0 data-[state=active]:bg-secondary data-[state=active]:text-foreground data-[state=active]:focus-visible:text-violet-text';
/** The same height for both tabs. The terminal scrolls by itself. */
const PANE = 'h-[520px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

/** How the agent got to its result: its chat, and what it did in the sandbox. */
export function AgentWork({ log, live }: { log: AgentLog | null; live: boolean }) {
  return (
    <section aria-label="Agent's work" className="border border-border bg-card">
      <Tabs defaultValue="chat">
        <TabsList className="flex border-b border-line-soft">
          <TabsTrigger value="chat" className={TAB}>
            Chat
          </TabsTrigger>
          <TabsTrigger value="sandbox" className={TAB}>
            Sandbox
          </TabsTrigger>
        </TabsList>
        <TabsContent value="chat" className={`${PANE} overflow-y-auto`}>
          <ChatPanel items={log?.messages ?? null} calls={log?.modelCalls ?? []} />
        </TabsContent>
        <TabsContent value="sandbox" className={PANE}>
          <SandboxLog items={log?.events ?? null} live={live} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
