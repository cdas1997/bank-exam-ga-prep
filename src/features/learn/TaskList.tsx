import { TaskState, taskHref, type PlanContext, taskState } from '@/lib/plan';
import type { Exam, PlanDay, PlanTask } from '@/lib/types';
import { taskText } from './taskText';

type TaskListProps = { tasks: readonly { task: PlanTask; day: PlanDay }[]; exam: Exam; ctx: PlanContext };

const STATE_TEXT: Record<TaskState, string> = {
  [TaskState.Done]: 'হয়েছে',
  [TaskState.Todo]: 'বাকি',
  [TaskState.Later]: 'শীঘ্রই আসছে',
  [TaskState.Read]: 'পড়ুন',
};

/** Planned tasks with their state, worked out from saved answers and mocks. */
export function TaskList({ tasks, exam, ctx }: TaskListProps) {
  return (
    <ul className="tasks" lang="bn">
      {tasks.map(({ task, day }) => {
        const state = taskState(task, ctx);
        const text = taskText(task, exam);
        return (
          <li key={`${day.date}-${text}`} className={`task is-${state}`}>
            <span className="task-mark" aria-hidden="true">
              {state === TaskState.Done ? '✓' : ''}
            </span>
            {state === TaskState.Later ? <span className="task-text">{text}</span> : (
              <a className="task-text" href={taskHref(task)}>
                {text}
              </a>
            )}
            <span className="task-state">{STATE_TEXT[state]}</span>
          </li>
        );
      })}
    </ul>
  );
}
