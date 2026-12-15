import { describe, expect, it } from 'vitest';
import { ExamKey } from '@/lib/types';
import { BUNDLED_EXAMS, EXAMS, examByKey, loadExam } from './index';

/** Questions per topic in every SBI Clerk paper set: 27 current affairs, 16 banking, 7 static. */
const SBI_SET_MIX: Record<string, number> = {
  'ca-news': 7,
  'ca-appointments': 4,
  'ca-awards': 4,
  'ca-sports': 4,
  'ca-science': 4,
  'ca-reports': 4,
  'bf-rbi': 4,
  'bf-banking': 3,
  'bf-digital': 3,
  'bf-regulators': 3,
  'bf-budget': 3,
  'sg-banking': 3,
  'sg-geography': 2,
  'sg-general': 2,
};

/** Questions per topic in every IBPS Clerk paper set: 20 current affairs, 15 banking, 5 static. */
const IBPS_CLERK_SET_MIX: Record<string, number> = {
  'ca-national': 4,
  'ca-international': 3,
  'ca-appointments': 2,
  'ca-awards': 3,
  'ca-sports': 3,
  'ca-science': 2,
  'ca-reports': 2,
  'ca-days': 1,
  'bf-rbi': 4,
  'bf-regulators': 2,
  'bf-terms': 2,
  'bf-schemes': 3,
  'bf-economy': 3,
  'bf-intl-orgs': 1,
  'sg-static': 5,
};

