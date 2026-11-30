import { GA_PAPER } from '@/lib/mock';
import type { Bank, Course, Exam, ExamInfo } from '@/lib/types';

export type ExamConfig = Omit<ExamInfo, 'maxMarks' | 'paper' | 'examDate' | 'counts'> & { paper?: ExamInfo['paper'] };

/** The course as the picker sees it before its questions load. Papers default to the 35-minute GA section. */
export function defineInfo(config: ExamConfig, examDate: string, counts: ExamInfo['counts']): ExamInfo {
  const paper = config.paper ?? GA_PAPER;
  return { ...config, paper, maxMarks: paper.questions * config.marking.right, examDate, counts };
}

/** A loaded course. */
export function defineExam(config: ExamConfig, bank: Bank, course: Course | null = null): Exam {
  const info = defineInfo(config, bank.examDate, { questions: bank.all.length, sets: bank.sets.length });
  return { ...info, bank, knownIds: new Set(bank.byId.keys()), course };
}
