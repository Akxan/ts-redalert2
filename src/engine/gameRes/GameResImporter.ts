import { MixFile } from '../../data/MixFile';
import { Engine } from '../Engine';
import { sleep } from '../../util/time';
import { ChecksumError } from './importError/ChecksumError';
import { FileNotFoundError as GameResFileNotFoundError } from './importError/FileNotFoundError';
import { ArchiveExtractionError } from './importError/ArchiveExtractionError';
import { VirtualFile } from '../../data/vfs/VirtualFile';
import { mixDatabase } from '../mixDatabase';
import { Palette } from '../../data/Palette';
import { ShpFile } from '../../data/ShpFile';
import { ImageUtils } from '../gfx/ImageUtils';
import * as stringUtils from '../../util/string';
import { MediaConverter } from './MediaConverter';
import { FileNotFoundError as VfsFileNotFoundError } from '../../data/vfs/FileNotFoundError';
import { IOError } from '../../data/vfs/IOError';
import { RealFileSystemDir } from '../../data/vfs/RealFileSystemDir';
import { NoWebAssemblyError } from './importError/NoWebAssemblyError';
import { HttpRequest, DownloadError } from '../../network/HttpRequest';
import { ArchiveDownloadError } from './importError/ArchiveDownloadError';
import type { Config } from '../../Config';
import type { Strings } from '../../data/Strings';
import type { DataStream } from '../../data/DataStream';
interface SevenZipWasmModule {
    FS: any;
    callMain: (args: string[]) => void;
}
interface SevenZipWasmOptions {
    quit?: (code: number, message?: string) => void;
}
declare function createSevenZipWasm(options?: SevenZipWasmOptions): Promise<SevenZipWasmModule>;
const REQUIRED_MIX_SIZES = new Map<string, number>()
    .set("ra2.mix", 281895456)
    .set("language.mix", 53116040)
    .set("multi.mix", 25856283)
    .set("theme.mix", 76862662);
