"""Checks WBPSC Clerkship content files (Bengali-safe).

usage:
  python3 scripts/wbpsc_check.py <file.json> [...]   check mock / pyq / facts / drill files
  python3 scripts/wbpsc_check.py --selftest

Exit code 1 when any file has an error. Used by agents before handing a file on and by build_wbpsc_bank.py.
"""
import datetime
import json
import math
import re
import sys
import unicodedata
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SYLLABUS = ROOT / 'scripts' / 'raw' / 'wbpsc' / 'syllabus.json'
LETTERS = 'ABCD'
BENGALI = re.compile(r'[ঀ-৿]')
BENGALI_DIGITS = re.compile(r'[০-৯]')
TOKEN = re.compile(r'\{\{([a-z]+):([^{}]*)\}\}')
TOKEN_KINDS = {'frac', 'bar', 'dot'}
FRAC_BODY = re.compile(r'^(\d+ )?\d+/\d+$')
ID_PATTERNS = {
    'mock': re.compile(r'^m(\d\d)([ega])(\d\d)$'),
    'pyq': re.compile(r'^py[a-z0-9]+-\d{3}$'),
    'drill': re.compile(r'^dr-[a-z0-9-]+-\d{2,3}$'),
}
SECTION_LETTER = {'english': 'e', 'gs': 'g', 'arithmetic': 'a'}


def load_syllabus():
    data = json.loads(SYLLABUS.read_text())
    topics = {}
    for s in data['sections']:
        for t in s['topics']:
            topics[t['key']] = s['group']
    return data, topics


def wb_norm(text):
    """NFC, casefold, Bengali digits to ASCII, punctuation and markup removed. Never uses \\w (it splits Bengali words)."""
    text = unicodedata.normalize('NFC', str(text)).casefold()
    text = ''.join(chr(ord('0') + ord(c) - 0x09E6) if '০' <= c <= '৯' else c for c in text)
    text = TOKEN.sub(lambda m: m.group(2), text)
    out = []
    for c in text:
        cat = unicodedata.category(c)
        out.append(' ' if cat[0] in 'PSZ' and c not in '/.%' else c)
    return ' '.join(''.join(out).split())


def isqrt_exact(n):
    n = Fraction(n)
    num, den = math.isqrt(n.numerator), math.isqrt(n.denominator)
    if num * num != n.numerator or den * den != n.denominator:
        raise ValueError('not a perfect square: %s' % n)
    return Fraction(num, den)


CALC_ENV = {
    '__builtins__': {},
    'F': Fraction, 'Fraction': Fraction, 'gcd': math.gcd, 'lcm': lambda *a: _lcm(a), 'sqrt': isqrt_exact,
    'isqrt': math.isqrt, 'range': range, 'sum': sum, 'min': min, 'max': max, 'abs': abs, 'round': round,
    'tuple': tuple, 'list': list, 'set': set, 'sorted': sorted, 'len': len, 'all': all, 'any': any,
    'int': int, 'str': str, 'pow': pow, 'divmod': divmod, 'date': datetime.date, 'timedelta': datetime.timedelta,
    'True': True, 'False': False, 'None': None,
}


def _lcm(args):
    out = 1
    for a in args:
        out = out * a // math.gcd(out, a)
    return out


def calc_eval(expr):
    return eval(expr, dict(CALC_ENV), {})  # expressions are written by our own content agents, not users


def same(a, b):
    if isinstance(a, (int, float, Fraction)) and isinstance(b, (int, float, Fraction)):
        return Fraction(a).limit_denominator(10 ** 9) == Fraction(b).limit_denominator(10 ** 9)
    if isinstance(a, (tuple, list, set)) and isinstance(b, (tuple, list, set)):
        return sorted(map(str, a)) == sorted(map(str, b)) if isinstance(a, set) or isinstance(b, set) else \
            len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    return a == b


def check_tokens(text, where, errors):
    for kind, body in TOKEN.findall(text):
        if kind not in TOKEN_KINDS:
            errors.append('%s: unknown markup {{%s:...}}' % (where, kind))
        elif kind == 'frac' and not FRAC_BODY.match(body.strip()):
            errors.append('%s: bad fraction {{frac:%s}}' % (where, body))
        elif kind in ('bar', 'dot') and not re.match(r'^\d+$', body):
            errors.append('%s: bad recurring digits {{%s:%s}}' % (where, kind, body))
    stripped = TOKEN.sub('', text)
    if '{{' in stripped or '}}' in stripped:
        errors.append('%s: unbalanced {{ }} markup' % where)


def check_script(text, lang, where, errors):
    if lang == 'en' and BENGALI.search(text):
        errors.append('%s: Bengali characters in the English section' % where)
    if lang == 'bn':
        if BENGALI_DIGITS.search(text):
            errors.append('%s: use Western digits 0-9 in Bengali text, as the official paper does' % where)


