"""Print the WBPSC Clerkship PDFs with headless Chrome (A4, Bengali through the Mac's own Bengali fonts).

usage: python3 scripts/build_wbpsc_pdfs.py
Writes public/pdf/wbpsc-pyq-{all,english,gs,arithmetic}.pdf (official previous-year questions, topic by topic, with
answers and explanations) and public/pdf/wbpsc-notes-{english,gs,arithmetic}.pdf (the study notes), plus
public/pdf/wbpsc-manifest.json. Mock questions are never printed: a mock must stay unseen until it is taken.
Fails when a Bengali PDF does not embed a Bengali font (it would print empty boxes).
"""
import hashlib
import html
import json
import re
import shutil
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_pdfs import print_pdf  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'src' / 'data' / 'wbpsc'
OUT = ROOT / 'public' / 'pdf'
PREFIX = 'wbpsc'
SECTIONS = [('english', 'English', 'en'), ('gs', 'সাধারণ জ্ঞান (General Studies)', 'bn'), ('arithmetic', 'পাটিগণিত (Arithmetic)', 'bn')]
BENGALI_FONTS = (b'KohinoorBangla', b'BanglaMN', b'BanglaSangamMN', b'NotoSansBengali')
FONT_STACK = '"Helvetica Neue", "Kohinoor Bangla", "Bangla MN", "Bangla Sangam MN", Arial, sans-serif'
TOKEN = re.compile(r'\*\*([^*]+)\*\*|\{\{(frac|bar|dot):([^{}]*)\}\}|\n')

CSS = """
@page { size: A4; margin: 12mm 12mm 14mm;
  @bottom-center { content: "WBPSC Clerkship Part-I \\00B7  __TITLE__ \\00B7  page " counter(page) " of " counter(pages); font: 7.5pt __FONT__; color: #555; } }
* { box-sizing: border-box; }
body { margin: 0; color: #111; font: 10.5pt/1.5 __FONT__; }
:lang(bn) { line-height: 1.65; }
.head { padding-bottom: 2mm; border-bottom: 1pt solid #111; margin-bottom: 3mm; }
.head h1 { margin: 0 0 1mm; font: 700 16pt/1.2 __FONT__; }
.head .meta { font-size: 9pt; color: #333; }
.cols { column-count: 2; column-gap: 7mm; column-rule: 0.5pt solid #bbb; }
.cat { margin-top: 3mm; }
.cat h2 { margin: 0 0 1mm; padding: 1mm 0; font: 700 11.5pt/1.3 __FONT__; border-bottom: 0.8pt solid #111; break-after: avoid; }
ol { list-style: none; margin: 0; padding: 0; }
li.item { padding: 1.6mm 0 1.8mm; border-bottom: 0.4pt solid #ccc; break-inside: avoid; }
.q { font-weight: 600; }
.src { font-size: 8pt; color: #555; }
.a { margin-top: 0.5mm; color: #0B5A2F; font-weight: 700; }
.ex { margin-top: 0.4mm; color: #333; font-size: 9pt; }
.frac { display: inline-block; vertical-align: middle; text-align: center; font-size: 0.8em; line-height: 1.05; }
.frac .n { display: block; border-bottom: 0.6pt solid currentColor; padding: 0 1px; }
.frac .d { display: block; padding: 0 1px; }
.rbar { text-decoration: overline; }
.rdot { text-decoration: overline dotted; }
.note { break-before: page; }
.note:first-of-type { break-before: auto; }
.note h2 { font: 700 15pt/1.25 __FONT__; margin: 0 0 1mm; }
.note .summary { color: #333; margin: 0 0 2mm; }
.note h3 { font: 700 12pt/1.3 __FONT__; margin: 3mm 0 1mm; break-after: avoid; }
.box { border: 0.6pt solid #999; border-radius: 2mm; padding: 1.5mm 2.5mm; margin: 1.5mm 0; break-inside: avoid; }
.box .t { font-weight: 700; }
.rule { border-color: #2944AE; } .trick { border-color: #0B5A2F; } .mnemonic { border-color: #8A5A00; background: #FFF8E8; }
.trap { border-color: #A11; background: #FFF2F2; } .recall { border-color: #111; background: #F4F4F4; }
table { border-collapse: collapse; width: 100%; margin: 1.5mm 0; font-size: 9pt; }
th, td { border: 0.4pt solid #999; padding: 0.8mm 1.5mm; text-align: left; vertical-align: top; }
th { background: #EEE; }
tr { break-inside: avoid; }
"""