describe('exam courses', () => {
  it('lists the upcoming exam first and finds a course by key', () => {
    expect(EXAMS.map((e) => e.key)).toEqual([
      ExamKey.IbpsClerk,
      ExamKey.WbpscClerk,
      ExamKey.SbiClerk,
      ExamKey.NiclAssistant,
      ExamKey.IbpsPo,
    ]);
    expect(examByKey(ExamKey.IbpsPo)?.name).toBe('IBPS PO Mains 2026');
    expect(examByKey(null)).toBeNull();
  });

  it('keeps the IBPS PO course as it was: 250 questions, 60 marks, no paper sets', () => {
    const ibps = examByKey(ExamKey.IbpsPo);
    expect(ibps?.bank.all).toHaveLength(250);
    expect(ibps?.bank.sets).toEqual([]);
    expect(ibps?.maxMarks).toBeCloseTo(60);
    expect(ibps?.marking).toEqual({ right: 1.2, wrong: 0.3 });
  });

  it('gives each course its own set of question ids', () => {
    // A question may appear word for word in both courses; progress never mixes because each course saves separately.
    for (const exam of BUNDLED_EXAMS) expect(exam.knownIds.size, exam.name).toBe(exam.bank.all.length);
  });

  describe('NICL Assistant Mains', () => {
    const nicl = examByKey(ExamKey.NiclAssistant);

    it('has the 200 imported questions in 10 topics, marked +1 / -0.25, dated 30 October 2026', () => {
      expect(nicl?.bank.all).toHaveLength(200);
      expect(nicl?.bank.topics).toHaveLength(10);
      expect(nicl?.bank.sets).toEqual([]);
      expect(nicl?.marking).toEqual({ right: 1, wrong: 0.25 });
      expect(nicl?.bank.examDate).toBe('2026-10-30');
    });

    it('keeps 80 Computer Knowledge questions in their own group', () => {
      const computer = nicl?.bank.topics.filter((t) => t.group === 'computer') ?? [];
      expect(computer.reduce((n, t) => n + t.questions.length, 0)).toBe(80);
    });
  });

  describe('IBPS Clerk Mains', () => {
    const clerk = examByKey(ExamKey.IbpsClerk);
    const bank = clerk?.bank;

    it('is the 40-question, 20-minute GA section marked +1.25 / -0.3125 out of 50, dated 27 December 2026', () => {
      expect(clerk?.paper.questions).toBe(40);
      expect(clerk?.paper.seconds).toBe(1200);
      expect(clerk?.marking).toEqual({ right: 1.25, wrong: 0.3125 });
      expect(clerk?.maxMarks).toBe(50);
      expect(bank?.examDate).toBe('2026-12-27');
    });

    it('has 400 questions in 15 topics', () => {
      expect(bank?.all).toHaveLength(400);
      expect(bank?.topics.map((t) => t.key)).toEqual(Object.keys(IBPS_CLERK_SET_MIX));
      for (const topic of bank?.topics ?? []) expect(topic.questions.length, topic.key).toBe((IBPS_CLERK_SET_MIX[topic.key] ?? 0) * 10);
    });

    it('has 10 sets of 40 that use every question exactly once, each with the same topic mix', () => {
      expect(bank?.sets.map((s) => s.questions.length)).toEqual(Array<number>(10).fill(40));
      const ids = bank?.sets.flatMap((s) => s.questions.map((q) => q.id)) ?? [];
      expect(new Set(ids).size).toBe(400);
      for (const set of bank?.sets ?? []) {
        const mix: Record<string, number> = {};
        for (const q of set.questions) mix[q.topic] = (mix[q.topic] ?? 0) + 1;
        expect(mix, `set ${set.n}`).toEqual(IBPS_CLERK_SET_MIX);
      }
    });

    it('has four distinct options and an explanation on every question', () => {
      for (const q of bank?.all ?? []) {
        expect(new Set(q.options.map((o) => o.trim().toLowerCase())).size, q.id).toBe(4);
        expect(q.explanation.length, q.id).toBeGreaterThan(20);
      }
    });
  });

  describe('SBI Clerk Mains', () => {
    const sbi = examByKey(ExamKey.SbiClerk);
    const bank = sbi?.bank;

    it('is marked +1 / -0.25 out of 50 and dated 26-27 November 2026', () => {
      expect(sbi?.marking).toEqual({ right: 1, wrong: 0.25 });
      expect(sbi?.maxMarks).toBe(50);
      expect(bank?.examDate).toBe('2026-11-26');
      expect(sbi?.endDate).toBe('2026-11-27');
    });

    it('has 400 questions in 14 topics', () => {
      expect(bank?.all).toHaveLength(400);
      expect(bank?.topics.map((t) => t.key)).toEqual(Object.keys(SBI_SET_MIX));
      for (const topic of bank?.topics ?? []) expect(topic.questions.length, topic.key).toBe((SBI_SET_MIX[topic.key] ?? 0) * 8);
    });

    it('has 8 sets of 50 that use every question exactly once', () => {
      expect(bank?.sets.map((s) => s.questions.length)).toEqual([50, 50, 50, 50, 50, 50, 50, 50]);
      const ids = bank?.sets.flatMap((s) => s.questions.map((q) => q.id)) ?? [];
      expect(new Set(ids).size).toBe(400);
    });

    it('gives every set the same topic mix', () => {
      for (const set of bank?.sets ?? []) {
        const mix: Record<string, number> = {};
        for (const q of set.questions) mix[q.topic] = (mix[q.topic] ?? 0) + 1;
        expect(mix, `set ${set.n}`).toEqual(SBI_SET_MIX);
      }
    });

    it('has four distinct options and an explanation on every question', () => {
      for (const q of bank?.all ?? []) {
        expect(new Set(q.options.map((o) => o.trim().toLowerCase())).size, q.id).toBe(4);
        expect(q.explanation.length, q.id).toBeGreaterThan(20);
      }
    });
  });

  describe('WBPSC Clerkship', () => {
    it('stays out of the main bundle until it is opened', () => {
      expect(BUNDLED_EXAMS.map((e) => e.key)).not.toContain(ExamKey.WbpscClerk);
      expect(examByKey(ExamKey.WbpscClerk)).toBeNull();
    });

    it('is a 100-question, 90-minute paper marked +1 / -0.25 with English 30, GS 40, Arithmetic 30', async () => {
      const wb = await loadExam(ExamKey.WbpscClerk);
      expect(examByKey(ExamKey.WbpscClerk)).toBe(wb);
      expect(wb.marking).toEqual({ right: 1, wrong: 0.25 });
      expect(wb.maxMarks).toBe(100);
      expect(wb.paper.seconds).toBe(5400);
      expect(wb.paper.sections.map((s) => [s.group, s.questions])).toEqual([
        ['english', 30],
        ['gs', 40],
        ['arithmetic', 30],
      ]);
      expect(wb.examDate).toBe('2026-12-26');
      expect(wb.counts).toEqual({ questions: wb.bank.all.length, sets: wb.bank.sets.length });
    });

    it('gives every mock 30 English, 40 GS and 30 Arithmetic questions, English first', async () => {
      const wb = await loadExam(ExamKey.WbpscClerk);
      for (const set of wb.bank.sets.filter((s) => s.kind === 'mock')) {
        const groups = set.questions.map((q) => wb.bank.topicByKey.get(q.topic)?.group);
        expect(groups.filter((g) => g === 'english'), set.label).toHaveLength(30);
        expect(groups.filter((g) => g === 'gs'), set.label).toHaveLength(40);
        expect(groups.filter((g) => g === 'arithmetic'), set.label).toHaveLength(30);
        expect(groups.slice(0, 30).every((g) => g === 'english'), set.label).toBe(true);
      }
      for (const set of wb.bank.sets.filter((s) => s.kind === 'pyq')) expect(set.questions, set.label).toHaveLength(100);
    });

    it('has four distinct options, an explanation and the right script on every question', async () => {
      const wb = await loadExam(ExamKey.WbpscClerk);
      for (const t of wb.bank.topics) {
        for (const q of t.questions) {
          expect(new Set(q.options.map((o) => o.trim().toLowerCase())).size, q.id).toBe(4);
          expect(q.explanation.length, q.id).toBeGreaterThan(20);
          if (t.lang === 'en') expect(/[\u0980-\u09FF]/.test(q.text + q.options.join('')), q.id).toBe(false);
        }
      }
    });

    it('routes every routine task to a topic, a note or a monthly capsule', async () => {
      const wb = await loadExam(ExamKey.WbpscClerk);
      const notes = wb.course?.notes.topics ?? [];
      for (const n of notes) expect(['english', 'gs', 'arithmetic'], n.key).toContain(n.group);
      for (const day of wb.course?.plan.days ?? []) {
        for (const task of day.tasks) {
          if (task.kind === 'drill') expect(wb.bank.topicByKey.has(task.topic), task.topic).toBe(true);
          // A learn task points at a bank topic's note or at a monthly current-affairs capsule (ca-YYYY-MM).
          if (task.kind === 'learn') expect(wb.bank.topicByKey.has(task.topic) || /^ca-\d{4}-\d{2}$/.test(task.topic), task.topic).toBe(true);
        }
      }
    });
  });
});
