import { isHot } from './bank';
import { choiceOf, isAnsweredWrong, netMarks, paperPace, setStats } from './scoring';
import {
  MockType,
  type Answers,
  type Bank,
  type Exam,
  type LiveMock,
  type MockRecord,
  type PaperSection,
  type PaperSpec,
  type Question,
  type Topic,
  type TopicGroup,
} from './types';

type MockConfig = { label: string; questions: number; seconds: number; blurb: string };

/** The 50-question, 35-minute General Awareness section of the bank exams. */
export const GA_PAPER: PaperSpec = { questions: 50, seconds: 35 * 60, noun: 'GA section', short: 'GA', sections: [] };

const QUICK_QUESTIONS = 20;
const WEAK_QUESTIONS = 25;

/** Minutes, rounded up to the next 5. */
function roughMinutes(seconds: number): number {
  return Math.ceil(seconds / 300) * 5;
}

export function mockConfig(paper: PaperSpec): Readonly<Record<MockType, MockConfig>> {
  const pace = paperPace(paper);
  const quickSecs = Math.round(QUICK_QUESTIONS * pace);
  return {
    [MockType.Full]: {
      label: 'Full mock',
      questions: paper.questions,
      seconds: paper.seconds,
      blurb: `Same size and clock as the real ${paper.noun}. About 70% of the questions come from the high-chance pool.`,
    },
    [MockType.Quick]: {
      label: 'Quick mock',
      questions: QUICK_QUESTIONS,
      seconds: quickSecs,
      blurb: `Exam pace (${Math.round(pace)} seconds a question) for when you only have ${roughMinutes(quickSecs)} minutes.`,
    },
    [MockType.Weak]: {
      label: 'Weak-areas mock',
      questions: WEAK_QUESTIONS,
      seconds: Math.round(WEAK_QUESTIONS * pace),
      blurb: 'Built from your mistakes and your lowest-scoring topics, so you drill what costs you marks.',
    },
    [MockType.Set]: {
      label: 'Full set',
      questions: paper.questions,
      seconds: paper.seconds,
      blurb: 'One full paper with the same topic mix, size and clock as the real section.',
    },
    [MockType.Section]: {
      label: 'Sectional test',
      questions: 0,
      seconds: 0,
      blurb: 'One subject at exam pace.',
    },
    [MockType.Topic]: {
      label: 'Topic test',
      questions: 0,
      seconds: 0,
      blurb: 'Every question of one topic at exam pace.',
    },
  };
}

/** Clock for one paper set at the real paper's pace (35 minutes for a 50-question GA set). */
export function setSeconds(questionCount: number, paper: PaperSpec): number {
  return Math.round(questionCount * paperPace(paper));
}

export function sectionSeconds(section: PaperSection, paper: PaperSpec): number {
  return setSeconds(section.questions, paper);
}

type LabelExam = Pick<Exam, 'bank' | 'paper'>;

/** "Mock 3", "Set 3", "Clerkship 2023 · Session I", "English sectional" or the name of the mock type. */
export function mockLabel(mock: Pick<MockRecord, 'type' | 'setNo' | 'section' | 'topic'>, exam: LabelExam): string {
  if (mock.type === MockType.Topic) {
    const name = exam.bank.topicByKey.get(mock.topic ?? '')?.name;
    return name ? `Topic · ${name}` : 'Topic test';
  }
  if (mock.type === MockType.Set && mock.setNo !== null) return exam.bank.setByN.get(mock.setNo)?.label ?? `Set ${mock.setNo}`;
  if (mock.type === MockType.Section) {
    const name = exam.paper.sections.find((s) => s.group === mock.section)?.name;
    return name ? `Sectional · ${name}` : 'Sectional test';
  }
  return mockConfig(exam.paper)[mock.type].label;
}

export const WEAK_MOCK_MIN_ANSWERS = 20;
const HOT_SHARE = 0.7;
const MISTAKE_SHARE = 0.4;
const WEAK_TOPIC_COUNT = 4;
const UNJUDGED_ACCURACY = 0.65;

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}

function unique(list: readonly Question[]): Question[] {
  const seen = new Set<string>();
  return list.filter((q) => (seen.has(q.id) ? false : (seen.add(q.id), true)));
}

type PickArgs = {
  type: MockType;
  bank: Bank;
  answers: Answers;
  random: () => number;
  paper: PaperSpec;
  setNo?: number | null;
  section?: TopicGroup;
  topic?: string;
};

