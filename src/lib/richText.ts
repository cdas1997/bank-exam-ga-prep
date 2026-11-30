/**
 * The small inline markup used in WBPSC content: **bold**, {{frac:3/4}}, {{frac:2 1/3}}, {{bar:142857}},
 * {{dot:3}} and line breaks. Text without markup comes back as one plain piece.
 */
export type Inline =
  | { k: 'text'; text: string }
  | { k: 'bold'; text: string }
  | { k: 'frac'; whole: string; num: string; den: string }
  | { k: 'bar'; digits: string }
  | { k: 'dot'; digits: string }
  | { k: 'br' };

const TOKEN = /\*\*([^*]+)\*\*|\{\{(frac|bar|dot):([^{}]*)\}\}|\n/g;
const FRAC = /^(?:(\d+) )?(\d+)\/(\d+)$/;

export function hasMarkup(text: string): boolean {
  return text.includes('**') || text.includes('{{') || text.includes('\n');
}

function token(m: RegExpExecArray): Inline {
  if (m[0] === '\n') return { k: 'br' };
  if (m[1] !== undefined) return { k: 'bold', text: m[1] };
  const kind = m[2];
  const body = (m[3] ?? '').trim();
  if (kind === 'frac') {
    const f = FRAC.exec(body);
    return f ? { k: 'frac', whole: f[1] ?? '', num: f[2] ?? '', den: f[3] ?? '' } : { k: 'text', text: body };
  }
  return kind === 'bar' ? { k: 'bar', digits: body } : { k: 'dot', digits: body };
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(text); m !== null; m = TOKEN.exec(text)) {
    if (m.index > last) out.push({ k: 'text', text: text.slice(last, m.index) });
    out.push(token(m));
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ k: 'text', text: text.slice(last) });
  return out;
}

/** The same text without markup, for search, labels and screen readers. */
export function plainText(text: string): string {
  return parseInline(text)
    .map((p) => {
      switch (p.k) {
        case 'text':
        case 'bold':
          return p.text;
        case 'frac':
          return `${p.whole ? `${p.whole} ` : ''}${p.num}/${p.den}`;
        case 'bar':
        case 'dot':
          return `${p.digits} (recurring)`;
        case 'br':
          return ' ';
      }
    })
    .join('');
}
