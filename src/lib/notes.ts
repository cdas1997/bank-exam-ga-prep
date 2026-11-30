import { TopicGroup, type Lang, type NoteBlock, type NoteTopic, type NotesBook } from './types';

export class NotesError extends Error {
  readonly code = 'notes/invalid';
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown): v is string {
  return typeof v === 'string';
}

function strList(v: unknown): v is string[] {
  return Array.isArray(v) && v.every(str);
}

function toBlock(v: unknown): NoteBlock | null {
  if (!isRecord(v)) return null;
  switch (v.t) {
    case 'h':
    case 'p':
    case 'trap':
      return str(v.text) ? { t: v.t, text: v.text } : null;
    case 'list':
      return strList(v.items) ? { t: 'list', ordered: v.ordered === true, items: v.items } : null;
    case 'rule':
    case 'trick':
      return str(v.title) && str(v.text) ? { t: v.t, title: v.title, text: v.text } : null;
    case 'mnemonic':
      return str(v.cue) && str(v.text) ? { t: 'mnemonic', cue: v.cue, text: v.text } : null;
    case 'table':
      return strList(v.head) && Array.isArray(v.rows) && v.rows.every(strList) ? { t: 'table', head: v.head, rows: v.rows } : null;
    case 'example':
      return str(v.q) && strList(v.steps) && str(v.answer)
        ? { t: 'example', q: v.q, steps: v.steps, answer: v.answer, source: str(v.source) ? v.source : '' }
        : null;
    default:
      return null;
  }
}

function toGroup(v: unknown): TopicGroup | null {
  return Object.values(TopicGroup).find((g) => g === v) ?? null;
}

function toLang(v: unknown): Lang {
  return v === 'en' || v === 'bn' ? v : '';
}

function toTopic(v: unknown, i: number): NoteTopic {
  const group = isRecord(v) ? toGroup(v.group) : null;
  if (!isRecord(v) || !str(v.key) || !group || !str(v.title) || !str(v.summary) || !strList(v.recall) || !Array.isArray(v.blocks)) {
    throw new NotesError(`Note ${i + 1} is malformed.`);
  }
  const blocks = v.blocks.map(toBlock);
  if (blocks.some((b) => b === null)) throw new NotesError(`Note "${v.title}" has a malformed block.`);
  return {
    key: v.key,
    group,
    title: v.title,
    lang: toLang(v.lang),
    minutes: typeof v.minutes === 'number' ? v.minutes : 10,
    summary: v.summary,
    recall: v.recall,
    blocks: blocks.filter((b): b is NoteBlock => b !== null),
  };
}

export function loadNotes(raw: unknown): NotesBook {
  if (!isRecord(raw) || !str(raw.checked) || !Array.isArray(raw.topics)) throw new NotesError('The notes file is malformed.');
  const topics = raw.topics.map(toTopic);
  const byKey = new Map(topics.map((t) => [t.key, t]));
  if (byKey.size !== topics.length) throw new NotesError('Two notes share the same key.');
  return { checked: raw.checked, topics, byKey };
}
