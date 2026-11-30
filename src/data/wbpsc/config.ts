import { defineInfo, type ExamConfig } from '@/data/define';
import { ExamKey, TopicGroup, type ExamInfo, type Marking, type PaperSpec } from '@/lib/types';
import summary from './summary.json';

/** Advertisement 12/2024, "Deduction of marks": 0.25 for each wrong answer. */
export const WBPSC_MARKING: Marking = { right: 1, wrong: 0.25 };

/** Part-I: 100 questions in 90 minutes; English 30, General Studies 40, Arithmetic 30. */
export const WBPSC_PAPER: PaperSpec = {
  questions: 100,
  seconds: 90 * 60,
  noun: 'Part-I paper',
  short: 'Part-I',
  sections: [
    { group: TopicGroup.English, name: 'English', lang: 'en', questions: 30 },
    { group: TopicGroup.GeneralStudies, name: 'সাধারণ জ্ঞান', lang: 'bn', questions: 40 },
    { group: TopicGroup.Arithmetic, name: 'পাটিগণিত', lang: 'bn', questions: 30 },
  ],
};

export const WBPSC_CONFIG: ExamConfig = {
  key: ExamKey.WbpscClerk,
  name: 'WBPSC Clerkship 2026',
  brand: 'WBPSC Clerkship Prep',
  body: 'WBPSC',
  section: 'Part-I: English, General Studies and Arithmetic',
  dateLabel: '26 & 27 Dec 2026',
  endDate: '2026-12-27',
  syllabus: 'English, General Studies and Arithmetic',
  rankedAgainst: 'the official 2019 and 2023 Clerkship Part-I papers',
  examDayTip: 'Exam day. Read your recall cards and your mistakes once, then stop and rest. English first, then GS, then Arithmetic.',
  fullMockBlurb: '100 questions in 90 minutes: English 30, General Studies 40, Arithmetic 30.',
  cardBlurb:
    'Part-I in Bengali and English: study notes, the official previous-year papers, 15 full mocks of 100 questions, sectional tests and a day-by-day routine.',
  sourceNote:
    'Previous-year questions are from the official WBPSC papers and answer keys. Current affairs carry their source and date; every answer was checked independently before it was added.',
  guide: [
    {
      title: 'Follow today’s routine',
      note: 'Open Learn: each day lists the notes to read, the drills to answer and the mock to take.',
    },
    {
      title: 'Read a topic, then answer its drill',
      note: 'Every note ends in previous-year questions on that topic. A topic counts as done when its drill is answered.',
    },
    {
      title: 'Take one full mock a day from the second week',
      note: '100 questions in 90 minutes, marked +1 / −0.25. Review every wrong answer before the next mock.',
    },
    {
      title: 'Come back here to see what to fix',
      note: 'Your score by subject and topic, your pace, and the marks you lose to wrong guesses.',
    },
  ],
  marking: WBPSC_MARKING,
  paper: WBPSC_PAPER,
  pdf: { prefix: 'wbpsc', title: 'WBPSC Clerkship Part-I', per: 'section' },
};

/** Known before the course's questions download; summary.json is written by scripts/build_wbpsc_bank.py. */
export const WBPSC_INFO: ExamInfo = defineInfo(WBPSC_CONFIG, summary.examDate, { questions: summary.questions, sets: summary.sets });
