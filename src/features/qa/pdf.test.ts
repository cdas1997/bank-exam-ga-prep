/// <reference types="node" />
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUNDLED_EXAMS, loadExam } from '@/data';
import { ExamKey } from '@/lib/types';
import { expectedPdfKeys, pdfFilename, pdfHref } from './pdf';

const ROOT = new URL('../../../', import.meta.url);

/** The bank file each course is built from and the manifest scripts/build_pdfs.py writes for it. */
const FILES: Record<Exclude<ExamKey, typeof ExamKey.WbpscClerk>, { bank: string; manifest: string }> = {
  [ExamKey.IbpsPo]: { bank: 'src/data/bank.json', manifest: 'public/pdf/manifest.json' },
  [ExamKey.IbpsClerk]: { bank: 'src/data/ibps-clerk-bank.json', manifest: 'public/pdf/ibps-clerk-manifest.json' },
  [ExamKey.SbiClerk]: { bank: 'src/data/sbi-clerk-bank.json', manifest: 'public/pdf/sbi-clerk-manifest.json' },
  [ExamKey.NiclAssistant]: { bank: 'src/data/nicl-bank.json', manifest: 'public/pdf/nicl-manifest.json' },
};

function publicFile(href: string): URL {
  return new URL(`public/${href.replace(/^\.\//, '')}`, ROOT);
}

const GA_EXAMS = BUNDLED_EXAMS.flatMap((exam) => (exam.key === ExamKey.WbpscClerk ? [] : [{ exam, files: FILES[exam.key] }]));

describe.each(GA_EXAMS.map(({ exam, files }) => [exam.name, exam, files] as const))('PDF exports for %s', (_name, exam, files) => {
  it('were printed from the current question bank', () => {
    const manifest: unknown = JSON.parse(readFileSync(new URL(files.manifest, ROOT), 'utf8'));
    const bankHash = createHash('sha256').update(readFileSync(new URL(files.bank, ROOT))).digest('hex');
    expect(manifest).toMatchObject({ bankSha256: bankHash });
  });

  it('exist for every category and for the full book', () => {
    const keys = [null, ...exam.bank.topics.map((t) => t.key)];
    for (const key of keys) expect(existsSync(publicFile(pdfHref(exam.pdf, key))), pdfHref(exam.pdf, key)).toBe(true);
  });
});

describe('PDF exports for WBPSC Clerkship', () => {
  const sha = (path: string): string => createHash('sha256').update(readFileSync(new URL(path, ROOT))).digest('hex');
  const manifest = (): { bankSha256: string; notesSha256: string; questionIds: string[] } =>
    JSON.parse(readFileSync(new URL('public/pdf/wbpsc-manifest.json', ROOT), 'utf8'));

  it('were printed from the current bank and notes', () => {
    expect(manifest()).toMatchObject({ bankSha256: sha('src/data/wbpsc/bank.json'), notesSha256: sha('src/data/wbpsc/notes.json') });
  });

  it('exist for every subject, and never contain a mock question', async () => {
    const wb = await loadExam(ExamKey.WbpscClerk);
    for (const key of expectedPdfKeys(wb.pdf, wb.bank.topics)) expect(existsSync(publicFile(pdfHref(wb.pdf, key))), key).toBe(true);
    const mockIds = new Set(wb.bank.sets.filter((s) => s.kind === 'mock').flatMap((s) => s.questions.map((q) => q.id)));
    expect(manifest().questionIds.filter((id) => mockIds.has(id))).toEqual([]);
  });
});

describe('PDF names', () => {
  it('differ per exam so the files never collide', () => {
    expect(new Set(BUNDLED_EXAMS.map((exam) => pdfHref(exam.pdf, null))).size).toBe(BUNDLED_EXAMS.length);
    expect(pdfHref({ prefix: 'sbi-clerk-ga-qa', title: 'T' }, 'bf-rbi')).toBe('./pdf/sbi-clerk-ga-qa-bf-rbi.pdf');
    expect(pdfFilename({ prefix: 'p', title: 'SBI Clerk Mains GA Q and A' }, 'RBI & monetary policy')).toBe('SBI Clerk Mains GA Q and A - RBI and monetary policy.pdf');
  });
});
