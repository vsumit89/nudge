import { useState } from 'react';
import type { RunQuestion } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

/** What the agent needs to know before it can go on. The run stands still until someone answers. */
export function QuestionPanel({
  question,
  busy,
  onAnswer,
}: {
  question: RunQuestion;
  busy: boolean;
  onAnswer: (text: string) => void;
}) {
  const [text, setText] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (text.trim()) onAnswer(text.trim());
  };

  return (
    <section aria-labelledby="question" className="flex flex-col gap-3.5 border border-marker-line bg-marker-tint p-[18px]">
      <h2 id="question" className="text-lg font-medium text-marker">
        The agent has a question
      </h2>
      <p className="whitespace-pre-wrap break-words text-[15px]">{question.text}</p>
      {question.options.length > 0 && (
        <div className="flex flex-wrap gap-2.5">
          {question.options.map((option) => (
            <Button key={option} type="button" variant="outline" size="sm" disabled={busy} onClick={() => onAnswer(option)}>
              {option}
            </Button>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="flex flex-col items-start gap-3">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          aria-label="Your answer"
          placeholder={question.options.length > 0 ? 'Or answer in your own words' : 'Your answer'}
        />
        <Button type="submit" size="sm" busy={busy} disabled={!text.trim() && !busy}>
          Answer and continue
        </Button>
      </form>
    </section>
  );
}
