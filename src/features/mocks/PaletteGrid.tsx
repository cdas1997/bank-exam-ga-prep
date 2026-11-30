import { PaletteState, paletteState } from '@/lib/mock';
import type { LiveMock } from '@/lib/types';

type PaletteGridProps = { live: LiveMock; from: number; to: number; onGo: (index: number) => void };

/** Buttons for questions from..to (inclusive) of a running mock. */
export function PaletteGrid({ live, from, to, onGo }: PaletteGridProps) {
  return (
    <div className="pgrid">
      {live.questionIds.slice(from, to + 1).map((qid, offset) => {
        const i = from + offset;
        const state = paletteState(live, i);
        return (
          <button
            key={qid}
            type="button"
            className={`pbtn${state === PaletteState.NotVisited ? '' : ` ${state}`}${i === live.index ? ' is-current' : ''}`}
            aria-label={`Question ${i + 1}, ${state.replace('-', ' ')}`}
            onClick={() => onGo(i)}
          >
            {i + 1}
          </button>
        );
      })}
    </div>
  );
}

export function PaletteLegend() {
  return (
    <div className="legend">
      <span>
        <i className="answered" />
        Answered
      </span>
      <span>
        <i className="not-answered" />
        Not answered
      </span>
      <span>
        <i />
        Not visited
      </span>
      <span>
        <i className="marked" />
        Marked for review
      </span>
    </div>
  );
}