def is_mostly_bengali(text):
    letters = [c for c in TOKEN.sub('', text) if c.isalpha()]
    if not letters:
        return True
    return sum(1 for c in letters if BENGALI.match(c)) / len(letters) >= 0.5


def check_question(q, section, lang, topics, kind, errors, require_calc=True):
    qid = q.get('id', '?')
    w = qid
    pattern = ID_PATTERNS.get(kind)
    if pattern and not pattern.match(str(qid)):
        errors.append('%s: id does not match the %s id pattern' % (w, kind))
    topic = q.get('topic')
    if topics.get(topic) != section:
        errors.append('%s: topic %r is not a %s topic in syllabus.json' % (w, topic, section))
    text, opts, ans, expl = q.get('q'), q.get('options'), q.get('answer'), q.get('explanation')
    if not isinstance(text, str) or not text.strip():
        errors.append('%s: empty question' % w)
        return
    if not isinstance(opts, list) or len(opts) != 4 or not all(isinstance(o, str) and o.strip() for o in opts):
        errors.append('%s: needs exactly 4 non-empty options' % w)
        return
    if len({wb_norm(o) for o in opts}) != 4:
        errors.append('%s: options are not distinct' % w)
    if any(re.match(r'^\s*\(?[A-Da-d][).:]\s', o) for o in opts):
        errors.append('%s: options must not carry letter prefixes' % w)
    dropped = q.get('status') == 'dropped'
    if not dropped and (not isinstance(ans, str) or ans not in LETTERS):
        errors.append('%s: answer must be one of A-D' % w)
    if not isinstance(expl, str) or len(expl.strip()) < 20:
        errors.append('%s: explanation missing or shorter than 20 characters' % w)
    for part_name, part in [('q', text)] + [('option %s' % LETTERS[i], o) for i, o in enumerate(opts)] + [('explanation', expl or '')]:
        check_tokens(part, '%s %s' % (w, part_name), errors)
        check_script(part, lang, '%s %s' % (w, part_name), errors)
    if lang == 'bn' and kind != 'pyq' and not is_mostly_bengali(text):
        errors.append('%s: question text should be in Bengali' % w)
    if lang == 'bn' and not is_mostly_bengali(expl or ''):
        errors.append('%s: explanation should be in Bengali' % w)
    if section == 'arithmetic' and not dropped and require_calc:
        check_calc(q, w, errors)


def check_calc(q, w, errors):
    calc, values = q.get('calc'), q.get('values')
    if not isinstance(calc, str) or not isinstance(values, list) or len(values) != 4:
        errors.append('%s: arithmetic needs "calc" and 4 "values"' % w)
        return
    try:
        got = calc_eval(calc)
    except Exception as e:  # noqa: BLE001 - report any evaluation failure
        errors.append('%s: calc failed: %s' % (w, e))
        return
    vals = []
    for i, v in enumerate(values):
        if v is None:
            vals.append(None)
            continue
        try:
            vals.append(calc_eval(str(v)))
        except Exception as e:  # noqa: BLE001
            errors.append('%s: value %s failed: %s' % (w, LETTERS[i], e))
            return
    ai = LETTERS.index(q['answer']) if q.get('answer') in LETTERS else -1
    if ai < 0 or vals[ai] is None or not same(got, vals[ai]):
        errors.append('%s: calc gives %r but the keyed option %s has value %r' % (w, got, q.get('answer'), vals[ai] if ai >= 0 else None))
    for i, v in enumerate(vals):
        if i != ai and v is not None and same(got, v):
            errors.append('%s: calc value %r also matches option %s' % (w, got, LETTERS[i]))


def check_mock_file(data, topics, errors):
    section = data.get('section')
    if section not in SECTION_LETTER:
        errors.append('section must be english, gs or arithmetic')
        return
    lang = 'en' if section == 'english' else 'bn'
    n = data.get('mock')
    seen = set()
    for q in data.get('questions', []):
        m = ID_PATTERNS['mock'].match(str(q.get('id')))
        if m and (int(m.group(1)) != n or m.group(2) != SECTION_LETTER[section]):
            errors.append('%s: id does not belong to mock %s %s' % (q.get('id'), n, section))
        if q.get('id') in seen:
            errors.append('%s: duplicate id' % q.get('id'))
        seen.add(q.get('id'))
        if q.get('difficulty') not in (1, 2, 3):
            errors.append('%s: difficulty must be 1, 2 or 3' % q.get('id'))
        if section == 'gs':
            if q.get('topic') in ('gs-current', 'gs-sports', 'gs-awards') and not q.get('fact') and not q.get('source'):
                errors.append('%s: current affairs, sports and awards questions need a "fact" id or a "source"' % q.get('id'))
            if q.get('topic') not in ('gs-current', 'gs-sports', 'gs-awards') and not q.get('source'):
                errors.append('%s: static GS questions need a "source"' % q.get('id'))
        check_question(q, section, lang, topics, 'mock', errors)


