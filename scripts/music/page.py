"""Builds listen.html in the work folder: a page in Chinese to listen to the music, one player for each finished piece."""
import html
import importlib
import json
import os
import sys

from core import HERE, OUT, WORK

sys.path.insert(0, str(HERE / 'pieces'))
USES = {'menu': '主菜单', 'loading': '读取画面', 'battle': '战斗', 'victory': '胜利', 'defeat': '失败', 'credits': '制作名单'}

HEAD = '''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>音乐试听</title><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,">
<style>body{margin:0;padding:28px max(24px,calc(50vw - 520px));background:#14171c;color:#e6e2d6;font:16px/1.5 "PingFang SC",sans-serif}
h1{font-size:26px;margin:0 0 4px}p{color:#a9a698;margin:0 0 14px}a{color:#f0c060}h2{font-size:20px;margin:28px 0 12px;color:#f0c060}
section{background:#1d2129;padding:16px 18px;margin:0 0 12px;border-radius:6px}h3{font-size:18px;margin:0 0 2px}h3 small{font-weight:400;font-size:14px;color:#a9a698;margin-left:10px}
section p{margin:0 0 10px;color:#cfcabb}.row{display:flex;gap:12px;align-items:center;flex-wrap:wrap}audio{flex:1 1 420px;height:36px}
button{background:#2b313c;color:#e6e2d6;border:1px solid #434b59;border-radius:4px;padding:6px 12px;font:inherit;cursor:pointer}button:hover{background:#38404e}button.on{background:#a8321f;border-color:#e0563c}</style>
<h1>音乐试听</h1><p>全部由我们自己的程序计算合成，没有采样，没有下载，没有人声朗读。玩家自己导入了原版 theme.mix 的话，仍然播放原版音乐。觉得哪一段不对，告诉我曲名和大概的时间就行。</p>
'''
TAIL = '''<script>
const players=[...document.querySelectorAll('audio')];let context,source,on;
const quiet=()=>{if(source){source.stop();source=undefined}if(on){on.classList.remove('on');on=undefined}};
players.forEach(a=>a.addEventListener('play',()=>{quiet();players.forEach(b=>b!==a&&b.pause())}));
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const same=on===b;quiet();players.forEach(a=>a.pause());if(same)return;
on=b;b.classList.add('on');context??=new AudioContext();await context.resume();
const data=await (await fetch(b.dataset.src)).arrayBuffer();const buffer=await context.decodeAudioData(data);if(on!==b)return;
source=context.createBufferSource();source.buffer=buffer;source.loop=true;source.loopStart=+b.dataset.from;source.loopEnd=+b.dataset.to;source.connect(context.destination);source.start(0,source.loopEnd-6)});
</script></html>'''


def clock(seconds):
    return f'{int(seconds) // 60}:{int(seconds) % 60:02d}'


def section(entry):
    module = importlib.import_module(entry['module'])
    file = OUT / f'{entry["id"]}.mp3'
    source = f'{os.path.relpath(OUT, WORK)}/{file.name}?v={int(file.stat().st_mtime)}'
    loop = entry['loop']
    joint = f'<button data-src="{source}" data-from="{loop[0]}" data-to="{loop[1]}">听循环接缝</button>' if loop else ''
    return (f'<section><h3>{html.escape(entry["title"]["zh"])}<small>{html.escape(entry["title"]["en"])} · {clock(entry["seconds"])}</small></h3>'
            f'<p>{html.escape(module.ABOUT)}</p><div class="row"><audio controls preload="none" src="{source}"></audio>{joint}</div></section>')


def build():
    entries = json.loads((OUT / 'index.json').read_text())
    parts, last = [HEAD], None
    for entry in entries:
        entry['module'] = entry['id'].replace('-', '_')
        use = entry['use'][0]
        if use != last:
            parts.append(f'<h2>{USES[use]}</h2>')
            last = use
        parts.append(section(entry))
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / 'listen.html').write_text('\n'.join(parts + [TAIL]))


if __name__ == '__main__':
    build()
