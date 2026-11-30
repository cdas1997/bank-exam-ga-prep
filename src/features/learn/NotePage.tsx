import { TopBar } from '@/components/layout/TopBar';
import { ButtonLink } from '@/components/ui/Button';
import { RichText } from '@/components/ui/RichText';
import { setStats } from '@/lib/scoring';
import type { Answers, Bank, Exam, NoteTopic } from '@/lib/types';
import { NoteBlocks } from './NoteBlocks';

type NotePageProps = { exam: Exam; view: Bank; note: NoteTopic; answers: Answers };

export function NotePage({ exam, view, note, answers }: NotePageProps) {
  const notes = exam.course?.notes.topics ?? [];
  const index = notes.findIndex((n) => n.key === note.key);
  const prev = index > 0 ? notes[index - 1] : undefined;
  const next = index >= 0 ? notes[index + 1] : undefined;
  const topic = view.topicByKey.get(note.key);
  const stats = topic ? setStats(topic.questions, answers) : null;
  const bn = note.lang === 'bn';

  return (
    <>
      <TopBar>
        <a className="back" href="#learn">
          ← Learn
        </a>
        {topic && topic.questions.length ? (
          <ButtonLink href={`#set-${note.key}`} variant="primary">
            {bn ? 'প্রশ্ন অনুশীলন' : 'Practise questions'}
          </ButtonLink>
        ) : null}
      </TopBar>
      <main className="wrap stack">
        <article className="note stack" lang={note.lang || undefined}>
          <header className="stack-sm">
            <p className="label">
              {exam.paper.sections.find((s) => s.group === note.group)?.name ?? ''} · {note.minutes} {bn ? 'মিনিট' : 'min'}
            </p>
            <h1 className="h-topic">{note.title}</h1>
            <p className="muted">
              <RichText text={note.summary} />
            </p>
          </header>
          {note.recall.length ? (
            <section className="panel recall stack-sm">
              <p className="note-box-title">{bn ? 'এক নজরে মনে রাখুন' : 'Recall card'}</p>
              <ul className="note-list">
                {note.recall.map((r) => (
                  <li key={r}>
                    <RichText text={r} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <NoteBlocks blocks={note.blocks} />
        </article>
        {topic && stats ? (
          <section className="panel today stack-sm" lang={note.lang || undefined}>
            <p className="note-box-title">{bn ? 'এবার প্রশ্ন করুন' : 'Now answer the questions'}</p>
            <p className="muted">
              {bn
                ? `এই বিষয়ে ${stats.total}টি প্রশ্ন, ${stats.done}টি করা হয়েছে। নোট তখনই শেষ ধরা হয় যখন প্রশ্নগুলো করা হয়।`
                : `${stats.total} questions on this topic, ${stats.done} done. A note counts as finished once its questions are answered.`}
            </p>
            <div>
              <ButtonLink href={`#set-${note.key}`} variant="primary">
                {bn ? 'প্রশ্ন অনুশীলন' : 'Practise questions'}
              </ButtonLink>
            </div>
          </section>
        ) : null}
        <nav className="note-nav" aria-label="Notes">
          {prev ? (
            <a className="qlink" href={`#learn-${prev.key}`} lang={prev.lang || undefined}>
              <span className="m">← আগের</span>
              <span className="t">{prev.title}</span>
            </a>
          ) : (
            <span />
          )}
          {next ? (
            <a className="qlink" href={`#learn-${next.key}`} lang={next.lang || undefined}>
              <span className="m">পরের →</span>
              <span className="t">{next.title}</span>
            </a>
          ) : null}
        </nav>
      </main>
    </>
  );
}
