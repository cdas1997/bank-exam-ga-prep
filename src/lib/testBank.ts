import { loadBank } from './bank';
import { TopicGroup, type Bank, type Marking, type PaperSpec } from './types';

export const IBPS_MARKING: Marking = { right: 1.2, wrong: 0.3 };
export const SBI_MARKING: Marking = { right: 1, wrong: 0.25 };

function rawTopic(key: string, count: number, likelyFor: (i: number) => number) {
  return {
    key,
    name: `Topic ${key}`,
    group: 'topic',
    questions: Array.from({ length: count }, (_, i) => ({
      id: `${key}${i}`,
      q: `Question ${key}${i}?`,
      options: ['w', 'x', 'y', 'z'],
      answer: 'B',
      explanation: `Because ${key}${i}.`,
      likely: likelyFor(i),
    })),
  };
}

/** A small bank for unit tests: two topics, likelihood scores 1-5. */
export function makeTestBank(perTopic = 30): Bank {
  return loadBank({ checked: 'test', exam: '2026-10-04', topics: [rawTopic('a', perTopic, (i) => (i % 5) + 1), rawTopic('b', perTopic, () => 2)] });
}

/** A bank with two full paper sets of 50: each set takes 25 questions from each of two topics, topic b first. */
export function makeSetBank(): Bank {
  const ids = (key: string, from: number): string[] => Array.from({ length: 25 }, (_, i) => `${key}${from + i}`);
  return loadBank({
    checked: 'test',
    exam: '2026-11-26',
    topics: [rawTopic('a', 50, () => 3), rawTopic('b', 50, () => 3)],
    sets: [
      [...ids('b', 0), ...ids('a', 0)],
      [...ids('b', 25), ...ids('a', 25)],
    ],
  });
}

export const SECTION_PAPER: PaperSpec = {
  questions: 12,
  seconds: 12 * 54,
  noun: 'Part-I paper',
  short: 'Part-I',
  sections: [
    { group: TopicGroup.English, name: 'English', lang: 'en', questions: 4 },
    { group: TopicGroup.GeneralStudies, name: 'GS', lang: 'bn', questions: 4 },
    { group: TopicGroup.Arithmetic, name: 'Arithmetic', lang: 'bn', questions: 4 },
  ],
};

function sectionTopic(key: string, group: string, lang: 'en' | 'bn', count: number) {
  return { ...rawTopic(key, count, () => 0), group, lang };
}

/**
 * A three-subject bank: 8 questions per subject. Mock 1 uses e0-3, g0-3, a0-3 in subject blocks; previous-year
 * paper 101 uses e4-7, g4-7, a4-7 and has a7 cancelled.
 */
export function makeSectionBank(): Bank {
  const raw = {
    checked: 'test',
    exam: '2026-12-26',
    topics: [sectionTopic('e', 'english', 'en', 8), sectionTopic('g', 'gs', 'bn', 8), sectionTopic('a', 'arithmetic', 'bn', 8)],
    sets: [
      { n: 1, kind: 'mock', label: 'Mock 1', ids: ['e0', 'e1', 'e2', 'e3', 'g0', 'g1', 'g2', 'g3', 'a0', 'a1', 'a2', 'a3'] },
      {
        n: 101,
        kind: 'pyq',
        label: 'Clerkship 2023 · Session I',
        source: { cycle: 'Clerkship 2023', date: '2024-11-16', session: 'Session I' },
        ids: ['e4', 'e5', 'e6', 'e7', 'g4', 'g5', 'g6', 'g7', 'a4', 'a5', 'a6', 'a7'],
      },
    ],
  };
  const a = raw.topics[2]?.questions[7];
  if (a) Object.assign(a, { dropped: true });
  return loadBank(raw);
}
