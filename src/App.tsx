import { useEffect } from 'react';
import { CourseLoading } from '@/components/layout/CourseLoading';
import { SiteHeader, type Section } from '@/components/layout/SiteHeader';
import { EXAMS, examByKey, examInfoByKey } from '@/data';
import { AnalysisPage } from '@/features/analysis';
import { LoginPage } from '@/features/auth';
import { BankPage, QuestionSetPage } from '@/features/bank';
import { ExamPickerPage, ExamWishes } from '@/features/exams';
import { LearnPage, NotePage, PlanPage } from '@/features/learn';
import { MockReview, MocksPage, RunningMock, TopicTestsPage } from '@/features/mocks';
import { QaPage } from '@/features/qa';
import { navigate, parseRoute, useHash, type Route } from '@/hooks/useHashRoute';
import { useNow } from '@/hooks/useNow';
import { attemptNumber } from '@/lib/analysis';
import { attemptedSets, unlockedBank } from '@/lib/bank';
import { examPhase, phaseLabel } from '@/lib/dates';
import { isLiveRunning } from '@/lib/mock';
import { setStats } from '@/lib/scoring';
import type { Exam, ExamKey } from '@/lib/types';
import { profileStore, useProfileState } from '@/store/profileStore';

const MINUTE = 60_000;

function sectionOf(route: Route): Section {
  if (route.name === 'bank' || route.name === 'set') return 'bank';
  if (route.name === 'mocks' || route.name === 'review' || route.name === 'mock') return 'mocks';
  if (route.name === 'topics') return 'topics';
  if (route.name === 'qa') return 'qa';
  if (route.name === 'learn' || route.name === 'plan') return 'learn';
  return 'analysis';
}

function handlePickExam(examKey: ExamKey): void {
  profileStore.selectExam(examKey);
  navigate(examInfoByKey(examKey)?.paper.sections.length ? { name: 'learn', key: null } : { name: 'analysis' });
  window.scrollTo(0, 0);
}

function handleCloseWish(): void {
  profileStore.closeWish();
}

export function App() {
  const hash = useHash();
  const route = parseRoute(hash);
  const user = useProfileState((s) => s.user);
  const examKey = useProfileState((s) => s.examKey);
  const loading = useProfileState((s) => s.loading);
  const loadError = useProfileState((s) => s.loadError);
  const exam = loading ? null : examByKey(examKey);
  const profile = useProfileState((s) => s.profile);
  const storageOk = useProfileState((s) => s.storageOk);
  const now = useNow(MINUTE);
  const live = profile.live;
  const liveExpired = exam !== null && live !== null && live.endsAt <= now;
  const showRunning = route.name === 'mock' && isLiveRunning(live, now);
  const inCourse = Boolean(user && exam);
  const wish = useProfileState((s) => s.wish);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [hash]);

  useEffect(() => {
    if (liveExpired) profileStore.finishLive();
  }, [liveExpired]);

  useEffect(() => {
    if (inCourse && route.name === 'mock' && !showRunning) navigate({ name: 'mocks' });
  }, [inCourse, route.name, showRunning]);

  if (!user) return <LoginPage exams={EXAMS} onLogin={(name) => profileStore.login(name)} />;

  if (!examKey) {
    return <ExamPickerPage exams={EXAMS} user={user} now={now} onPick={handlePickExam} onSwitchUser={() => profileStore.logout()} />;
  }

  if (!exam) {
    return (
      <CourseLoading
        name={examInfoByKey(examKey)?.name ?? 'your course'}
        error={loadError}
        onRetry={() => window.location.reload()}
        onSwitchExam={() => profileStore.leaveExam()}
      />
    );
  }

  if (showRunning && live) return <RunningMock exam={exam} live={live} />;

  const phase = examPhase(exam.examDate, exam.endDate, now);

  return (
    <div className="with-tabs with-head">
      <SiteHeader
        active={sectionOf(route)}
        brand={exam.brand}
        countdown={phase && phase.kind !== 'after' ? phaseLabel(phase) : null}
        user={user}
        showLearn={exam.course !== null}
        showTopics={Boolean(exam.topicTests)}
        onSwitchExam={() => profileStore.leaveExam()}
        onSwitchUser={() => profileStore.logout()}
      />
      <Page route={route} exam={exam} user={user} now={now} storageOk={storageOk} />
      {wish ? <ExamWishes exam={exam} user={user} now={now} onClose={handleCloseWish} /> : null}
    </div>
  );
}

type PageProps = { route: Route; exam: Exam; user: string; now: number; storageOk: boolean };

function Page({ route, exam, user, now, storageOk }: PageProps) {
  const profile = useProfileState((s) => s.profile);
  // Practice, Q&A and analysis see a mock paper's questions only after that mock has been taken.
  const view: Exam = { ...exam, bank: unlockedBank(exam.bank, attemptedSets(profile.mocks)) };
  const mocksPage = (
    <MocksPage exam={exam} view={view.bank} answeredCount={setStats(view.bank.all, profile.answers).done} mocks={profile.mocks} live={profile.live} />
  );
  switch (route.name) {
    case 'bank':
      return <BankPage exam={view} answers={profile.answers} mode={profile.mode} />;
    case 'set':
      return <QuestionSetPage key={`${route.key}~${route.filter}`} exam={view} setKey={route.key} initialFilter={route.filter} answers={profile.answers} mode={profile.mode} />;
    case 'mocks':
    case 'mock':
      return mocksPage;
    case 'review': {
      const mock = profile.mocks.find((m) => m.id === route.id);
      if (!mock) return mocksPage;
      return <MockReview key={mock.id} exam={exam} mock={mock} attempt={attemptNumber(mock, profile.mocks)} canStartNew={!isLiveRunning(profile.live, now)} />;
    }
    case 'topics':
      if (!exam.topicTests) return mocksPage;
      return <TopicTestsPage exam={exam} mocks={profile.mocks} live={profile.live} />;
    case 'qa':
      return <QaPage exam={view} categoryKey={route.key} />;
    case 'learn': {
      if (!exam.course) return <AnalysisPage exam={view} user={user} profile={profile} storageOk={storageOk} now={now} />;
      const note = route.key ? exam.course.notes.byKey.get(route.key) : undefined;
      if (note) return <NotePage key={note.key} exam={exam} view={view.bank} note={note} answers={profile.answers} />;
      return <LearnPage exam={exam} view={view.bank} profile={profile} now={now} />;
    }
    case 'plan':
      if (!exam.course) return <AnalysisPage exam={view} user={user} profile={profile} storageOk={storageOk} now={now} />;
      return <PlanPage exam={exam} view={view.bank} profile={profile} now={now} />;
    case 'analysis':
      return <AnalysisPage exam={view} user={user} profile={profile} storageOk={storageOk} now={now} />;
  }
}
