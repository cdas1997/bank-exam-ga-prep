import { Button } from '@/components/ui/Button';

type CourseLoadingProps = {
  name: string;
  error: string | null;
  onRetry: () => void;
  onSwitchExam: () => void;
};

/** Shown while a course's questions download, or when the download failed. */
export function CourseLoading({ name, error, onRetry, onSwitchExam }: CourseLoadingProps) {
  return (
    <main className="wrap picker">
      <div className="picker-in stack-sm" role={error ? 'alert' : 'status'} aria-live="polite">
        <p className="label">{name}</p>
        <h1>{error ? 'Could not open the course' : 'Opening your course…'}</h1>
        <p className="muted">{error ?? 'Downloading the questions and notes. This takes a moment the first time.'}</p>
        {error ? (
          <div className="chips">
            <Button variant="primary" onClick={onRetry}>
              Try again
            </Button>
            <Button onClick={onSwitchExam}>Choose another exam</Button>
          </div>
        ) : null}
      </div>
    </main>
  );
}
