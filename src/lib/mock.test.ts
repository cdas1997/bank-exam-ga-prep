import { describe, expect, it } from 'vitest';
import { attemptedSets, isHot, unlockedBank } from './bank';
import { attemptNumber, setHistory } from './analysis';
import { GA_PAPER, PaletteState, mockConfig, sectionRanges, trimMocks, accrueTime, createLiveMock, finishLiveMock, goToQuestion, mockLabel, paletteState, pickMockQuestions } from './mock';
import { IBPS_MARKING, SBI_MARKING, SECTION_PAPER, makeSectionBank, makeSetBank, makeTestBank } from './testBank';
import { MockType, TopicGroup } from './types';

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

describe('mock tests', () => {
  const bank = makeTestBank(40);

  it('draws 50 distinct questions for a full mock, about 70% high-chance', () => {
    const picked = pickMockQuestions({ type: MockType.Full, bank, answers: {}, random: seeded(7), paper: GA_PAPER });
    expect(picked).toHaveLength(50);
    expect(new Set(picked.map((q) => q.id)).size).toBe(50);
    expect(picked.filter(isHot).length).toBe(Math.min(35, bank.all.filter(isHot).length));
  });

  it('builds a weak-areas mock that starts with past mistakes', () => {
    const answers = { a0: [0, 1] as const, a1: [3, 1] as const, b0: [0, 1] as const };
    const picked = pickMockQuestions({ type: MockType.Weak, bank, answers, random: seeded(3), paper: GA_PAPER });
    expect(picked).toHaveLength(mockConfig(GA_PAPER).weak.questions);
    expect(picked.map((q) => q.id)).toEqual(expect.arrayContaining(['a0', 'a1', 'b0']));
  });

  it('times each question and marks the result the IBPS way', () => {
    const start = 1_000_000;
    let live = createLiveMock({ type: MockType.Quick, bank, answers: {}, random: seeded(11), paper: GA_PAPER, now: start });
    const [first = '', second = ''] = live.questionIds;
    live = { ...live, responses: { [first]: 1, [second]: 0 } };
    live = goToQuestion(live, 1, start + 30_000);
    live = accrueTime(live, start + 50_000);
    expect(live.seconds[first]).toBeCloseTo(30);
    expect(live.seconds[second]).toBeCloseTo(20);
    expect(paletteState(live, 0)).toBe(PaletteState.Answered);
    expect(paletteState(live, 5)).toBe(PaletteState.NotVisited);
    const record = finishLiveMock(live, { bank, marking: IBPS_MARKING }, start + 60_000);
    expect(record.setNo).toBeNull();
    expect(record.right).toBe(1);
    expect(record.wrong).toBe(1);
    expect(record.skipped).toBe(18);
    expect(record.net).toBeCloseTo(0.9);
    expect(record.maxMarks).toBeCloseTo(24);
  });

  it('never counts time past the end of the clock', () => {
    const live = createLiveMock({ type: MockType.Quick, bank, answers: {}, random: seeded(5), paper: GA_PAPER, now: 0 });
    const record = finishLiveMock(live, { bank, marking: IBPS_MARKING }, 10 * 60 * 60 * 1000);
    expect(record.usedMs).toBe(mockConfig(GA_PAPER).quick.seconds * 1000);
  });
});

describe('full paper sets', () => {
  const bank = makeSetBank();
  const exam = { bank, marking: SBI_MARKING };

  function takeSet(setNo: number, now: number, wrongCount: number) {
    let live = createLiveMock({ type: MockType.Set, setNo, bank, answers: {}, random: seeded(1), paper: GA_PAPER, now });
    const responses = Object.fromEntries(live.questionIds.map((id, i) => [id, i < wrongCount ? 0 : 1]));
    live = { ...live, responses };
    return finishLiveMock(live, exam, now + 20 * 60_000);
  }

  it('gives the same 50 questions in paper order with a 35-minute clock', () => {
    const first = createLiveMock({ type: MockType.Set, setNo: 2, bank, answers: {}, random: seeded(1), paper: GA_PAPER, now: 0 });
    const again = createLiveMock({ type: MockType.Set, setNo: 2, bank, answers: { b25: [0, 1] }, random: seeded(99), paper: GA_PAPER, now: 5 });
    expect(first.questionIds).toHaveLength(50);
    expect(first.questionIds).toEqual(bank.sets[1]?.questions.map((q) => q.id));
    expect(again.questionIds).toEqual(first.questionIds);
    expect(first.setNo).toBe(2);
    expect(first.limitSecs).toBe(35 * 60);
    expect(mockLabel(first, { bank, paper: GA_PAPER })).toBe('Set 2');
  });

  it('has nothing to draw for a set the bank does not have', () => {
    expect(pickMockQuestions({ type: MockType.Set, setNo: 9, bank, answers: {}, random: seeded(1), paper: GA_PAPER })).toEqual([]);
  });

  it('marks a set the SBI way: +1 right, -0.25 wrong, out of 50', () => {
    const record = takeSet(1, 1_000, 10);
    expect(record.right).toBe(40);
    expect(record.wrong).toBe(10);
    expect(record.net).toBeCloseTo(37.5);
    expect(record.maxMarks).toBe(50);
  });

  it('saves every reattempt and reports the best and the latest score', () => {
    const first = takeSet(1, 1_000, 20);
    const other = takeSet(2, 2_000, 0);
    const second = takeSet(1, 3_000, 4);
    const mocks = [second, other, first];
    expect(setHistory(mocks, 1)).toEqual({ attempts: 2, best: 45, last: 45 });
    expect(setHistory([first, other, second], 1).last).toBe(25);
    expect(setHistory(mocks, 2)).toEqual({ attempts: 1, best: 50, last: 50 });
    expect(setHistory(mocks, 3)).toEqual({ attempts: 0, best: null, last: null });
    expect(attemptNumber(first, mocks)).toBe(1);
    expect(attemptNumber(second, mocks)).toBe(2);
    expect(attemptNumber(other, mocks)).toBe(1);
  });
});

