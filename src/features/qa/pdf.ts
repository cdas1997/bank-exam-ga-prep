import type { PdfNames, Topic } from '@/lib/types';

/** Must match the file names written by scripts/build_pdfs.py. */
export function pdfHref(pdf: PdfNames, categoryKey: string | null): string {
  return `./pdf/${pdf.prefix}-${categoryKey ?? 'all'}.pdf`;
}

/** The file a Q&A category exports: its own PDF, or for per-subject courses its subject's previous-year questions. */
export function pdfKeyFor(pdf: PdfNames, topic: Pick<Topic, 'key' | 'group'> | null): string | null {
  if (pdf.per === 'section') return topic ? `pyq-${topic.group}` : 'pyq-all';
  return topic?.key ?? null;
}

/** Files a course's PDFs are printed to, `all` first. */
export function expectedPdfKeys(pdf: PdfNames, topics: readonly Pick<Topic, 'key' | 'group'>[]): string[] {
  if (pdf.per !== 'section') return ['all', ...topics.map((t) => t.key)];
  const groups = [...new Set(topics.map((t) => t.group))];
  return ['pyq-all', ...groups.map((g) => `pyq-${g}`), ...groups.map((g) => `notes-${g}`)];
}

/** The name the viewer's saved file gets. */
export function pdfFilename(pdf: PdfNames, categoryName: string | null): string {
  const label = (categoryName ?? 'All categories').replace(/&/g, 'and').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
  return `${pdf.title} - ${label}.pdf`;
}
