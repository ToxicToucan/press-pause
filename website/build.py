"""Makes the website from src and docs/PRIVACY.md. Run it again after either changes.

python3 website/build.py            writes site/, and preview/ (all of it in one file, not in git)
python3 website/build.py <folder>   also makes the pictures again, from what pictures.js saved there
"""

import base64, html, json, re, shutil, sys
from pathlib import Path

here = Path(__file__).resolve().parent
repo, src = here.parent, here / 'src'
shots = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if shots:
    from PIL import Image
# The themes the site can wear, and the names of their pictures. The ones based on code editors
# stay out until their names are checked.
THEMES = {
    'beige': 'beige',
    'midnight': 'midnight',
    'brown': 'brown',
    'cereallane': 'cereal',
    'poster': 'poster',
    'ninetyeight': 'ninetyeight',
    'onebit': 'onebit',
    'bluedisk': 'bluedisk',
    'phosphor': 'phosphor',
}
themes = {t['id']: t for t in json.loads((repo / 'docs/design/themes.json').read_text())}
img = here / 'site/img'
img.mkdir(parents=True, exist_ok=True)
shutil.rmtree(here / 'preview', ignore_errors=True)
# The colors of the wall and the shelf, read from the pictures.
walls = json.loads((src / 'walls.json').read_text()) if (src / 'walls.json').exists() else {}
hexed = lambda c: '#%02x%02x%02x' % c


def light(c):
    v = [int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    v = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]


def contrast(a, b):
    a, b = sorted((light(a), light(b)))
    return (b + 0.05) / (a + 0.05)


# Each theme becomes a set of CSS variables, named as in themes.json.
css = []
report = []  # text that would be hard to read
for id, file in THEMES.items():
    t = themes[id]
    c = t['colors']
    s = t['style']
    if shots:
        stand = Image.open(shots / f'{file}-stand.png').convert('RGB')
        trio = Image.open(shots / f'{file}-trio.png').convert('RGB')
        at = lambda y: hexed(stand.getpixel((385 * 4, int(y * 4))))
        cut = lambda i, x0, y0, x1, y1: i.crop((x0 * 4, y0 * 4, x1 * 4, y1 * 4))
        save = lambda i, n: i.save(img / f'{id}-{n}.webp', lossless=True, method=6)
        # Points on the app's Home at 390 wide, four pixels each.
        save(cut(stand, 24, 262, 352, 420), 'now')
        save(cut(trio, 16, 376, 356, 515), 'trio')
        save(cut(stand, 0, 420, 390, 448), 'board')
        save(cut(stand, 0, 174, 390, 194), 'lid')
        for n in ('shelves', 'maps', 'board', 'timeline', 'player', 'duo'):
            save(Image.open(shots / f'{file}-{n}.png').convert('RGB'), 'cards' if n == 'board' else n)
        walls[id] = {'wall': at(300), 'rim': at(422.5), 'ledge': at(410)}
    heavy = s.get('heavy')
    bw = 3 if heavy else 2
    v = dict(c)
    v.update(walls[id])
    v['sign'] = '#e8e0cc' if t['scheme'] == 'dark' else '#fff6df'
    v['onWall'] = c['onBackground']
    v['accentLine'] = c['accent'] if contrast(c['accent'], c['surface']) >= 3 else c['text']
    v['bw'] = f'{bw}px'
    v['key'] = s['keys']['edge'] if s.get('keys') else c['line']
    v['keydrop'] = f"3px 3px 0 {s['keys']['shadow']}" if s.get('keys') else 'none'
    v['drop'] = f"{5 if heavy else 3}px {5 if heavy else 3}px 0 {c['shadow']}"
    if s.get('bevel'):
        l, d = s['bevel']['light'], s['bevel']['dark']
        v['key'] = f'{l} {d} {d} {l}'
        v['drop'] = 'none'
        v['panelLine'] = v['mainLine'] = f'{l} {d} {d} {l}'
    if s['titleBar'] == 'solid':
        v['mainBar'] = c['mainStripe']
        v['mainPlate'] = 'transparent'
    else:
        v['mainBar'] = (
            f"repeating-linear-gradient({c['header']} 0 2px,{c['mainStripe']} 2px 3px,{c['header']} 3px 4px) content-box,{c['header']}"
        )
        v['mainPlate'] = c['header']
    v['tile'] = f'url(img/{id}-board.webp)'
    v['lid'] = f'url(img/{id}-lid.webp)'
    if contrast(v['mainTitle'], v['mainPlate'] if v['mainPlate'] != 'transparent' else c['mainStripe']) < 4.5:
        v['mainTitle'] = c['onHeader']
    rule = ';'.join(f'--{k}:{x}' for k, x in v.items()) + f";color-scheme:{t['scheme']}"
    css.append((id, rule))
    for a, b in (
        ('onWall', 'wall'),
        ('onBackground', 'background'),
        ('onBackgroundMuted', 'background'),
        ('text', 'surface'),
        ('textMuted', 'surface'),
        ('onAccent', 'accent'),
        ('mainTitle', 'mainPlate' if s['titleBar'] != 'solid' else 'mainStripe'),
        ('onHeader', 'header'),
        ('link', 'background'),
    ):
        r = contrast(v[a], v[b])
        if r < 4.5:
            report.append(f'{id}: {a} on {b} {r:.1f}')
