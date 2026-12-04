"""Build src/data/wbpsc/{bank,notes,plan,summary}.json from the checked WBPSC Clerkship content.

Inputs (scripts/raw/wbpsc/):
  syllabus.json             topics and per-mock quotas
  pyq/<paper>.json          official papers, transcribed;     verify/pyq/<paper>.json   their checks
  mocks/mNN-<section>.json  mock sections (english/gs/arithmetic); verify/mocks/mNN-<section>.json their checks
  facts/<YYYY-MM>.json      verified current-affairs facts (mock GS questions cite them by id)
  drills/<name>.json        extra topic practice;              verify/drills/<name>.json  their checks
  notes/<key>.json          one study note each;               verify/notes/<key>.json    {"ok": true, ...}
  plan.json                 the day-by-day routine
  curation.json             {"drop": [ids], "allow_similar": [[a, b]]}

A paper, mock or drill file is published only when it passes scripts/wbpsc_check.py AND its verify record covers
every question with exactly the text, options and key now in the file, with no "unverified" verdict. Anything else
is reported and left out (or, with --strict, fails the build). Spare mock questions that passed their checks are
published as topic practice.

usage: python3 scripts/build_wbpsc_bank.py [--strict] [--report]
"""
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import wbpsc_check as chk  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'scripts' / 'raw' / 'wbpsc'
OUT = ROOT / 'src' / 'data' / 'wbpsc'
EXAM_DATE = '2026-12-26'
SECTIONS = ['english', 'gs', 'arithmetic']
SECTION_COUNT = {'english': 30, 'gs': 40, 'arithmetic': 30}
MIXED_FROM = 11  # mocks 11-15 mix GS and Arithmetic after English, as the 2023 papers did
SIMILAR = 0.85
REFERS_TO_OTHERS = re.compile(
    r'(\babove\b|of these|\bboth\b|all of|none of|\bneither\b|উপরের|সবগুলি|সবকটি|সবকটিই|উভয়|কোনোটিই|কোনটিই|সবই|এগুলির|এদের কোনো)', re.I)


def load(path):
    return json.loads(path.read_text())


def snapshot(q):
    return (q.get('q'), list(q.get('options') or []), q.get('answer'), q.get('status', 'ok'))


def verified_ids(questions, record_path, problems, where):
    """Ids whose verify record matches the file exactly and is not 'unverified'."""
    if not record_path.exists():
        problems.append('%s: no verify record yet' % where)
        return set()
    checks = {c.get('id'): c for c in load(record_path).get('checks', [])}
    ok = set()
    for q in questions:
        c = checks.get(q['id'])
        if c is None:
            problems.append('%s %s: not in the verify record' % (where, q['id']))
            continue
        if (c.get('q'), list(c.get('options') or []), c.get('answer'), c.get('status', q.get('status', 'ok'))) != snapshot(q):
            problems.append('%s %s: text, options or key changed after it was checked' % (where, q['id']))
            continue
        if c.get('verdict') == 'unverified':
            if q.get('spare'):
                continue
            problems.append('%s %s: marked unverified by the adjudicator' % (where, q['id']))
            continue
        ok.add(q['id'])
    return ok


def tokens(text):
    return set(chk.wb_norm(text).split())


def similarity(a, b):
    ta, tb = tokens(a), tokens(b)
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


def out_question(q, source=''):
    item = {'id': q['id'], 'q': q['q'], 'options': list(q['options']), 'answer': q['answer'], 'explanation': q['explanation']}
    if source:
        item['source'] = source
    if q.get('status') == 'dropped':
        item['dropped'] = True
    return item


def rebalance(questions, rng):
    """Shuffle option order where safe; returns the letter counts."""
    for q in questions:
        if any(REFERS_TO_OTHERS.search(o) for o in q['options']):
            continue
        correct = q['options']['ABCD'.index(q['answer'])]
        rng.shuffle(q['options'])
        q['answer'] = 'ABCD'[q['options'].index(correct)]
    return Counter(q['answer'] for q in questions)


def balance_mock(questions, n):
    """Find a seed that puts every letter between 20 and 30 times in a 100-question mock."""
    original = [(list(q['options']), q['answer']) for q in questions]
    for seed in range(1000):
        for q, (opts, ans) in zip(questions, original):
            q['options'], q['answer'] = list(opts), ans
        counts = rebalance(questions, random.Random(1000 * n + seed))
        if all(20 <= counts.get(l, 0) <= 30 for l in 'ABCD'):
            return counts
    return counts


