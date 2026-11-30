import { RichText } from '@/components/ui/RichText';
import type { NoteBlock } from '@/lib/types';

type NoteBlocksProps = { blocks: readonly NoteBlock[] };

function Block({ b }: { b: NoteBlock }) {
  switch (b.t) {
    case 'h':
      return (
        <h2 className="h2 note-h">
          <RichText text={b.text} />
        </h2>
      );
    case 'p':
      return (
        <p className="note-p">
          <RichText text={b.text} />
        </p>
      );
    case 'list': {
      const items = b.items.map((item) => (
        <li key={item}>
          <RichText text={item} />
        </li>
      ));
      return b.ordered ? <ol className="note-list">{items}</ol> : <ul className="note-list">{items}</ul>;
    }
    case 'rule':
    case 'trick':
      return (
        <div className={`note-box note-${b.t}`}>
          <p className="note-box-title">
            <RichText text={b.title} />
          </p>
          <p>
            <RichText text={b.text} />
          </p>
        </div>
      );
    case 'mnemonic':
      return (
        <div className="note-box note-mnemonic">
          <p className="note-box-title">
            <RichText text={b.cue} />
          </p>
          <p>
            <RichText text={b.text} />
          </p>
        </div>
      );
    case 'trap':
      return (
        <div className="note-box note-trap">
          <p>
            <RichText text={b.text} />
          </p>
        </div>
      );
    case 'table':
      return (
        <div className="panel tablewrap">
          <table className="data note-table">
            <thead>
              <tr>
                {b.head.map((h) => (
                  <th key={h}>
                    <RichText text={h} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((row) => (
                <tr key={row.join('|')}>
                  {row.map((cell, i) => (
                    <td key={`${i}-${cell}`}>
                      <RichText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'example':
      return (
        <div className="note-box note-example">
          <p className="note-box-title">
            <RichText text={b.q} />
            {b.source ? <span className="note-src"> · {b.source}</span> : null}
          </p>
          <ol className="note-steps">
            {b.steps.map((s) => (
              <li key={s}>
                <RichText text={s} />
              </li>
            ))}
          </ol>
          <p className="note-answer">
            <RichText text={b.answer} />
          </p>
        </div>
      );
  }
}

export function NoteBlocks({ blocks }: NoteBlocksProps) {
  return (
    <div className="note-body">
      {blocks.map((b, i) => (
        <Block key={`${i}-${b.t}`} b={b} />
      ))}
    </div>
  );
}
