import { Footer } from '@/components/layout/Footer';
import { PageHead } from '@/components/layout/PageHead';
import { Button, ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatClock } from '@/lib/dates';
import { WEAK_MOCK_MIN_ANSWERS, isLiveRunning, mockConfig, mockLabel, sectionSeconds } from '@/lib/mock';
import { describeMarking, formatPlain } from '@/lib/scoring';
import { MockType, SetKind, type Bank, type Exam, type LiveMock, type MockRecord, type TopicGroup } from '@/lib/types';
import { navigate } from '@/hooks/useHashRoute';
import { useNow } from '@/hooks/useNow';
import { profileStore } from '@/store/profileStore';
import { MockHistoryTable } from './MockHistoryTable';
import { SetGrid } from './SetGrid';

type MocksPageProps = {
  exam: Exam;
  /** the bank as practice sees it: mock papers not yet taken are left out */
  view: Bank;
  answeredCount: number;
  mocks: readonly MockRecord[];
  live: LiveMock | null;
};

const RANDOM_MOCKS: readonly MockType[] = [MockType.Full, MockType.Quick, MockType.Weak];
/** A bank with fixed paper sets offers those as its full papers. */
const SHORT_MOCKS: readonly MockType[] = [MockType.Quick, MockType.Weak];

function handleStart(type: MockType, setNo: number | null = null, section?: TopicGroup): void {
  if (profileStore.startMock(type, setNo, section)) navigate({ name: 'mock' });
}

