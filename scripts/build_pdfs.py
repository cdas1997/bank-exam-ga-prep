"""Print a question bank as A4 PDFs (all categories + one per category) with headless Chrome.

usage: python3 scripts/build_pdfs.py [exam ...]     exam is ibps-po, ibps-clerk, sbi-clerk or nicl; with none, every exam is printed
Writes public/pdf/<prefix>-<all|category>.pdf. The prefix must match the exam's `pdf.prefix` in src/data/index.ts.
Each exam's manifest in public/pdf records the hash of the bank file its PDFs were printed from;
src/features/qa/pdf.test.ts fails when they drift apart.
"""
import hashlib
import html
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'pdf'
EXAMS = {
    'ibps-po': {
        'bank': ROOT / 'src' / 'data' / 'bank.json',
        'prefix': 'po-mains-ga-qa',
        'manifest': 'manifest.json',
        'footer': 'PO Mains GA Prep',
        'meta': 'IBPS PO Mains 2026 · GA',
        'ranked': 'ranked against past IBPS PO Mains papers and 2026 bank exams',
        'marking': '+1.2 right, −0.30 wrong',
    },
    'ibps-clerk': {
        'bank': ROOT / 'src' / 'data' / 'ibps-clerk-bank.json',
        'prefix': 'ibps-clerk-ga-qa',
        'manifest': 'ibps-clerk-manifest.json',
        'footer': 'IBPS Clerk GA Prep',
        'meta': 'IBPS Clerk Mains 2026 · General / Financial Awareness',
        'ranked': 'ranked against past IBPS Clerk Mains papers and the 2026 SBI Clerk and IBPS PO Mains',
        'marking': '+1.25 right, −0.3125 wrong',
        'paper_note': '40 questions, 50 marks, 20 minutes',
        'layout': 'print',
        'all_title': 'IBPS Clerk Mains 2026 GA: 400 questions and answers',
    },
    'sbi-clerk': {
        'bank': ROOT / 'src' / 'data' / 'sbi-clerk-bank.json',
        'prefix': 'sbi-clerk-ga-qa',
        'manifest': 'sbi-clerk-manifest.json',
        'footer': 'SBI Clerk GA Prep',
        'meta': 'SBI Clerk Mains 2026 · General / Financial Awareness',
        'ranked': 'ranked against the questions recalled from the October 2026 SBI Clerk Mains and other 2026 bank exams',
        'marking': '+1 right, −0.25 wrong',
        'layout': 'readable',
        'all_title': 'SBI Clerk Mains 2026 GA: 400 questions and answers',
    },
    'nicl': {
        'bank': ROOT / 'src' / 'data' / 'nicl-bank.json',
        'prefix': 'nicl-ga-qa',
        'manifest': 'nicl-manifest.json',
        'footer': 'NICL Assistant Prep',
        'meta': 'NICL Assistant Mains 2026 · General Awareness & Computer Knowledge',
        'ranked': 'the NICL Assistant Mains 2026 pattern',
        'marking': '+1 right, −0.25 wrong',
        'layout': 'readable',
        'all_title': 'NICL Assistant Mains 2026: 200 questions and answers',
    },
}
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
HOT = 4
LETTERS = 'ABCD'
CSS = """
@page {
  size: A4;
  margin: 9mm 9mm 11mm;
  @bottom-center { content: "__FOOTER__ \\00B7  Questions & answers \\00B7  page " counter(page) " of " counter(pages); font: 6.5pt "Helvetica Neue", Arial, sans-serif; color: #555; }
}
* { box-sizing: border-box; }
body { margin: 0; color: #111; font: 8.4pt/1.32 "Helvetica Neue", Arial, sans-serif; }
.head { display: flex; justify-content: space-between; align-items: baseline; gap: 4mm; padding-bottom: 1.5mm; border-bottom: 0.8pt solid #111; }
.head h1 { margin: 0; font: 700 13pt/1.15 Georgia, "Times New Roman", serif; }
.head .meta { font: 6.8pt/1.3 Menlo, monospace; color: #444; text-align: right; }
.legend { margin: 1.2mm 0 2mm; font-size: 7pt; color: #333; }
.contents { margin: 0 0 2.5mm; font-size: 7pt; color: #333; }
.contents b { color: #111; }
.cols { column-count: 2; column-gap: 5mm; column-rule: 0.4pt solid #bbb; }
.cat h2 { margin: 2.2mm 0 0.8mm; padding: 0.6mm 0; font: 700 9.6pt/1.2 Georgia, "Times New Roman", serif; border-bottom: 0.6pt solid #111; break-after: avoid; }
.cat h2 span { font: 400 6.8pt Menlo, monospace; color: #444; }
.cat:first-child h2 { margin-top: 0; }
ol { list-style: none; margin: 0; padding: 0; }
li { padding: 1mm 0 1.1mm; border-bottom: 0.3pt solid #ccc; break-inside: avoid; }
.q { font-weight: 600; }
.q b { color: #000; }
.star { color: #111; }
.a { margin-top: 0.4mm; color: #0B5A2F; font-weight: 700; }
.ex { margin-top: 0.3mm; color: #333; font-size: 7.5pt; line-height: 1.28; }
"""


