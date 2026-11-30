import { Fragment } from 'react';
import { hasMarkup, parseInline, type Inline } from '@/lib/richText';

type RichTextProps = { text: string };

function Piece({ p }: { p: Inline }) {
  switch (p.k) {
    case 'text':
      return <>{p.text}</>;
    case 'bold':
      return <strong>{p.text}</strong>;
    case 'br':
      return <br />;
    case 'frac':
      return (
        <span className="frac">
          {p.whole ? <span className="frac-whole">{p.whole}</span> : null}
          <span className="frac-body" aria-hidden="true">
            <span className="frac-num">{p.num}</span>
            <span className="frac-den">{p.den}</span>
          </span>
          <span className="sr-only">
            {p.whole ? ' and ' : ''}
            {p.num}/{p.den}
          </span>
        </span>
      );
    case 'bar':
      return (
        <span className="rbar">
          <span aria-hidden="true">{p.digits}</span>
          <span className="sr-only">{p.digits} recurring</span>
        </span>
      );
    case 'dot':
      return (
        <span className="rdot">
          <span aria-hidden="true">{p.digits}</span>
          <span className="sr-only">{p.digits} recurring</span>
        </span>
      );
  }
}

/** Renders question, option, explanation and note text; plain strings render exactly as before. */
export function RichText({ text }: RichTextProps) {
  if (!hasMarkup(text)) return <>{text}</>;
  return (
    <>
      {parseInline(text).map((p, i) => (
        <Fragment key={i}>
          <Piece p={p} />
        </Fragment>
      ))}
    </>
  );
}