if shots:
    (src / 'walls.json').write_text(json.dumps(walls, indent=2) + '\n')
look = dict(css)
style = (
    f":root{{{look['beige']}}}\n@media(prefers-color-scheme:dark){{:root{{{look['midnight']}}}}}\n"
    + '\n'.join(f'[data-look={i}]{{{r}}}' for i, r in css)
    + '\n'
    + (src / 'site.css').read_text()
)
looks = ''.join(
    f'<button type="button" value="{i}" aria-pressed="false"><i aria-hidden="true">'
    + ''.join(
        f'<b style="background:{themes[i]["colors"][k]}"></b>'
        for k in ('background', 'surface', 'text', 'accent')
    )
    + f'</i>{themes[i]["name"]}</button>'
    for i in THEMES
)
# The privacy text comes from the repo, so the site can't say something else than the app.
md = (repo / 'docs/PRIVACY.md').read_text()
# As the app does (privacyFor), say nothing about a sync that isn't on yet.
if not json.loads((repo / 'app.json').read_text())['expo']['extra']['syncUrl']:
    md = re.sub(r'^- Sync is .*\n', '', md, flags=re.M)

# The site is about the iPhone app, until there is one for Android to download.
md = re.sub(r'^## On Android\n.*?(?=^## |\Z)', '', md, flags=re.M | re.S)


def inline(x):
    x = html.escape(x, quote=False)
    x = re.sub(r'(https://[^\s]+[^\s.])', r'<a href="\1">\1</a>', x)
    return re.sub(r'([\w.]+@[\w.]+\w)', r'<a href="mailto:\1">\1</a>', x)


head, *parts = re.split(r'^## ', md, flags=re.M)
ps = [p for p in head.strip().split('\n\n')[1:]]
privacy = '<main id="privacy"><div class="in page"><h1>Privacy</h1>' + ''.join(
    f'<p>{inline(p)}</p>' for p in ps
)
own = (src / 'privacy-site.md').read_text()


def box(part):
    title, _, rest = part.partition('\n')
    items = re.findall(r'^- (.+)$', rest, flags=re.M)
    plain = [x for x in rest.strip().split('\n') if x and not x.startswith('- ')]
    body = '<ul>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + '</ul>' if items else ''
    return (
        f'<div class="win"><h2 class="bar">{html.escape(title)}</h2>{body}'
        + (
            f'<div class="pad">' + ''.join(f'<p style="margin:0">{inline(x)}</p>' for x in plain) + '</div>'
            if plain
            else ''
        )
        + '</div>'
    )


privacy += ''.join(box(p) for p in parts[:-1]) + box(own) + box(parts[-1]) + '</div></main>'
logo = (repo / 'docs/images/logo.svg').read_text()
logo = re.sub(r' role="img" aria-label="[^"]*"', ' aria-hidden="true"', logo)
home = (src / 'home.html').read_text().replace('{{LOOKS}}', looks).replace('data-n="board"', 'data-n="cards"')
support = (src / 'support.html').read_text()


def nav(here_):
    link = lambda f, n: f'<a href="{f}.html"' + (' aria-current="page"' if f == here_ else '') + f'>{n}</a>'
    return f'<a class="skip" href="#{here_}">Skip to the text</a><header class="case top"><div class="in"><nav aria-label="Pages"><a class="logo" href="index.html">{logo}Press Pause</a>{link("support","Support")}{link("privacy","Privacy")}</nav>'


