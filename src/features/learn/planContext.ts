import { startOfDay } from '@/lib/dates';
import type { PlanContext } from '@/lib/plan';
import type { Bank, Exam, PlanDay, Profile } from '@/lib/types';

/** What the routine's tasks are judged against; `day` sets when a sectional test counts. */
export function planContext(exam: Exam, view: Bank, profile: Profile, day: PlanDay | null, now: number): PlanContext {
  const [y, m, d] = (day?.date ?? '').split('-').map(Number);
  const dayStart = y && m && d ? new Date(y, m - 1, d).getTime() : startOfDay(now);
  return {
    view,
    bank: exam.bank,
    answers: profile.answers,
    mocks: profile.mocks,
    notes: new Set(exam.course?.notes.topics.map((t) => t.key) ?? []),
    dayStart,
  };
}
