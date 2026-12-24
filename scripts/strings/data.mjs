// Text keys named by the data of the game: rules, kinds of match, lists of maps, music, and the map files themselves.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const OBJECT_KINDS = ['building', 'infantry', 'vehicle', 'aircraft', 'terrain', 'overlay'];
const MAP_SECTIONS = { Structures: 1, Units: 1, Infantry: 1, Aircraft: 1 };

/** The files inside the archives that come with the client, later archives win. */
export async function openArchives(root, load) {
    const [{ DataStream }, { MixFile }, { IniFile }] = [await load('data/DataStream'), await load('data/MixFile'), await load('data/IniFile')];
    const toStream = (file) => {
        const { buffer, byteOffset, byteLength } = readFileSync(path.join(root, 'public', file));
        return new DataStream(buffer.slice(byteOffset, byteOffset + byteLength));
    };
    const archives = ['res/ra2cd.mix', 'ini.mix'].map((name) => ({ name, mix: new MixFile(toStream(name)) }));
    const find = (file) => archives.find(({ mix }) => mix.containsFile(file));
    return {
        toStream,
        has: (file) => !!find(file),
        text: (file) => find(file).mix.openFile(file).readAsString(),
        ini: (file) => new IniFile(find(file).mix.openFile(file)),
        /** Name of the archive a file is taken from. */
        source: (file) => find(file).name,
    };
}
/** The Chinese table of the original kind: `public/general.csf`. */
export async function readCsf(root, load, archives) {
    const [{ CsfFile }, { VirtualFile }, { DataStream }] = [await load('data/CsfFile'), await load('data/vfs/VirtualFile'), await load('data/DataStream')];
    const stream = archives.toStream('general.csf');
    stream.endianness = DataStream.LITTLE_ENDIAN;
    const { data } = new CsfFile(new VirtualFile(stream, 'general.csf'));
    return new Map(Object.entries(data).map(([key, text]) => [key.toLowerCase(), text]));
}
/** What stands on the maps that are delivered, and the texts in their triggers. */
function readMapFiles(root) {
    const dir = path.join(root, 'public/cdn/maps'), placed = new Map(), texts = [], files = new Map();
    for (const file of existsSync(dir) ? readdirSync(dir).filter((name) => /\.(map|mpr|yrm)$/i.test(name)).sort() : []) {
        let section = '';
        const map = { name: undefined };
        files.set(file.toLowerCase(), map);
        readFileSync(path.join(dir, file), 'latin1').split(/\r?\n/).forEach((line, index) => {
            const head = /^\[(.+?)\]/.exec(line);
            if (head) {
                section = head[1];
            }
            else if (section === 'Basic' && /^Name=/.test(line)) {
                map.name = line.slice(5).trim();
            }
            else if (MAP_SECTIONS[section]) {
                const name = line.split(',')[1]?.trim();
                if (name && !placed.has(name.toUpperCase())) {
                    placed.set(name.toUpperCase(), `public/cdn/maps/${file}:${index + 1}`);
                }
            }
            else if (section === 'Terrain') {
                const name = line.split('=')[1]?.trim();
                if (name && !placed.has(name.toUpperCase())) {
                    placed.set(name.toUpperCase(), `public/cdn/maps/${file}:${index + 1}`);
                }
            }
            else if (section === 'Actions') {
                // id=count, then groups of eight: kind, four parameters ... ; kinds 11 and 103 show a text.
                const parts = line.split('=')[1]?.split(',') ?? [];
                for (let at = 1; at + 7 < parts.length + 1; at += 8) {
                    if (['11', '103'].includes(parts[at])) {
                        texts.push({ key: parts[at + 2], where: `public/cdn/maps/${file}:${index + 1}` });
                    }
                }
            }
        });
    }
    return { placed, texts, files };
}
/**
 * Objects that come out of others: a vehicle unfolds into a building, a carrier sends its planes, sold buildings give back
 * their crew, planes drop paratroopers. They can be met although nobody can build them.
 */
function addDescendants(rules, objects, starts) {
    const { crew, engineer, paradrop, v3Rocket, dMisl } = rules.general;
    const squads = [paradrop.allyParaDrop, paradrop.amerParaDrop, paradrop.sovParaDrop].flat().map(({ inf }) => inf);
    const waiting = [...starts, crew.alliedCrew, crew.sovietCrew, engineer, paradrop.paradropPlane, v3Rocket.type, dMisl.type, ...squads];
    const reached = new Set();
    while (waiting.length) {
        const name = waiting.pop()?.toUpperCase(), object = objects.get(name);
        if (object && !reached.has(name)) {
            reached.add(name);
            waiting.push(object.deploysInto, object.undeploysInto, object.freeUnit, object.spawns);
        }
    }
    return reached;
}
/**
 * A vehicle that takes its weapon from its passenger is called after him, `{tip:rocket} {name:fv}`: a word for the weapon, or
 * the name of the passenger. The game itself says which one.
 */
function readGunnerNames(rules, gunner, reasonOf) {
    return [...rules.vehicleRules].filter(([, { gunner: takesGunner }]) => takesGunner).flatMap(([vehicle, { sizeLimit }]) => [
        { key: `name:${vehicle}`, origin: 'gunner', name: vehicle, where: `rules.ini [${vehicle}]`, reason: reasonOf(vehicle) },
        ...[...rules.infantryRules].filter(([, { size }]) => size <= sizeLimit).flatMap(([name, { ifvMode }]) => {
            const key = gunner.getUiNameForIfvMode(ifvMode, name), isWeapon = /^tip:/i.test(key ?? '');
            return key ? [{ key, origin: 'gunner', name, where: `rules.ini [${isWeapon ? vehicle : name}]`, hint: isWeapon ? `stands beside the name of the vehicle ${vehicle}` : undefined, reason: reasonOf(name) }] : [];
        }),
    ]);
}
/** The working name in the rules, for writers who only see a key: "RA2 Merry Go Round". */
const hintOf = (ini, name) => ini.getSection(name)?.getString('Name').replace(/^RA2 /, '').trim() || undefined;

