import { Button } from '@/components/ui/Button';
import { setHistory } from '@/lib/analysis';
import { formatClock } from '@/lib/dates';
import { setSeconds } from '@/lib/mock';
import { formatMarks, formatPlain } from '@/lib/scoring';
import type { MockRecord, PaperSet, PaperSpec } from '@/lib/types';

type SetGridProps = {
  sets: readonly PaperSet[];
  mocks: readonly MockRecord[];
  maxMarks: number;
  paper: PaperSpec;
  disabled: boolean;
  onStart: (setNo: number) => void;
};

function formatPaperDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function SetGrid({ sets, mocks, maxMarks, paper, disabled, onStart }: SetGridProps) {
  return (
    <div className="setgrid">
      {sets.map((set) => {
        const history = setHistory(mocks, set.n);
        const taken = history.attempts > 0;
        return (
          <div key={set.n} className={`setcard${taken ? ' is-taken' : ''}`}>
            <h3>{set.label}</h3>
            {set.source ? <span className="small muted">Held {formatPaperDate(set.source.date)}</span> : null}
            <span className="spec">
              {set.questions.length} Q · {formatClock(setSeconds(set.questions.length, paper))}
            </span>
            {taken ? (
              <p className="setstate">
                Best <strong>{formatMarks(history.best ?? 0)}</strong> / {formatPlain(maxMarks)}
                <br />
                Last {formatMarks(history.last ?? 0)}
                <br />
                {history.attempts} attempt{history.attempts === 1 ? '' : 's'}
              </p>
            ) : (
              <p className="setstate">Not attempted yet</p>
            )}
            <Button
              variant={taken ? 'secondary' : 'primary'}
              disabled={disabled}
              aria-label={`${taken ? 'Reattempt' : 'Start'} ${set.label}`}
              onClick={() => onStart(set.n)}
            >
              {taken ? 'Reattempt' : 'Start'}
            </Button>
          </div>
        );
      })}
    </div>
  );
}