hero = (src / 'hero.html').read_text()
foot = (src / 'footer.html').read_text()
early = (
    "<script>{const d=document.documentElement;d.dataset.all='"
    + ' '.join(THEMES)
    + "';let l;try{l=localStorage.getItem('look')}catch{}const t=d.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');d.dataset.look=d.dataset.all.split(' ').includes(l)?l:t==='dark'?'midnight':'beige'}</script>"
)


def page(title, about, body, extra=''):
    return f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>{title}</title><meta name="viewport" content="width=device-width,initial-scale=1">{about}{early}<link rel="icon" href="img/icon.png"><link rel="stylesheet" href="site.css">{extra}</head><body>{body}<script src="site.js"></script></body></html>'


about = lambda x: f'<meta name="description" content="{x}">'
out = here / 'site'
(out / 'site.css').write_text(style)
shutil.copy(src / 'site.js', out)
(out / 'fonts').mkdir(exist_ok=True)
for f in src.glob('*.woff2'):
    shutil.copy(f, out / 'fonts')
shutil.copy(src / 'IBM-Plex-LICENSE.txt', out / 'fonts/IBM-Plex-LICENSE.txt')
shutil.copy(repo / 'assets/fonts/DepartureMono-LICENSE.txt', out / 'fonts/')
shutil.copy(repo / 'assets/images/favicon.png', img / 'icon.png')
board = '<div class="board"></div></header>'
(out / 'index.html').write_text(
    page(
        'Press Pause, a video game journal for iPhone',
        about(
            'A video game journal and companion for iPhone. Keep notes, maps and to-dos for any game, and know what to do next after months away.'
        ),
        nav('home') + hero + board + home + foot,
    )
)
(out / 'support.html').write_text(
    page(
        'Support - Press Pause',
        about('Help with Press Pause, and how to write to us.'),
        nav('support') + '</div>' + board + support + foot,
    )
)
(out / 'privacy.html').write_text(
    page(
        'Privacy - Press Pause',
        about('What Press Pause does with what you write.'),
        nav('privacy') + '</div>' + board + privacy + foot,
    )
)
# One page for the private preview: the same parts, switched by the address.
shutil.copytree(out, here / 'preview')
pre = here / 'preview'
for f in ('support.html', 'privacy.html'):
    (pre / f).unlink()
one = (
    nav('home')
    + hero.replace('<div class="hero">', '<div class="hero" data-on="home">').replace(
        '<div class="stand">', '<div class="stand" data-on="home">'
    )
    + board
    + home
    + support
    + privacy
    + foot
)
one = (
    one.replace('href="index.html"', 'href="#home"')
    .replace('href="support.html"', 'href="#support"')
    .replace('href="privacy.html"', 'href="#privacy"')
)
search = '<meta name="claude:search" content="Draft website for Press Pause, a video game journal app for iPhone: a front page with a working session demo and nine color themes to pick from, a support page and a privacy page. Retro desktop look with pixel art and a wooden shelf. A landing page or product site.">'
swap = f"<script>{(src / 'preview.js').read_text()}</script>"
(pre / 'index.html').write_text(page('Press Pause website draft', search, one + swap))
# In one file, so the preview needs nothing beside it.
kinds = {'.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2'}
data = lambda p: f"data:{kinds[p.suffix]};base64,{base64.b64encode(p.read_bytes()).decode()}"
text = (pre / 'index.html').read_text()
sheet = re.sub(r'url\(([^)]+)\)', lambda m: f'url({data(pre/m[1])})', (pre / 'site.css').read_text())
shown = {
    f'img/{p.name}': data(p)
    for p in sorted((pre / 'img').glob('*.webp'))
    if not p.stem.endswith(('-board', '-lid'))
}
code = (pre / 'site.js').read_text()
text = (
    text.replace('<link rel="stylesheet" href="site.css">', f'<style>{sheet}</style>')
    .replace('href="img/icon.png"', f'href="{data(pre/"img/icon.png")}"')
    .replace(
        '<script src="site.js"></script>',
        f'<script>window.pics={json.dumps(shown)}</script><script>{code}</script>',
    )
)
shutil.rmtree(pre)
pre.mkdir()
(pre / 'index.html').write_text(text)
print('\n'.join(report) or 'contrast fine')
