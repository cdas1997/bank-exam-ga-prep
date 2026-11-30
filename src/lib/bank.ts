import { MockType, SetKind, TopicGroup, type Bank, type Lang, type MockRecord, type PaperSet, type PaperSource, type Question, type Topic } from './types';

export const HOT_THRESHOLD = 4;
export const TOP_SET_SIZE = 100;
const LETTERS: readonly string[] = ['A', 'B', 'C', 'D'];

export class BankError extends Error {
  readonly code = 'bank/invalid';
}

type RawQuestion = {
  id: string;
  q: string;
  options: string[];
  answer: string;
  explanation: string;
  likely?: number;
  source?: string;
  dropped?: boolean;
};
type RawTopic = { key: string; name: string; group: string; lang?: 'en' | 'bn'; questions: unknown[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isRawQuestion(v: unknown): v is RawQuestion {
  if (!isRecord(v)) return false;
  return (
    typeof v.id === 'string' &&
    typeof v.q === 'string' &&
    typeof v.explanation === 'string' &&
    typeof v.answer === 'string' &&
    LETTERS.includes(v.answer) &&
    Array.isArray(v.options) &&
    v.options.length === 4 &&
    v.options.every((o) => typeof o === 'string') &&
    (v.likely === undefined || typeof v.likely === 'number') &&
    (v.source === undefined || typeof v.source === 'string') &&
    (v.dropped === undefined || typeof v.dropped === 'boolean')
  );
}

function isRawTopic(v: unknown): v is RawTopic {
  return (
    isRecord(v) &&
    typeof v.key === 'string' &&
    typeof v.name === 'string' &&
    typeof v.group === 'string' &&
    (v.lang === undefined || v.lang === 'en' || v.lang === 'bn') &&
    Array.isArray(v.questions)
  );
}

function toGroup(group: string): TopicGroup {
  return Object.values(TopicGroup).find((g) => g === group) ?? TopicGroup.Topic;
}

function isIdList(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

type RawSet = { n: number; kind: SetKind; label: string; source: PaperSource | null; ids: string[] };

function isPaperSource(v: unknown): v is PaperSource {
  return isRecord(v) && typeof v.cycle === 'string' && typeof v.date === 'string' && typeof v.session === 'string';
}

/** A set is either a bare id list (numbered by position) or {n, kind, label, source?, ids}. */
function toRawSet(v: unknown, i: number): RawSet {
  if (isIdList(v)) return { n: i + 1, kind: SetKind.Set, label: `Set ${i + 1}`, source: null, ids: v };
  if (
    isRecord(v) &&
    typeof v.n === 'number' &&
    Number.isInteger(v.n) &&
    v.n > 0 &&
    Object.values(SetKind).some((k) => k === v.kind) &&
    typeof v.label === 'string' &&
    isIdList(v.ids) &&
    (v.source === undefined || v.source === null || isPaperSource(v.source))
  ) {
    const kind = Object.values(SetKind).find((k) => k === v.kind) ?? SetKind.Set;
    return { n: v.n, kind, label: v.label, source: isPaperSource(v.source) ? v.source : null, ids: v.ids };
  }
  throw new BankError('The paper sets in the question bank are malformed.');
}

/** Reads the optional "sets" list: each entry is one full paper, as question ids in paper order. */
function readSets(raw: unknown, byId: Map<string, Question>): PaperSet[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new BankError('The paper sets in the question bank are malformed.');
  const used = new Set<string>();
  const numbers = new Set<number>();
  return raw.map((entry, i): PaperSet => {
    const set = toRawSet(entry, i);
    if (numbers.has(set.n)) throw new BankError(`Two paper sets share the number ${set.n}.`);
    numbers.add(set.n);
    const questions = set.ids.map((id) => {
      const q = byId.get(id);
      if (!q) throw new BankError(`${set.label} lists a question that is not in the bank.`);
      if (used.has(id)) throw new BankError(`${set.label} repeats a question from another set.`);
      used.add(id);
      q.set = set.n;
      return q;
    });
    return { n: set.n, kind: set.kind, label: set.label, source: set.source, questions };
  });
}

export function loadBank(raw: unknown): Bank {
  if (!isRecord(raw) || typeof raw.checked !== 'string' || typeof raw.exam !== 'string' || !Array.isArray(raw.topics)) {
    throw new BankError('The question bank file is malformed.');
  }
  const all: Question[] = [];
  const topics: Topic[] = [];
  for (const t of raw.topics) {
    if (!isRawTopic(t)) throw new BankError('A topic in the question bank is malformed.');
    if (t.key === 'all') throw new BankError('"all" is reserved and cannot be a topic key.');
    const lang: Lang = t.lang ?? '';
    const questions = t.questions.map((q, i): Question => {
      if (!isRawQuestion(q)) throw new BankError(`Question ${i + 1} in "${t.name}" is malformed.`);
      return {
        id: q.id,
        n: i + 1,
        topic: t.key,
        text: q.q,
        options: q.options,
        answer: LETTERS.indexOf(q.answer),
        explanation: q.explanation,
        likely: q.likely ?? 0,
        order: all.length + i,
        set: 0,
        lang,
        source: q.source ?? '',
        dropped: q.dropped ?? false,
      };
    });
    all.push(...questions);
    topics.push({ key: t.key, name: t.name, group: toGroup(t.group), lang, questions });
  }
  const top = all
    .filter((q) => q.likely > 0)
    .sort((a, b) => b.likely - a.likely || a.order - b.order)
    .slice(0, TOP_SET_SIZE);
  const byId = new Map(all.map((q) => [q.id, q]));
  if (byId.size !== all.length) throw new BankError('Two questions in the bank share the same id.');
  const sets = readSets(raw.sets, byId);
  return {
    checked: raw.checked,
    examDate: raw.exam,
    topics,
    all,
    byId,
    topicByKey: new Map(topics.map((t) => [t.key, t])),
    top,
    sets,
    setByN: new Map(sets.map((s) => [s.n, s])),
  };
}

export function isHot(q: Question): boolean {
  return q.likely >= HOT_THRESHOLD;
}

/** Numbers of the paper sets that have at least one finished attempt. */
export function attemptedSets(mocks: readonly MockRecord[]): ReadonlySet<number> {
  return new Set(mocks.filter((m) => m.type === MockType.Set && m.setNo !== null).map((m) => m.setNo ?? 0));
}

const unlockedCache = new WeakMap<Bank, Map<string, Bank>>();

/**
 * The bank as practice, Q&A and the short mocks see it: questions of a mock paper stay hidden until that paper
 * has been taken, so every mock is met fresh. Banks without mock papers come back unchanged.
 */
export function unlockedBank(bank: Bank, attempted: ReadonlySet<number>): Bank {
  const hidden = new Set(bank.sets.filter((s) => s.kind === SetKind.Mock && !attempted.has(s.n)).map((s) => s.n));
  if (!hidden.size) return bank;
  const cacheKey = [...hidden].sort((a, b) => a - b).join(',');
  const cache = unlockedCache.get(bank) ?? new Map<string, Bank>();
  unlockedCache.set(bank, cache);
  const cached = cache.get(cacheKey);
  if (cached) return cached;
  const visible = (q: Question): boolean => !hidden.has(q.set);
  const topics = bank.topics.map((t) => ({ ...t, questions: t.questions.filter(visible) }));
  const view: Bank = {
    ...bank,
    topics,
    all: bank.all.filter(visible),
    top: bank.top.filter(visible),
    topicByKey: new Map(topics.map((t) => [t.key, t])),
  };
  cache.set(cacheKey, view);
  return view;
}
