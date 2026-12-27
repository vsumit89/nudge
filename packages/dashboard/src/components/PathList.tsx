import { useState } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Paths as tags, with a box to add another. */
export function PathList({
  label,
  paths,
  blocked = false,
  onChange,
}: {
  label: string;
  paths: string[];
  blocked?: boolean;
  onChange: (paths: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  const add = () => {
    const path = draft.trim();
    if (!path || paths.includes(path)) return;
    onChange([...paths, path]);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        {paths.map((path) => (
          <Badge key={path} variant={blocked ? 'path-blocked' : 'path'} className="max-w-full">
            <span className="truncate">{path}</span>
            <button
              type="button"
              aria-label={`Remove ${path}`}
              onClick={() => onChange(paths.filter((p) => p !== path))}
              className="opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
        <span className="flex">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              add();
            }}
            placeholder="add path"
            aria-label={`${label}: add a path`}
            className="h-[30px] w-36 border-dashed bg-transparent px-2.5 py-0 font-mono text-[13px]"
          />
          {draft.trim() && (
            <Button type="button" variant="outline" size="xs" className="-ml-px h-[30px] animate-card-in" onClick={add}>
              Add
            </Button>
          )}
        </span>
      </div>
    </div>
  );
}
