#!/usr/bin/env python3
"""
Builds the ForkHell demo video (default 2:40) from real app screenshots.

  python3 docs/video/build.py [--out PATH] [--length 160] [--voice Daniel]

Needs: macOS `say`, ffmpeg, Google Chrome, Pillow, and a static build of the app
(the script makes one). Scene text lives in docs/video/narration.json: edit it and re-run.
Writes: the .mp4, plus a .srt subtitle file next to it for YouTube.
"""
import argparse, json, math, os, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / 'docs' / 'screenshots'
HERE = Path(__file__).resolve().parent
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
FONTS = ROOT / 'node_modules' / '@fontsource'
W, H, FPS = 1920, 1080, 30

ap = argparse.ArgumentParser()
ap.add_argument('--out', default=str(ROOT.parent / 'forkhell-demo.mp4'))
ap.add_argument('--length', type=float, default=160.0)
ap.add_argument('--voice', default='Reed (English (UK))')
ap.add_argument('--plain-voice', action='store_true', help='skip the deep, echoing crypt effect on the narration')
ap.add_argument('--recordings', help='folder with your own voice, one file per scene (01-intro.m4a …)')
ap.add_argument('--crypt-fx', action='store_true', help='also put the deep crypt effect on your recordings')
args = ap.parse_args()
if args.recordings and not args.crypt_fx:
    args.plain_voice = True

# Crypt narrator: pitch down ~12% (same speed), then a stone-room echo.
VOICE_FX = 'anull' if args.plain_voice else (
    'asetrate=44100*0.88,aresample=44100,atempo=1.1364,'
    'aecho=0.8:0.6:70|140:0.22|0.12,lowpass=f=7000'
)

work = Path(os.environ.get('KIROCREW_SCRATCH') or tempfile.mkdtemp()) / 'forkhell-video'
shutil.rmtree(work, ignore_errors=True)
(work / 'frames').mkdir(parents=True)
prof = work / 'chrome-profile'


def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.exit(f'command failed: {cmd[0]}\n{r.stderr[-2000:]}')
    return r.stdout


def chrome_shot(url, out, w, h, budget=5000, extra=()):
    subprocess.run([CHROME, '--headless=new', '--no-sandbox', '--disable-gpu', f'--user-data-dir={prof}',
                    '--allow-file-access-from-files', '--hide-scrollbars', f'--window-size={w},{h}',
                    f'--virtual-time-budget={budget}', f'--screenshot={out}', *extra, url],
                   capture_output=True)
    if not Path(out).exists():
        sys.exit(f'screenshot failed: {url}')


def font_face(name, family):
    f = FONTS / name / 'files' / f'{name}-latin-400-normal.woff2'
    return f"@font-face{{font-family:'{family}';src:url('file://{f}') format('woff2');}}"


FACES = font_face('creepster', 'Creepster') + font_face('special-elite', 'Special Elite') + font_face('nosifer', 'Nosifer')

# ── 1. extra source images ───────────────────────────────────────────────────

