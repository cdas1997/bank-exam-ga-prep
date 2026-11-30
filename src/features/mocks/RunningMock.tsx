import { useEffect, useState } from 'react';
import { TopBar } from '@/components/layout/TopBar';
import { Button } from '@/components/ui/Button';
import { ConfirmBox } from '@/components/ui/ConfirmBox';
import { RichText } from '@/components/ui/RichText';
import { navigate } from '@/hooks/useHashRoute';
import { useNow } from '@/hooks/useNow';
import { formatClock } from '@/lib/dates';
import { mockLabel, sectionRanges } from '@/lib/mock';
import type { Exam, LiveMock } from '@/lib/types';
import { profileStore } from '@/store/profileStore';
import { PaletteGrid, PaletteLegend } from './PaletteGrid';

const LETTERS = ['A', 'B', 'C', 'D'];
const WARN_SECS = 300;

type RunningMockProps = { exam: Exam; live: LiveMock };

function finishAndReview(): void {
  const record = profileStore.finishLive();
  navigate(record ? { name: 'review', id: record.id } : { name: 'mocks' });
}

export function RunningMock({ exam, live }: RunningMockProps) {
  const { bank } = exam;
  const now = useNow(1000);
  const [confirm, setConfirm] = useState<'submit' | 'quit' | null>(null);
  const timeUp = now >= live.endsAt;

  useEffect(() => {
    if (timeUp) finishAndReview();
  }, [timeUp]);

  useEffect(() => {
    return () => profileStore.accrueLiveTime();
  }, []);

  const id = live.questionIds[live.index] ?? '';
  const question = bank.byId.get(id);
  if (!question) return null;
  const picked = live.responses[id];
  const answered = Object.keys(live.responses).length;
  const left = (live.endsAt - now) / 1000;
  const last = live.questionIds.length - 1;
  const ranges = sectionRanges(live.questionIds, bank, exam.paper.sections);
  const current = ranges.find((r) => live.index >= r.from && live.index <= r.to);

  function go(index: number): void {
    profileStore.goToQuestion(index);
    window.scrollTo(0, 0);
  }

  function pick(choice: number): void {
    profileStore.updateLive((l) => ({ ...l, responses: { ...l.responses, [id]: choice } }));
  }

  function clear(): void {
    profileStore.updateLive((l) => ({ ...l, responses: Object.fromEntries(Object.entries(l.responses).filter(([k]) => k !== id)) }));
  }

  function toggleMark(): void {
    profileStore.updateLive((l) => {
      const marked = { ...l.marked };
      if (marked[id]) delete marked[id];
      else marked[id] = true;
      return { ...l, marked };
    });
  }

  function quit(): void {
    profileStore.quitLive();
    navigate({ name: 'mocks' });
  }

  return (
    <>
      <TopBar>
        <span className="mock-pos">
          {mockLabel(live, exam)}
          {current ? ` · ${current.section.name}` : ''} · Q {live.index + 1}/{live.questionIds.length}
        </span>
        <span className={`timer${left <= WARN_SECS ? ' warn' : ''}`} role="timer" aria-label="Time left">
          {formatClock(left)}
        </span>
        <Button variant="primary" onClick={() => setConfirm('submit')}>
          Submit
        </Button>
      </TopBar>
      <main className="wrap stack">
        {confirm === 'submit' ? (
          <ConfirmBox
            message={`Submit now? You have answered ${answered} of ${live.questionIds.length}.`}
            confirmLabel="Submit and see my score"
            onConfirm={finishAndReview}
            onCancel={() => setConfirm(null)}
          />
        ) : null}
        {ranges.length > 1 ? (
          <div className="chips sectionchips" role="group" aria-label="Jump to subject">
            {ranges.map((r) => {
              const ids = live.questionIds.slice(r.from, r.to + 1);
              const done = ids.filter((q) => live.responses[q] !== undefined).length;
              return (
                <button
                  key={r.section.group}
                  type="button"
                  className="chip"
                  lang={r.section.lang || undefined}
                  aria-pressed={current?.section.group === r.section.group}
                  onClick={() => go(r.from)}
                >
                  {r.section.name}
                  <span className="num">
                    {done}/{ids.length}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
        <article className="qcard" lang={question.lang || undefined}>
          <div className="qmeta">
            <span className="qno">Question {live.index + 1}</span>
          </div>
          <p className="qtext">
            <RichText text={question.text} />
          </p>
          <div className="opts" role="group" aria-label="Options">
            {question.options.map((text, i) => (
              <button key={text} type="button" className={`opt${picked === i ? ' is-picked' : ''}`} aria-pressed={picked === i} onClick={() => pick(i)}>
                <span className="letter">{LETTERS[i]}</span>
                <span>
                  <RichText text={text} />
                </span>
              </button>
            ))}
          </div>
        </article>
        <div className="mock-actions">
          <Button disabled={live.index === 0} onClick={() => go(live.index - 1)}>
            Previous
          </Button>
          <Button disabled={picked === undefined} onClick={clear}>
            Clear
          </Button>
          <Button onClick={toggleMark}>{live.marked[id] ? 'Unmark' : 'Mark for review'}</Button>
          <Button variant="primary" disabled={live.index === last} onClick={() => go(live.index + 1)}>
            Save &amp; next
          </Button>
        </div>
        <section className="stack-sm" aria-label="Question palette">
          <p className="label">Question palette · {answered} answered</p>
          {ranges.length > 1 ? (
            ranges.map((r) => (
              <div key={r.section.group} className="stack-sm">
                <p className="sub" lang={r.section.lang || undefined}>
                  {r.section.name} · Q {r.from + 1}–{r.to + 1}
                </p>
                <PaletteGrid live={live} from={r.from} to={r.to} onGo={go} />
              </div>
            ))
          ) : (
            <PaletteGrid live={live} from={0} to={last} onGo={go} />
          )}
          <PaletteLegend />
        </section>
        {confirm === 'quit' ? (
          <ConfirmBox message="Quit this mock? Your answers in it will be thrown away." confirmLabel="Quit mock" onConfirm={quit} onCancel={() => setConfirm(null)} />
        ) : (
          <div>
            <Button variant="link" onClick={() => setConfirm('quit')}>
              Quit this mock
            </Button>
          </div>
        )}
      </main>
    </>
  );
}