# Print layout for reading: two columns, 11.75pt type, each question followed only by its answer.
READABLE_CSS = """
@page {
  size: A4;
  margin: 12mm 12mm 14mm;
  @bottom-center { content: "__FOOTER__ \\00B7  page " counter(page) " of " counter(pages); font: 8pt "Helvetica Neue", Arial, sans-serif; color: #555; }
}
* { box-sizing: border-box; }
body { margin: 0; color: #111; font: 11.75pt/1.4 "Helvetica Neue", Arial, sans-serif; }
.head { padding-bottom: 2mm; border-bottom: 1pt solid #111; }
.head h1 { margin: 0 0 1mm; font: 700 16pt/1.15 Georgia, "Times New Roman", serif; }
.head .meta { font-size: 9pt; color: #333; }
.contents { margin: 3mm 0 4mm; padding: 0; list-style: none; font-size: 9pt; columns: 3; column-gap: 6mm; }
.contents li { padding: 0.4mm 0; border-bottom: 0.4pt dotted #999; break-inside: avoid; display: flex; justify-content: space-between; gap: 3mm; }
.cols { column-count: 2; column-gap: 7mm; column-rule: 0.5pt solid #bbb; }
.cat { margin-top: 3mm; }
.cat.first { margin-top: 0; }
.cat h2 { margin: 0 0 1mm; padding: 1mm 0; font: 700 12pt/1.25 Georgia, "Times New Roman", serif; border-bottom: 0.8pt solid #111; break-after: avoid; }
.cat h2 span { font: 400 8.5pt "Helvetica Neue", Arial, sans-serif; color: #444; }
ol { list-style: none; margin: 0; padding: 0; }
li.item { display: grid; grid-template-columns: 7mm 1fr; padding: 1.5mm 0 1.7mm; border-bottom: 0.4pt solid #ccc; break-inside: avoid; }
.n { font-weight: 700; }
.q { font-weight: 600; }
.a { grid-column: 2; margin-top: 0.5mm; color: #0B5A2F; font-weight: 700; }
"""


def esc(text):
    return html.escape(str(text), quote=False)


def category_html(topic, heading=True):
    hot = sum(1 for q in topic['questions'] if q.get('likely', 0) >= HOT)
    items = []
    for i, q in enumerate(topic['questions'], 1):
        ans = LETTERS.index(q['answer'])
        star = ' <span class="star">★</span>' if q.get('likely', 0) >= HOT else ''
        items.append(
            f'<li><div class="q"><b>{i}.</b> {esc(q["q"])}{star}</div>'
            f'<div class="a">Ans ({q["answer"]}) {esc(q["options"][ans])}</div>'
            f'<div class="ex">{esc(q["explanation"])}</div></li>'
        )
    head = f'<h2>{esc(topic["name"])} <span>{len(topic["questions"])} Q · {hot}★</span></h2>' if heading else ''
    return f'<section class="cat">{head}<ol>{"".join(items)}</ol></section>'


