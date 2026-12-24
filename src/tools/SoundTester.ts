import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { AudioBagFile } from "@/data/AudioBagFile";
import { IdxFile } from "@/data/IdxFile";
import { Engine } from "@/engine/Engine";
import { LazyResourceCollection } from "@/engine/LazyResourceCollection";
import { WavFile } from "@/data/WavFile";
import { TestToolSupport, type TestToolRuntimeContext } from "@/tools/TestToolSupport";
import { ToolList } from "@/tools/ToolPanel";
export class SoundTester {
    private static disposables = new CompositeDisposable();
    private static sounds: LazyResourceCollection<WavFile>;
    private static audioBag: AudioBagFile;
    private static list?: ToolList;
    private static hostElement?: HTMLElement;
    static async main(fileSystem: any, containerElement: HTMLElement, context: TestToolRuntimeContext = {}): Promise<void> {
        await TestToolSupport.ensureAudio(context.cdnResourceLoader);
        const hostElement = this.hostElement = TestToolSupport.prepareHost(context, 420, 600);
        this.sounds = Engine.getSounds();
        this.audioBag = new AudioBagFile();
        const audioBagFile = fileSystem.openFile("audio.bag");
        const audioIdxFile = fileSystem.openFile("audio.idx");
        this.audioBag.fromVirtualFile(audioBagFile, new IdxFile(audioIdxFile.stream));
        fileSystem.addArchive(this.audioBag, "audio.bag");
        this.buildBrowser(hostElement);
        TestToolSupport.addToolBar(context, "TS:TestSound", this.disposables);
        TestToolSupport.setState('sound', {
            soundCount: this.audioBag.getFileList().length,
            selectedSound: null,
        });
    }
    private static selectSound(soundName: string): void {
        this.list?.mark(soundName);
        const audioContext = new AudioContext();
        const gainNode = audioContext.createGain();
        gainNode.gain.value = 0.5;
        const soundData = new Uint8Array(this.sounds.get(soundName).getData()).buffer;
        audioContext.decodeAudioData(soundData, (audioBuffer: AudioBuffer) => {
            const source = audioContext.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(gainNode).connect(audioContext.destination);
            source.start(0);
        }, (error: DOMException) => console.log(error));
        TestToolSupport.setState('sound', {
            soundCount: this.audioBag.getFileList().length,
            selectedSound: soundName,
        });
    }
    private static buildBrowser(hostElement: HTMLElement): void {
        this.list = new ToolList("TS:ToolFiles", this.audioBag.getFileList(), "soundFile", (fileName) => this.selectSound(fileName));
        hostElement.appendChild(this.list.element);
    }
    static destroy(): void {
        this.list?.element.remove();
        this.list = undefined;
        this.disposables.dispose();
        TestToolSupport.clearState('sound');
    }
}