def check_pyq_file(data, topics, errors):
    paper = data.get('paper', {})
    for k in ('key', 'n', 'label', 'cycle', 'date', 'session', 'series', 'key_source'):
        if k not in paper:
            errors.append('paper.%s missing' % k)
    qs = data.get('questions', [])
    if len(qs) != 100:
        errors.append('a PYQ paper needs 100 questions, found %d' % len(qs))
    pns = [q.get('pn') for q in qs]
    if sorted(pns) != list(range(1, len(qs) + 1)):
        errors.append('question numbers pn must run 1..%d without gaps' % len(qs))
    ids = [q.get('id') for q in qs]
    if len(set(ids)) != len(ids):
        errors.append('duplicate ids')
    for q in qs:
        section = q.get('section')
        if section not in SECTION_LETTER:
            errors.append('%s: section must be english, gs or arithmetic' % q.get('id'))
            continue
        lang = 'en' if section == 'english' else 'bn'
        check_question(q, section, lang, topics, 'pyq', errors)


def check_facts_file(data, errors):
    ids = set()
    for f in data.get('facts', []):
        fid = f.get('id')
        if not re.match(r'^f-\d{4}-\d{2}-[a-z0-9-]+$', str(fid)):
            errors.append('%s: fact id must look like f-2026-03-short-slug' % fid)
        if fid in ids:
            errors.append('%s: duplicate fact id' % fid)
        ids.add(fid)
        for k in ('category', 'month', 'statement_bn', 'statement_en', 'date', 'sources'):
            if not f.get(k):
                errors.append('%s: %s missing' % (fid, k))
        srcs = f.get('sources') or []
        if len(srcs) < 2 or not any(s.get('official') for s in srcs if isinstance(s, dict)):
            errors.append('%s: needs at least 2 sources, one of them official' % fid)
        if BENGALI_DIGITS.search(str(f.get('statement_bn', ''))):
            errors.append('%s: use Western digits in statement_bn' % fid)


def check_file(path):
    errors = []
    _, topics = load_syllabus()
    try:
        data = json.loads(Path(path).read_text())
    except Exception as e:  # noqa: BLE001
        return ['not valid JSON: %s' % e]
    if 'mock' in data:
        check_mock_file(data, topics, errors)
    elif 'paper' in data:
        check_pyq_file(data, topics, errors)
    elif 'facts' in data:
        check_facts_file(data, errors)
    elif 'drill' in data:
        section = data.get('section')
        lang = 'en' if section == 'english' else 'bn'
        for q in data.get('questions', []):
            check_question(q, section, lang, topics, 'drill', errors)
    else:
        errors.append('unknown file kind (expected a "mock", "paper", "facts" or "drill" key)')
    return errors


def selftest():
    assert wb_norm('শতকরা') == 'শতকরা'
    assert wb_norm('৫০ টাকা') == wb_norm('50 টাকা')
    assert len({wb_norm(o) for o in ['উত্তরাখণ্ড', 'হিমাচল প্রদেশ', 'মহারাষ্ট্র', 'কর্ণাটক']}) == 4
    assert calc_eval('F(19,3)') == Fraction(19, 3)
    assert same(calc_eval('1/(F(1,10)+F(1,15)) * 1'), Fraction(6))
    assert calc_eval('lcm(4,6,8)') == 24
    assert calc_eval('sqrt(F(9,16))') == Fraction(3, 4)
    assert same(calc_eval('tuple(p for p in (2,3,5,7,11,13) if (143-3) % p == 0 and p > 3)'), (5, 7))
    errs = []
    check_tokens('{{frac:2 1/3}} and 0.{{bar:142857}}', 't', errs)
    assert not errs, errs
    check_tokens('{{frac:x}}', 't', errs)
    assert errs
    errs = []
    check_calc({'calc': '6', 'values': ['6', 'F(19,3)', 'F(20,3)', 'F(23,3)'], 'answer': 'A'}, 't', errs)
    assert not errs, errs
    check_calc({'calc': '6', 'values': ['6', 'F(19,3)', 'F(20,3)', 'F(23,3)'], 'answer': 'B'}, 't', errs)
    assert errs
    print('selftest ok')


def main(argv):
    if argv == ['--selftest']:
        selftest()
        return 0
    bad = 0
    for p in argv:
        errs = check_file(p)
        if errs:
            bad += 1
            print('%s: %d error(s)' % (p, len(errs)))
            for e in errs:
                print('  - ' + e)
        else:
            print('%s: ok' % p)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
