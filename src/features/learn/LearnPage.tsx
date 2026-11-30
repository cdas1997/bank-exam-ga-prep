import { Footer } from '@/components/layout/Footer';
import { PageHead } from '@/components/layout/PageHead';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { dayKey } from '@/lib/dates';
import { planToday, taskState } from '@/lib/plan';
import { percent, setStats } from '@/lib/scoring';
import type { Bank, Exam, Profile } from '@/lib/types';
import { planContext } from './planContext';
import { TaskList } from './TaskList';

type LearnPageProps = { exam: Exam; view: Bank; profile: Profile; now: number };

export function LearnPage({ exam, view, profile, now }: LearnPageProps) {
  const course = exam.course;
  if (!course) return null;
  const todayKey = dayKey(now);
  const plan = planToday(course.plan, todayKey, (task, day) => taskState(task, planContext(exam, view, profile, day, now)));
  // Before the routine starts, show its first day so the student can see what is coming.
  const firstDay = course.plan.days[0];
  const upcoming = !plan.today && firstDay && firstDay.date > todayKey ? firstDay : null;
  const shown = plan.today ?? upcoming;
  const ctx = planContext(exam, view, profile, shown, now);
  const shownTasks = shown ? shown.tasks.map((task) => ({ task, day: shown })) : [];

  return (
    <>
      <PageHead title="Learn · পড়া ও রুটিন">
        <span lang="bn">
          প্রতিটি বিষয়ের নোট: পরীক্ষায় কী আসে, নিয়ম, শর্টকাট, মনে রাখার কৌশল, আগের বছরের প্রশ্নের সমাধান আর সাধারণ ভুল। নোট পড়ে সেই বিষয়ের প্রশ্নগুলো করুন।
        </span>
      </PageHead>
      <main className="wrap stack">
        <section className="panel today stack-sm" lang="bn">
          <div className="sechead">
            <h2 className="h2">{plan.today ? `আজকের রুটিন · দিন ${plan.dayNumber}` : upcoming ? `রুটিন শুরু ${upcoming.date.slice(8).replace(/^0/, '')} ডিসেম্বর · দিন 1` : 'আজকের রুটিন'}</h2>
            <a className="small" href="#plan">
              পুরো রুটিন দেখুন →
            </a>
          </div>
          {shown ? (
            <>
              <p className="muted">
                <strong>{shown.title}</strong>
                {shown.note ? ` — ${shown.note}` : ''}
              </p>
              <TaskList tasks={shownTasks} exam={exam} ctx={ctx} />
            </>
          ) : (
            <p className="muted">{course.plan.days.length ? 'আজকের জন্য কোনো কাজ নেই। নিচের নোট থেকে যেকোনো বিষয় পড়ুন।' : 'রুটিন শীঘ্রই যোগ হবে।'}</p>
          )}
          {plan.overdue.length ? (
            <details className="overdue">
              <summary>আগের দিনের বাকি কাজ: {plan.overdue.length}টি</summary>
              <TaskList tasks={plan.overdue} exam={exam} ctx={ctx} />
            </details>
          ) : null}
        </section>
        {exam.paper.sections.map((section) => {
          const notes = course.notes.topics.filter((t) => t.group === section.group);
          return (
            <section key={section.group} className="stack-sm">
              <div className="sechead">
                <h2 className="h2" lang={section.lang || undefined}>
                  {section.name}
                </h2>
                <span className="small muted">{section.questions} marks in Part-I</span>
              </div>
              {notes.length ? (
                <ul className="topics">
                  {notes.map((n) => {
                    const topic = view.topicByKey.get(n.key);
                    const s = topic ? setStats(topic.questions, profile.answers) : null;
                    return (
                      <li key={n.key}>
                        <a className="trow" href={`#learn-${n.key}`}>
                          <span className="tname" lang={n.lang || undefined}>
                            {n.title}
                          </span>
                          <span className="tmeta" lang={n.lang || undefined}>
                            {n.summary}
                          </span>
                          <span className="hotn">
                            {n.minutes} min
                            {s && s.total ? ` · ${s.done}/${s.total}${s.done ? ` · ${percent(s.right, s.done)}%` : ''}` : ''}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState>Notes for this subject are being checked and will appear here.</EmptyState>
              )}
            </section>
          );
        })}
        <div>
          <ButtonLink href="#mocks">Go to mock tests</ButtonLink>
        </div>
        <Footer checked={course.notes.checked} note={exam.sourceNote} />
      </main>
    </>
  );
}
