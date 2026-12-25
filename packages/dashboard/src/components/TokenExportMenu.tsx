import { Download } from 'lucide-react';
import { exportCss, exportJson, type Token } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { downloadFile } from '../lib/tokens';

export function TokenExportMenu({ tokens, name }: { tokens: Token[]; name: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          <Download className="h-4 w-4" aria-hidden="true" />
          Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={() => downloadFile(`${name}.tokens.css`, exportCss(tokens), 'text/css')}>
          CSS variables <span className="ml-auto font-mono text-xs text-muted-foreground">.css</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => downloadFile(`${name}.tokens.json`, exportJson(tokens), 'application/json')}>
          Design tokens <span className="ml-auto font-mono text-xs text-muted-foreground">.json</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
