import type { Answers, Marking, PaperSpec, Question } from './types';

/** Seconds per question in the real paper: 42 for the 35-minute GA section, 54 for a 100-question 90-minute paper. */
export function paperPace(paper: Pick<PaperSpec, 'questions' | 'seconds'>): number {
  return paper.seconds / paper.questions;
}

export type SetStats = { right: number; wrong: number; done: number; total: number };

export function choiceOf(answers: Answers, id: string): number | undefined {
  return answers[id]?.[0];
}

export function isAnsweredWrong(q: Question, answers: Answers): boolean {
  const choice = choiceOf(answers, q.id);
  return choice !== undefined && choice !== q.answer;
}

export function setStats(questions: readonly Question[], answers: Answers): SetStats {
  let right = 0;
  let wrong = 0;
  for (const q of questions) {
    const choice = choiceOf(answers, q.id);
    if (choice === undefined) continue;
    if (choice === q.answer) right += 1;
    else wrong += 1;
  }
  return { right, wrong, done: right + wrong, total: questions.length };
}

export function netMarks(right: number, wrong: number, marking: Marking): number {
  return right * marking.right - wrong * marking.wrong;
}

/** "+1.2 for a right answer, −0.30 for a wrong one" style figures: marks without padding, the penalty to two places. */
export function describeMarking(marking: Marking): { right: string; wrong: string; penalty: string } {
  return { right: formatPlain(marking.right), wrong: marking.wrong.toFixed(2), penalty: penaltyPhrase(marking) };
}

/** The penalty as a share of a right answer: "a quarter", "a third", or nothing for papers without negative marking. */
function penaltyPhrase({ right, wrong }: Marking): string {
  if (!wrong) return 'nothing';
  const share = wrong / right;
  if (Math.abs(share - 0.25) < 1e-9) return 'a quarter';
  if (Math.abs(share - 1 / 3) < 1e-6) return 'a third';
  if (Math.abs(share - 0.5) < 1e-9) return 'half';
  return `${formatPlain(share * 100)}%`;
}

/** A whole-paper figure without padding: 50, 60, 1.2. */
export function formatPlain(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function percent(part: number, whole: number): number {
  return whole ? Math.round((part * 100) / whole) : 0;
}

export function formatMarks(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2);
}

export const Strength = { Strong: 'strong', Average: 'average', Weak: 'weak', Early: 'early', None: 'none' } as const;
export type Strength = (typeof Strength)[keyof typeof Strength];

export const MIN_ATTEMPTS_TO_JUDGE = 3;

export function strengthOf(stats: SetStats): Strength {
  if (!stats.done) return Strength.None;
  if (stats.done < MIN_ATTEMPTS_TO_JUDGE) return Strength.Early;
  const accuracy = stats.right / stats.done;
  if (accuracy >= 0.75) return Strength.Strong;
  if (accuracy >= 0.5) return Strength.Average;
  return Strength.Weak;
}