function pickWeakAreas({ bank, answers, random }: PickArgs, count: number): Question[] {
  const weakest = bank.topics
    .map((t) => {
      const s = setStats(t.questions, answers);
      return { t, accuracy: s.done >= 3 ? s.right / s.done : UNJUDGED_ACCURACY };
    })
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, WEAK_TOPIC_COUNT)
    .flatMap(({ t }) => t.questions.filter((q) => choiceOf(answers, q.id) === undefined || isAnsweredWrong(q, answers)));
  const mistakes = bank.all.filter((q) => isAnsweredWrong(q, answers));
  const pool = unique([
    ...shuffled(mistakes, random).slice(0, Math.round(count * MISTAKE_SHARE)),
    ...shuffled(weakest, random),
    ...shuffled(bank.all.filter(isHot), random),
    ...shuffled(bank.all, random),
  ]);
  return shuffled(pool.slice(0, count), random);
}

/** One subject's questions, those not yet answered in practice first. */
function pickSection({ bank, answers, random, paper, section }: PickArgs): Question[] {
  const spec = paper.sections.find((s) => s.group === section);
  if (!spec) return [];
  const groupTopics = new Set(bank.topics.filter((t) => t.group === section).map((t) => t.key));
  const pool = bank.all.filter((q) => groupTopics.has(q.topic) && !q.dropped);
  const fresh = shuffled(pool.filter((q) => choiceOf(answers, q.id) === undefined), random);
  const seen = shuffled(pool.filter((q) => choiceOf(answers, q.id) !== undefined), random);
  return [...fresh, ...seen].slice(0, spec.questions);
}

/** Every question of one topic, in bank order: the same order and numbering as the printed Q&A. */
export function topicTestQuestions(bank: Bank, topicKey: string): Question[] {
  return (bank.topicByKey.get(topicKey)?.questions ?? []).filter((q) => !q.dropped);
}

export type TopicTestRow = { topic: Topic; count: number; from: number; to: number };

/** Each topic's test with the question numbers it covers in the printed Q&A, which numbers the bank's topics in order from 1. */
export function topicTestRows(bank: Bank): TopicTestRow[] {
  let next = 1;
  return bank.topics.map((topic) => {
    const count = topicTestQuestions(bank, topic.key).length;
    const row = { topic, count, from: next, to: next + topic.questions.length - 1 };
    next += topic.questions.length;
    return row;
  });
}

export function pickMockQuestions(args: PickArgs): Question[] {
  if (args.type === MockType.Topic) return topicTestQuestions(args.bank, args.topic ?? '');
  if (args.type === MockType.Set) return [...(args.bank.setByN.get(args.setNo ?? -1)?.questions ?? [])];
  if (args.type === MockType.Section) return pickSection(args);
  const count = Math.min(mockConfig(args.paper)[args.type].questions, args.bank.all.length);
  if (args.type === MockType.Weak) return pickWeakAreas(args, count);
  const hot = shuffled(args.bank.all.filter(isHot), args.random);
  const rest = shuffled(args.bank.all.filter((q) => !isHot(q)), args.random);
  const hotCount = Math.min(hot.length, Math.round(count * HOT_SHARE));
  const picked = [...hot.slice(0, hotCount), ...rest.slice(0, count - hotCount)];
  const topUp = hot.slice(hotCount, hotCount + count - picked.length);
  return shuffled([...picked, ...topUp], args.random);
}

function limitFor(args: PickArgs, questionCount: number): number {
  if (args.type === MockType.Set || args.type === MockType.Section || args.type === MockType.Topic) return setSeconds(questionCount, args.paper);
  return mockConfig(args.paper)[args.type].seconds;
}

export function createLiveMock(args: PickArgs & { now: number }): LiveMock {
  const questionIds = pickMockQuestions(args).map((q) => q.id);
  const limitSecs = limitFor(args, questionIds.length);
  const live: LiveMock = {
    id: `m${args.now}`,
    type: args.type,
    setNo: args.type === MockType.Set ? (args.setNo ?? null) : null,
    questionIds,
    responses: {},
    marked: {},
    visited: [0],
    seconds: {},
    index: 0,
    startedAt: args.now,
    endsAt: args.now + limitSecs * 1000,
    limitSecs,
    questionShownAt: args.now,
  };
  if (args.type === MockType.Topic && args.topic) return { ...live, topic: args.topic };
  return args.type === MockType.Section && args.section ? { ...live, section: args.section } : live;
}

export function isLiveRunning(live: LiveMock | null, now: number): live is LiveMock {
  return live !== null && live.endsAt > now;
}

/** Adds the time spent on the current question since it was shown. */
export function accrueTime(live: LiveMock, now: number): LiveMock {
  const t = Math.min(now, live.endsAt);
  const id = live.questionIds[live.index];
  if (id === undefined) return live;
  const spent = Math.max(0, (t - live.questionShownAt) / 1000);
  return { ...live, seconds: { ...live.seconds, [id]: (live.seconds[id] ?? 0) + spent }, questionShownAt: t };
}