def make_sources():
    print('· building the app and taking fresh shots')
    static = work / 'static'
    run(['npx', 'vite', 'build', '--base', './', '--outDir', str(static), '--emptyOutDir'], cwd=ROOT)
    tall = work / 'issues-tall.png'
    chrome_shot(f'file://{static}/index.html?repo=expressjs/express&issue=7532', tall, 1400, 1650, 30000,
                ['--force-prefers-reduced-motion'])
    from PIL import Image
    im = Image.open(tall).convert('RGB')
    im.crop((120, 0, 1290, 1000)).save(work / 'issues-top.png')
    im.crop((500, 1000, 1290, 1650)).save(work / 'issues-spec.png')

    cards = {
        'what': f"""
<img src="file://{ROOT}/public/logo.svg" width=150 style="display:block;margin:0 auto 6px">
<div class=t>What is ForkHell?</div><div class=s>a repo scanner for developers and AI agents, dressed as a horror game</div>
<table>
<tr><td>1 · explain</td><td>how any GitHub repo works, and where to start</td></tr>
<tr><td>2 · rank</td><td>open issues by how haunted they are</td></tr>
<tr><td>3 · find</td><td>where each bug hides in the code</td></tr>
<tr><td>4 · bind</td><td>each issue into a ready Kiro spec</td></tr>
</table>
<pre>web app  ·  CLI  ·  MCP server</pre>""",
        'mcp': f"""
<div class=t>ForkHell MCP server</div><div class=s>forkhell mcp · stdio · read-only on GitHub</div>
<table>
<tr><td>explain_repo</td><td>how it runs, its modules, reading order</td></tr>
<tr><td>module_map</td><td>Mermaid graph + JSON per module</td></tr>
<tr><td>list_haunted_issues</td><td>issues ranked by haunt score</td></tr>
<tr><td>issue_context</td><td>likely files, snippets, earlier PRs</td></tr>
<tr><td>write_kiro_spec</td><td>.kiro/specs/fix-issue-&lt;n&gt;/</td></tr>
</table>
<pre>agent → explain_repo → list_haunted_issues → issue_context → write_kiro_spec → Kiro runs the tasks</pre>""",
        'kiro': """
<div class=t>Built entirely in Kiro Crew</div><div class=s>.kiro/ in the repo</div>
<table>
<tr><td>specs/forkhell/</td><td>requirements (EARS), design, tasks</td></tr>
<tr><td>steering/</td><td>product · tech · forkhell-mcp (always on)</td></tr>
<tr><td>hooks/forkhell.json</td><td>typecheck · property tests · mapping sync · theme guard</td></tr>
<tr><td>settings/mcp.json</td><td>ForkHell's own MCP server</td></tr>
<tr><td>17 property tests</td><td>caught a newline-in-title bug</td></tr>
</table>""",
        'end': f"""
<img src="file://{ROOT}/public/logo.svg" width=260 style="display:block;margin:0 auto 10px">
<div class=logo>FORKHELL</div>
<div class=s style="text-align:center;font-size:34px">Find the bugs that haunt your repo.</div>
<div class=s style="text-align:center;font-size:30px;margin-top:26px;color:#d8cbb4">forkhell.vercel.app · github.com/eketeUg/forkhell</div>""",
    }
    css = FACES + """
body{margin:0;width:1920px;height:1080px;background:radial-gradient(ellipse at 50% 30%,#2a0507,#050101 70%);color:#d8cbb4;
font-family:'Special Elite',monospace;display:flex;flex-direction:column;justify-content:center;align-items:center}
.t{font-family:Creepster;font-size:96px;color:#c4161c;text-shadow:0 0 18px #8a0000,3px 3px 0 #000;letter-spacing:3px}
.s{font-size:30px;color:#7a6a58;margin:4px 0 34px}
.logo{font-family:Nosifer;font-size:120px;color:#b0080e;text-shadow:0 0 14px #ff1e2d,0 0 50px #5a0000;text-align:center}
table{border-collapse:collapse;font-size:36px}td{padding:12px 28px;border-bottom:1px solid #3a1010}
td:first-child{color:#ff7a1a;font-family:'Courier New',monospace;font-weight:bold}
pre{margin-top:40px;font-size:26px;color:#b9a58a;font-family:'Courier New',monospace}"""
    for name, body in cards.items():
        page = work / f'{name}.html'
        page.write_text(f'<html><head><style>{css}</style></head><body>{body}</body></html>')
        chrome_shot(f'file://{page}', work / f'{name}.png', W, H, 3000)


def source(name):
    for p in (work / f'{name}.png', SHOTS / f'{name}.jpg', SHOTS / f'{name}.png'):
        if p.exists():
            return p
    sys.exit(f'missing image for scene: {name}')

# ── 2. narration ─────────────────────────────────────────────────────────────

def duration(path):
    return float(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)]).strip())


def narrate(scenes, rate):
    for i, s in enumerate(scenes):
        a = work / f'vo{i:02d}.aiff'
        run(['say', '-v', args.voice, '-r', str(rate), '-o', str(a), s['text']])
        s['vo'] = a
        s['vo_len'] = duration(a)
    return sum(s['vo_len'] for s in scenes)


AUDIO_EXT = ('.opus', '.m4a', '.mp3', '.wav', '.aiff', '.aif', '.caf', '.ogg', '.webm', '.flac')


