# 声音

声音有三个来源，先后顺序固定：

1. **原版录音**（来自玩家自己的游戏文件）：武器、爆炸、单位回应、界面。只要原版有，就用原版。
2. **自制录音**（[public/res/sound](../public/res/sound)，449 个文件）：只补原版没有的声音，例如天气、脚步、履带、碎片落地、水、火、岩石、风。
3. **自制音乐**（[public/res/music](../public/res/music)，13 首）：玩家没有 `theme.mix` 时使用。

原则：画面可以是 8-bit，声音必须真实。不用合成的“哔”声，不用系统朗读的人声，不下载来路不明的录音。自制录音应比原版的枪炮、爆炸和语音更轻，不能盖过它们。

## 代码

| 位置 | 作用 |
| --- | --- |
| [src/engine/sound](../src/engine/sound) | 播放原版声音、各声道音量、语音、音乐 |
| [src/engine/sound/music](../src/engine/sound/music) | 自制音乐：按页面选曲，对局中轮流播放，曲目之间淡入淡出 |
| [VfxSoundModule.ts](../src/engine/vfx/sound/VfxSoundModule.ts) | 特效的声音。听信号和单位状态，决定播放什么 |
| `SoundDesk.ts` | 特效的声音进入游戏声道的唯一出口 |
| `SoundBank.ts` | 第一次需要时才下载并解码录音 |
| `VoicePool.ts` | 限制同时发出的声音；同类声音同时出现时取最响的 |
| `LoopSet.ts`、`LoopPlayer.ts` | 循环声，例如雨、火、履带；没有声音时不占用资源 |
| `Masking.ts` | 被大声完全盖住的背景循环不播放 |
| `Listener.ts` | 从画面中央听战场，决定远近和左右 |
| `OriginalLoop.ts` | 使用原版的环境声 |
| `levels.ts` | 混音表：每种声音的响度（dB）、距离、最短间隔 |
| `library.ts`、`*Recordings.ts` | 录音清单 |

以上没有写目录的文件都在 [src/engine/vfx/sound](../src/engine/vfx/sound)。

## 录音清单

一个 mp3 里可以有多次录音。清单由打包程序生成，不要手工修改：

```ts
// Written by the sound packer, do not edit.
export const VERSION = "b6cb75ed";
export const SINGLES = {
    voltPlunge: [["volt/voltPlunge", 0.02, 2.2012, -16.6], /* 文件、开始秒数、长度、响度 */],
};
```

`VERSION` 会写进下载地址；录音更换后它必须改变，否则浏览器会继续使用旧文件。

## 增加一种声音

1. 先确认原版没有合适的录音。
2. 按 [scripts/sound/README.md](../scripts/sound/README.md) 的配方制作并打包，得到 mp3 和清单。
3. 在 `levels.ts` 里写好响度和间隔。响度以画面中央的声源为准；原版武器和爆炸大约是 −15 dB。
4. 在 `VfxSoundModule` 或同目录的专门文件里，对一个信号做出反应并播放。
5. 检查：`python3 scripts/sound/check_packed.py`，以及 `bun test ./src/test/vfx/SoundModule.test.ts`、`./src/test/vfx/SoundBank.test.ts`。

规矩：迷雾下面不发声；同一种声音要有多个版本，不要连续重复；声音晚于闪光多久按距离计算（雷声）。

## 配方

- `scripts/sound/make_env` 生成录音，`pack_*.py` 打包，需要 Python（numpy、scipy、Pillow）和 ffmpeg。
- `python3 scripts/sound/bodySounds.py` 生成 `body` 一组（身体、头盔、装备）。
- 后来加入的几组（`hits`、`rock`、`iron`、`energy`、`bank`、`radiation`、`air`、`ore`）在仓库里只有成品和清单，**没有生成程序**。
- 音乐：`python3 scripts/music/render.py menu`。细节见[素材与配方](assets.md)。
