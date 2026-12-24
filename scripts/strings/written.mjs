// What becomes of the texts that stand in the code instead of the tables. `key`: the key it gets, new or known; `stays`: why
// nobody has to translate it. `early`: shown before the tables are loaded or when they cannot be loaded, so these words
// have to stand in the code or in the page in all three languages. A text without a line here makes the audit fail.
export const WRITTEN = [
    // ---- before the tables are there
    { file: /StartErrorBox/, text: /Start failed/, key: 'TS:StartFailedTitle', zh: '启动失败', en: 'Start failed', kind: 'title', early: true },
    { file: /StartErrorBox/, text: /Reload/, key: 'TS:ReloadPage', early: true },
    { file: /StartErrorBox/, text: /./, key: 'TS:StartFailed', early: true },
    { file: /Application\.ts/, text: /Failed to load critical/, key: 'TS:StartFailed', early: true },
    { file: /Application\.ts/, text: /^(Initializing|Loading translations)/, key: 'TS:LoadingStart', en: 'Initializing...', kind: 'title', early: true, hint: 'one word for both: the game is starting' },
    { file: /Application\.ts/, text: /\{errorMsg\}/, stays: 'only if the page itself has been built wrongly' },
    { file: /index\.html/, text: /TypeScript RTS Engine$/, key: 'TS:PageTitle', kind: 'title', early: true, hint: 'title of the browser tab' },
    { file: /index\.html/, text: /^ts-redalert2 · 红色警戒 2( \/ Red Alert 2| 网页版)?$/, key: 'TS:PageTitle', early: true },
    { file: /index\.html/, text: /^(ts-redalert2 是|Open-source)/, key: 'TS:PageDescription', kind: 'long', early: true, hint: 'description of the page for search engines and links' },
    { file: /index\.html/, text: /JavaScript/, key: 'TS:PageNeedsScript', kind: 'message', early: true, hint: 'for browsers without JavaScript: the page itself has to carry it in all languages' },
    { file: /own\.html/, text: /^用自己/, key: 'TS:PageOwnTitle', kind: 'title', early: true, hint: 'page that switches to the game files of the player' },
    { file: /own\.html/, text: /./, key: 'TS:PageOwnText', kind: 'message', early: true },
    { file: /play\.html/, text: /^试玩$/, key: 'TS:PageTrialTitle', kind: 'title', early: true, hint: 'page that switches to the self-made artwork' },
    { file: /play\.html/, text: /./, key: 'TS:PageTrialText', kind: 'message', early: true },
    // ---- menus
    { file: /GameResForm/, text: /^Close$/, key: 'TS:Close' },
    { file: /GameResForm/, text: /^(Red-Alert-2|Command and)/, stays: 'names of files and folders as they are on the disk' },
    { file: /FileSystemUtil/, text: /^Archive Files$/, key: 'TS:FileTypeArchive', kind: 'button', hint: 'kind of file in the file dialog of the browser' },
    { file: /MapSelScreen/, text: /^RA2 Map$/, key: 'TS:FileTypeMap', kind: 'button', hint: 'kind of file in the file dialog of the browser' },
    { file: /App\.tsx/, text: /返回正常模式/, stays: 'only on the page for developers (?test=glsl)' },
    { file: /CsfFile/, text: /[開开]场?/, stays: 'tells the two Chinese scripts apart' },
    // ---- names given to players who have none; they travel as names, so each computer makes its own up in its own language
    { file: /LanQrPayload|LanMeshSession|OnlineLobby/, text: /^Commander/, key: 'TS:PlayerNameOf', en: 'Commander %s', kind: 'name', hint: '%s is a number of four digits' },
    { file: /SkirmishScreen/, text: /^Player 1$/, key: 'TS:PlayerNameLocal', kind: 'name', hint: 'the player in a skirmish, in the lobby, in messages and in the score' },
    // ---- upload of a bot: the checks are to give back codes and values, the dialog the sentences
    { file: /BotUploader/, text: /^Only \.zip/, key: 'GUI:BotUpload:NotZip', kind: 'error' },
    { file: /BotUploader/, text: /^File too large/, key: 'GUI:BotUpload:TooLarge', kind: 'error', hint: 'at most 10 MB' },
    { file: /BotUploader/, text: /^No bot\.ts/, key: 'GUI:BotUpload:NoScript', kind: 'error', hint: '%s are the files that were found' },
    { file: /BotUploader/, text: /^Failed to load bot/, key: 'GUI:BotUpload:NotABot', kind: 'error' },
    { file: /BotUploader/, text: /^Failed to process/, key: 'GUI:BotUpload:Unreadable', kind: 'error', hint: 'the archive is damaged' },
    { file: /BotSandbox/, text: /^Forbidden/, key: 'GUI:BotUpload:Forbidden', kind: 'error', hint: '%s is the forbidden piece of code' },
    { file: /BotSandbox/, text: /^Path/, key: 'GUI:BotUpload:BadName', kind: 'error', hint: '%s is a file whose name leads out of its folder' },
    { file: /BotSandbox/, text: /^Disallowed/, key: 'GUI:BotUpload:BadType', kind: 'error', hint: '%s is the file' },
    { file: /BotSandbox/, text: /^File too large/, key: 'GUI:BotUpload:FileTooLarge', kind: 'error', hint: '%s is the file, at most 512 KB' },
    { file: /BotSandbox/, text: /^Too many/, key: 'GUI:BotUpload:TooMany', kind: 'error', hint: '%d files, at most 200' },
    { file: /BotSandbox/, text: /^Total size/, key: 'GUI:BotUpload:TotalTooLarge', kind: 'error', hint: 'at most 10 MB unpacked' },
    { file: /BuiltInBotAdapter/, text: /./, stays: 'only in the register of bots and in the console, the lobby says GUI:AINormal' },
];
/** Messages of exceptions that a player reads as they are. */
export const RAW = [
    { file: /QrCodeCard/, key: 'TS:LanCodeFailed', kind: 'error', hint: 'the picture of a code could not be made' },
    { file: /QrScannerPanel/, key: 'TS:LanCameraBlocked', kind: 'error', hint: 'the browser may not use the camera (NotAllowedError)' },
    { file: /QrScannerPanel/, key: 'TS:LanCameraMissing', kind: 'error', hint: 'there is no camera (NotFoundError)' },
    { file: /QrScannerPanel/, key: 'TS:LanCameraFailed', kind: 'error', hint: 'any other trouble with the camera, another program may use it' },
    { file: /LanSetup/, key: 'TS:LanError:Unknown', kind: 'error', hint: 'any error without a code' },
    { file: /BotUploadDialog/, key: 'GUI:BotUpload:Unreadable', kind: 'error' },
    { file: /StorageFileExplorer/, stays: 'the sentence behind ?? is the right one, the message belongs in the console' },
];
/** Texts the finder cannot see because they do not go to the screen directly: names of keys, as they stand on keyboards. */
const KEYS = { file: 'src/util/keyNames.ts', hint: 'name of a key, as it stands on keyboards of this language', kind: 'button' };
export const HIDDEN = [
    { ...KEYS, stem: 'TS:Key', texts: { Space: '空格', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', CapsLock: 'CapsLock', Pause: 'Pause' } },
    { ...KEYS, stem: 'TS:Key', texts: { Num: '小键盘 %s' }, en: { Num: 'Num %s' }, hint: 'keys of the number block, %s is the sign on the key' },
    { ...KEYS, stem: 'TS:Key', texts: { Shift: 'Shift' }, file: 'src/gui/screen/options/component/getHumanReadableKey.ts' },
];
/** Joins the found texts with the tables above: new entries for the list, more places for known keys, and what nobody thought of. */
export function settle(found, raw) {
    const entries = new Map(), open = [];
    const add = (rule, place, text) => {
        const id = rule.key.toLowerCase(), isHan = /[\u3400-\u9fff]/.test(text ?? '');
        const entry = entries.get(id) ?? entries.set(id, { key: rule.key, where: [] }).get(id);
        entry.where.push(place);
        entry.zh ??= rule.zh ?? (isHan ? text : undefined);
        entry.en ??= rule.en ?? (text && !isHan ? text : undefined);
        for (const field of ['kind', 'early', 'hint']) {
            entry[field] ??= rule[field];
        }
    };
    for (const { place, text } of found) {
        const rule = WRITTEN.find((entry) => entry.file.test(place) && entry.text.test(text));
        rule?.key ? add(rule, place, text) : rule || open.push({ place, text });
    }
    for (const { place, text } of raw) {
        const rules = RAW.filter((entry) => entry.file.test(place));
        rules.forEach((rule) => rule.key && add(rule, place));
        rules.length || open.push({ place, text: `${text} (message of an exception)` });
    }
    for (const { file, texts, stem, en, kind, hint } of HIDDEN) {
        Object.entries(texts).forEach(([name, zh]) => add({ key: `${stem}:${name}`, zh, en: en?.[name] ?? name, kind, hint }, file));
    }
    return { entries: [...entries.values()], open };
}