export function MocksPage({ exam, view, answeredCount, mocks, live }: MocksPageProps) {
  const { bank, paper } = exam;
  const now = useNow(1000);
  const running = isLiveRunning(live, now) ? live : null;
  const marks = describeMarking(exam.marking);
  const config = mockConfig(paper);
  const plainSets = bank.sets.filter((s) => s.kind === SetKind.Set);
  const mockSets = bank.sets.filter((s) => s.kind === SetKind.Mock);
  const pyqSets = bank.sets.filter((s) => s.kind === SetKind.Pyq);
  const hasSets = bank.sets.length > 0;
  const minutes = formatPlain(paper.seconds / 60);
  const penalty = exam.marking.wrong ? `−${marks.wrong} (${marks.penalty} of ${marks.right}) for a wrong one` : 'nothing off for a wrong one';

  const grid = (sets: typeof bank.sets) => (
    <SetGrid sets={sets} mocks={mocks} maxMarks={exam.maxMarks} paper={paper} disabled={Boolean(running)} onStart={(setNo) => handleStart(MockType.Set, setNo)} />
  );

  return (
    <>
      <PageHead title="Mock tests">
        Timed tests marked the {exam.body} way: +{marks.right} for a right answer, {penalty}, nothing for a skipped one.
      </PageHead>
      <main className="wrap stack">
        {running ? (
          <div className="resume">
            <span>
              <b>{mockLabel(running, exam)} in progress</b>
              <br />
              <span className="small">
                {formatClock((running.endsAt - now) / 1000)} left · {Object.keys(running.responses).length} of {running.questionIds.length} answered
              </span>
            </span>
            <ButtonLink href="#mock" variant="primary">
              Resume
            </ButtonLink>
          </div>
        ) : null}
        {plainSets.length ? (
          <section className="stack-sm">
            <div className="sechead">
              <h2 className="h2">{plainSets.length} full sets</h2>
              <span className="small muted">
                Each set is one full paper: {paper.questions} questions, {minutes} minutes, {formatPlain(exam.maxMarks)} marks
              </span>
            </div>
            {grid(plainSets)}
            <p className="small muted">
              Every set has the topic mix of the real section. After the result you can review each question and reattempt the
              set; every attempt is saved below.
            </p>
          </section>
        ) : null}
        {mockSets.length ? (
          <section className="stack-sm">
            <div className="sechead">
              <h2 className="h2">
                {mockSets.length} mock paper{mockSets.length === 1 ? '' : 's'}
              </h2>
              <span className="small muted">
                Each is one full paper: {paper.questions} questions, {minutes} minutes, {formatPlain(exam.maxMarks)} marks
              </span>
            </div>
            {grid(mockSets)}
            <p className="small muted">
              {paper.sections.length ? `${paper.sections.map((s) => `${s.name} ${s.questions}`).join(', ')}. ` : ''}A mock’s
              questions stay out of practice and Q&amp;A until you have taken it, so each one is a fresh test. Every attempt is
              saved below.
            </p>
          </section>
        ) : null}
        {pyqSets.length ? (
          <section className="stack-sm">
            <div className="sechead">
              <h2 className="h2">Previous-year papers</h2>
              <span className="small muted">The Commission’s own papers, timed like the real exam</span>
            </div>
            {grid(pyqSets)}
            <p className="small muted">
              Questions the Commission cancelled are shown but not marked. Older papers are marked with today’s rule (+
              {marks.right} / −{marks.wrong}).
            </p>
          </section>
        ) : null}
        {paper.sections.length ? (
          <section className="stack-sm">
            <div className="sechead">
              <h2 className="h2">Sectional tests</h2>
              <span className="small muted">One subject at exam pace, questions you have not answered first</span>
            </div>
            <div className="mocktypes">
              {paper.sections.map((s) => {
                const pool = view.topics.filter((t) => t.group === s.group).reduce((n, t) => n + t.questions.length, 0);
                return (
                  <div key={s.group} className="mtype">
                    <h3 lang={s.lang || undefined}>{s.name}</h3>
                    <span className="spec">
                      {Math.min(s.questions, pool)} questions · {formatClock(sectionSeconds(s, paper))}
                    </span>
                    <p>{pool ? `Drawn from ${pool} questions you can practise.` : 'Opens when this subject has questions.'}</p>
                    <Button disabled={!pool || Boolean(running)} onClick={() => handleStart(MockType.Section, null, s.group)}>
                      Start
                    </Button>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}
        <section className="mocktypes">
          {(hasSets ? SHORT_MOCKS : RANDOM_MOCKS).map((type) => {
            const cfg = config[type];
            const locked = type === MockType.Weak && answeredCount < WEAK_MOCK_MIN_ANSWERS;
            const available = Math.min(cfg.questions, view.all.length);
            return (
              <div key={type} className={`mtype${type === MockType.Full ? ' main' : ''}`}>
                <h3>{cfg.label}</h3>
                <span className="spec">
                  {available} questions · {formatClock(cfg.seconds)}
                </span>
                <p>
                  {type === MockType.Full && exam.fullMockBlurb ? exam.fullMockBlurb : cfg.blurb}
                  {locked ? ` Unlocks after you answer ${WEAK_MOCK_MIN_ANSWERS} questions in the bank (${answeredCount} so far).` : ''}
                </p>
                <Button
                  variant={type === MockType.Full ? 'primary' : 'secondary'}
                  disabled={locked || !available || Boolean(running)}
                  onClick={() => handleStart(type)}
                >
                  Start {cfg.label.toLowerCase()}
                </Button>
              </div>
            );
          })}
        </section>
        <p className="small muted">
          You can change or clear an answer until you submit. “Mark for review” flags a question to come back to; a marked question
          that has an answer still counts. The test submits itself when time runs out.
        </p>
        <section className="stack-sm">
          <div className="sechead">
            <h2 className="h2">Your mocks</h2>
            {mocks.length ? <span className="small muted">Open any mock to review every question</span> : null}
          </div>
          {mocks.length ? (
            <MockHistoryTable mocks={mocks} exam={exam} />
          ) : (
            <EmptyState>Your finished mocks will be listed here, each with a full question-by-question review.</EmptyState>
          )}
        </section>
        <Footer checked={bank.checked} note={exam.sourceNote} />
      </main>
    </>
  );
}