/** Everything the data can ask for: `{ key, where, origin, name, hint, reason }`. */
export async function readDataKeys(root, load, archives) {
    const { Rules } = await load('game/rules/Rules');
    const { GameModes } = await load('game/ini/GameModes');
    const { GameModeType } = await load('game/ini/GameModeType');
    const { MapList } = await load('engine/MapList');
    const { IniFile } = await load('data/IniFile');
    const ini = archives.ini('rules.ini').mergeWith(archives.ini('rulescd.ini'));
    const rules = new Rules(ini), found = [], maps = readMapFiles(root);
    const players = rules.getMultiplayerCountries().map((country) => country.name);
    const modes = new GameModes(archives.ini('mpmodescd.ini'), (file) => archives.has(file) ? archives.ini(file) : new IniFile());
    const objects = new Map(OBJECT_KINDS.flatMap((kind) => [...rules[`${kind}Rules`]].map(([name, object]) => [name.toUpperCase(), object])));
    const isBuilt = ({ techLevel, owner }) => techLevel >= 0 && !!owner?.some((name) => players.includes(name));
    const built = addDescendants(rules, objects, [...objects].filter(([, object]) => isBuilt(object)).map(([name]) => name));
    const reasonOf = (name) => built.has(name.toUpperCase()) ? 'built' : maps.placed.has(name.toUpperCase()) ? 'placed' : 'possible';
    for (const kind of OBJECT_KINDS) {
        for (const [name, object] of rules[`${kind}Rules`]) {
            if (object.uiName) {
                found.push({ key: object.uiName, origin: kind, name, where: `rules.ini [${name}]`, hint: hintOf(ini, name), reason: reasonOf(name), hasIcon: isBuilt(object), place: maps.placed.get(name.toUpperCase()) });
            }
        }
    }
    const { GunnerTrait } = await load('game/gameobject/trait/GunnerTrait');
    found.push(...readGunnerNames(rules, new GunnerTrait(), reasonOf));
    for (const country of rules.getMultiplayerCountries()) {
        found.push({ key: country.uiName, origin: 'country', name: country.name, where: `rules.ini [${country.name}]`, hint: hintOf(ini, country.name), reason: 'built' });
        // Asked for as "Name:" + country by the statistics of an observer.
        found.push({ key: `Name:${country.name}`, origin: 'country', name: country.name, where: `rules.ini [${country.name}]`, reason: 'built' });
        if (country.uiTooltip) {
            found.push({ key: country.uiTooltip, origin: 'country-tooltip', name: country.name, where: `rules.ini [${country.name}]`, reason: 'built' });
        }
    }
    for (const [name, weapon] of rules.superWeaponRules) {
        if (weapon.uiName) {
            found.push({ key: weapon.uiName, origin: 'super-weapon', name, where: `rules.ini [${name}]`, hint: hintOf(ini, name), reason: 'built', hasIcon: true, hasTimer: weapon.showTimer });
        }
    }
    const list = new MapList(modes);
    for (const file of ['missions.pkt', 'ra2cd.pkt']) {
        list.addFromIni(archives.ini(file));
    }
    const offered = modes.getAll().filter((mode) => mode.type !== GameModeType.Cooperative && list.getAll().some((map) => map.gameModes.some(({ id }) => id === mode.id)));
    for (const mode of offered) {
        found.push({ key: mode.label, origin: 'mode', name: String(mode.id), where: 'mpmodescd.ini', reason: 'built' });
        found.push({ key: mode.description, origin: 'mode-tooltip', name: String(mode.id), where: 'mpmodescd.ini', reason: 'built' });
    }
    for (const map of list.getAll()) {
        const isOffered = map.gameModes.some(({ id }) => offered.some((mode) => mode.id === id));
        const isDelivered = maps.files.has(map.fileName.toLowerCase());
        const use = { origin: 'map', name: map.fileName, slots: map.maxSlots, where: `map list ${map.fileName}`, reason: isDelivered ? 'built' : isOffered ? 'listed' : 'possible' };
        found.push({ ...use, key: map.uiName, hint: maps.files.get(map.fileName.toLowerCase())?.name });
        if (isDelivered && /^nostr:/i.test(map.uiName)) {
            // The list of maps gives it a fixed name, so the table can only answer by the name of the file.
            found.push({ ...use, origin: 'fixed-map', key: `TS:Map:${map.fileName.replace(/\.\w+$/, '')}`, hint: `fixed name in the list of maps: ${map.uiName.slice(6)}` });
        }
    }
    maps.texts.forEach(({ key, where }) => found.push({ key, origin: 'trigger', name: key, where, reason: 'built' }));
    const themes = archives.ini('theme.ini');
    for (const name of themes.getSection('Themes').entries.values()) {
        const theme = name ? themes.getSection(name) : undefined;
        if (theme?.getString('Name')) {
            found.push({ key: theme.getString('Name'), origin: 'music', name, where: `theme.ini [${name}]`, hint: name, reason: theme.getBool('Normal', true) ? 'built' : 'possible' });
        }
    }
    const credits = [...archives.text('creditscd.txt').matchAll(/\{([^}]+)\}/g)].map(([, key]) => key);
    return { found, maps, modes, list, rules, players, offered, credits };
}
