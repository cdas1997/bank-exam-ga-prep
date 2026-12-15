import { describe, expect, it } from 'vitest';
import { createLiveMock, finishLiveMock, mockLabel, topicTestQuestions, topicTestRows } from '@/lib/mock';
import { parseProfile } from '@/lib/profile';
import { ExamKey, MockType, type Exam, type LiveMock } from '@/lib/types';
import raw from './ibps-clerk-bank.json';
import { examByKey } from './index';

const LETTERS = ['A', 'B', 'C', 'D'];

function clerkExam(): Exam {
  const exam = examByKey(ExamKey.IbpsClerk);
  if (!exam) throw new Error('IBPS Clerk bank is not bundled');
  return exam;
}

function startTopic(exam: Exam, topic: string): LiveMock {
  return createLiveMock({ type: MockType.Topic, topic, bank: exam.bank, answers: {}, random: () => 0.5, now: 1_000, paper: exam.paper });
}

/** The right option's index read straight from the bank file, independent of the app's own parsing. */
function keyIndex(id: string): number {
  for (const t of raw.topics) {
    const q = t.questions.find((x) => x.id === id);
    if (q) return LETTERS.indexOf(q.answer);
  }
  throw new Error(`no question ${id}`);
}

describe('IBPS Clerk topic tests', () => {
  const exam = clerkExam();

  it('are offered for the IBPS Clerk course only', () => {
    expect(exam.topicTests).toBe(true);
    expect(examByKey(ExamKey.SbiClerk)?.topicTests).toBeFalsy();
  });

  it('cover all 15 topics, every question once, numbered as in the Q&A PDF', () => {
    const rows = topicTestRows(exam.bank);
    expect(rows).toHaveLength(15);
    let next = 1;
    rows.forEach((row, i) => {
      const file = raw.topics[i];
      expect(row.topic.key).toBe(file?.key);
      expect(row.from).toBe(next);
      expect(row.count).toBe(file?.questions.length);
      expect(row.to).toBe(next + row.count - 1);
      next += row.count;
    });
    expect(next - 1).toBe(400);
  });

  it('ask every question of the topic in the PDF order, with the time at exam pace', () => {
    for (const t of raw.topics) {
      const live = startTopic(exam, t.key);
      expect(live.questionIds).toEqual(t.questions.map((q) => q.id));
      expect(live.limitSecs).toBe(t.questions.length * 30);
      expect(live.topic).toBe(t.key);
    }
  });

  it('score every question against the answer key: all right gives full marks', () => {
    for (const t of raw.topics) {
      const live = startTopic(exam, t.key);
      const responses = Object.fromEntries(live.questionIds.map((id) => [id, keyIndex(id)]));
      const result = finishLiveMock({ ...live, responses }, exam, 2_000);
      expect(result.right).toBe(t.questions.length);
      expect(result.wrong).toBe(0);
      expect(result.net).toBeCloseTo(t.questions.length * 1.25);
      expect(result.maxMarks).toBeCloseTo(t.questions.length * 1.25);
      expect(result.topic).toBe(t.key);
    }
  });

  it('score every wrong option as wrong, with the quarter-mark penalty', () => {
    for (const t of raw.topics) {
      const live = startTopic(exam, t.key);
      const responses = Object.fromEntries(live.questionIds.map((id) => [id, (keyIndex(id) + 1) % 4]));
      const result = finishLiveMock({ ...live, responses }, exam, 2_000);
      expect(result.right).toBe(0);
      expect(result.wrong).toBe(t.questions.length);
      expect(result.net).toBeCloseTo(-t.questions.length * 0.3125);
    }
  });

  it('leave skipped questions unmarked', () => {
    const live = startTopic(exam, 'bf-rbi');
    const [first, second] = live.questionIds;
    if (!first || !second) throw new Error('empty topic');
    const result = finishLiveMock({ ...live, responses: { [first]: keyIndex(first), [second]: (keyIndex(second) + 2) % 4 } }, exam, 2_000);
    expect([result.right, result.wrong, result.skipped]).toEqual([1, 1, 38]);
    expect(result.net).toBeCloseTo(1.25 - 0.3125);
  });

  it('keep the topic when saved and read back, and are named after it', () => {
    const live = startTopic(exam, 'ca-sports');
    const record = finishLiveMock(live, exam, 2_000);
    const saved = parseProfile(JSON.parse(JSON.stringify({ answers: {}, mocks: [record], live, mode: 'practice' })), exam.knownIds);
    expect(saved.mocks[0]?.topic).toBe('ca-sports');
    expect(saved.live?.topic).toBe('ca-sports');
    expect(mockLabel(record, exam)).toBe('Topic · Sports');
  });

  it('match the bank questions the app shows', () => {
    for (const t of raw.topics) {
      const qs = topicTestQuestions(exam.bank, t.key);
      qs.forEach((q, i) => {
        const file = t.questions[i];
        expect(q.text).toBe(file?.q);
        expect(q.options).toEqual(file?.options);
        expect(q.answer).toBe(keyIndex(q.id));
      });
    }
  });
});
