import type { IniFile } from '@/data/IniFile';
import { getTitle, type MusicPiece } from '@/engine/sound/music/MusicPieces';
import type { Take } from '@/engine/vfx/sound/recordings';
import type { Language, Name } from '@/tools/models/modelNames';
import { FAMILIES } from './recordingNames';
import { LOOSE, OWNERS, SOUND_GROUPS, SPECIAL, USES, WORDLESS, type Owner, type SoundGroup } from './soundNames';
/** A sound of the game as it lies in the audio bag, without the ending of its name. */
export interface SoundFile {
    name: string;
    seconds: number;
    isSilent: boolean;
}
/** Where one of our own recordings lies. */
export interface Recording {
    table: string;
    take: Take;
}
export interface SoundEntry {
    /** Unlike any other on the page. */
    readonly id: string;
    /** File of the game, or the name of our own recording. */
    readonly code: string;
    /** Shown on its key: the number among those with the same use. */
    readonly number: number;
    readonly seconds: number;
    /** A spoken line that only the player's own files have. */
    readonly needsOriginal: boolean;
    /** Under what else somebody may look for it. */
    readonly words: string;
    /** Missing for the sounds of the game. */
    readonly recording?: Recording;
    readonly piece?: MusicPiece;
}
export interface SoundLine {
    readonly use: string;
    readonly entries: SoundEntry[];
}
export interface SoundCard {
    readonly group: SoundGroup;
    readonly owner: string;
    /** Whether these are recordings of our own. */
    readonly isOwn: boolean;
    readonly lines: SoundLine[];
}
/** What the announcer or somebody in a mission says. */
export interface Dialog {
    owner: Name;
    text: string;
}
interface Meaning {
    group: SoundGroup;
    owner: Owner;
    use: Name;
    /** Place on the page. */
    rank: number;
}
interface Ranked {
    rank: number;
}
const ALLIED_NEWS: Name = ['战况播报（盟军）', 'Announcer (Allied)'], SOVIET_NEWS: Name = ['战况播报（苏军）', 'Announcer (Soviet)'], MISSIONS: Name = ['任务对白', 'Mission Dialogue'];
const OTHERS: Name = ['其他', 'Others'], OTHER_RECORDINGS: Name = ['其他录音', 'Other Recordings'], OWN_MUSIC: Name = ['原创音乐', 'Original Music'];
const byLength = (a: readonly [string, ...unknown[]], b: readonly [string, ...unknown[]]) => b[0].length - a[0].length;
const PREFIXES = [...OWNERS].sort(byLength), SUFFIXES = [...USES].sort(byLength);
const SPECIALS = Object.keys(SPECIAL);
const LAST = (OWNERS.length + 1) * 1000;
/** @param spec Name in sound.ini @returns Who is heard, and on which occasion */
export function explainSound(spec: string): Meaning | undefined {
    const name = spec.toLowerCase(), special = SPECIAL[name], prefix = PREFIXES.find(([begin]) => name.startsWith(begin));
    if (special) {
        const [group, owner, use] = special, known = OWNERS.findIndex(([, other]) => other === owner);
        return { group, owner, use, rank: (known < 0 ? OWNERS.length : known) * 1000 + USES.length + SPECIALS.indexOf(name) };
    }
    const suffix = prefix && SUFFIXES.find(([end]) => name.slice(prefix[0].length) === end);
    if (!prefix || !suffix) {
        return undefined;
    }
    const [begin, owner, kind] = prefix, [, group, use, ofMachines] = suffix, rank = OWNERS.indexOf(prefix) * 1000 + USES.indexOf(suffix);
    if (kind !== 'person' && ofMachines) {
        return { group: ofMachines[0], owner, use: ofMachines[1], rank };
    }
    return { group: group === 'voices' && WORDLESS.has(begin) ? 'vehicles' : group, owner, use, rank };
}
/** @param ini Contents of eva.ini @returns What is said, by file */
export function readDialogs(ini: Pick<IniFile, 'getSection'>): Map<string, Dialog> {
    const dialogs = new Map<string, Dialog>();
    for (const name of new Set(ini.getSection('DialogList')?.entries.values())) {
        const section = name ? ini.getSection(String(name)) : undefined;
        if (section) {
            const read = (key: string) => section.getString(key).trim(), text = read('Text') || String(name), allied = read('Allied').toLowerCase(), soviet = read('Russian').toLowerCase();
            dialogs.set(allied, { owner: allied === soviet ? MISSIONS : ALLIED_NEWS, text });
            if (allied !== soviet) {
                dialogs.set(soviet, { owner: SOVIET_NEWS, text });
            }
        }
    }
    dialogs.delete('');
    return dialogs;
}
/**
 * The sounds of the game by who is heard.
 * @param specs Contents of sound.ini
 * @param nameOf Name of a model in the language of the player
 */
