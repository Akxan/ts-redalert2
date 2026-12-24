// What becomes of the texts that stand in the code instead of the tables, and the new keys this needs.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const KEYBOARD = 'name of a key, as it stands on keyboards of this language', FILE_DIALOG = 'kind of file in the file dialog of the browser';
/**
 * New keys, with a proposal in every language. As soon as a table has the key, the table counts. `early`: shown before the
 * tables are loaded or when they cannot be loaded, so these words have to stand in the code or in the page in all languages.
 */
export const PROPOSED = {
    // ---- before the tables are there
    'TS:StartFailedTitle': { zh: '启动失败', en: 'Start Failed', es: 'Error al iniciar', kind: 'title', early: true },
    'TS:LoadingStart': { zh: '正在启动……', en: 'Starting...', es: 'Iniciando…', kind: 'title', early: true, hint: 'one word for both steps: the game is starting' },
    'TS:PageTitle': { zh: 'ts-redalert2 · 红色警戒 2 网页版', en: 'ts-redalert2 · Red Alert 2 in the Browser', es: 'ts-redalert2 · Red Alert 2 en el navegador', kind: 'title', early: true, hint: 'title of the browser tab' },
    'TS:PageDescription': {
        zh: 'ts-redalert2 是基于 TypeScript、Three.js 和 WebGL 2 的开源网页红警引擎，支持红色警戒 2 遭遇战、录像回放和弹幕互动，尤里的复仇适配中。请自行导入游戏资源。',
        en: 'Open-source browser RTS engine built with TypeScript, Three.js and WebGL 2. Play Red Alert 2 skirmishes, watch replays and let viewers of a live stream join in. Yuri\'s Revenge support is in development. Bring your own game files.',
        es: 'Motor RTS de código abierto para el navegador, hecho con TypeScript, Three.js y WebGL 2. Juega escaramuzas de Red Alert 2, mira repeticiones y deja participar a los espectadores de tu directo. La compatibilidad con Yuri\'s Revenge está en desarrollo. Los archivos del juego los pones tú.',
        kind: 'long', early: true, hint: 'description of the page for search engines and links',
    },
    'TS:PageNeedsScript': { zh: '请启用 JavaScript 和 WebGL 2，然后重新加载页面。', en: 'This game needs JavaScript and WebGL 2. Turn them on, then reload the page.', es: 'Este juego necesita JavaScript y WebGL 2. Actívalos y recarga la página.', kind: 'message', early: true, hint: 'for browsers without JavaScript: the page itself has to carry it in all languages' },
    'TS:PageOwnTitle': { zh: '用自己的游戏文件试玩', en: 'Play With Your Own Game Files', es: 'Jugar con tus propios archivos', kind: 'title', early: true, hint: 'page that switches to the game files of the player' },
    'TS:PageOwnText': { zh: '正在切换到你自己的游戏文件……', en: 'Switching to your own game files...', es: 'Cambiando a tus propios archivos del juego…', kind: 'message', early: true },
    'TS:PageTrialTitle': { zh: '试玩', en: 'Trial', es: 'Prueba', kind: 'title', early: true, hint: 'page that switches to the self-made artwork' },
    'TS:PageTrialText': { zh: '正在进入试玩版……', en: 'Opening the trial version...', es: 'Abriendo la versión de prueba…', kind: 'message', early: true },
    // ---- menus
    'TS:FileTypeArchive': { zh: '归档文件', en: 'Archives', es: 'Archivos comprimidos', kind: 'button', hint: FILE_DIALOG },
    'TS:FileTypeMap': { zh: '红警 2 地图', en: 'RA2 Map', es: 'Mapa de RA2', kind: 'button', hint: FILE_DIALOG },
    // ---- names
    'TS:PlayerNameOf': { zh: '指挥官 %s', en: 'Commander %s', es: 'Comandante %s', kind: 'name', hint: 'a player without a name; %s are four letters or digits' },
    'TS:PlayerNameLocal': { zh: '玩家 1', en: 'Player 1', es: 'Jugador 1', kind: 'name', hint: 'the player in a skirmish, in the lobby, in messages and in the score' },
    'TS:VehicleWithPassenger': { zh: '%2$s（%1$s）', en: '%1$s %2$s', es: '%2$s (%1$s)', kind: 'name', hint: '%1$s is the weapon or the passenger (tip:rocket, name:shk), %2$s the vehicle (name:fv); today always in the English order' },
    'TS:Map:2_reconcile': { zh: '和解', en: 'Reconcile', es: 'Reconciliación', kind: 'name' },
    // ---- upload of a bot: the checks are to give back codes and values, the dialog the sentences
    'GUI:BotUpload:NotZip': { zh: '只能上传 .zip 文件。', en: 'Only .zip files can be uploaded.', es: 'Solo se pueden subir archivos .zip.', kind: 'error' },
    'GUI:BotUpload:TooLarge': { zh: '文件太大，最多 10 MB。', en: 'The file is too large. The limit is 10 MB.', es: 'El archivo es demasiado grande. El máximo es 10 MB.', kind: 'error' },
    'GUI:BotUpload:NoScript': { zh: '压缩包里没有 bot.ts 或 index.ts。找到的文件：%s', en: 'There is no bot.ts or index.ts in the archive. Files found: %s', es: 'El .zip no contiene bot.ts ni index.ts. Archivos encontrados: %s', kind: 'error', hint: '%s are the files that were found' },
    'GUI:BotUpload:NotABot': { zh: '脚本无法载入。请检查它是否导出了要求的接口。', en: 'The script could not be loaded. Check that it exports the required interface.', es: 'No se pudo cargar el script. Comprueba que exporta la interfaz requerida.', kind: 'error' },
    'GUI:BotUpload:Unreadable': { zh: '压缩包无法读取，可能已损坏。', en: 'The archive could not be read. It may be damaged.', es: 'No se pudo leer el .zip. Puede que esté dañado.', kind: 'error' },
    'GUI:BotUpload:Forbidden': { zh: '脚本里有不允许的代码：%s', en: 'The script contains code that is not allowed: %s', es: 'El script contiene código no permitido: %s', kind: 'error', hint: '%s is the forbidden piece of code' },
    'GUI:BotUpload:BadName': { zh: '不允许这样的文件名：%s', en: 'File name not allowed: %s', es: 'Nombre de archivo no permitido: %s', kind: 'error', hint: '%s is a file whose name leads out of its folder' },
    'GUI:BotUpload:BadType': { zh: '不允许这种文件：%s', en: 'Type of file not allowed: %s', es: 'Tipo de archivo no permitido: %s', kind: 'error', hint: '%s is the file' },
    'GUI:BotUpload:FileTooLarge': { zh: '文件太大（最多 512 KB）：%s', en: 'File too large (limit 512 KB): %s', es: 'Archivo demasiado grande (máximo 512 KB): %s', kind: 'error', hint: '%s is the file' },
    'GUI:BotUpload:TooMany': { zh: '文件太多：%d 个，最多 200 个。', en: 'Too many files: %d. The limit is 200.', es: 'Demasiados archivos: %d. El máximo es 200.', kind: 'error' },
    'GUI:BotUpload:TotalTooLarge': { zh: '解压后太大，最多 10 MB。', en: 'The unpacked files are too large. The limit is 10 MB.', es: 'Los archivos descomprimidos son demasiado grandes. El máximo es 10 MB.', kind: 'error' },
    // ---- game in the local network: the browser speaks its own language, so its message is only for the console
    'TS:LanCodeFailed': { zh: '无法生成二维码。', en: 'The QR code could not be created.', es: 'No se pudo crear el código QR.', kind: 'error' },
    'TS:LanCameraBlocked': { zh: '浏览器没有使用摄像头的权限。请在浏览器设置里允许，或者导入图片。', en: 'The browser may not use the camera. Allow it in the browser settings, or import a picture.', es: 'El navegador no tiene permiso para usar la cámara. Concédelo en los ajustes del navegador o importa una imagen.', kind: 'error', hint: 'when the browser says NotAllowedError' },
    'TS:LanCameraMissing': { zh: '没有找到摄像头。你可以导入图片。', en: 'No camera was found. You can import a picture instead.', es: 'No se encontró ninguna cámara. Puedes importar una imagen.', kind: 'error', hint: 'when the browser says NotFoundError' },
    'TS:LanCameraFailed': { zh: '摄像头无法开启，可能正被其他程序使用。', en: 'The camera could not be started. Another program may be using it.', es: 'No se pudo encender la cámara. Puede que la esté usando otro programa.', kind: 'error', hint: 'any other trouble with the camera' },
    'TS:LanError:Unknown': { zh: '连接时出了问题，请重试。', en: 'Something went wrong with the connection. Try again.', es: 'Hubo un problema con la conexión. Inténtalo de nuevo.', kind: 'error', hint: 'any error without a code' },
    // ---- the switch in the options
    'STT:Language': { zh: '切换语言后，页面会自动重新载入。', en: 'The page reloads by itself after a change of language.', es: 'La página se recarga sola al cambiar de idioma.', kind: 'tooltip' },
    'STT:LanguageInMatch': { zh: '对局中不能切换语言，请回到主菜单再改。', en: 'The language cannot be changed during a match. Go back to the main menu first.', es: 'No se puede cambiar de idioma durante una partida. Vuelve antes al menú principal.', kind: 'tooltip' },
    // ---- keys of the keyboard; Tab, Esc, Ctrl, Alt, Win and F1 to F12 are called so everywhere
    'TS:Key:Space': { zh: '空格', en: 'Space', es: 'Espacio', kind: 'button', hint: KEYBOARD },
    'TS:Key:Enter': { zh: 'Enter', en: 'Enter', es: 'Enter', kind: 'button', hint: KEYBOARD },
    'TS:Key:Backspace': { zh: 'Backspace', en: 'Backspace', es: 'Retroceso', kind: 'button', hint: KEYBOARD },
    'TS:Key:Delete': { zh: 'Delete', en: 'Delete', es: 'Supr', kind: 'button', hint: KEYBOARD },
    'TS:Key:Insert': { zh: 'Insert', en: 'Insert', es: 'Insert', kind: 'button', hint: KEYBOARD },
    'TS:Key:Home': { zh: 'Home', en: 'Home', es: 'Inicio', kind: 'button', hint: KEYBOARD },
    'TS:Key:End': { zh: 'End', en: 'End', es: 'Fin', kind: 'button', hint: KEYBOARD },
    'TS:Key:PageUp': { zh: 'PageUp', en: 'Page Up', es: 'Re Pág', kind: 'button', hint: KEYBOARD },
    'TS:Key:PageDown': { zh: 'PageDown', en: 'Page Down', es: 'Av Pág', kind: 'button', hint: KEYBOARD },
    'TS:Key:CapsLock': { zh: 'CapsLock', en: 'Caps Lock', es: 'Bloq Mayús', kind: 'button', hint: KEYBOARD },
    'TS:Key:NumLock': { zh: 'NumLock', en: 'Num Lock', es: 'Bloq Num', kind: 'button', hint: KEYBOARD },
    'TS:Key:ScrollLock': { zh: 'ScrollLock', en: 'Scroll Lock', es: 'Bloq Despl', kind: 'button', hint: KEYBOARD },
    'TS:Key:Pause': { zh: 'Pause', en: 'Pause', es: 'Pausa', kind: 'button', hint: KEYBOARD },
    'TS:Key:PrintScreen': { zh: 'PrintScreen', en: 'Print Screen', es: 'Impr Pant', kind: 'button', hint: KEYBOARD },
    'TS:Key:Shift': { zh: 'Shift', en: 'Shift', es: 'Mayús', kind: 'button', hint: KEYBOARD },
    'TS:Key:Num': { zh: '小键盘 %s', en: 'Num %s', es: 'Num %s', kind: 'button', hint: 'keys of the number block, %s is the sign on the key' },
};
/** Where a text goes that stands in the code: `key`, or `stays` and why nobody has to translate it. A text without a line here makes the audit fail. */
const WRITTEN = [
    { file: /earlyTexts/, text: /启动失败/, key: 'TS:StartFailedTitle' },
    { file: /earlyTexts/, text: /重新加载$/, key: 'TS:ReloadPage', early: true },
    { file: /earlyTexts/, text: /没有启动成功/, key: 'TS:StartFailed', early: true },
    { file: /earlyTexts/, text: /正在启动/, key: 'TS:LoadingStart' },
    { file: /earlyTexts/, text: /^ts-redalert2 ·/, key: 'TS:PageTitle' },
    { file: /languages\.ts|LanguageSelect/, text: /./, stays: 'every language is named in itself, for whoever cannot read the present one' },
    { file: /Application\.ts/, text: /\{errorMsg\}/, stays: 'only if the page itself has been built wrongly' },
    { file: /index\.html/, text: /^ts-redalert2 ·/, key: 'TS:PageTitle' },
    { file: /index\.html/, text: /^(ts-redalert2 是|Open-source)/, key: 'TS:PageDescription' },
    { file: /index\.html/, text: /JavaScript/, key: 'TS:PageNeedsScript' },
    { file: /index\.html/, text: /^(游戏打不开|可能是网络|The connection may|Puede que se haya)/, stays: 'for browsers that cannot read the program: stands there in all three languages at once' },
    { file: /own\.html/, text: /^用自己/, key: 'TS:PageOwnTitle' },
    { file: /own\.html/, text: /./, key: 'TS:PageOwnText' },
    { file: /play\.html/, text: /^试玩$/, key: 'TS:PageTrialTitle' },
    { file: /play\.html/, text: /./, key: 'TS:PageTrialText' },
    { file: /GameResForm/, text: /^Close$/, key: 'TS:Close' },
    { file: /GameResForm/, text: /^(Red-Alert-2|Command and)/, stays: 'names of files and folders as they are on the disk' },
    { file: /FileSystemUtil/, text: /^Archive Files$/, key: 'TS:FileTypeArchive' },
    { file: /MapSelScreen/, text: /^RA2 Map$/, key: 'TS:FileTypeMap' },
    { file: /App\.tsx/, text: /返回正常模式/, stays: 'only on the page for developers (?test=glsl)' },
    { file: /CsfFile/, text: /[開开]场?/, stays: 'tells the two Chinese scripts apart' },
    // They travel as names, so each computer makes its own up in its own language.
    { file: /LanQrPayload|LanMeshSession|OnlineLobby/, text: /^Commander/, key: 'TS:PlayerNameOf' },
    { file: /SkirmishScreen/, text: /^Player 1$/, key: 'TS:PlayerNameLocal' },
    { file: /BotUploader/, text: /^Only \.zip/, key: 'GUI:BotUpload:NotZip' },
    { file: /BotUploader/, text: /^File too large/, key: 'GUI:BotUpload:TooLarge' },
    { file: /BotUploader/, text: /^No bot\.ts/, key: 'GUI:BotUpload:NoScript' },
    { file: /BotUploader/, text: /^Failed to load bot/, key: 'GUI:BotUpload:NotABot' },
    { file: /BotUploader/, text: /^Failed to process/, key: 'GUI:BotUpload:Unreadable' },
    { file: /BotSandbox/, text: /^Forbidden/, key: 'GUI:BotUpload:Forbidden' },
    { file: /BotSandbox/, text: /^Path/, key: 'GUI:BotUpload:BadName' },
    { file: /BotSandbox/, text: /^Disallowed/, key: 'GUI:BotUpload:BadType' },
    { file: /BotSandbox/, text: /^File too large/, key: 'GUI:BotUpload:FileTooLarge' },
    { file: /BotSandbox/, text: /^Too many/, key: 'GUI:BotUpload:TooMany' },
    { file: /BotSandbox/, text: /^Total size/, key: 'GUI:BotUpload:TotalTooLarge' },
    { file: /bareHead/, text: / helmet$/, stays: 'name of a model inside the program, nobody sees it' },
    { file: /BuiltInBotAdapter/, text: /./, stays: 'only in the register of bots and in the console, the lobby says GUI:AINormal' },
];
/** Messages of exceptions that a player reads as they are. */
const RAW = [
    { file: /QrCodeCard/, keys: ['TS:LanCodeFailed'] },
    { file: /QrScannerPanel/, keys: ['TS:LanCameraBlocked', 'TS:LanCameraMissing', 'TS:LanCameraFailed'] },
    { file: /LanSetup/, keys: ['TS:LanError:Unknown'] },
    { file: /BotUploadDialog/, keys: ['GUI:BotUpload:Unreadable'] },
    { file: /StorageFileExplorer/, keys: [], stays: 'the sentence behind ?? is the right one, the message belongs in the console' },
];
/** Words nobody can find by their look, because they pass through a list or a call first. They count as long as `text` stands in `file`. */
const HIDDEN = [
    ...['Space', 'Enter', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'CapsLock', 'NumLock', 'ScrollLock', 'PrintScreen'].map((name) => ({ file: 'src/util/keyNames.ts', text: `"${name}"`, key: `TS:Key:${name}` })),
    { file: 'src/util/keyNames.ts', text: '"Pause/Break"', key: 'TS:Key:Pause' },
    { file: 'src/util/keyNames.ts', text: '`Num${i}`', key: 'TS:Key:Num' },
    // Titles that language.js puts into the page.
    { file: 'public/own.html', text: 'data-zh="用自己', key: 'TS:PageOwnTitle' },
    { file: 'public/play.html', text: 'data-zh="试玩', key: 'TS:PageTrialTitle' },
];
/** Joins the found texts with the tables above: `{ key, where, isEarly }` for the list, and what nobody thought of. */
export function settle(root, found, raw) {
    const entries = new Map(), open = [];
    const add = (key, place, isEarly) => {
        const entry = entries.get(key) ?? entries.set(key, { key, where: [], isEarly: PROPOSED[key]?.early }).get(key);
        entry.where.push(place);
        entry.isEarly ||= isEarly;
    };
    for (const { place, text } of found) {
        const rule = WRITTEN.find((entry) => entry.file.test(place) && entry.text.test(text));
        rule?.key ? add(rule.key, place, rule.early) : rule || open.push({ place, text });
    }
    for (const { place, text } of raw) {
        const rule = RAW.find((entry) => entry.file.test(place));
        rule ? rule.keys.forEach((key) => add(key, place)) : open.push({ place, text: `${text} (message of an exception)` });
    }
    for (const { file, text, key } of HIDDEN) {
        const source = existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), 'utf8') : '', at = source.indexOf(text);
        if (at >= 0) {
            add(key, `${file}:${source.slice(0, at).split('\n').length}`);
        }
    }
    return { entries: [...entries.values()], open };
}