def readable_category_html(topic, first, heading=True):
    items = []
    for i, q in enumerate(topic['questions'], 1):
        answer = q['options'][LETTERS.index(q['answer'])]
        items.append(f'<li class="item"><span class="n">{i}.</span><span class="q">{esc(q["q"])}</span>'
                     f'<span class="a">Answer: {esc(answer)}</span></li>')
    head = f'<h2>{esc(topic["name"])} <span>· {len(topic["questions"])} questions</span></h2>' if heading else ''
    return f'<section class="cat{" first" if first else ""}">{head}<ol>{"".join(items)}</ol></section>'


def readable_document_html(exam, bank, topics, title):
    total = sum(len(t['questions']) for t in topics)
    head = (
        f'<div class="head"><h1>{esc(title)}</h1><div class="meta">{esc(exam["meta"])} · {total} questions with answers · '
        f'fact-checked {esc(bank["checked"])}</div></div>'
    )
    contents = ''
    if len(topics) > 1:
        entries = ''.join(f'<li><span>{esc(t["name"])}</span><span>{len(t["questions"])}</span></li>' for t in topics)
        contents = f'<ul class="contents">{entries}</ul>'
    body = ''.join(readable_category_html(t, first=i == 0) for i, t in enumerate(topics))
    css = READABLE_CSS.replace('__FOOTER__', exam['footer'])
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{esc(title)}</title><style>{css}</style></head>'
            f'<body>{head}{contents}<div class="cols">{body}</div></body></html>')


# Print layout for revising on paper: deep colours that still print dark in black and white, wide left margin for punching, each topic on a new page,
# one number per question across the whole book, answer on its own line so it can be covered with a strip.
PRINT_CSS = """
@page {
  size: A4;
  margin: 13mm 12mm 15mm 19mm;
  @bottom-center { content: "__FOOTER__ \\00B7  page " counter(page) " of " counter(pages); font: 8.5pt Arial, Helvetica, sans-serif; color: #444; }
}
* { box-sizing: border-box; }
body { margin: 0; color: #000; font: 12pt/1.42 Arial, Helvetica, sans-serif; }
.cover h1 { margin: 0 0 1.5mm; font: 700 20pt/1.15 Georgia, "Times New Roman", serif; }
.cover .meta { font-size: 10.5pt; margin-bottom: 4mm; }
.how { margin: 0 0 5mm; padding: 3mm 4mm; border: 0.8pt solid #1F4E8C; background: #F3F7FC; font-size: 10.5pt; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.how b { font-weight: 700; }
.how .star, .contents .star, .cover .meta .star, .cat h2 .star { color: #D9730D; font-size: inherit; }
.how ul { margin: 1mm 0 0; padding-left: 5mm; }
table.contents { width: 100%; border-collapse: collapse; font-size: 11pt; }
table.contents th { text-align: left; border-bottom: 1.2pt solid #000; padding: 1.2mm 1mm; font-size: 9.5pt; text-transform: uppercase; letter-spacing: 0.3pt; }
table.contents td { border-bottom: 0.5pt solid #999; padding: 1.6mm 1mm; }
table.contents td.num { text-align: right; white-space: nowrap; }
table.contents tr.group td { border-bottom: 0; padding-top: 3.5mm; font-weight: 700; font-size: 10pt; text-transform: uppercase; letter-spacing: 0.4pt; }
.cat { break-before: page; }
.cat.first { break-before: auto; }
.cat h2 { margin: 0 0 3mm; padding: 2.2mm 3mm 2mm; background: #E3EEF9; border-left: 3pt solid #1F4E8C; color: #12345F; font: 700 17pt/1.2 Georgia, "Times New Roman", serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.cat h2 > span { display: block; margin-top: 0.8mm; font: 400 10pt Arial, Helvetica, sans-serif; color: #000; }
.cols { column-count: 2; column-gap: 8mm; column-rule: 0.6pt solid #999; }
ol { list-style: none; margin: 0; padding: 0; }
li.item { break-inside: avoid; padding: 2mm 0 2.3mm; border-bottom: 0.5pt solid #bbb; }
.qline { display: grid; grid-template-columns: 4.5mm 9.5mm 1fr; align-items: baseline; }
.box { font-size: 11pt; }
.n { font-weight: 700; color: #1F4E8C; }
.star { font-size: 10pt; color: #D9730D; }
.a { margin: 1.2mm 0 0 14mm; padding-left: 2mm; border-left: 2.2pt solid #1E7B3C; color: #145A2B; font-weight: 700; }
.a i { font-style: normal; font-weight: 400; font-size: 10pt; color: #000; }
"""
GROUP_NAMES = {'current': 'Current affairs', 'banking': 'Banking & financial awareness', 'static': 'Static GK'}


