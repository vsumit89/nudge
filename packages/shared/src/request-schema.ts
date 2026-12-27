// Shared request schema for the extension, API and worker (npm i zod).
// Matches the payload in the design doc: notes on elements or boxes, plus direct edits as token swaps.
import { z } from 'zod';

export const Rect = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });

export const ElementRef = z.object({
  source: z.string(),                      // 'src/billing/PlanCard.tsx:42:9' from data-nudge-src
  component: z.string().optional(),        // 'PlanCard > Button'
  selector: z.string(),
  tag: z.string(),
  text: z.string().max(200).optional(),
  rect: Rect,
  styles: z.record(z.string()).optional(), // allowlisted computed styles only
  nearby: z.array(z.object({ text: z.string().max(80), source: z.string() })).max(5).optional(),
});

export const TokenChange = z.object({
  property: z.string(),                    // 'padding', 'font-size', 'color', 'border-radius', 'text', 'class' (the full list), or 'prop:size'
  from: z.string(),                        // 'space-1' (token) or the old text / prop value
  to: z.string(),                          // 'space-3'
  isToken: z.boolean().default(true),      // false for plain CSS values, text and prop changes
});

export const Note = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('element'), text: z.string().min(1).max(2000), element: ElementRef }),
  z.object({ kind: z.literal('box'), text: z.string().min(1).max(2000), box: Rect, elementsInside: z.array(ElementRef.pick({ source: true, tag: true, text: true, nearby: true })).max(20) }),
  z.object({
    kind: z.literal('edit'),
    element: ElementRef,
    scope: z.enum(['instance', 'component', 'class']),
    className: z.string().min(1).max(200).optional(), // for scope 'class': the styles belong to this class
    changes: z.array(TokenChange).min(1).max(20),
    text: z.string().max(2000).optional(),  // optional note for anything the controls can't express
    previewScreenshotKey: z.string().optional(),
  }),
]);

export const CreateRequest = z.object({
  repo: z.string(),                        // 'acme/web'
  pageUrl: z.string().url(),
  build: z.object({ sha: z.string().min(7), env: z.string() }),
  viewport: z.object({ width: z.number(), height: z.number(), dpr: z.number(), theme: z.enum(['light', 'dark']).optional() }),
  screenshotKey: z.string(),
  annotatedScreenshotKey: z.string().optional(),
  tokenSetId: z.string().optional(),       // which uploaded token set the edit panel used
  notes: z.array(Note).min(1).max(10),
});

export type CreateRequest = z.infer<typeof CreateRequest>;
