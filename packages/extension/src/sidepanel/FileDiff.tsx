import type { DiffFile } from '@nudge/shared';

const SIGN: Record<string, string> = { removed: '-', added: '+' };

export function FileDiff({ file }: { file: DiffFile }) {
  return (
    <div className="diff">
      <div className="path">{file.path}</div>
      {file.lines.map((line, i) => (
        <div key={i} className={`ln ${line.kind}`}>
          {SIGN[line.kind] ?? ' '} {line.text}
        </div>
      ))}
    </div>
  );
}