describe('multi-subject papers', () => {
  const bank = makeSectionBank();
  const exam = { bank, marking: SBI_MARKING, paper: SECTION_PAPER };

  it('reads labelled mock and previous-year sets and keeps a mock hidden from practice until it is taken', () => {
    expect(bank.sets.map((s) => [s.n, s.kind, s.label])).toEqual([
      [1, 'mock', 'Mock 1'],
      [101, 'pyq', 'Clerkship 2023 · Session I'],
    ]);
    const before = unlockedBank(bank, attemptedSets([]));
    expect(before.all.map((q) => q.id)).not.toContain('e0');
    expect(before.all.map((q) => q.id)).toContain('e4');
    expect(before.byId.get('e0')).toBeDefined();
    const live = createLiveMock({ type: MockType.Set, setNo: 1, bank, answers: {}, random: seeded(1), paper: SECTION_PAPER, now: 0 });
    const record = finishLiveMock(live, exam, 60_000);
    expect(unlockedBank(bank, attemptedSets([record])).all.map((q) => q.id)).toContain('e0');
    const gaBank = makeSetBank();
    expect(unlockedBank(gaBank, attemptedSets([]))).toBe(gaBank);
  });

  it('finds each subject as one run of the paper', () => {
    const ids = bank.setByN.get(1)?.questions.map((q) => q.id) ?? [];
    expect(sectionRanges(ids, bank, SECTION_PAPER.sections).map((r) => [r.section.group, r.from, r.to])).toEqual([
      ['english', 0, 3],
      ['gs', 4, 7],
      ['arithmetic', 8, 11],
    ]);
    expect(sectionRanges(['e0', 'g0', 'e1'], bank, SECTION_PAPER.sections)).toEqual([]);
    expect(sectionRanges(ids, bank, [])).toEqual([]);
  });

  it('times a paper at the real pace and never marks a cancelled question', () => {
    const live = createLiveMock({ type: MockType.Set, setNo: 101, bank, answers: {}, random: seeded(1), paper: SECTION_PAPER, now: 0 });
    expect(live.limitSecs).toBe(12 * 54);
    const responses = Object.fromEntries(live.questionIds.map((id) => [id, 1]));
    const record = finishLiveMock({ ...live, responses }, exam, 1000);
    expect(record.right).toBe(11);
    expect(record.wrong).toBe(0);
    expect(record.skipped).toBe(0);
    expect(record.maxMarks).toBe(11);
    expect(mockLabel(record, exam)).toBe('Clerkship 2023 · Session I');
  });

  it('builds a sectional test from one subject, without untaken mock questions or cancelled ones', () => {
    const live = createLiveMock({ type: MockType.Section, section: TopicGroup.Arithmetic, bank: unlockedBank(bank, new Set()), answers: {}, random: seeded(2), paper: SECTION_PAPER, now: 0 });
    expect([...live.questionIds].sort()).toEqual(['a4', 'a5', 'a6']);
    expect(live.section).toBe(TopicGroup.Arithmetic);
    expect(live.limitSecs).toBe(3 * 54);
    const all = createLiveMock({ type: MockType.Section, section: TopicGroup.Arithmetic, bank, answers: {}, random: seeded(2), paper: SECTION_PAPER, now: 0 });
    expect(all.questionIds).toHaveLength(4);
    expect(mockLabel({ type: MockType.Section, setNo: null, section: TopicGroup.Arithmetic }, exam)).toBe('Sectional · Arithmetic');
  });
});

describe('mock history', () => {
  it('drops the oldest records but keeps the latest attempt of every paper set', () => {
    const rec = (id: string, type: MockType, setNo: number | null) => ({ id, type, setNo, startedAt: 0, questionIds: [], responses: {}, seconds: {}, right: 0, wrong: 0, skipped: 0, net: 0, maxMarks: 0, usedMs: 0, limitSecs: 0 });
    const mocks = [rec('q3', MockType.Quick, null), rec('q2', MockType.Quick, null), rec('s1b', MockType.Set, 1), rec('q1', MockType.Quick, null), rec('s1a', MockType.Set, 1), rec('s2', MockType.Set, 2)];
    expect(trimMocks(mocks, 10).map((m) => m.id)).toEqual(mocks.map((m) => m.id));
    expect(trimMocks(mocks, 3).map((m) => m.id)).toEqual(['q3', 's1b', 's2']);
  });
});
