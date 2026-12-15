import { useSyncExternalStore } from 'react';
import { examByKey, examInfoByKey, loadExam } from '@/data';
import { accrueTime, createLiveMock, finishLiveMock, goToQuestion, trimMocks } from '@/lib/mock';
import { attemptedSets, unlockedBank } from '@/lib/bank';
import { emptyProfile, rescore } from '@/lib/profile';
import { ExamKey, MockType, type Exam, type LiveMock, type MockRecord, type Profile, type StudyMode, type TopicGroup } from '@/lib/types';
import { getCurrentExam, getCurrentUser, hasSeenWish, loadProfile, markWishSeen, saveProfile, setCurrentExam, setCurrentUser } from '@/services/storage';

/** Enough for every paper set to be taken several times without the oldest attempts dropping out. */
const MAX_MOCKS_KEPT = 80;
/** Courses that greet each user with best wishes the first time they open them. */
const WISH_EXAMS: ReadonlySet<ExamKey> = new Set([ExamKey.IbpsClerk]);

export type ProfileState = {
  user: string | null;
  examKey: ExamKey | null;
  profile: Profile;
  storageOk: boolean;
  /** the chosen course's questions are still downloading: nothing is saved until they arrive */
  loading: boolean;
  loadError: string | null;
  /** the first-visit best wishes are showing */
  wish: boolean;
};

function readProfile(user: string | null, exam: Exam | null): Profile {
  if (!user || !exam) return emptyProfile();
  return rescore(loadProfile({ name: user, examKey: exam.key }, exam.knownIds), exam);
}

let state: ProfileState = { user: null, examKey: null, profile: emptyProfile(), storageOk: true, loading: false, loadError: null, wish: false };
const listeners = new Set<() => void>();

function activeExam(): Exam | null {
  return state.loading ? null : examByKey(state.examKey);
}

function emit(next: ProfileState): void {
  state = next;
  listeners.forEach((l) => l());
}

function commit(profile: Profile): void {
  if (state.loading || state.loadError) return;
  const storageOk = state.user && state.examKey ? saveProfile({ name: state.user, examKey: state.examKey }, profile) : true;
  emit({ ...state, profile, storageOk });
}

function update(fn: (p: Profile) => Profile): void {
  commit(fn(state.profile));
}

/** Opens a course: at once when its questions are in memory, otherwise after they download. */
function enterExam(user: string, examKey: ExamKey): void {
  const wish = WISH_EXAMS.has(examKey) && !hasSeenWish({ name: user, examKey });
  const ready = examByKey(examKey);
  if (ready) {
    emit({ ...state, user, examKey, profile: readProfile(user, ready), storageOk: true, loading: false, loadError: null, wish });
    return;
  }
  emit({ ...state, user, examKey, profile: emptyProfile(), storageOk: true, loading: true, loadError: null, wish });
  loadExam(examKey).then(
    (exam) => {
      if (state.user !== user || state.examKey !== examKey) return;
      emit({ ...state, profile: readProfile(user, exam), loading: false, loadError: null });
    },
    () => {
      if (state.user !== user || state.examKey !== examKey) return;
      emit({ ...state, loading: false, loadError: 'The course could not be downloaded. Check your connection and try again.' });
    },
  );
}

function init(): void {
  const user = getCurrentUser();
  const examKey = user ? (examInfoByKey(getCurrentExam())?.key ?? null) : null;
  state = { ...state, user };
  if (user && examKey) enterExam(user, examKey);
}

init();

export const profileStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getState(): ProfileState {
    return state;
  },
  /** Signing in always leads to the exam choice. */
  login(name: string): void {
    setCurrentUser(name);
    setCurrentExam(null);
    emit({ user: name, examKey: null, profile: emptyProfile(), storageOk: true, loading: false, loadError: null, wish: false });
  },
  logout(): void {
    setCurrentUser(null);
    setCurrentExam(null);
    emit({ user: null, examKey: null, profile: emptyProfile(), storageOk: true, loading: false, loadError: null, wish: false });
  },
  selectExam(examKey: ExamKey): void {
    const info = examInfoByKey(examKey);
    if (!state.user || !info) return;
    setCurrentExam(info.key);
    enterExam(state.user, info.key);
  },
  /** Back to the exam choice; the course's progress stays saved. */
  leaveExam(): void {
    setCurrentExam(null);
    emit({ ...state, examKey: null, profile: emptyProfile(), storageOk: true, loading: false, loadError: null, wish: false });
  },
  /** Closes the best wishes for good: they show once per user and course. */
  closeWish(): void {
    if (state.user && state.examKey) markWishSeen({ name: state.user, examKey: state.examKey });
    emit({ ...state, wish: false });
  },
  answer(questionId: string, choice: number): void {
    const now = Date.now();
    update((p) => (p.answers[questionId] ? p : { ...p, answers: { ...p.answers, [questionId]: [choice, now] } }));
  },
  clearAnswers(questionIds: readonly string[]): void {
    const drop = new Set(questionIds);
    update((p) => ({ ...p, answers: Object.fromEntries(Object.entries(p.answers).filter(([id]) => !drop.has(id))) }));
  },
  setMode(mode: StudyMode): void {
    update((p) => ({ ...p, mode }));
  },
  /**
   * Starts a timed mock. `setNo` names the paper for MockType.Set, `section` the subject for MockType.Section.
   * Returns false when there is nothing to start.
   */
  startMock(type: MockType, setNo: number | null = null, section?: TopicGroup, topic?: string): boolean {
    const exam = activeExam();
    if (!exam) return false;
    if (type === MockType.Set && !exam.bank.setByN.has(setNo ?? -1)) return false;
    if (type === MockType.Topic && !(exam.topicTests && exam.bank.topicByKey.has(topic ?? ''))) return false;
    if (type === MockType.Section && !exam.paper.sections.some((s) => s.group === section)) return false;
    const now = Date.now();
    const p = state.profile;
    // A paper set and a topic test are drawn whole from the full bank; every other mock only from questions practice may already show.
    const whole = type === MockType.Set || type === MockType.Topic;
    const bank = whole ? exam.bank : unlockedBank(exam.bank, attemptedSets(p.mocks));
    const live = createLiveMock({ type, setNo, section, topic, bank, answers: p.answers, random: Math.random, now, paper: exam.paper });
    if (!live.questionIds.length) return false;
    update((prev) => ({ ...prev, live }));
    return true;
  },
  updateLive(fn: (live: LiveMock) => LiveMock): void {
    update((p) => (p.live ? { ...p, live: fn(p.live) } : p));
  },
  goToQuestion(index: number): void {
    const now = Date.now();
    update((p) => (p.live ? { ...p, live: goToQuestion(p.live, index, now) } : p));
  },
  accrueLiveTime(): void {
    const now = Date.now();
    update((p) => (p.live ? { ...p, live: accrueTime(p.live, now) } : p));
  },
  finishLive(): MockRecord | null {
    const live = state.profile.live;
    const exam = activeExam();
    if (!live || !exam) return null;
    const record = finishLiveMock(live, exam, Date.now());
    update((p) => ({ ...p, live: null, mocks: trimMocks([record, ...p.mocks], MAX_MOCKS_KEPT) }));
    return record;
  },
  quitLive(): void {
    update((p) => ({ ...p, live: null }));
  },
  replace(profile: Profile): void {
    commit(profile);
  },
  resetAll(): void {
    commit(emptyProfile());
  },
};

export function useProfileState<T>(selector: (s: ProfileState) => T): T {
  return useSyncExternalStore(profileStore.subscribe, () => selector(profileStore.getState()));
}