export function goToQuestion(live: LiveMock, index: number, now: number): LiveMock {
  const next = accrueTime(live, now);
  const clamped = Math.max(0, Math.min(live.questionIds.length - 1, index));
  return { ...next, index: clamped, visited: next.visited.includes(clamped) ? next.visited : [...next.visited, clamped] };
}

function roundSeconds(seconds: Readonly<Record<string, number>>): Record<string, number> {
  return Object.fromEntries(Object.entries(seconds).map(([id, s]) => [id, Math.round(s * 10) / 10]));
}

/** Questions the examining body cancelled are shown but never scored. */
function scoredIds(questionIds: readonly string[], bank: Bank): string[] {
  return questionIds.filter((id) => !bank.byId.get(id)?.dropped);
}

export function finishLiveMock(live: LiveMock, exam: Pick<Exam, 'bank' | 'marking'>, now: number): MockRecord {
  const { bank, marking } = exam;
  const done = accrueTime(live, now);
  const scored = scoredIds(done.questionIds, bank);
  let right = 0;
  let wrong = 0;
  for (const id of scored) {
    const r = done.responses[id];
    if (r === undefined) continue;
    if (r === bank.byId.get(id)?.answer) right += 1;
    else wrong += 1;
  }
  const record: MockRecord = {
    id: done.id,
    type: done.type,
    setNo: done.setNo,
    startedAt: done.startedAt,
    questionIds: done.questionIds,
    responses: done.responses,
    seconds: roundSeconds(done.seconds),
    right,
    wrong,
    skipped: scored.length - right - wrong,
    net: netMarks(right, wrong, marking),
    maxMarks: scored.length * marking.right,
    usedMs: Math.min(now, done.endsAt) - done.startedAt,
    limitSecs: done.limitSecs,
  };
  if (done.topic) return { ...record, topic: done.topic };
  return done.section ? { ...record, section: done.section } : record;
}

/**
 * Keeps at most `max` records, newest first, but never drops the newest attempt of a paper set: mock papers stay
 * unlocked in practice only while an attempt is on record.
 */
export function trimMocks(mocks: readonly MockRecord[], max: number): MockRecord[] {
  if (mocks.length <= max) return [...mocks];
  const keepSet = new Set<string>();
  const seenSets = new Set<number>();
  for (const m of mocks) {
    if (m.type !== MockType.Set || m.setNo === null || seenSets.has(m.setNo)) continue;
    seenSets.add(m.setNo);
    keepSet.add(m.id);
  }
  const room = Math.max(0, max - keepSet.size);
  const others = mocks.filter((m) => !keepSet.has(m.id)).slice(0, room);
  const keep = new Set([...keepSet, ...others.map((m) => m.id)]);
  return mocks.filter((m) => keep.has(m.id));
}

export type SectionRange = { section: PaperSection; from: number; to: number };

/** Where each subject sits in a paper, when every subject is one continuous run; otherwise []. */
export function sectionRanges(questionIds: readonly string[], bank: Bank, sections: readonly PaperSection[]): SectionRange[] {
  if (!sections.length) return [];
  const groupOf = (id: string): TopicGroup | undefined => {
    const q = bank.byId.get(id);
    return q ? bank.topicByKey.get(q.topic)?.group : undefined;
  };
  const ranges: SectionRange[] = [];
  questionIds.forEach((id, i) => {
    const group = groupOf(id);
    const last = ranges[ranges.length - 1];
    if (last && last.section.group === group) {
      last.to = i;
      return;
    }
    const section = sections.find((s) => s.group === group);
    if (!section) return;
    ranges.push({ section, from: i, to: i });
  });
  const groups = ranges.map((r) => r.section.group);
  const covered = ranges.reduce((sum, r) => sum + r.to - r.from + 1, 0);
  return new Set(groups).size === groups.length && covered === questionIds.length ? ranges : [];
}

export const PaletteState = {
  Answered: 'answered',
  NotAnswered: 'not-answered',
  NotVisited: 'not-visited',
  Marked: 'marked',
  AnsweredMarked: 'answered-marked',
} as const;
export type PaletteState = (typeof PaletteState)[keyof typeof PaletteState];

export function paletteState(live: LiveMock, index: number): PaletteState {
  const id = live.questionIds[index] ?? '';
  const answered = live.responses[id] !== undefined;
  const marked = Boolean(live.marked[id]);
  if (answered && marked) return PaletteState.AnsweredMarked;
  if (marked) return PaletteState.Marked;
  if (answered) return PaletteState.Answered;
  return live.visited.includes(index) ? PaletteState.NotAnswered : PaletteState.NotVisited;
}
