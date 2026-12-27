/** The basics the "/" menu lists first, in this order. Any other CSS property still works when typed. */
export interface CssProperty {
  name: string;
  /** Its heading in the menu. Keep a group's properties next to each other. */
  group: 'Spacing' | 'Text' | 'Colour' | 'Box' | 'Layout' | 'More';
  /** What people call it, so "/rounded" and "/bold" find the right thing. */
  label: string;
  also?: string;
  values: string[];
  /** Takes several values ("8px 16px"), so suggestions replace only the last one. */
  multi?: boolean;
  color?: boolean;
}

const SPACE = ['0', '4px', '8px', '12px', '16px', '24px', '32px'];
const SIZE = ['auto', '100%', 'fit-content', '50%'];
const SHADOWS = ['none', '0 1px 2px rgb(0 0 0 / 0.1)', '0 4px 12px rgb(0 0 0 / 0.15)', '0 12px 32px rgb(0 0 0 / 0.25)'];

export const PROPERTIES: CssProperty[] = [
  { name: 'padding', group: 'Spacing', label: 'Space inside', also: 'spacing', values: SPACE, multi: true },
  { name: 'margin', group: 'Spacing', label: 'Space outside', also: 'spacing', values: ['auto', ...SPACE], multi: true },
  { name: 'gap', group: 'Spacing', label: 'Space between items', also: 'spacing gutter', values: SPACE, multi: true },
  { name: 'font-size', group: 'Text', label: 'Text size', values: ['12px', '14px', '16px', '18px', '20px', '24px', '32px'] },
  { name: 'font-weight', group: 'Text', label: 'Text weight', also: 'bold', values: ['400', '500', '600', '700'] },
  { name: 'line-height', group: 'Text', label: 'Line spacing', also: 'leading', values: ['1', '1.2', '1.4', '1.5', '1.6'] },
  { name: 'letter-spacing', group: 'Text', label: 'Letter spacing', also: 'tracking', values: ['normal', '-0.02em', '0.02em', '0.05em'] },
  { name: 'text-align', group: 'Text', label: 'Text alignment', also: 'centre center', values: ['left', 'center', 'right', 'justify'] },
  { name: 'text-transform', group: 'Text', label: 'Letter case', also: 'uppercase', values: ['none', 'uppercase', 'capitalize', 'lowercase'] },
  { name: 'text-decoration', group: 'Text', label: 'Underline', also: 'strikethrough', values: ['none', 'underline', 'line-through'] },
  { name: 'font-family', group: 'Text', label: 'Typeface', values: ['inherit', 'system-ui, sans-serif', 'ui-monospace, monospace'] },
  { name: 'font-style', group: 'Text', label: 'Italic', values: ['normal', 'italic'] },
  { name: 'white-space', group: 'Text', label: 'Text wrapping', also: 'nowrap', values: ['normal', 'nowrap', 'pre-wrap'] },
  { name: 'text-overflow', group: 'Text', label: 'Cut-off text', also: 'ellipsis truncate', values: ['clip', 'ellipsis'] },
  { name: 'color', group: 'Colour', label: 'Text colour', also: 'color font', values: ['currentColor', 'inherit'], color: true },
  { name: 'background-color', group: 'Colour', label: 'Background colour', also: 'bg fill', values: ['transparent'], color: true },
  { name: 'background', group: 'Colour', label: 'Background', also: 'gradient image', values: ['none', 'linear-gradient(to bottom, white, black)'] },
  { name: 'border-color', group: 'Colour', label: 'Border colour', values: ['transparent', 'currentColor'], color: true },
  { name: 'border-radius', group: 'Box', label: 'Corners', also: 'rounded round', values: ['0', '4px', '6px', '8px', '12px', '50%'], multi: true },
  { name: 'border', group: 'Box', label: 'Border', also: 'outline stroke', values: ['none', '1px solid currentColor', '2px solid currentColor'] },
  { name: 'box-shadow', group: 'Box', label: 'Shadow', also: 'elevation', values: SHADOWS },
  { name: 'width', group: 'Box', label: 'Width', values: SIZE },
  { name: 'height', group: 'Box', label: 'Height', values: SIZE },
  { name: 'max-width', group: 'Box', label: 'Maximum width', values: ['none', '100%', '320px', '480px', '640px', '960px'] },
  { name: 'min-height', group: 'Box', label: 'Minimum height', values: ['0', '32px', '40px', '44px', '100%'] },
  { name: 'opacity', group: 'Box', label: 'Transparency', also: 'fade', values: ['1', '0.8', '0.6', '0.4', '0'] },
  { name: 'overflow', group: 'Box', label: 'Overflow', also: 'scroll clip', values: ['visible', 'hidden', 'auto', 'scroll'] },
  { name: 'display', group: 'Layout', label: 'Layout type', also: 'hide show', values: ['flex', 'grid', 'block', 'inline-flex', 'inline-block', 'none'] },
  { name: 'flex-direction', group: 'Layout', label: 'Row or column', also: 'stack', values: ['row', 'column', 'row-reverse', 'column-reverse'] },
  { name: 'justify-content', group: 'Layout', label: 'Align along the row', also: 'centre center', values: ['flex-start', 'center', 'flex-end', 'space-between', 'space-around'] },
  { name: 'align-items', group: 'Layout', label: 'Align across the row', also: 'centre center vertical', values: ['stretch', 'flex-start', 'center', 'flex-end', 'baseline'] },
  { name: 'align-self', group: 'Layout', label: 'Align this item', values: ['auto', 'stretch', 'flex-start', 'center', 'flex-end', 'baseline'] },
  { name: 'flex-wrap', group: 'Layout', label: 'Wrap items', values: ['nowrap', 'wrap'] },
  { name: 'flex', group: 'Layout', label: 'Grow or shrink', values: ['1', 'none', 'auto', '0 0 auto'] },
  { name: 'grid-template-columns', group: 'Layout', label: 'Grid columns', values: ['1fr 1fr', 'repeat(3, 1fr)', 'repeat(auto-fit, minmax(200px, 1fr))'] },
  { name: 'position', group: 'Layout', label: 'Position', also: 'sticky fixed', values: ['static', 'relative', 'absolute', 'sticky', 'fixed'] },
  { name: 'top', group: 'Layout', label: 'Distance from top', values: ['auto', ...SPACE] },
  { name: 'right', group: 'Layout', label: 'Distance from right', values: ['auto', ...SPACE] },
  { name: 'bottom', group: 'Layout', label: 'Distance from bottom', values: ['auto', ...SPACE] },
  { name: 'left', group: 'Layout', label: 'Distance from left', values: ['auto', ...SPACE] },
  { name: 'z-index', group: 'Layout', label: 'Stacking order', also: 'layer', values: ['auto', '0', '1', '10', '100'] },
  { name: 'transform', group: 'More', label: 'Move, rotate or scale', values: ['none', 'translateY(-2px)', 'scale(1.05)', 'rotate(3deg)'] },
  { name: 'transition', group: 'More', label: 'Animate changes', also: 'animation', values: ['none', 'all 150ms ease', 'all 300ms ease'] },
  { name: 'cursor', group: 'More', label: 'Mouse cursor', values: ['auto', 'pointer', 'default', 'not-allowed'] },
  { name: 'object-fit', group: 'More', label: 'Image fit', values: ['fill', 'contain', 'cover', 'none'] },
  ...['top', 'right', 'bottom', 'left'].flatMap((side) => [
    { name: `padding-${side}`, group: 'More' as const, label: `Space inside, ${side}`, values: SPACE },
    { name: `margin-${side}`, group: 'More' as const, label: `Space outside, ${side}`, values: ['auto', ...SPACE] },
  ]),
];

export const propertyByName = new Map(PROPERTIES.map((p) => [p.name, p]));
