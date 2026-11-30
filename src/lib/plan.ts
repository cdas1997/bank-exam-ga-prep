import { choiceOf, isAnsweredWrong } from './scoring';
import { MockType, TopicGroup, type Answers, type Bank, type MockRecord, type PlanDay, type PlanTask, type StudyPlan } from './types';

export class PlanError extends Error {
  readonly code = 'plan/invalid';
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toGroup(v: unknown): TopicGroup | null {
  return Object.values(TopicGroup).find((g) => g === v) ?? null;
}

function toTask(v: unknown): PlanTask | null {
  if (!isRecord(v)) return null;
  const practise = typeof v.practise === 'number' ? v.practise : 10;
  if ((v.kind === 'learn' || v.kind === 'drill') && typeof v.topic === 'string') return { kind: v.kind, topic: v.topic, practise };
  if (v.kind === 'paper' && typeof v.set === 'number') return { kind: 'paper', set: v.set };
  const section = toGroup(v.section);
  if (v.kind === 'section' && section) return { kind: 'section', section };
  if (v.kind === 'revise' && Array.isArray(v.topics) && v.topics.every((t) => typeof t === 'string')) return { kind: 'revise', topics: v.topics };
  return null;
}

function toDay(v: unknown, i: number): PlanDay {
  if (!isRecord(v) || typeof v.date !== 'string' || typeof v.title !== 'string' || !Array.isArray(v.tasks)) {
    throw new PlanError(`Day ${i + 1} of the routine is malformed.`);
  }
  const tasks = v.tasks.map(toTask);
  if (tasks.some((t) => t === null)) throw new PlanError(`Day ${v.date} has a malformed task.`);
  return { date: v.date, title: v.title, note: typeof v.note === 'string' ? v.note : '', tasks: tasks.filter((t): t is PlanTask => t !== null) };
}

export function loadPlan(raw: unknown): StudyPlan {
  if (!isRecord(raw) || !Array.isArray(raw.days)) throw new PlanError('The routine file is malformed.');
  return { days: raw.days.map(toDay) };
}

/** done/todo are worked out from saved progress; later = its content has not shipped yet; read = a note with no drill. */
export const TaskState = { Done: 'done', Todo: 'todo', Later: 'later', Read: 'read' } as const;
export type TaskState = (typeof TaskState)[keyof typeof TaskState];

export type PlanContext = {
  /** the bank as practice sees it (mock papers hidden until taken) */
  view: Bank;
  /** the full bank */
  bank: Bank;
  answers: Answers;
  mocks: readonly MockRecord[];
  /** notes that exist, by key */
  notes: ReadonlySet<string>;
  /** start of the plan day, ms */
  dayStart: number;
};

function answeredIn(view: Bank, topic: string, answers: Answers): { answered: number; visible: number } {
  const qs = view.topicByKey.get(topic)?.questions ?? [];
  return { answered: qs.filter((q) => choiceOf(answers, q.id) !== undefined).length, visible: qs.length };
}

/** Whether a task is done, worked out from saved answers and mocks: nothing is stored twice. */
export function taskState(task: PlanTask, ctx: PlanContext): TaskState {
  switch (task.kind) {
    case 'learn':
    case 'drill': {
      if (task.kind === 'learn' && !ctx.notes.has(task.topic)) return TaskState.Later;
      const { answered, visible } = answeredIn(ctx.view, task.topic, ctx.answers);
      if (!visible) return task.kind === 'learn' ? TaskState.Read : TaskState.Later;
      return answered >= Math.min(task.practise, visible) ? TaskState.Done : TaskState.Todo;
    }
    case 'paper':
      if (!ctx.bank.setByN.has(task.set)) return TaskState.Later;
      return ctx.mocks.some((m) => m.type === MockType.Set && m.setNo === task.set) ? TaskState.Done : TaskState.Todo;
    case 'section':
      return ctx.mocks.some((m) => m.type === MockType.Section && m.section === task.section && m.startedAt >= ctx.dayStart)
        ? TaskState.Done
        : TaskState.Todo;
    case 'revise': {
      const wrongLeft = task.topics.some((t) => (ctx.view.topicByKey.get(t)?.questions ?? []).some((q) => isAnsweredWrong(q, ctx.answers)));
      return wrongLeft ? TaskState.Todo : TaskState.Done;
    }
  }
}

export type TodayPlan = { today: PlanDay | null; dayNumber: number; overdue: { day: PlanDay; task: PlanTask }[] };

/** Today's day of the routine and the unfinished tasks of earlier days. */
export function planToday(plan: StudyPlan, todayKey: string, stateOf: (task: PlanTask, day: PlanDay) => TaskState): TodayPlan {
  const index = plan.days.findIndex((d) => d.date === todayKey);
  const before = plan.days.filter((d) => d.date < todayKey);
  const overdue = before.flatMap((day) => day.tasks.filter((task) => stateOf(task, day) === TaskState.Todo).map((task) => ({ day, task })));
  return { today: index >= 0 ? (plan.days[index] ?? null) : null, dayNumber: index + 1, overdue };
}

export function taskHref(task: PlanTask): string {
  switch (task.kind) {
    case 'learn':
      return `#learn-${task.topic}`;
    case 'drill':
      return `#set-${task.topic}`;
    case 'paper':
    case 'section':
      return '#mocks';
    case 'revise':
      return task.topics[0] ? `#set-${task.topics[0]}~wrong` : '#bank';
  }
}