def fact_index():
    facts = {}
    for p in sorted((RAW / 'facts').glob('*.json')):
        for f in load(p).get('facts', []):
            if f.get('verified'):
                facts[f['id']] = f
    return facts


def fact_source(f):
    pubs = [s.get('publisher') for s in f.get('sources', []) if isinstance(s, dict) and s.get('publisher')]
    return '%s, %s' % (pubs[0], f.get('date')) if pubs else f.get('date', '')


def main(argv):
    strict = '--strict' in argv
    report = '--report' in argv
    syllabus, topic_section = chk.load_syllabus()
    curation = load(RAW / 'curation.json') if (RAW / 'curation.json').exists() else {}
    dropped_ids = set(curation.get('drop', []))
    allow_similar = {frozenset(p) for p in curation.get('allow_similar', [])}
    facts = fact_index()
    problems, warnings = [], []
    by_topic = {t: [] for t in topic_section}
    sets = []

    # Official previous-year papers.
    pyq_texts = []
    for path in sorted((RAW / 'pyq').glob('*.json')):
        errs = chk.check_file(path)
        if errs:
            problems.extend('%s: %s' % (path.name, e) for e in errs)
            continue
        data = load(path)
        paper, qs = data['paper'], data['questions']
        ok = verified_ids(qs, RAW / 'verify' / 'pyq' / path.name, problems, path.name)
        if len(ok) != len(qs):
            problems.append('%s: %d of %d questions checked; paper left out' % (path.name, len(ok), len(qs)))
            continue
        ids = []
        for q in sorted(qs, key=lambda x: x['pn']):
            src = '%s, Q%d' % (paper['label'], q['pn'])
            by_topic[q['topic']].append(('pyq', paper['n'], q['pn'], out_question(q, src)))
            ids.append(q['id'])
            pyq_texts.append((q['id'], q['q'] + ' ' + ' '.join(q['options'])))
        sets.append({'n': paper['n'], 'kind': 'pyq', 'label': paper['label'],
                     'source': {'cycle': paper['cycle'], 'date': paper['date'], 'session': paper['session']}, 'ids': ids})

    # Mocks: published only when all three sections are complete and checked.
    mock_texts = []
    mock_files = {}
    for path in sorted((RAW / 'mocks').glob('m*.json')):
        m = re.match(r'^m(\d\d)-(english|gs|arithmetic)\.json$', path.name)
        if m:
            mock_files.setdefault(int(m.group(1)), {})[m.group(2)] = path
    for n in sorted(mock_files):
        files = mock_files[n]
        missing = [s for s in SECTIONS if s not in files]
        if missing:
            warnings.append('mock %d: waiting for %s' % (n, ', '.join(missing)))
            continue
        sections, spares, good = {}, [], True
        for sec in SECTIONS:
            path = files[sec]
            errs = chk.check_file(path)
            if errs:
                problems.extend('%s: %s' % (path.name, e) for e in errs)
                good = False
                continue
            qs = [q for q in load(path)['questions'] if q['id'] not in dropped_ids]
            ok = verified_ids(qs, RAW / 'verify' / 'mocks' / path.name, problems, path.name)
            main_qs = [q for q in qs if not q.get('spare')]
            if any(q['id'] not in ok for q in main_qs):
                good = False
                continue
            for q in main_qs:
                if q.get('fact') and q['fact'] not in facts:
                    problems.append('%s %s: cites fact %s, which is not a verified fact' % (path.name, q['id'], q['fact']))
                    good = False
            if len(main_qs) != SECTION_COUNT[sec]:
                problems.append('%s: %d questions, needs %d' % (path.name, len(main_qs), SECTION_COUNT[sec]))
                good = False
            sections[sec] = main_qs
            spares.extend(q for q in qs if q.get('spare') and q['id'] in ok)
        if not good:
            problems.append('mock %d: left out until every check passes' % n)
            continue
        rng = random.Random(n)
        ordered = []
        for sec in SECTIONS:
            block = list(sections[sec])
            rng.shuffle(block)
            ordered.append(block)
        english, gs, arith = ordered
        paper_qs = english + (sorted(gs + arith, key=lambda q: rng.random()) if n >= MIXED_FROM else gs + arith)
        out = [out_question(q, q.get('source') or (fact_source(facts[q['fact']]) if q.get('fact') in facts else '')) for q in paper_qs]
        counts = balance_mock(out, n)
        if report:
            print('mock %d letters %s' % (n, dict(sorted(counts.items()))))
        by_id = {o['id']: o for o in out}
        for q in paper_qs:
            by_topic[q['topic']].append(('mock', n, 0, by_id[q['id']]))
            mock_texts.append((q['id'], q['q'] + ' ' + ' '.join(q['options']), q['topic']))
        for q in spares:
            src = q.get('source') or (fact_source(facts[q['fact']]) if q.get('fact') in facts else '')
            by_topic[q['topic']].append(('drill', 0, 0, out_question(q, src)))
        sets.append({'n': n, 'kind': 'mock', 'label': 'Mock %d' % n, 'ids': [q['id'] for q in paper_qs]})

    # Extra topic drills.
    for path in sorted((RAW / 'drills').glob('*.json')):
        errs = chk.check_file(path)
        if errs:
            problems.extend('%s: %s' % (path.name, e) for e in errs)
            continue
        qs = [q for q in load(path).get('questions', []) if q['id'] not in dropped_ids]
        ok = verified_ids(qs, RAW / 'verify' / 'drills' / path.name, problems, path.name)
        for q in qs:
            if q['id'] in ok:
                src = q.get('source') or (fact_source(facts[q['fact']]) if q.get('fact') in facts else '')
                by_topic[q['topic']].append(('drill', 0, 0, out_question(q, src)))

    # Near-duplicates between published mock questions, and against previous-year questions.
    for i, (a_id, a_text, a_topic) in enumerate(mock_texts):
        for b_id, b_text, _ in mock_texts[i + 1:]:
            if frozenset((a_id, b_id)) not in allow_similar and similarity(a_text, b_text) >= SIMILAR:
                problems.append('near-duplicate mock questions %s and %s' % (a_id, b_id))
        for b_id, b_text in pyq_texts:
            if frozenset((a_id, b_id)) not in allow_similar and similarity(a_text, b_text) >= SIMILAR:
                problems.append('mock question %s is nearly the same as previous-year %s' % (a_id, b_id))

    topics = []
    for sec in syllabus['sections']:
        for t in sec['topics']:
            items = by_topic[t['key']]
            rank = {'pyq': 0, 'drill': 1, 'mock': 2}
            items.sort(key=lambda x: (rank[x[0]], -x[1] if x[0] == 'pyq' else x[1], x[2]))
            topics.append({'key': t['key'], 'name': t['name'], 'group': sec['group'], 'lang': sec['lang'],
                           'questions': [x[3] for x in items]})
    sets.sort(key=lambda s: s['n'])
    total = sum(len(t['questions']) for t in topics)
    bank = {'checked': '30 November 2026', 'exam': EXAM_DATE, 'topics': topics, 'sets': sets}

    notes = []
    for path in sorted((RAW / 'notes').glob('*.json')):
        record = RAW / 'verify' / 'notes' / path.name
        if not record.exists() or not load(record).get('ok'):
            warnings.append('note %s: not yet checked' % path.stem)
            continue
        notes.append(load(path))
    plan = load(RAW / 'plan.json') if (RAW / 'plan.json').exists() else {'days': []}

    OUT.mkdir(parents=True, exist_ok=True)
    write = lambda name, obj: (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, indent=1) + '\n')
    write('bank.json', bank)
    write('notes.json', {'checked': '30 November 2026', 'topics': notes})
    write('plan.json', plan)
    (OUT / 'summary.json').write_text(json.dumps({'examDate': EXAM_DATE, 'questions': total, 'sets': len(sets)}) + '\n')

    print('WBPSC bank: %d questions, %d papers (%s), %d notes, %d routine days' % (
        total, len(sets), ', '.join(s['label'] for s in sets) or 'none', len(notes), len(plan.get('days', []))))
    for w in warnings:
        print('  waiting: ' + w)
    for p in problems:
        print('  BLOCKING: ' + p)
    if strict and problems:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