def inline(text):
    out, last = [], 0
    text = str(text)
    for m in TOKEN.finditer(text):
        out.append(html.escape(text[last:m.start()], quote=False))
        if m.group(0) == '\n':
            out.append('<br>')
        elif m.group(1) is not None:
            out.append('<b>%s</b>' % html.escape(m.group(1), quote=False))
        else:
            kind, body = m.group(2), m.group(3).strip()
            if kind == 'frac':
                f = re.match(r'^(?:(\d+) )?(\d+)/(\d+)$', body)
                out.append('%s<span class="frac"><span class="n">%s</span><span class="d">%s</span></span>' % (
                    f.group(1) or '', f.group(2), f.group(3)) if f else html.escape(body, quote=False))
            else:
                out.append('<span class="r%s">%s</span>' % (kind, html.escape(body, quote=False)))
        last = m.end()
    out.append(html.escape(text[last:], quote=False))
    return ''.join(out)


def page(title, lang, body):
    css = CSS.replace('__FONT__', FONT_STACK).replace('__TITLE__', title.replace('"', ''))
    return ('<!doctype html><html lang="%s"><head><meta charset="utf-8"><title>%s</title><style>%s</style></head><body>%s</body></html>'
            % (lang, html.escape(title), css, body))


def pyq_doc(bank, groups, title):
    pyq_ids = {i for s in bank.get('sets', []) if s['kind'] == 'pyq' for i in s['ids']}
    printed, cats = [], []
    for t in bank['topics']:
        if t['group'] not in groups:
            continue
        qs = [q for q in t['questions'] if q['id'] in pyq_ids]
        if not qs:
            continue
        items = []
        for i, q in enumerate(qs, 1):
            ans = q['options']['ABCD'.index(q['answer'])]
            status = ' (বাতিল / cancelled)' if q.get('dropped') else ''
            items.append('<li class="item" lang="%s"><div class="q">%d. %s</div><div class="src">%s%s</div>'
                         '<div class="a">উত্তর / Ans (%s) %s</div><div class="ex">%s</div></li>' % (
                             t['lang'], i, inline(q['q']), html.escape(q.get('source', '')), status, q['answer'], inline(ans), inline(q['explanation'])))
            printed.append(q['id'])
        cats.append('<section class="cat"><h2 lang="%s">%s · %d</h2><ol>%s</ol></section>' % (t['lang'], html.escape(t['name']), len(qs), ''.join(items)))
    head = ('<div class="head"><h1>%s</h1><div class="meta">Official WBPSC Clerkship Part-I papers (2019 and 2023 cycles), '
            'topic by topic, with answers from the Commission\'s keys and explanations · %d questions</div></div>' % (html.escape(title), len(printed)))
    return page(title, 'bn' if groups != {'english'} else 'en', head + '<div class="cols">%s</div>' % ''.join(cats)), printed


