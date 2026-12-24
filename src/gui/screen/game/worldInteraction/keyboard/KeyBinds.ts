import { DataStream } from '@/data/DataStream';
import { IniFile } from '@/data/IniFile';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { KeyCommandType } from './KeyCommandType';
const numpadArrowMap = new Map([
    [98, 40],
    [100, 37],
    [102, 39],
    [104, 38],
]);
/** Commands that the game files do not know, and their keys. */
const newCommands = new Map<KeyCommandType, number>([
    [KeyCommandType.ToggleControlHints, "I".charCodeAt(0)],
    [KeyCommandType.ForceMove, "V".charCodeAt(0)],
    [KeyCommandType.TogglePause, "J".charCodeAt(0)],
    [KeyCommandType.SlowDown, 189],
    [KeyCommandType.SpeedUp, 187],
    [KeyCommandType.NextIdleMiner, 190],
]);
/** More keys for the same commands, unless the player has another use for them: Pause, + and - of the number pad, + itself. */
const extraKeys = new Map<number, KeyCommandType>([
    [19, KeyCommandType.TogglePause],
    [107, KeyCommandType.SpeedUp],
    [109, KeyCommandType.SlowDown],
    [256 + 187, KeyCommandType.SpeedUp],
]);
/** Firefox has numbers of its own for ; = and -. */
const usualKeyCodes = new Map([
    [59, 186],
    [61, 187],
    [173, 189],
]);
export class KeyBinds {
    static iniSection = "Hotkey";
    private configDir: any;
    private persistFileName: string;
    private defaultIni: any;
    private hotKeys: Map<number, string>;
    /** Changes with every key. */
    revision = 0;
    constructor(configDir: any, persistFileName: string, defaultIni: any) {
        this.configDir = configDir;
        this.persistFileName = persistFileName;
        this.defaultIni = defaultIni;
        this.hotKeys = new Map();
    }
    async load(): Promise<void> {
        this.hotKeys.clear();
        this.revision++;
        let useDefault = true;
        let iniFile: any;
        try {
            if (this.configDir &&
                (await this.configDir.containsEntry(this.persistFileName))) {
                iniFile = new IniFile(await this.configDir.openFile(this.persistFileName));
                this.loadHotKeys(iniFile);
                useDefault = false;
            }
        }
        catch (error) {
            console.log(`Failed to load hotkeys from local file "${this.persistFileName}"`, error);
        }
        if (useDefault) {
            iniFile = this.defaultIni;
            for (const [commandType, keyCode] of new Map([
                [KeyCommandType.PreviousObject, "M".charCodeAt(0)],
                [KeyCommandType.VeterancyNav, "Y".charCodeAt(0)],
                [KeyCommandType.HealthNav, "U".charCodeAt(0)],
                [KeyCommandType.FreeMoney, 582],
                [KeyCommandType.BuildCheat, 593],
                [KeyCommandType.ToggleFps, 512 + "R".charCodeAt(0)],
                [KeyCommandType.ToggleShroud, 1024 + "S".charCodeAt(0)],
            ])) {
                this.addHotKey(commandType, keyCode);
            }
            this.loadHotKeys(iniFile);
        }
        this.addHotKey(KeyCommandType.Scoreboard, 9);
        for (const [commandType, keyCode] of newCommands) {
            if (!iniFile.getSection(KeyBinds.iniSection)?.has(commandType)) {
                this.addMissingHotKey(commandType, keyCode);
            }
        }
    }
    async saveIni(iniFile: any): Promise<void> {
        await this.configDir?.writeFile(new VirtualFile(new DataStream().writeString(iniFile.toString()), this.persistFileName));
    }
    async resetAndReload(): Promise<void> {
        if (this.configDir &&
            (await this.configDir.containsEntry(this.persistFileName))) {
            await this.configDir.deleteFile(this.persistFileName);
        }
        await this.load();
    }
    loadHotKeys(iniFile: any): this {
        const section = iniFile.getSection(KeyBinds.iniSection);
        if (!section)
            throw new Error(`Missing [${KeyBinds.iniSection}] ini section`);
        const commandTypes = Object.keys(KeyCommandType);
        for (const key of section.entries.keys()) {
            if (commandTypes.includes(key)) {
                const keyCode = section.getNumber(key);
                this.changeHotKey(key, keyCode);
            }
            else {
                console.warn("Unknown keyboard command " + key);
            }
        }
        return this;
    }
    async save(): Promise<void> {
        const iniFile = new IniFile();
        const section = iniFile.getOrCreateSection(KeyBinds.iniSection);
        for (const [keyCode, commandType] of this.hotKeys) {
            section.set(commandType, "" + keyCode);
        }
        for (const commandType of newCommands.keys()) {
            // Cleared by the player. Without a line of its own it would look like unknown to this file and get its key back.
            if (!section.has(commandType)) {
                section.set(commandType, "0");
            }
        }
        await this.saveIni(iniFile);
    }
    addHotKey(commandType: string, keyCode: number | KeyboardEvent): void {
        this.hotKeys.set(typeof keyCode === "number" ? keyCode : this.getHotKeyCode(keyCode), commandType);
        this.revision++;
    }
    /** For commands that neither the game files nor older settings know. Never takes a key away from another command. */
    private addMissingHotKey(commandType: string, keyCode: number): void {
        if (!this.hotKeys.has(keyCode) && ![...this.hotKeys.values()].includes(commandType)) {
            this.addHotKey(commandType, keyCode);
        }
    }
    changeHotKey(commandType: string, keyCode: number): void {
        for (const hotKeyCode of [...this.hotKeys.entries()]
            .filter(([, type]) => type === commandType)
            .map(([code]) => code)) {
            this.hotKeys.delete(hotKeyCode);
        }
        this.revision++;
        if (keyCode) {
            this.addHotKey(commandType, keyCode);
        }
    }
    getCommandType(keyEvent: KeyboardEvent): string | undefined {
        if (!(255 < keyEvent.keyCode)) {
            const hotKeyCode = this.getHotKeyCode(keyEvent);
            return this.hotKeys.get(hotKeyCode) ?? extraKeys.get(hotKeyCode);
        }
    }
    getHotKeyCode(keyEvent: KeyboardEvent): number {
        let code = (Number(keyEvent.metaKey) << 12) +
            (Number(keyEvent.altKey) << 10) +
            (Number(keyEvent.ctrlKey) << 9) +
            (Number(keyEvent.shiftKey) << 8) +
            (usualKeyCodes.get(keyEvent.keyCode) ?? keyEvent.keyCode);
        const arrowKey = numpadArrowMap.get(keyEvent.keyCode);
        if (arrowKey) {
            code += 2048 - keyEvent.keyCode + arrowKey;
        }
        return code;
    }
    getHotKey(commandType: string): KeyboardEvent | undefined {
        const hotKeyCode = [...this.hotKeys.entries()].find(([, type]) => type === commandType)?.[0];
        if (hotKeyCode !== undefined) {
            let keyCode = 255 & hotKeyCode;
            if (2048 & hotKeyCode) {
                const originalKey = [...numpadArrowMap].find(([, arrow]) => arrow === keyCode)?.[0];
                if (originalKey) {
                    keyCode = originalKey;
                }
                else {
                    console.error(`Expected an numpad arrow key code but got ${keyCode} (${hotKeyCode}) instead`);
                }
            }
            return {
                keyCode: keyCode,
                shiftKey: Boolean(256 & hotKeyCode),
                ctrlKey: Boolean(512 & hotKeyCode),
                altKey: Boolean(1024 & hotKeyCode),
                metaKey: Boolean(4096 & hotKeyCode),
            } as KeyboardEvent;
        }
    }
}
