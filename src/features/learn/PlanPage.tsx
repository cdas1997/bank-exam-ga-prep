import { PageHead } from '@/components/layout/PageHead';
import { EmptyState } from '@/components/ui/EmptyState';
import { dayKey } from '@/lib/dates';
import type { Bank, Exam, Profile } from '@/lib/types';
import { planContext } from './planContext';
import { TaskList } from './TaskList';

type PlanPageProps = { exam: Exam; view: Bank; profile: Profile; now: number };

function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('bn-IN', { weekday: 'short', day: 'numeric', month: 'long', numberingSystem: 'latn' });
}

export function PlanPage({ exam, view, profile, now }: PlanPageProps) {
  const days = exam.course?.plan.days ?? [];
  const today = dayKey(now);
  return (
    <>
      <PageHead title="রুটিন · Study routine">
        <span lang="bn">
          দিনে ৪–৫ ঘণ্টার রুটিন, পরীক্ষার আগের দিন পর্যন্ত। প্রতিটি কাজ নিজে থেকেই “হয়েছে” হয়ে যায় যখন আপনি সেই প্রশ্নগুলো করেন বা মক দেন।
        </span>
      </PageHead>
      <main className="wrap stack" lang="bn">
        {days.length ? (
          days.map((day, i) => (
            <section key={day.date} className={`panel planday stack-sm${day.date === today ? ' is-today' : ''}${day.date < today ? ' is-past' : ''}`} id={`day-${day.date}`}>
              <div className="sechead">
                <h2 className="h2">
                  দিন {i + 1} · {dayLabel(day.date)}
                  {day.date === today ? ' · আজ' : ''}
                </h2>
              </div>
              <p className="muted">
                <strong>{day.title}</strong>
                {day.note ? ` — ${day.note}` : ''}
              </p>
              <TaskList tasks={day.tasks.map((task) => ({ task, day }))} exam={exam} ctx={planContext(exam, view, profile, day, now)} />
            </section>
          ))
        ) : (
          <EmptyState>The routine is being prepared and will appear here.</EmptyState>
        )}
      </main>
    </>
  );
}
