import type { SectionResult } from '@/lib/analysis';
import { formatClock } from '@/lib/dates';
import { formatMarks, percent } from '@/lib/scoring';

type SectionTableProps = { rows: readonly SectionResult[] };

/** One row per subject: what was right, wrong and skipped, the net marks and the time it took. */
export function SectionTable({ rows }: SectionTableProps) {
  return (
    <div className="panel tablewrap">
      <table className="data">
        <thead>
          <tr>
            <th>Subject</th>
            <th className="n">Right</th>
            <th className="n">Wrong</th>
            <th className="n">Skipped</th>
            <th className="n">Accuracy</th>
            <th className="n">Net</th>
            <th className="n">Time</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.section.group}>
              <td lang={r.section.lang || undefined}>{r.section.name}</td>
              <td className="n">{r.right}</td>
              <td className="n">{r.wrong}</td>
              <td className="n">{r.skipped}</td>
              <td className="n">{r.right + r.wrong ? `${percent(r.right, r.right + r.wrong)}%` : '–'}</td>
              <td className="n">
                <strong>{formatMarks(r.net)}</strong> <span className="muted">/ {r.total}</span>
              </td>
              <td className="n">{formatClock(r.seconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
