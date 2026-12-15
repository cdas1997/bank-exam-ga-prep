"""Build src/data/ibps-clerk-bank.json (IBPS Clerk Mains 2026 GA: 400 questions in 10 sets of 40).

Same inputs and pipeline as build_sbi_bank.py, read from scripts/raw/ibps-clerk/ (researched batches, verify/, final/,
final-input/, curation.json). pattern.json there is the pattern study the likelihood scores follow; it holds no questions.

usage: python3 scripts/build_ibps_clerk_bank.py     (add --report to list near-duplicate questions and exit)
"""
import build_sbi_bank as base

base.RAW = base.ROOT / 'scripts' / 'raw' / 'ibps-clerk'
base.OUT = base.ROOT / 'src' / 'data' / 'ibps-clerk-bank.json'
base.CHECKED = '15 December 2026'
base.EXAM_DATE = '2026-12-27'
base.SETS = 10
base.NOT_QUESTIONS = {'curation.json', 'pattern.json'}

# key: (name, group, questions per set); 40 per set, mix from the pattern study (pattern.json topic_mix, books folded into awards)
base.TOPICS = {
    'ca-national': ('National affairs & schemes in the news', 'current', 4),
    'ca-international': ('International affairs & summits', 'current', 3),
    'ca-appointments': ('Appointments', 'current', 2),
    'ca-awards': ('Awards, honours & books', 'current', 3),
    'ca-sports': ('Sports', 'current', 3),
    'ca-science': ('Science, defence & environment', 'current', 2),
    'ca-reports': ('Reports & indices', 'current', 2),
    'ca-days': ('Important days', 'current', 1),
    'bf-rbi': ('RBI updates & monetary policy', 'banking', 4),
    'bf-regulators': ('SEBI & other regulators', 'banking', 2),
    'bf-terms': ('Banking & financial terms', 'banking', 2),
    'bf-schemes': ('Government schemes & financial inclusion', 'banking', 3),
    'bf-economy': ('Indian economy & Budget', 'banking', 3),
    'bf-intl-orgs': ('International organisations', 'banking', 1),
    'sg-static': ('Static GK', 'static', 5),
}

if __name__ == '__main__':
    base.main()