function formatMib(bytes: number): number {
    return bytes / 1024 / 1024;
}
export type ImportProgressCallback = (text?: string, backgroundImage?: Blob | string) => void;
export type ImportSource = URL | File | FileSystemDirectoryHandle | FileSystemFileHandle;
const MP3_OPTIONS = ["-vn", "-ar", "22050", "-q:a", "5"];
export class GameResImporter {
    private appConfig: Config;
    private strings: Strings;
    private readonly converter = new MediaConverter();
    constructor(appConfig: Config, strings: Strings) {
        this.appConfig = appConfig;
        this.strings = strings;
    }
    async import(source: ImportSource | undefined, targetRfsRootDir: RealFileSystemDir, onProgress: ImportProgressCallback): Promise<void> {
        try {
            await this.importFiles(source, targetRfsRootDir, onProgress);
        }
        finally {
            this.converter.dispose();
        }
    }
    private async importFiles(source: ImportSource | undefined, targetRfsRootDir: RealFileSystemDir, onProgress: ImportProgressCallback): Promise<void> {
        const essentialMixes = ["ra2.mix", "language.mix", "multi.mix", "theme.mix"];
        const optionalMixes = new Set(["theme.mix"]);
        const tauntsDirName = Engine.rfsSettings.tauntsDir;
        const S = this.strings;
        onProgress(S.get("ts:import_preparing_for_import"));
        if (!source) {
            throw new Error("Import source is undefined.");
        }
        if (source instanceof URL || source instanceof File || (source as any).kind === "file") {
            if (typeof WebAssembly !== 'object' || typeof WebAssembly.instantiate !== 'function') {
                throw new NoWebAssemblyError("WebAssembly is not available or not an object.");
            }
            let sevenZipModule: SevenZipWasmModule;
            let sevenZipExitCode: number | undefined;
            let sevenZipErrorMessage: string | undefined;
            try {
                const sevenZipWasmModule = await import("7z-wasm");
                const sevenZipFactory = sevenZipWasmModule.default as any;
                sevenZipModule = await sevenZipFactory({
                    locateFile: (path: string, scriptDirectory: string) => {
                        if (path === '7zz.wasm') {
                            return '/7zz.wasm';
                        }
                        return path;
                    },
                    quit: (code: number, exitStatus: any) => {
                        sevenZipExitCode = code;
                        sevenZipErrorMessage = exitStatus?.message || String(exitStatus);
                    },
                });
            }
            catch (e: any) {
                console.error('[GameResImporter] Failed to load/create 7z-wasm:', e);
                if (e.message?.match(/Load failed|Failed to fetch/i)) {
                    const error = new DownloadError("Failed to load 7z-wasm module");
                    (error as any).originalError = e;
                    throw error;
                }
                if (e instanceof WebAssembly.RuntimeError) {
                    const error = new IOError("Couldn't load 7z-wasm due to runtime error");
                    (error as any).originalError = e;
                    throw error;
                }
                throw e;
            }
            let archiveData: Uint8Array;
            let archiveName: string;
            if (source instanceof URL) {
                let downloadedBytes = 0;
                const urlStr = source.toString();
                const corsProxy = this.appConfig.getCorsProxy?.(source.hostname);
                let effectiveUrl = urlStr;
                if (corsProxy) {
                    effectiveUrl = `${corsProxy}${encodeURIComponent(urlStr)}`;
                }
                try {
                    const buffer = await new HttpRequest().fetchBinary(effectiveUrl, undefined, {
                        onProgress: (delta, total) => {
                            downloadedBytes += delta;
                            const progressText = total
                                ? S.get("ts:downloadingpgsize", formatMib(downloadedBytes), formatMib(total), (downloadedBytes / total) * 100)
                                : S.get("ts:downloadingpgunkn", formatMib(downloadedBytes));
                            onProgress(progressText);
                        },
                    });
                    archiveData = new Uint8Array(buffer);
                    archiveName = source.pathname.split('/').pop() || "archive.7z";
                }
                catch (e: any) {
                    if (downloadedBytes === 0 && e instanceof DownloadError) {
                        const error = new ArchiveDownloadError(urlStr, "Archive download failed at start");
                        (error as any).originalError = e;
                        throw error;
                    }
                    throw e;
                }
            }
            else if (source instanceof File) {
                archiveData = new Uint8Array(await source.arrayBuffer());
                archiveName = source.name;
            }
            else {
                const fileHandle = source as FileSystemFileHandle;
                const file = await fileHandle.getFile();
                archiveData = new Uint8Array(await file.arrayBuffer());
                archiveName = file.name;
            }
            onProgress(S.get("ts:import_loading_archive"));
            sevenZipModule.FS.chdir("/tmp");
            try {
                const fileStream = sevenZipModule.FS.open(archiveName, "w+");
                sevenZipModule.FS.write(fileStream, archiveData, 0, archiveData.byteLength, 0, true);
                sevenZipModule.FS.close(fileStream);
            }
            catch (e: any) {
                if (e instanceof DOMException) {
                    const error = new IOError(`Could not write archive to Emscripten FS "${archiveName}" (${e.name})`);
                    (error as any).originalError = e;
                    throw error;
                }
                throw e;
            }
            const entriesToExtract = [...essentialMixes, tauntsDirName];
            for (const entryName of entriesToExtract) {
                onProgress(S.get("ts:import_extracting", entryName));
                await sleep(100);
                sevenZipExitCode = undefined;
                sevenZipErrorMessage = undefined;
                sevenZipModule.callMain(["x", "-ssc-", "-aoa", archiveName, entryName]);
                if (sevenZipExitCode !== 0 && sevenZipExitCode !== undefined) {
                    if (sevenZipExitCode === 1 && entryName === tauntsDirName) {
                        console.warn(`Taunts directory "${entryName}" not found in archive, or non-fatal extraction issue. Skipping.`);
                    }
                    else if (sevenZipExitCode === 1 && optionalMixes.has(entryName)) {
                        console.warn(`Optional mix file "${entryName}" not found in archive or non-fatal extraction issue. Skipping.`);
                    }
                    else {
                        const baseErrorMsg = `7-Zip exited with code ${sevenZipExitCode} for ${entryName}`;
                        if (sevenZipErrorMessage?.match(/out of memory|allocation/i)) {
                            const error = new RangeError(`${baseErrorMsg} - Out of memory`);
                            (error as any).originalError = new Error(sevenZipErrorMessage);
                            throw error;
                        }
                        const error = new ArchiveExtractionError(`${baseErrorMsg}`);
                        (error as any).originalError = new Error(sevenZipErrorMessage);
                        throw error;
                    }
                }
                const emFsCurrentDirContents = sevenZipModule.FS.lookupPath(sevenZipModule.FS.cwd())["node"].contents;
                const extractedEntryNames = Object.keys(emFsCurrentDirContents);
                if (entryName !== tauntsDirName) {
                    const mixFileNameInFs = extractedEntryNames.find(name => stringUtils.equalsIgnoreCase(name, entryName)) || entryName;
                    onProgress(S.get("ts:import_importing", mixFileNameInFs));
                    let fileData;
                    try {
                        fileData = this.readFileFromEmFs(sevenZipModule.FS, mixFileNameInFs);
                        sevenZipModule.FS.unlink(mixFileNameInFs);
                    }
                    catch (e: any) {
                        if (e.errno === 44 && optionalMixes.has(entryName)) {
                            console.warn(`Optional Mix file "${entryName}" not found in Emscripten FS after extraction. Skipping.`);
                            continue;
                        }
                        if (e.errno === 44 && !REQUIRED_MIX_SIZES.has(entryName.toLowerCase())) {
                            console.warn(`File "${entryName}" not found in Emscripten FS and not strictly required. Skipping.`);
                            continue;
                        }
                        throw new GameResFileNotFoundError(entryName);
                    }
                    await this.importMixArchive(fileData, targetRfsRootDir, onProgress, S);
                }
                else {
                    const tauntsDirInFs = extractedEntryNames.find(name => stringUtils.equalsIgnoreCase(name, tauntsDirName));
                    if (tauntsDirInFs) {
                        const tauntsDirNode = sevenZipModule.FS.lookupPath(tauntsDirInFs)["node"];
                        const tauntFileNames = Object.keys(tauntsDirNode.contents).map(name => `${tauntsDirInFs}/${name}`);
                        try {
                            const targetTauntsDir = await targetRfsRootDir.getOrCreateDirectory(tauntsDirName, true);
                            for (const tauntFilePath of tauntFileNames) {
                                onProgress(S.get("ts:import_importing", tauntFilePath));
                                const fileData = this.readFileFromEmFs(sevenZipModule.FS, tauntFilePath);
                                sevenZipModule.FS.unlink(tauntFilePath);
                                await targetTauntsDir.writeFile(fileData);
                            }
                        }
                        catch (e: any) {
                            if (!(e instanceof DOMException || e instanceof IOError || e.errno === 44))
                                throw e;
                            console.warn("Failed to copy taunts folder. Skipping.", e);
                        }
                    }
                    else {
                        console.warn("Taunts folder not found in archive after extraction. Skipping.");
                    }
                }
            }
            sevenZipModule.FS.unlink(archiveName);
            try {
                await targetRfsRootDir.openFile("ra2.mix");
            }
            catch (e) {
                if (e instanceof VfsFileNotFoundError || e instanceof IOError) {
                    onProgress(this.strings.get("GUI:LoadingEx"));
                    console.error("Essential file ra2.mix not found after import. Reloading might be necessary.");
                    throw new Error("Import verification failed: ra2.mix not found.");
                }
                throw e;
            }
        }
        else {
            const sourceDirWrapper = new RealFileSystemDir(source as FileSystemDirectoryHandle, true);
            const sourceEntries = await sourceDirWrapper.listEntries();
            for (const mixName of essentialMixes) {
                onProgress(S.get("ts:import_importing", mixName));
                const actualFileName = sourceEntries.find(entry => stringUtils.equalsIgnoreCase(entry, mixName)) || mixName;
                let virtualFile;
                try {
                    virtualFile = await sourceDirWrapper.openFile(actualFileName);
                }
                catch (e: any) {
                    if (e instanceof VfsFileNotFoundError) {
                        if (optionalMixes.has(mixName)) {
                            console.warn(`Optional Mix file "${mixName}" not found in source directory. Skipping.`);
                            continue;
                        }
                        throw new GameResFileNotFoundError(mixName);
                    }
                    throw e;
                }
                await this.importMixArchive(virtualFile, targetRfsRootDir, onProgress, S);
            }
            const tauntsDirInSource = sourceEntries.find(entry => stringUtils.equalsIgnoreCase(entry, tauntsDirName)) || tauntsDirName;
            let sourceTauntsDir: RealFileSystemDir | undefined;
            try {
                sourceTauntsDir = await sourceDirWrapper.getDirectory(tauntsDirInSource);
            }
            catch (e: any) {
                if (!(e instanceof VfsFileNotFoundError || e instanceof IOError))
                    throw e;
                console.warn(`Taunts directory "${tauntsDirInSource}" not found in source (${e.name}). Skipping.`);
            }
            if (sourceTauntsDir) {
                try {
                    const targetTauntsRfsDir = await targetRfsRootDir.getOrCreateDirectory(tauntsDirName, true);
                    for await (const rawFile of sourceTauntsDir.getRawFiles()) {
                        onProgress(S.get("ts:import_importing", `${targetTauntsRfsDir.name}/${rawFile.name}`));
                        const virtualFile = await VirtualFile.fromRealFile(rawFile);
                        await targetTauntsRfsDir.writeFile(virtualFile);
                    }
                }
                catch (e: any) {
                    if (!(e instanceof IOError))
                        throw e;
                    console.warn("Failed to copy taunts folder from source. Skipping.", e);
                }
            }
        }
        onProgress(this.strings.get("GUI:LoadingEx"));
    }
    private readFileFromEmFs(emFs: any, filePath: string): VirtualFile {
        emFs.chmod(filePath, 0o700);
        const fileNode = emFs.lookupPath(filePath)["node"];
        if (!fileNode || !fileNode.contents) {
            throw new VfsFileNotFoundError(`File node or contents missing in Emscripten FS for ${filePath}`);
        }
        const fileData = fileNode.contents.subarray(0, fileNode.usedBytes);
        const fileName = filePath.slice(filePath.lastIndexOf('/') + 1);
        return VirtualFile.fromBytes(fileData, fileName);
    }
    private async importMixArchive(mixVirtualFile: VirtualFile, targetRfsRootDir: RealFileSystemDir, onProgress: ImportProgressCallback, S: Strings): Promise<void> {
        const mixFileNameLower = mixVirtualFile.filename.toLowerCase();
        const isThemeMix = !!mixFileNameLower.match(/^theme[^.]*\.mix$/);
        if (mixVirtualFile.getSize() === 0) {
            if (isThemeMix) {
                console.warn(`Mix file ${mixVirtualFile.filename} is empty. Skipping theme import.`);
                return;
            }
            throw new ChecksumError(`Mix file "${mixFileNameLower}" is empty`, mixFileNameLower);
        }
        if (!isThemeMix) {
            await targetRfsRootDir.writeFile(mixVirtualFile, mixFileNameLower);
        }
        if (isThemeMix) {
            const musicDirName = Engine.rfsSettings.musicDir;
            const targetMusicDir = await targetRfsRootDir.getOrCreateDirectory(musicDirName, true);
            await this.importMusic(mixVirtualFile, targetMusicDir, (percent) => onProgress(S.get("ts:import_importing_pg", mixFileNameLower, percent.toFixed(0))));
        }
        else if (mixFileNameLower.match(/language\.mix$/)) {
            onProgress(S.get("ts:import_importing_long", mixFileNameLower));
        }
        else if (mixFileNameLower.match(/ra2\.mix$/)) {
            const splashImageBlob = await this.importSplashImage(mixVirtualFile, targetRfsRootDir);
            if (splashImageBlob)
                onProgress(undefined, splashImageBlob);
        }
    }
    private async importMusic(mixVirtualFile: VirtualFile, targetMusicDir: RealFileSystemDir, onProgressPercent: (percent: number) => void): Promise<void> {
        let mixFileInstance: MixFile;
        try {
            mixFileInstance = new MixFile(mixVirtualFile.stream as DataStream);
        }
        catch (e) {
            console.warn(`Failed to read music mix archive "${mixVirtualFile.filename}". Skipping.`, e);
            return;
        }
        const knownMusicFiles = mixDatabase.get(mixVirtualFile.filename.toLowerCase());
        if (!knownMusicFiles) {
            console.warn(`File "${mixVirtualFile.filename}" not found in mix database. Skipping music import.`);
            return;
        }
        if (!await this.converter.isReady()) {
            return;
        }
        const totalFiles = knownMusicFiles.length;
        let processedFiles = 0;
        for (const wavFileNameInMix of knownMusicFiles) {
            processedFiles++;
            onProgressPercent((processedFiles / totalFiles) * 100);
            if (!wavFileNameInMix.toLowerCase().endsWith('.wav')) {
                console.warn(`Music file "${wavFileNameInMix}" in mix ${mixVirtualFile.filename} is not a WAV file. Skipping.`);
                continue;
            }
            const mp3FileName = wavFileNameInMix.replace(/\.wav$/i, ".mp3");
            if (mixFileInstance.containsFile(wavFileNameInMix)) {
                const wavFileEntry = mixFileInstance.openFile(wavFileNameInMix);
                if (wavFileEntry.stream.byteLength > 0) {
                    let mp3Data: Uint8Array | undefined;
                    try {
                        mp3Data = await this.converter.convert(wavFileNameInMix, wavFileEntry.getBytes(), mp3FileName, MP3_OPTIONS);
                    }
                    catch (e) {
                        console.warn(`Failed to convert music file "${wavFileNameInMix}" to MP3. Skipping.`, e);
                        continue;
                    }
                    if (mp3Data) {
                        try {
                            const virtualMp3 = VirtualFile.fromBytes(mp3Data, mp3FileName);
                            await targetMusicDir.writeFile(virtualMp3);
                        }
                        catch (e) {
                            console.warn(`Failed to write music file "${mp3FileName}" to target. Skipping.`, e);
                        }
                    }
                }
                else {
                    console.warn(`Music file "${wavFileNameInMix}" is empty in the mix archive. Skipping.`);
                }
            }
            else {
                console.warn(`Music file "${wavFileNameInMix}" was not found in mix archive "${mixVirtualFile.filename}". Skipping.`);
            }
        }
    }
    private async importSplashImage(ra2MixVirtualFile: VirtualFile, targetRfsRootDir: RealFileSystemDir): Promise<Blob | undefined> {
        const ra2Mix = new MixFile(ra2MixVirtualFile.stream as DataStream);
        if (!ra2Mix.containsFile("local.mix")) {
            throw new GameResFileNotFoundError("local.mix");
        }
        const localMixFile = ra2Mix.openFile("local.mix");
        const localMix = new MixFile(localMixFile.stream);
        if (!localMix.containsFile("glsl.shp")) {
            throw new GameResFileNotFoundError("glsl.shp");
        }
        if (!localMix.containsFile("gls.pal")) {
            throw new GameResFileNotFoundError("gls.pal");
        }
        const glslShpFile = localMix.openFile("glsl.shp");
        const glsPalFile = localMix.openFile("gls.pal");
        const shpFile = new ShpFile(glslShpFile);
        const palette = new Palette(glsPalFile);
        const pngBlob = await ImageUtils.convertShpToPng(shpFile, palette);
        const splashImgFileName = Engine.rfsSettings.splashImgFileName;
        let splashFile: File | undefined;
        try {
            splashFile = new File([pngBlob], splashImgFileName, { type: pngBlob.type });
        }
        catch (e) {
            console.error('[GameResImporter] Failed to create splash image file. Skipping.', e);
        }
        if (splashFile) {
            const virtualSplashFile = VirtualFile.fromBytes(new Uint8Array(await splashFile.arrayBuffer()), splashImgFileName);
            await targetRfsRootDir.writeFile(virtualSplashFile);
        }
        return pngBlob;
    }
}
