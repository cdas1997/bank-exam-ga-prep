import type { ReactNode } from 'react';

export type Section = 'analysis' | 'learn' | 'bank' | 'mocks' | 'topics' | 'qa';

const ICONS: Record<Section, ReactNode> = {
  analysis: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  ),
  learn: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 6l10-3 10 3-10 3z" />
      <path d="M6 8v5c0 1.7 2.7 3 6 3s6-1.3 6-3V8M22 6v6" />
    </svg>
  ),
  bank: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z" />
      <path d="M4 19a2 2 0 0 1 2-2h13M9 7h6" />
    </svg>
  ),
  mocks: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2.5M9 2h6" />
    </svg>
  ),
  topics: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 5h4v4H4zM4 15h4v4H4zM11 7h9M11 17h9" />
    </svg>
  ),
  qa: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 11h7M9 15h7M9 7h3" />
    </svg>
  ),
};

const TABS: readonly { key: Section; label: string; short: string; href: string }[] = [
  { key: 'analysis', label: 'Analysis', short: 'Analysis', href: '#analysis' },
  { key: 'learn', label: 'Learn', short: 'Learn', href: '#learn' },
  { key: 'bank', label: 'Question bank', short: 'Practice', href: '#bank' },
  { key: 'mocks', label: 'Mock tests', short: 'Mocks', href: '#mocks' },
  { key: 'topics', label: 'Topic tests', short: 'Topics', href: '#topics' },
  { key: 'qa', label: 'Q&A', short: 'Q&A', href: '#qa' },
];

type SiteHeaderProps = {
  active: Section;
  brand: string;
  /** e.g. "7 days to exam"; null hides the chip */
  countdown: string | null;
  user: string;
  /** the Learn tab, for courses with study notes */
  showLearn: boolean;
  /** the Topics tab, for courses with topic tests */
  showTopics: boolean;
  onSwitchExam: () => void;
  onSwitchUser: () => void;
};

export function SiteHeader({ active, brand, countdown, user, showLearn, showTopics, onSwitchExam, onSwitchUser }: SiteHeaderProps) {
  const tabs = TABS.filter((t) => (t.key === 'learn' ? showLearn : t.key === 'topics' ? showTopics : true));
  return (
    <header className="site-head">
      <div className="wrap site-head-in">
        <a className="brand" href="#analysis">
          {brand}
        </a>
        {countdown ? <span className="countchip">{countdown}</span> : null}
        <nav className={`tabs${tabs.length > 4 ? ' tabs-6' : ''}`} aria-label="Sections">
          {tabs.map((t) => (
            <a key={t.key} className="tab" href={t.href} aria-current={t.key === active ? 'page' : undefined}>
              <span className="tab-icon">{ICONS[t.key]}</span>
              <span className="tab-long">{t.label}</span>
              <span className="tab-short">{t.short}</span>
            </a>
          ))}
          <button type="button" className="tab tab-switch" onClick={onSwitchExam} aria-label="Switch exam" title="Switch exam">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" />
            </svg>
            <span className="tab-long">Switch exam</span>
            <span className="tab-short">Exams</span>
          </button>
        </nav>
        <button type="button" className="headswitch" onClick={onSwitchExam} aria-label="Switch exam">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" />
          </svg>
          <span>Exams</span>
        </button>
        <button type="button" className="userbtn" onClick={onSwitchUser} aria-label={`Signed in as ${user}. Switch user`}>
          <span className="username">{user}</span>
          <span className="avatar" aria-hidden="true">
            {user.slice(0, 1)}
          </span>
        </button>
      </div>
    </header>
  );
}
