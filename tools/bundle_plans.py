"""Bundle all parish plans into data/plans.json, the single file the page loads.

The plans stay as separate files in data/plans/ (one per parish, easy to review
and update); run this script after changing any of them:

    python3 tools/bundle_plans.py
"""
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / 'data'


def main():
    parishes = json.loads((DATA / 'parishes.json').read_text())['parishes']
    plans = []
    for parish in parishes.values():
        if parish.get('plan'):
            plan = json.loads((DATA / parish['plan']).read_text())
            plan['parish'] = parish['name']  # one naming style on the page
            plan.pop('uncertain', None)  # notes for maintainers, not used by the page
            plans.append(plan)
    out = DATA / 'plans.json'
    out.write_text(json.dumps({'plans': plans}, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(plans)} plans, {out.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
