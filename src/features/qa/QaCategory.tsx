import { memo } from 'react';
import { RichText } from '@/components/ui/RichText';
import { isHot } from '@/lib/bank';
import type { PdfNames, Topic } from '@/lib/types';
import { ExportPdf } from './ExportPdf';
import { pdfKeyFor } from './pdf';
import type { SaveTarget } from './useSaveTarget';

const LETTERS = ['A', 'B', 'C', 'D'];

type QaCategoryProps = { topic: Topic; pdf: PdfNames; saveTarget: SaveTarget | null };

function QaCategoryBase({ topic, pdf, saveTarget }: QaCategoryProps) {
  const hot = topic.questions.filter(isHot).length;
  return (
    <section className="qa-cat" id={`qa-cat-${topic.key}`} aria-label={topic.name} tabIndex={-1} lang={topic.lang || undefined}>
      <div className="qa-cathead">
          <div>
            <h2 className="h2">{topic.name}</h2>
            <p className="sub">
              {topic.questions.length} questions{hot ? ` · ${hot} high-chance` : ''}
            </p>
          </div>
          {saveTarget && !pdf.per ? <ExportPdf pdf={pdf} categoryKey={pdfKeyFor(pdf, topic)} categoryName={topic.name} appearance="link" target={saveTarget} /> : null}
      </div>
      <ol className="qa-list" role="list">
        {topic.questions.map((q, i) => (
          <li key={q.id} className="qa-item">
            <span className="qa-n">{i + 1}.</span>
            <div>
              <p className="qa-q">
                <RichText text={q.text} />
                {isHot(q) ? <span className="hot hot-inline">High chance</span> : null}
              </p>
              <p className="qa-a">
                <span className="qa-letter">{LETTERS[q.answer]}</span>
                <span>
                  <RichText text={q.options[q.answer] ?? ''} />
                </span>
              </p>
              <p className="qa-ex">
                <RichText text={q.explanation} />
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export const QaCategory = memo(QaCategoryBase);