def print_item_html(n, q):
    answer = q['options'][LETTERS.index(q['answer'])]
    star = ' <span class="star">★</span>' if q.get('likely', 0) >= HOT else ''
    return (f'<li class="item"><div class="qline"><span class="box">☐</span><span class="n">{n}.</span>'
            f'<span class="q">{esc(q["q"])}{star}</span></div>'
            f'<div class="a"><i>Ans:</i> {esc(answer)}</div></li>')


def print_document_html(exam, bank, topics, title):
    """Every question keeps the number it has in the full book, so a number means the same question in every PDF."""
    numbers, n = {}, 0
    for t in bank['topics']:
        for q in t['questions']:
            n += 1
            numbers[q['id']] = n
    total = sum(len(t['questions']) for t in topics)
    hot = sum(1 for t in topics for q in t['questions'] if q.get('likely', 0) >= HOT)
    cover = (f'<div class="cover"><h1>{esc(title)}</h1><div class="meta">{esc(exam["meta"])} · {total} questions with answers · '
             f'{hot} marked <span class="star">★</span> · fact-checked {esc(bank["checked"])}</div>'
             f'<div class="how"><b>How to use this book</b><ul>'
             f'<li>Cover the <b>Ans:</b> lines with a strip of paper, answer in your head, then slide it down to check.</li>'
             f'<li>Tick ☐ when you know a question. Come back to the unticked ones the next day.</li>'
             f'<li><span class="star">★</span> = high chance of appearing ({esc(exam["ranked"])}). Revise these first.</li>'
             f'<li>Real paper: {esc(exam["paper_note"])}. Marking: {esc(exam["marking"])}.</li></ul></div>')
    if len(topics) > 1:
        rows, group = [], None
        for t in topics:
            if t['group'] != group:
                group = t['group']
                rows.append(f'<tr class="group"><td colspan="3">{esc(GROUP_NAMES.get(group, group))}</td></tr>')
            first, last = numbers[t['questions'][0]['id']], numbers[t['questions'][-1]['id']]
            stars = sum(1 for q in t['questions'] if q.get('likely', 0) >= HOT)
            rows.append(f'<tr><td>{esc(t["name"])}</td><td class="num">Q {first}–{last}</td><td class="num">{stars} <span class="star">★</span></td></tr>')
        cover += (f'<table class="contents"><tr><th>Topic</th><th class="num">Questions</th><th class="num">High chance</th></tr>'
                  f'{"".join(rows)}</table>')
    cover += '</div>'
    sections = []
    for i, t in enumerate(topics):
        stars = sum(1 for q in t['questions'] if q.get('likely', 0) >= HOT)
        head = f'<h2>{esc(t["name"])}<span>{len(t["questions"])} questions · {stars} marked <span class="star">★</span></span></h2>'
        items = ''.join(print_item_html(numbers[q['id']], q) for q in t['questions'])
        first = ' first' if len(topics) == 1 and i == 0 else ''
        sections.append(f'<section class="cat{first}">{head if len(topics) > 1 else ""}<div class="cols"><ol>{items}</ol></div></section>')
    css = PRINT_CSS.replace('__FOOTER__', exam['footer'])
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{esc(title)}</title><style>{css}</style></head>'
            f'<body>{cover}{"".join(sections)}</body></html>')


