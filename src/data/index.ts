import { loadBank } from '@/lib/bank';
import { ExamKey, type Exam, type ExamInfo } from '@/lib/types';
import ibpsPoRaw from './bank.json';
import { defineExam } from './define';
import niclRaw from './nicl-bank.json';
import sbiClerkRaw from './sbi-clerk-bank.json';
import { WBPSC_INFO } from './wbpsc/config';

const sbiClerk = defineExam(
  {
    key: ExamKey.SbiClerk,
    name: 'SBI Clerk Mains 2026',
    brand: 'SBI Clerk GA Prep',
    body: 'SBI',
    section: 'General / Financial Awareness',
    dateLabel: '26 & 27 Nov 2026 (tentative)',
    endDate: '2026-11-27',
    syllabus: 'Current Affairs, Banking & Financial Awareness and Static GK',
    rankedAgainst: 'the questions recalled from the October 2026 SBI Clerk Mains and other 2026 bank exams',
    examDayTip: 'Exam day. Read your mistakes once in Revision mode, then stop and rest.',
    guide: [
      {
        title: 'Take one or two full sets a day',
        note: '8 sets of 50 questions, 35 minutes each, with the topic mix of the real section. Reattempt any set you score low on.',
      },
      {
        title: 'Review every wrong and skipped question',
        note: 'Each answer comes with the key fact and the facts an examiner could ask next.',
      },
      {
        title: 'Read the Q&A topic by topic',
        note: 'All 400 questions with answers, to read like a revision book or print as a PDF.',
      },
      {
        title: 'Come back here to see what to fix',
        note: 'Weak topics, your pace, and the marks you lose to wrong guesses.',
      },
    ],
    marking: { right: 1, wrong: 0.25 },
    pdf: { prefix: 'sbi-clerk-ga-qa', title: 'SBI Clerk Mains GA Q and A' },
  },
  loadBank(sbiClerkRaw),
);

const niclAssistant = defineExam(
  {
    key: ExamKey.NiclAssistant,
    name: 'NICL Assistant Mains 2026',
    brand: 'NICL Assistant Prep',
    body: 'NICL',
    section: 'General Awareness & Computer Knowledge',
    dateLabel: '30 Oct 2026',
    endDate: '2026-10-30',
    syllabus: 'General Awareness, Insurance and Computer Knowledge',
    rankedAgainst: 'the NICL Assistant Mains 2026 pattern',
    examDayTip: 'Exam day. Read the Insurance and Computer topics once in Revision mode, then stop and rest.',
    fullMockBlurb: '50 questions drawn from General Awareness, Insurance and Computer Knowledge, against a 35-minute clock.',
    guide: [
      {
        title: 'Practise topic by topic',
        note: '120 General Awareness and Insurance questions and 80 Computer Knowledge questions, each with an explanation.',
      },
      {
        title: 'Take a full mock every day',
        note: '50 questions in 35 minutes, marked +1 / −0.25. Your score trend appears below.',
      },
      {
        title: 'Read the Q&A before the exam',
        note: 'All 200 questions with answers, topic by topic, or printed as a PDF.',
      },
      {
        title: 'Come back here to see what to fix',
        note: 'Weak topics, your pace, and the marks you lose to wrong guesses.',
      },
    ],
    marking: { right: 1, wrong: 0.25 },
    pdf: { prefix: 'nicl-ga-qa', title: 'NICL Assistant Mains Q and A' },
  },
  loadBank(niclRaw),
);

const ibpsPo = defineExam(
  {
    key: ExamKey.IbpsPo,
    name: 'IBPS PO Mains 2026',
    brand: 'PO Mains GA Prep',
    body: 'IBPS',
    section: 'General, Economy & Banking Awareness',
    dateLabel: '4 Oct 2026',
    endDate: '2026-10-04',
    syllabus: 'General, Economy, Banking, Digital & Financial Awareness',
    rankedAgainst: 'past IBPS PO Mains papers and 2026 bank exams',
    examDayTip: 'Exam day. Skim the September set in Revision mode, then stop and rest.',
    guide: [
      {
        title: 'Practise the Top 100 first',
        note: 'The questions ranked most likely to appear, from past IBPS PO Mains papers and 2026 bank exams.',
      },
      {
        title: 'Then the month sets, newest first',
        note: 'Most GA questions are current affairs from the last three to five months.',
      },
      {
        title: 'Take a full mock every day from here',
        note: '50 questions in 35 minutes, marked the IBPS way. Your score trend appears below.',
      },
      {
        title: 'Come back here to see what to fix',
        note: 'Weak topics, your pace, and the marks you lose to wrong guesses.',
      },
    ],
    marking: { right: 1.2, wrong: 0.3 },
    pdf: { prefix: 'po-mains-ga-qa', title: 'PO Mains GA Q and A' },
  },
  loadBank(ibpsPoRaw),
);

/** Courses whose questions ship in the main bundle. */
export const BUNDLED_EXAMS: readonly Exam[] = [sbiClerk, niclAssistant, ibpsPo];

/** Latest exam first. */
export const EXAMS: readonly ExamInfo[] = [WBPSC_INFO, ...BUNDLED_EXAMS];

const loaded = new Map<ExamKey, Exam>(BUNDLED_EXAMS.map((e) => [e.key, e]));

/** Courses kept out of the main bundle and downloaded when opened. */
const LAZY: Partial<Record<ExamKey, () => Promise<Exam>>> = {
  [ExamKey.WbpscClerk]: async () => (await import('./wbpsc/content')).wbpscClerk,
};

export function examInfoByKey(key: ExamKey | null): ExamInfo | null {
  return EXAMS.find((e) => e.key === key) ?? null;
}

/** A course whose questions are already in memory; null while a downloaded course is still loading. */
export function examByKey(key: ExamKey | null): Exam | null {
  return key ? (loaded.get(key) ?? null) : null;
}

const pending = new Map<ExamKey, Promise<Exam>>();

export function loadExam(key: ExamKey): Promise<Exam> {
  const ready = loaded.get(key);
  if (ready) return Promise.resolve(ready);
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;
  const load = LAZY[key];
  if (!load) return Promise.reject(new Error(`No course is registered for ${key}.`));
  const promise = load()
    .then((exam) => {
      loaded.set(key, exam);
      return exam;
    })
    .finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}
