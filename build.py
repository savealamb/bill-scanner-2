"""Build an offline, single-file scanner from the fitted banks. No dataset required."""
import base64
import json
from pathlib import Path
from shutil import copyfile

from render_prints import embed

HERE = Path(__file__).resolve().parent


def render():
    page = (HERE/'template.html').read_text()
    fallback = json.loads((HERE/'fallback-model.json').read_text())
    samples = (HERE/'examples.json').read_text()
    if [sample['label'] for sample in json.loads(samples)] != ['$1', '$20']:
        raise ValueError('Demo requires the two reviewed specimen images')
    for key, value in {
        'SCANNER_STYLE': (HERE/'scanner.css').read_text(),
        'DISPLAY_LICENSE': (HERE/'vendor/source-serif-4-OFL.txt').read_text().replace('*/', '* /'),
        'DISPLAY_FONT': 'data:font/woff2;base64,' + base64.b64encode(
            (HERE/'vendor/source-serif-4-latin-500-normal.woff2').read_bytes()).decode(),
        'WALLPAPER_JS': (HERE/'wallpaper.js').read_text(),
        'WALLPAPER_POSTER': 'data:image/webp;base64,' +
                            base64.b64encode((HERE/'twilight.webp').read_bytes()).decode(),
        'CLOSE_VIEW': (HERE/'close.html').read_text(),
        'BOX_STYLE': (HERE/'box.css').read_text(),
        'CLOSE_STYLE': (HERE/'close.css').read_text(),
        'CASH_BOX': (HERE/'cashbox.js').read_text(),
        'CLOSE_UI': (HERE/'close-ui.js').read_text(),
        'SERIAL_ENGINE': (HERE/'serials.js').read_text()+'Serials.load('+(HERE/'serial-digits.json').read_text()+
            ',s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)));',
        'SCANNER_UI': (HERE/'scanner.js').read_text().replace('BOX_UI', (HERE/'box-ui.js').read_text()),
        'SAMPLE_PHOTOS': json.dumps(['data:image/jpeg;base64,'+base64.b64encode(p.read_bytes()).decode()
                                     for p in sorted((HERE/'samples').glob('*.jpg'))]),
        'THEME_STYLE': (HERE/'themes.css').read_text(),
        'THEME_JS': (HERE/'themes.js').read_text(),
        'MODEL_JSON': json.dumps(fallback['model']),
        'CALIBRATION_JSON': json.dumps(fallback['calibration']),
        'SAMPLES_JSON': samples,
    }.items():
        page = page.replace(key, value)
    return embed(page)


if __name__ == '__main__':
    html = render()
    dist = HERE/'dist'
    dist.mkdir(exist_ok=True)
    for path in (HERE/'index.html', dist/'index.html'):
        path.write_text(html)
    copyfile(HERE/'LICENSE', dist/'LICENSE')
    print(f'Built scanner ({len(html.encode()):,} bytes)')
