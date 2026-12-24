import { IdxFile } from '@/data/IdxFile';
import { Engine } from '@/engine/Engine';
import { getOutputScale } from '@/engine/gfx/OutputScale';
import { readPieces, type MusicPiece } from '@/engine/sound/music/MusicPieces';
import { SoundSpecs } from '@/engine/sound/SoundSpecs';
import { UI_SOUNDS, VERSION as UI_VERSION } from '@/engine/sound/uiRecordings';
import { LOOPS, SINGLES, VERSION as MATCH_VERSION } from '@/engine/vfx/sound/recordings';
import { downloadFrom } from '@/engine/vfx/sound/SoundBank';
import { LOOPS as STORM_LOOPS, SINGLES as STORM_SINGLES, VERSION as STORM_VERSION } from '@/engine/vfx/sound/stormRecordings';
import { LOOPS as MENU_LOOPS, SINGLES as MENU_SINGLES, VERSION as MENU_VERSION } from '@/gui/screen/mainMenu/backdrop/sound/recordings';
import { nameOf, type Language } from '@/tools/models/modelNames';
import { readLabels } from '@/tools/models/readLabels';
import { listGameSounds, listMusic, listRecordings, readDialogs, type SoundEntry, type SoundFile } from '@/tools/sound/soundCatalog';
import { SoundPage } from '@/tools/sound/SoundPage';
import type { Playable } from '@/tools/sound/SoundPlayer';
import { readWavInfo } from '@/tools/sound/wave';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
const MUSIC = '/res/music/';
/** Our own recordings: those of the match, of its weather, of the main menu and of the keys. */
const TABLES = { match: { ...LOOPS, ...SINGLES }, storm: { ...STORM_LOOPS, ...STORM_SINGLES }, menu: { ...MENU_LOOPS, ...MENU_SINGLES }, keys: UI_SOUNDS };
const DOWNLOADS: Record<string, (file: string) => Promise<ArrayBuffer>> = {
    match: downloadFrom('/res/sound/', MATCH_VERSION), storm: downloadFrom('/res/sound/', STORM_VERSION), menu: downloadFrom('/res/sound/', MENU_VERSION), keys: downloadFrom('/res/sound/ui/', UI_VERSION),
};
/** Loudness in dB to which the recordings are brought, and how much louder one gets at most. */
const LOUDNESS = -21, MOST_GAIN = 14;
/** The test page of everything that can be heard: the sounds of the game, our own recordings and the music. */
export class SoundTester {
    private static disposables = new CompositeDisposable();
    private static page?: SoundPage;
    /** Goes up with every page, so that a slow one notices that the visitor is gone. */
    private static visit = 0;
    static async main(fileSystem: typeof Engine.vfs, containerElement: HTMLElement, context: TestToolRuntimeContext = {}): Promise<void> {
        const visit = ++this.visit, pieces = loadPieces();
        await TestToolSupport.ensureAudio(context.cdnResourceLoader);
        const music = await pieces;
        if (visit !== this.visit) {
            return;
        }
        const language: Language = context.strings?.locale?.startsWith('zh') ? 'zh' : 'en', labels = readLabels(context.strings, language);
        const files = readFiles(fileSystem!), silent = files.filter(({ isSilent }) => isSilent).length;
        const cards = [
            ...listGameSounds(files, new SoundSpecs(Engine.getIni('sound.ini')).getAll(), language, (id) => labels.get(id)?.name ?? nameOf(id, language), readDialogs(Engine.getIni('eva.ini'))),
            ...listRecordings(TABLES, language), ...listMusic(music, language),
        ];
        const report = (selectedSound: string | null) => TestToolSupport.setState('sound', { soundCount: files.length, silentCount: silent, selectedSound });
        const host = TestToolSupport.fillWindow({ rootElement: containerElement, ...context }, () => this.page?.resize());
        const page = this.page = new SoundPage(host, cards, { text: (key) => TestToolSupport.text(key), getOutputScale, sourceOf: findSource, onPick: ({ id }) => report(id) });
        page.head.prepend(TestToolSupport.addToolBar(context, 'TS:TestSound', this.disposables));
        report(null);
    }
    static destroy(): void {
        this.visit++;
        this.page?.dispose();
        this.page = undefined;
        this.disposables.dispose();
        TestToolSupport.clearState('sound');
    }
}
function readFiles(fileSystem: NonNullable<typeof Engine.vfs>): SoundFile[] {
    const { entries } = new IdxFile(fileSystem.openFile('audio.idx').stream);
    return [...entries.keys()].map((file) => ({ name: file.replace(/\.wav$/i, ''), ...readWavInfo(fileSystem.openFile(file).getBytes()) }));
}
/** The music is an extra: the page is there without it. */
async function loadPieces(): Promise<MusicPiece[]> {
    try {
        return readPieces(await (await fetch(`${MUSIC}index.json`)).json());
    }
    catch (error) {
        console.warn('The list of the music is missing', error);
        return [];
    }
}
function findSource({ code, recording, piece }: SoundEntry): Playable {
    if (recording) {
        const { table, take: [file, start, seconds, loudness] } = recording;
        return { file: `${table}/${file}`, load: () => DOWNLOADS[table](file), start, seconds, gain: Math.min(MOST_GAIN, LOUDNESS - loudness) };
    }
    if (piece) {
        return { file: `${MUSIC}${piece.id}`, load: async () => (await fetch(`${MUSIC}${piece.id}.mp3`)).arrayBuffer(), gain: piece.gain };
    }
    // Decoding takes the bytes away, the game still needs its own.
    return { file: code, load: async () => Uint8Array.from(Engine.getSounds().get(`${code}.wav`)!.getData()).buffer };
}
