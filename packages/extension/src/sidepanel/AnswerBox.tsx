import { useState, type FormEvent } from 'react';
import type { RunQuestion } from '@nudge/shared';
import { Button } from '../ui/Button';

/** The agent's question. The run stands still until someone answers. */
export function AnswerBox({ question, busy, onAnswer }: { question: RunQuestion; busy: boolean; onAnswer: (text: string) => void }) {
  const [text, setText] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) onAnswer(text.trim());
  };

  return (
    <section className="question" aria-labelledby="question">
      <h3 id="question">The agent has a question</h3>
      <p>{question.text}</p>
      {question.options.map((option) => (
        <Button key={option} disabled={busy} onClick={() => onAnswer(option)}>
          {option}
        </Button>
      ))}
      <form onSubmit={submit} className="row">
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          aria-label="Your answer"
          placeholder={question.options.length ? 'Or in your own words' : 'Your answer'}
        />
        {(text.trim() || busy) && (
          <Button type="submit" busy={busy}>
            Answer
          </Button>
        )}
      </form>
    </section>
  );
}
