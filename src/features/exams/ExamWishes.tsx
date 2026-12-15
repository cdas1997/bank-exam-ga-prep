import { useEffect, useRef, type CSSProperties } from 'react';
import { examPhase, phaseLabel } from '@/lib/dates';
import type { ExamInfo } from '@/lib/types';

type ExamWishesProps = { exam: ExamInfo; user: string; now: number; onClose: () => void };

const HEART = 'M12 21C12 21 3 14.6 3 8.6 3 5.5 5.4 3.2 8.2 3.2c1.7 0 3 .9 3.8 2.2.8-1.3 2.1-2.2 3.8-2.2 2.8 0 5.2 2.3 5.2 5.4 0 6-9 12.4-9 12.4Z';
const STAR = 'M32 6 39.6 22.6 57.7 24.6 44.2 36.8 48 54.6 32 45.5 16 54.6 19.8 36.8 6.3 24.6 24.4 22.6Z';
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
const CONFETTI_COLORS = ['#2944AE', '#E1A23A', '#1B7A44', '#D9730D', '#93A8F6', '#6A3D9E'];
const HEART_COLORS = ['#E0457B', '#F28AB2', '#C2185B'];

type Piece = { id: number; kind: 'bit' | 'heart'; style: CSSProperties };

const PIECES: readonly Piece[] = [
  ...Array.from({ length: 18 }, (_, i): Piece => ({
    id: i,
    kind: 'bit',
    style: {
      left: `${((i * 53 + 17) % 94) + 2}%`,
      width: i % 3 === 0 ? 10 : 7,
      height: i % 2 === 0 ? 14 : 8,
      borderRadius: i % 4 === 0 ? '50%' : 2,
      background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      animationDelay: `${(1.6 + (i % 6) * 0.18 + Math.floor(i / 6) * 0.35).toFixed(2)}s`,
    },
  })),
  ...Array.from({ length: 10 }, (_, i): Piece => ({
    id: 100 + i,
    kind: 'heart',
    style: {
      left: `${((i * 71 + 40) % 90) + 4}%`,
      width: 12 + (i % 3) * 4,
      height: 12 + (i % 3) * 4,
      color: HEART_COLORS[i % HEART_COLORS.length],
      animationDelay: `${(1.9 + i * 0.22).toFixed(2)}s`,
    },
  })),
];

const FLOATERS = [
  { left: '8%', size: 12, delay: '1.5s', color: '#E0457B' },
  { left: '26%', size: 9, delay: '1.9s', color: '#F28AB2' },
  { left: '50%', size: 11, delay: '2.3s', color: '#E0457B' },
  { left: '70%', size: 8, delay: '1.7s', color: '#F28AB2' },
  { left: '86%', size: 10, delay: '2.6s', color: '#C2185B' },
];

const TIPS = ['Revise the high-chance questions first', 'Stay calm on the day and trust your practice'];

function firstName(user: string): string {
  return user.split(' ')[0] ?? user;
}

function dateParts(iso: string): { month: string; day: string; weekday: string } {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    month: date.toLocaleDateString('en-IN', { month: 'short' }),
    day: String(d),
    weekday: date.toLocaleDateString('en-IN', { weekday: 'long' }),
  };
}

/** The once-only greeting a student sees the first time they open a course. */
export function ExamWishes({ exam, user, now, onClose }: ExamWishesProps) {
  const startRef = useRef<HTMLButtonElement>(null);
  const phase = examPhase(exam.examDate, exam.endDate, now);
  const date = dateParts(exam.examDate);
  const { paper, marking, counts } = exam;
  const paperLine = `${paper.noun}: ${paper.questions} questions, ${paper.questions * marking.right} marks, ${paper.seconds / 60} minutes`;
  const tips = [`Take one ${paper.questions}-question set a day, all ${counts.sets} before the exam`, ...TIPS];

  useEffect(() => {
    startRef.current?.focus();
    const handleKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div className="wish">
      <div className="wish-dim" />
      <div className="wish-fall" aria-hidden="true">
        {PIECES.map((p) =>
          p.kind === 'bit' ? (
            <span key={p.id} className="wish-bit" style={p.style} />
          ) : (
            <svg key={p.id} className="wish-bit" viewBox="0 0 24 24" style={p.style}>
              <path d={HEART} fill="currentColor" />
            </svg>
          ),
        )}
      </div>
      <div className="wish-scroll">
        <div className="wish-card" role="dialog" aria-modal="true" aria-labelledby="wish-title">
          <div className="wish-badge" aria-hidden="true">
            <svg className="wish-rays" viewBox="0 0 120 120">
              {RAYS.map((deg) => (
                <line key={deg} x1="60" y1="4" x2="60" y2="16" transform={`rotate(${deg} 60 60)`} />
              ))}
            </svg>
            <div className="wish-disc">
              <svg viewBox="0 0 64 64" width="48" height="48">
                <path className="wish-star" d={STAR} />
              </svg>
            </div>
          </div>
          <p className="wish-kicker wish-in wish-d1">
            {exam.name}
          </p>
          <h1 id="wish-title" className="wish-title wish-in wish-d2">
            All the best, {firstName(user)}!
          </h1>
          <div className="wish-love">
            <div className="wish-floaters" aria-hidden="true">
              {FLOATERS.map((f) => (
                <svg key={f.left} className="wish-floater" viewBox="0 0 24 24" width={f.size} height={f.size} style={{ left: f.left, animationDelay: f.delay }}>
                  <path d={HEART} fill={f.color} />
                </svg>
              ))}
            </div>
            <svg className="wish-heart" aria-hidden="true" viewBox="0 0 24 24" width="58" height="58">
              <path className="wish-heart-fill" d={HEART} />
              <path className="wish-heart-line" d={HEART} />
            </svg>
            <p className="wish-love-text">With love, always cheering for you</p>
          </div>
          <div className="wish-facts">
            <div className="wish-cal" aria-label={`Exam on ${date.weekday}, ${date.day} ${date.month}`}>
              <div className="wish-cal-month">{date.month}</div>
              <div className="wish-cal-day">{date.day}</div>
              <div className="wish-cal-week">{date.weekday}</div>
            </div>
            <div className="wish-count wish-in wish-d3">
              <div className="wish-count-big">{phase ? phaseLabel(phase) : exam.dateLabel}</div>
              <div className="wish-count-note">{paperLine}</div>
            </div>
          </div>
          <ul className="wish-tips wish-in wish-d4">
            {tips.map((tip) => (
              <li key={tip}>
                <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18">
                  <path d="M4 10.5 8.2 14.5 16 6" />
                </svg>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
          <button ref={startRef} type="button" className="btn btn-primary wish-start wish-in wish-d5" onClick={onClose}>
            Start preparing
          </button>
        </div>
      </div>
    </div>
  );
}