export function listGameSounds(files: Iterable<SoundFile>, specs: Iterable<{ name: string; sounds: readonly string[] }>, language: Language, nameOf: (id: string) => string,
    dialogs: ReadonlyMap<string, Dialog> = new Map()): SoundCard[] {
    const at = language === 'zh' ? 0 : 1, users = new Map<string, string[]>(), said = [...dialogs.keys()];
    for (const { name, sounds } of specs) {
        for (const sound of new Set(sounds.map((file) => file.toLowerCase()))) {
            users.set(sound, [...users.get(sound) ?? [], name]);
        }
    }
    const cards = new Map<string, { rank: number; card: SoundCard; lines: Map<string, { rank: number; line: SoundLine }> }>();
    for (const { name, seconds, isSilent } of files) {
        const file = name.toLowerCase(), dialog = dialogs.get(file);
        const known = users.get(file) ?? LOOSE.flatMap(([begin, spec]) => file.startsWith(begin) ? [spec] : []).slice(0, 1);
        // Some files have several names in sound.ini. The first one that we understand counts.
        const meaning: Meaning = dialog ? { group: 'voices', owner: dialog.owner, use: [dialog.text, dialog.text], rank: LAST + said.indexOf(file) }
            : known.map(explainSound).find(Boolean) ?? guess(known[0] ?? name);
        // Whatever is silent is a spoken line, and a line belongs to the voices.
        const { owner, use, rank } = meaning, group = isSilent ? 'voices' : meaning.group;
        const title = typeof owner === 'string' ? nameOf(owner) : owner[at], cardKey = `${group} ${title}`, lineKey = use[at];
        const place = findOrAdd(cards, cardKey, () => ({ rank, card: { group, owner: title, isOwn: false, lines: [] }, lines: new Map() }));
        place.rank = Math.min(place.rank, rank);
        const row = findOrAdd(place.lines, lineKey, () => ({ rank, line: { use: lineKey, entries: [] } })), { entries } = row.line;
        row.rank = Math.min(row.rank, rank);
        const words = [name, ...known, ...typeof owner === 'string' ? [owner] : owner, ...use].join(' ');
        entries.push({ id: name, code: name, number: entries.length + 1, seconds, needsOriginal: isSilent, words });
    }
    const inOrder = <T extends Ranked>(places: Iterable<T>) => [...places].sort((a, b) => a.rank - b.rank);
    return inOrder(cards.values()).map(({ card, lines }) => ({ ...card, lines: inOrder(lines.values()).map(({ line }) => line) }));
}
/** @param tables Our own recordings, one table for every folder: single ones, or several of the same kind */
export function listRecordings(tables: Readonly<Record<string, Readonly<Record<string, Take | readonly Take[]>>>>, language: Language): SoundCard[] {
    const at = language === 'zh' ? 0 : 1, rest = new Map<string, { table: string; takes: readonly Take[] }>();
    for (const [table, kinds] of Object.entries(tables)) {
        for (const [kind, takes] of Object.entries(kinds)) {
            rest.set(kind, { table, takes: typeof takes[0] === 'string' ? [takes as Take] : takes as readonly Take[] });
        }
    }
    const createLine = (kind: string, use: string, words: readonly string[]): SoundLine[] => {
        const found = rest.get(kind);
        rest.delete(kind);
        return found ? [{
            use, entries: found.takes.map((take, i) => ({ id: `${kind}-${i + 1}`, code: kind, number: i + 1, seconds: take[2], needsOriginal: false, words: [kind, ...words].join(' '), recording: { table: found.table, take } })),
        }] : [];
    };
    const cards: SoundCard[] = FAMILIES.map(({ group, owner, uses }) => ({
        group, owner: owner[at], isOwn: true, lines: Object.entries(uses).flatMap(([kind, use]) => createLine(kind, use[at], [...owner, ...use])),
    }));
    // New ones that have no name yet are not lost.
    cards.push({ group: 'nature', owner: OTHER_RECORDINGS[at], isOwn: true, lines: [...rest.keys()].flatMap((kind) => createLine(kind, kind, [])) });
    return cards.filter(({ lines }) => lines.length);
}
export function listMusic(pieces: readonly MusicPiece[], language: Language): SoundCard[] {
    const lines = pieces.map((piece) => ({
        use: getTitle(piece, language), entries: [{ id: `music-${piece.id}`, code: piece.id, number: 1, seconds: piece.seconds, needsOriginal: false, words: Object.values(piece.title).join(' '), piece }],
    }));
    return lines.length ? [{ group: 'music', owner: OWN_MUSIC[language === 'zh' ? 0 : 1], isOwn: true, lines }] : [];
}
/** Cards of a kind together, in the order of the tabs. */
export function sortCards(cards: readonly SoundCard[]): SoundCard[] {
    return SOUND_GROUPS.flatMap((group) => cards.filter((card) => card.group === group));
}
/** For sounds that no table knows, such as those of a mod: "BigTankFire" is "Big Tank Fire". */
function guess(spec: string): Meaning {
    const words = spec.replace(/_/g, ' ').replace(/([a-z])([A-Z\d])/g, '$1 $2').trim();
    return { group: 'interface', owner: OTHERS, use: [words, words], rank: Number.MAX_SAFE_INTEGER };
}
function findOrAdd<K, V>(map: Map<K, V>, key: K, create: () => V): V {
    const value = map.get(key) ?? create();
    map.set(key, value);
    return value;
}