def block_html(b):
    t = b['t']
    if t == 'h':
        return '<h3>%s</h3>' % inline(b['text'])
    if t == 'p':
        return '<p>%s</p>' % inline(b['text'])
    if t == 'list':
        tag = 'ol' if b.get('ordered') else 'ul'
        return '<%s style="padding-left:5mm;list-style:%s">%s</%s>' % (
            tag, 'decimal' if b.get('ordered') else 'disc', ''.join('<li>%s</li>' % inline(i) for i in b['items']), tag)
    if t in ('rule', 'trick'):
        return '<div class="box %s"><div class="t">%s</div><div>%s</div></div>' % (t, inline(b['title']), inline(b['text']))
    if t == 'mnemonic':
        return '<div class="box mnemonic"><div class="t">%s</div><div>%s</div></div>' % (inline(b['cue']), inline(b['text']))
    if t == 'trap':
        return '<div class="box trap">%s</div>' % inline(b['text'])
    if t == 'table':
        head = ''.join('<th>%s</th>' % inline(h) for h in b['head'])
        rows = ''.join('<tr>%s</tr>' % ''.join('<td>%s</td>' % inline(c) for c in r) for r in b['rows'])
        return '<table><thead><tr>%s</tr></thead><tbody>%s</tbody></table>' % (head, rows)
    if t == 'example':
        steps = ''.join('<li>%s</li>' % inline(s) for s in b['steps'])
        src = ' <span class="src">· %s</span>' % html.escape(b['source']) if b.get('source') else ''
        return '<div class="box"><div class="t">%s%s</div><ol style="padding-left:5mm;list-style:decimal">%s</ol><div class="a">%s</div></div>' % (
            inline(b['q']), src, steps, inline(b['answer']))
    raise SystemExit('unknown note block %r' % t)


def notes_doc(notes, group, title, lang):
    parts = []
    for n in notes:
        if n['group'] != group:
            continue
        recall = ''.join('<li>%s</li>' % inline(r) for r in n.get('recall', []))
        parts.append('<section class="note" lang="%s"><h2>%s</h2><p class="summary">%s</p>%s%s</section>' % (
            n['lang'], inline(n['title']), inline(n['summary']),
            '<div class="box recall"><div class="t">%s</div><ul style="padding-left:5mm">%s</ul></div>' % (
                'এক নজরে মনে রাখুন' if n['lang'] == 'bn' else 'Recall card', recall) if recall else '',
            ''.join(block_html(b) for b in n['blocks'])))
    head = '<div class="head"><h1>%s</h1><div class="meta">WBPSC Clerkship Part-I 2026 · study notes · %d topics</div></div>' % (
        html.escape(title), len(parts))
    return page(title, lang, head + ''.join(parts)), len(parts)


def check_bengali_font(path):
    data = path.read_bytes()
    if b'LastResort' in data:
        raise SystemExit('%s: Chrome fell back to the LastResort font (empty boxes)' % path.name)
    if not any(f in data for f in BENGALI_FONTS):
        raise SystemExit('%s: no Bengali font embedded' % path.name)


def main():
    bank_raw = (DATA / 'bank.json').read_bytes()
    notes_raw = (DATA / 'notes.json').read_bytes()
    bank, notes = json.loads(bank_raw), json.loads(notes_raw)['topics']
    jobs, printed = [], []
    doc, ids = pyq_doc(bank, {'english', 'gs', 'arithmetic'}, 'Previous-year questions · সব বিষয়')
    jobs.append(('pyq-all', doc, True))
    printed += ids
    for group, name, lang in SECTIONS:
        doc, _ = pyq_doc(bank, {group}, 'Previous-year questions · %s' % name)
        jobs.append(('pyq-%s' % group, doc, lang == 'bn'))
        doc, count = notes_doc(notes, group, 'Study notes · %s' % name, lang)
        jobs.append(('notes-%s' % group, doc, lang == 'bn'))
    staging = OUT.with_name('pdf.staging-wbpsc')
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    with tempfile.TemporaryDirectory() as tmp:
        for key, doc, bengali in jobs:
            out = staging / ('%s-%s.pdf' % (PREFIX, key))
            print_pdf(doc, out, Path(tmp))
            if bengali:
                check_bengali_font(out)
            print('  %5d KB  %s' % (out.stat().st_size // 1024, out.name))
    manifest = {'bankSha256': hashlib.sha256(bank_raw).hexdigest(), 'notesSha256': hashlib.sha256(notes_raw).hexdigest(),
                'files': [k for k, _, _ in jobs], 'questionIds': sorted(set(printed))}
    (staging / 'wbpsc-manifest.json').write_text(json.dumps(manifest, indent=1) + '\n')
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('%s-*.pdf' % PREFIX):
        old.unlink()
    for new in staging.iterdir():
        new.replace(OUT / new.name)
    staging.rmdir()


if __name__ == '__main__':
    main()