def use_recordings(scenes, folder):
    """Your own voice: one file per scene, named like 01-intro.m4a (number and/or scene id).
    Leading and trailing silence is trimmed, and the voice is cleaned (rumble cut, noise reduced, levelled)."""
    files = [p for p in folder.iterdir() if p.suffix.lower() in AUDIO_EXT] if folder.is_dir() else []
    missing = []
    for i, s in enumerate(scenes):
        num, sid = f'{i+1:02d}', s['id']
        hit = next((p for p in files if p.stem.lower() in (num, sid, f'{num}-{sid}', f'{num}_{sid}')), None) \
            or next((p for p in files if p.stem.lower().startswith(num)), None)
        if not hit:
            missing.append(f'{num}-{sid}')
            continue
        clean = work / f'vo{i:02d}.wav'
        trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.15'
        run(['ffmpeg', '-y', '-i', str(hit), '-ac', '1', '-ar', '44100', '-af',
             f'{trim},areverse,{trim},areverse,highpass=f=80,afftdn=nf=-25,'
             'acompressor=threshold=-20dB:ratio=3:attack=10:release=200,loudnorm=I=-16:TP=-1.5', str(clean)])
        s['vo'] = clean
        s['vo_len'] = duration(clean)
        print(f'  {num} {sid:9s} {s["vo_len"]:.1f}s  ← {hit.name}')
    if missing:
        sys.exit(f'missing recordings in {folder}: ' + ', '.join(missing))
    return sum(s['vo_len'] for s in scenes)

# ── 3. frames (Chrome renders the caption in the horror font) ────────────────

def frame(i, s):
    img = source(s['image'])
    page = work / f'frame{i:02d}.html'
    page.write_text(f"""<html><head><style>{FACES}
body{{margin:0;width:{W}px;height:{H}px;background:radial-gradient(ellipse at 50% 40%,#1a0405,#030000 75%);overflow:hidden}}
.wrap{{position:absolute;left:60px;right:60px;top:40px;bottom:150px;display:flex;align-items:center;justify-content:center}}
img{{max-width:100%;max-height:100%;box-shadow:0 0 60px #8a000088,0 0 0 2px #3a1010}}
.cap{{position:absolute;left:0;right:0;bottom:44px;text-align:center;font-family:Creepster;font-size:64px;letter-spacing:2px;
color:#ff1e2d;text-shadow:0 0 16px #8a0000,3px 3px 0 #000}}
.vig{{position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.7))}}
</style></head><body><div class=wrap><img src="file://{img}"></div><div class=vig></div><div class=cap>{s['caption']}</div></body></html>""")
    out = work / 'frames' / f'{i:02d}.png'
    chrome_shot(f'file://{page}', out, W, H, 2500)
    return out

# ── 4. sound ─────────────────────────────────────────────────────────────────

SFX = {
    # brown-ish rumble with a crack
    'thunder': "aevalsrc='0.9*(random(0)*2-1)*exp(-1.6*t)*(0.6+0.4*sin(2.4*t)^2)+0.25*(random(1)*2-1)*exp(-30*t)':d=3.2,lowpass=f=420,volume=2.2",
    # bell: inharmonic partials
    'toll': "aevalsrc='(0.35*sin(2*PI*98*t)+0.5*sin(2*PI*196*t)+0.25*sin(2*PI*233*t)+0.2*sin(2*PI*306*t)+0.15*sin(2*PI*392*t))*exp(-1.3*t)':d=4.5,volume=0.7",
    'growl': "aevalsrc='0.6*sin(2*PI*(70-30*t)*t+3*sin(2*PI*6*t))*exp(-2*t)+0.3*(random(0)*2-1)*exp(-2.5*t)':d=1.2,lowpass=f=600,volume=1.3",
    'scream': "aevalsrc='0.3*sin(2*PI*(1250*exp(-0.9*t))*t+20*sin(2*PI*9*t))*exp(-2.2*t)':d=1.3,highpass=f=300,volume=0.6",
}


