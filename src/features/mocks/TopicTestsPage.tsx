import { Footer } from '@/components/layout/Footer';
import { PageHead } from '@/components/layout/PageHead';
import { Button, ButtonLink } from '@/components/ui/Button';
import { navigate } from '@/hooks/useHashRoute';
import { useNow } from '@/hooks/useNow';
import { formatClock } from '@/lib/dates';
import { isLiveRunning, mockLabel, setSeconds, topicTestRows, type TopicTestRow } from '@/lib/mock';
import { describeMarking, formatMarks, formatPlain } from '@/lib/scoring';
import { MockType, TopicGroup, type Exam, type LiveMock, type MockRecord } from '@/lib/types';
import { profileStore } from '@/store/profileStore';

type TopicTestsPageProps = { exam: Exam; mocks: readonly MockRecord[]; live: LiveMock | null };

const GROUP_TITLES: Partial<Record<TopicGroup, string>> = {
  [TopicGroup.Current]: 'Current affairs',
  [TopicGroup.Banking]: 'Banking & financial awareness',
  [TopicGroup.Static]: 'Static GK',
};

function handleStart(topicKey: string): void {
  if (profileStore.startMock(MockType.Topic, null, undefined, topicKey)) navigate({ name: 'mock' });
}

type TopicCardProps = { row: TopicTestRow; mocks: readonly MockRecord[]; exam: Exam; disabled: boolean };

function TopicCard({ row, mocks, exam, disabled }: TopicCardProps) {
  const attempts = mocks.filter((m) => m.type === MockType.Topic && m.topic === row.topic.key);
  const best = attempts.length ? Math.max(...attempts.map((m) => m.net)) : null;
  const last = attempts[0];
  const maxMarks = row.count * exam.marking.right;
  const name = row.topic.name;
  return (
    <div className={`setcard${last ? ' is-taken' : ''}`}>
      <h3>{name}</h3>
      <span className="spec">
        {row.count} Q · {formatClock(setSeconds(row.count, exam.paper))} · <span className="nowrap">PDF Q {row.from}–{row.to}</span>
      </span>
      {last && best !== null ? (
        <p className="setstate">
          Best <strong>{formatMarks(best)}</strong> / {formatPlain(maxMarks)}
          <br />
          <a href={`#review-${last.id}`}>Last {formatMarks(last.net)}: review</a>
          <br />
          {attempts.length} attempt{attempts.length === 1 ? '' : 's'}
        </p>
      ) : (
        <p className="setstate">Not attempted yet</p>
      )}
      <Button variant={last ? 'secondary' : 'primary'} disabled={disabled} aria-label={`${last ? 'Reattempt' : 'Start'} ${name}`} onClick={() => handleStart(row.topic.key)}>
        {last ? 'Reattempt' : 'Start'}
      </Button>
    </div>
  );
}

/** One timed test per topic, with every question of that topic in the order of the printed Q&A. */
export function TopicTestsPage({ exam, mocks, live }: TopicTestsPageProps) {
  const now = useNow(1000);
  const running = isLiveRunning(live, now) ? live : null;
  const marks = describeMarking(exam.marking);
  const rows = topicTestRows(exam.bank);
  const groups = [...new Set(rows.map((r) => r.topic.group))];
  const pace = formatPlain(setSeconds(1, exam.paper));

  return (
    <>
      <PageHead title="Topic tests">
        Each test has every question of one topic, in the same order and numbering as the Q&amp;A PDF. {pace} seconds a question,
        +{marks.right} for a right answer, −{marks.wrong} for a wrong one, nothing for a skipped one.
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
        {groups.map((group) => (
          <section key={group} className="stack-sm">
            <div className="sechead">
              <h2 className="h2">{GROUP_TITLES[group] ?? 'Topics'}</h2>
            </div>
            <div className="setgrid">
              {rows
                .filter((r) => r.topic.group === group)
                .map((row) => (
                  <TopicCard key={row.topic.key} row={row} mocks={mocks} exam={exam} disabled={Boolean(running)} />
                ))}
            </div>
          </section>
        ))}
        <p className="small muted">
          After you submit you see your score and every question with its correct answer and explanation. Every attempt is also
          listed under Mock tests and counts in Analysis.
        </p>
      </main>
      <Footer checked={exam.bank.checked} note={exam.sourceNote} />
    </>
  );
}
