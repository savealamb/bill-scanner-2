"""Embed only runtime code, policy settings, calibration and fitted reference banks."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
POLICY_KEYS = ('scales', 'rescue', 'retryEmpty', 'confirmScans')


def runtime_policy():
    trained = json.loads((HERE/'scan-policy.json').read_text())
    return {key: trained[key] for key in POLICY_KEYS if key in trained}


def embed(page):
    license_text = (HERE/'vendor/jsfeat-LICENSE').read_text().replace('*/', '* /')
    script = ('/* The binary test layout in the print matcher comes from JSFeat:\n'
              + license_text + ' */\n' + (HERE/'prints.js').read_text())
    policy = runtime_policy()
    loop = (HERE/'camera-loop.js').read_text().replace(
        'CONFIRM_SCANS', str(policy.pop('confirmScans', 2)))
    sources = {
        'CAMERA_MATCHER': (HERE/'camera-matcher.js').read_text(),
        'CAMERA_LOOP': loop,
        'CAMERA_BANK': (HERE/'camera-prints.json').read_text(),
        'FRAGMENT_BANK': (HERE/'fragment-model.json').read_text(),
        'THOROUGH_RATE': (HERE/'thorough-calibration.json').read_text(),
        'SEARCH_BANK': (HERE/'search-model.json').read_text(),
        'RESCUE_ENGINE': (HERE/'rescue.js').read_text() if policy.get('rescue') else '',
        'SCAN_POLICY': json.dumps(policy),
        'REFERENCE_POSES': (HERE/'poses.json').read_text(),
        'PRINT_ENGINE': script,
        'PRINT_BANK': (HERE/'prints-model.json').read_text(),
        'PRINT_RATE': json.dumps(json.loads((HERE/'scene-calibration.json').read_text())),
    }
    for token, value in sources.items():
        if page.count(token) != 1:
            raise ValueError(f'Expected a single {token} in the scanner')
        page = page.replace(token, value)
    return page