def build():
    scenes = json.loads((HERE / 'narration.json').read_text())
    make_sources()

    rate, lead, tail = 172, 1.2, 1.5
    if args.recordings:
        talk = use_recordings(scenes, Path(args.recordings).expanduser())
        spare = args.length - talk - lead - tail - 0.25 * (len(scenes) - 1)
        rate = 'your voice'
        if spare < 0.3 * len(scenes):
            print(f'! your recordings total {talk:.1f}s: the video will run past {args.length:.0f}s'
                  f' (Devpost judges stop at 180s)')
    else:
        for _ in range(6):
            talk = narrate(scenes, rate)
            spare = args.length - talk - lead - tail - 0.25 * (len(scenes) - 1)
            if 0.35 * len(scenes) <= spare <= 1.6 * len(scenes):
                break
            rate = int(rate * (talk / (args.length - lead - tail - 0.9 * len(scenes))))
            rate = max(140, min(230, rate))
    gap = max(0.3, spare / len(scenes))
    print(f'· voice {args.voice if not args.recordings else "recorded"} ({rate}), speech {talk:.1f}s, gap {gap:.2f}s per scene')

    # timeline
    t = 0.0
    for i, s in enumerate(scenes):
        s['start'] = t
        s['vo_at'] = t + (lead if i == 0 else 0.25)
        s['len'] = (s['vo_at'] - t) + s['vo_len'] + gap + (tail if i == len(scenes) - 1 else 0)
        t += s['len']
    total = t
    print(f'· total {total:.1f}s')

    # video: one clip per scene with a slow push-in, then concat
    clips = []
    for i, s in enumerate(scenes):
        f = frame(i, s)
        n = math.ceil(s['len'] * FPS)
        clip = work / f'clip{i:02d}.mp4'
        z = f"1+0.05*on/{n}"
        run(['ffmpeg', '-y', '-loop', '1', '-framerate', str(FPS), '-t', f"{s['len']:.3f}", '-i', str(f),
             '-vf', f"scale={W*2}:{H*2},zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS},"
                    f"fade=t=in:st=0:d=0.35,fade=t=out:st={max(0, s['len']-0.35):.3f}:d=0.35",
             '-frames:v', str(n), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '20', str(clip)])
        clips.append(clip)
        print(f'  scene {i+1:2d}/{len(scenes)} {s["id"]:9s} {s["len"]:.1f}s')
    lst = work / 'clips.txt'
    lst.write_text(''.join(f"file '{c}'\n" for c in clips))
    video = work / 'video.mp4'
    run(['ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', str(video)])

    # audio: low drone bed + narration + effects
    inputs, filters, mix = [], [], []
    drone = (f"aevalsrc='0.16*sin(2*PI*55*t)+0.14*sin(2*PI*55.6*t)+0.06*sin(2*PI*82.4*t)"
             f"+0.05*(random(0)*2-1)':d={total:.2f},lowpass=f=180,volume=0.55,afade=t=in:d=2,afade=t=out:st={total-3:.2f}:d=3")
    filters.append(f'{drone}[bed]')
    mix.append('[bed]')
    for i, s in enumerate(scenes):
        inputs += ['-i', str(s['vo'])]
        k = len(inputs) // 2 - 1
        filters.append(f"[{k}:a]aresample=44100,{VOICE_FX},adelay={int(s['vo_at']*1000)}:all=1,volume=1.6[v{i}]")
        mix.append(f'[v{i}]')
    sfx_at = [(0.0, 'thunder')] + [(s['start'], s['sfx']) for s in scenes if s.get('sfx')]
    for j, (at, name) in enumerate(sfx_at):
        filters.append(f"{SFX[name]},aresample=44100,adelay={int(at*1000)}:all=1[s{j}]")
        mix.append(f'[s{j}]')
    filters.append(f"{''.join(mix)}amix=inputs={len(mix)}:normalize=0,alimiter=limit=0.95[a]")
    audio = work / 'audio.m4a'
    run(['ffmpeg', '-y', *inputs, '-filter_complex', ';'.join(filters), '-map', '[a]', '-t', f'{total:.2f}',
         '-c:a', 'aac', '-b:a', '192k', str(audio)])

    out = Path(args.out)
    run(['ffmpeg', '-y', '-i', str(video), '-i', str(audio), '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
         '-c:a', 'copy', '-shortest', '-movflags', '+faststart', str(out)])

    # subtitles for YouTube
    def ts(x):
        h, r = divmod(x, 3600); m, s_ = divmod(r, 60)
        return f'{int(h):02d}:{int(m):02d}:{int(s_):02d},{int((s_ % 1) * 1000):03d}'
    srt = '\n'.join(f"{i+1}\n{ts(s['vo_at'])} --> {ts(s['vo_at'] + s['vo_len'])}\n{s['text']}\n" for i, s in enumerate(scenes))
    out.with_suffix('.srt').write_text(srt)
    print(f'✝ {out} ({duration(out):.1f}s)\n✝ {out.with_suffix(".srt")}')


build()