def document_html(exam, bank, topics, title):
    if exam.get('layout') == 'print':
        return print_document_html(exam, bank, topics, title)
    if exam.get('layout') == 'readable':
        return readable_document_html(exam, bank, topics, title)
    total = sum(len(t['questions']) for t in topics)
    hot = sum(1 for t in topics for q in t['questions'] if q.get('likely', 0) >= HOT)
    head = (
        f'<div class="head"><h1>{esc(title)}</h1><div class="meta">{esc(exam["meta"])}<br>'
        f'{total} Q · {hot}★ · checked {esc(bank["checked"])}</div></div>'
        f'<p class="legend">★ = high chance of appearing ({esc(exam["ranked"])}). '
        f'Each answer is followed by the key fact and its source. Marking: {esc(exam["marking"])}.</p>'
    )
    contents = ''
    if len(topics) > 1:
        entries = ' · '.join(f'<b>{esc(t["name"])}</b> {len(t["questions"])}' for t in topics)
        contents = f'<p class="contents">Contents: {entries}</p>'
    single = len(topics) == 1
    body = ''.join(category_html(t, heading=not single) for t in topics)
    css = CSS.replace('__FOOTER__', exam['footer'])
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{esc(title)}</title><style>{css}</style></head>'
            f'<body>{head}{contents}<div class="cols">{body}</div></body></html>')


def pdf_complete(path):
    if not path.exists() or path.stat().st_size < 1000:
        return False
    with path.open('rb') as f:
        f.seek(-1024, 2)
        return b'%%EOF' in f.read()


def print_pdf(page_html, out_path, workdir):
    """Chrome on macOS can linger after printing, so wait for a finished file and then stop it."""
    src = workdir / (out_path.stem + '.html')
    src.write_text(page_html)
    cmd = [CHROME, '--headless=new', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer',
           f'--user-data-dir={workdir / "profile"}', f'--print-to-pdf={out_path}', src.as_uri()]
    proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline:
            if proc.poll() is not None or pdf_complete(out_path):
                time.sleep(0.5)
                break
            time.sleep(0.25)
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
    if not pdf_complete(out_path):
        raise RuntimeError(f'Chrome did not finish writing {out_path.name}')


def build(name):
    exam = EXAMS[name]
    raw = exam['bank'].read_bytes()
    bank = json.loads(raw)
    topics = bank['topics']
    prefix = exam['prefix']
    for t in topics:
        if t['key'] == 'all' or not re.fullmatch(r'[a-z0-9-]+', t['key']):
            raise SystemExit(f'Topic key {t["key"]!r} cannot be used in a PDF file name.')
    jobs = [('all', topics, exam.get('all_title', 'Questions & answers: all categories'))]
    jobs += [(t['key'], [t], t['name']) for t in topics]
    staging = OUT.with_name(f'pdf.staging-{name}')
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for key, subset, title in jobs:
            out = staging / f'{prefix}-{key}.pdf'
            print_pdf(document_html(exam, bank, subset, title), out, work)
            print(f'  {out.stat().st_size // 1024:5d} KB  {out.name}')
    manifest = {'bankSha256': hashlib.sha256(raw).hexdigest(), 'keys': [t['key'] for t in topics]}
    (staging / exam['manifest']).write_text(json.dumps(manifest, indent=1) + '\n')
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob(f'{prefix}-*.pdf'):
        old.unlink()
    for new in staging.iterdir():
        new.replace(OUT / new.name)
    staging.rmdir()


def main():
    names = sys.argv[1:] or list(EXAMS)
    unknown = [n for n in names if n not in EXAMS]
    if unknown:
        raise SystemExit(f'Unknown exam {unknown[0]!r}. Use one of: {", ".join(EXAMS)}.')
    for name in names:
        print(f'{name}:')
        build(name)


if __name__ == '__main__':
    main()
