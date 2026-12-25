import { Surface } from '@/engine/vfx/core/GroundModel';
import type { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
/** One model of an exhibit. */
export interface Piece {
    id: string;
    /** Corner of its place, in cells. Without places the pieces are set up in rows. */
    at?: readonly [x: number, z: number];
    /** State it is in while the exhibit is shown undamaged, and while it is shown damaged. */
    state?: string;
    damaged?: string;
}
/** What is shown at a time: a model, or several that belong together. */
export interface Exhibit {
    /** Name of the model, or of the whole. Has an entry in the table of names. */
    id: string;
    pieces: readonly Piece[];
    /** Ground it belongs on, grass if it does not matter. */
    ground?: Surface;
}
export interface ExhibitGroup {
    /** Key of the title in the locale files. */
    title: string;
    /** Somebody of this side stands beside the exhibits and shows how large they are. */
    companion?: string;
    exhibits: readonly Exhibit[];
}
export type TabId = 'vehicles' | 'ships' | 'aircraft' | 'people' | 'buildings' | 'nature' | 'pieces';
export interface ExhibitTab {
    id: TabId;
    title: string;
    groups: readonly ExhibitGroup[];
}
/** Names of models, separated by blanks, or a pattern for the models of some packs. */
type Members = string | { packs: string; pick?: RegExp; leave?: RegExp };
type GroupPlan = readonly [title: string, companion: string | undefined, ...members: (Members | Exhibit)[]];
/** What belongs on or in the water, and what stands in the sand. */
const WET = /^(DLPH|SQD|LILY_|SHORE_|LOBRD|ICE|MINE_SEA|WCRATE|SUBT|PC_(RAFT|LIFE|MATTRESS|OAR|ROPE|BUOY|PAPERS|HATCH))/;
const SANDY = /^(CACTUS_|SROCK|CAMSC0[2-5]|CAMIAM04|CAMEX|CAML|PC_TUMBLEWEED)/;
const ICY = /^(POLARB|CIVS)/;
/** Bits of the neighbours in the number of a wall. */
const NEIGHBOURS = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]] as const;
/** A yard with a gap, a wall that leads away, and a post of its own: shows every kind of piece. */
const YARD = ['#### #', '#  #  ', '#  ###', '## #  '];
/** Two times two and three times three cells of four, clockwise from the back. */
const PENTAGON = 'CAWA2A 0 0 CAWA2B 4 0 CAWA2C 4 4 CAWA2D 0 4';
const STADIUM = 'CASTL05A 0 0 CASTL05B 4 0 CASTL05C 8 0 CASTL05D 8 4 CASTL05E 8 8 CASTL05F 4 8 CASTL05G 0 8 CASTL05H 0 4';
const PLAN: readonly (readonly [id: TabId, title: string, ...groups: GroupPlan[]])[] = [
    ['vehicles', 'TS:ShowVehicles',
        ['TS:ShowAllied', 'GI', 'GTNK SREF RTNK TNKD HWTZ ROBO BFRT FV CMIN CMON MCV'],
        ['TS:ShowSoviet', 'CONS', 'HTNK MTNK TTNK HTK V3 V3WO DTRUCK DRON HARV HORV SMCV'],
        ['TS:ShowYuri', 'INIT', 'LTNK YTNK TELE MIND CAOS SMIN YAREFN PCV'],
        ['TS:ShowCivil', 'CIV1', { packs: 'cars' }]],
    ['ships', 'TS:ShowShips',
        ['TS:ShowAllied', 'GI', 'DEST AEGIS CARRIER LCRF CDEST'], ['TS:ShowSoviet', 'CONS', 'SUB DRED HYD TRS VLAD'],
        ['TS:ShowYuri', 'INIT', 'BSUB YHVR'], ['TS:ShowCivil', 'CIV1', 'CRUISE TUG']],
    ['aircraft', 'TS:ShowAircraft',
        ['TS:ShowAllied', 'GI', 'FALC BEAG HORNET ASW SHAD PDPLANE CARGOPLANE'], ['TS:ShowSoviet', 'CONS', 'ZEP HIND SCHP SCHD SPYP BPLN'], ['TS:ShowYuri', 'INIT', 'DISK']],
    ['people', 'TS:ShowPeople',
        ['TS:ShowAllied', undefined, 'GI GGI ENGINEER SEAL SEALA TANY SPY SNIPE CLEG CCOMAND ROCK PTROOP SSRV PENTGEN'],
        ['TS:ShowSoviet', undefined, 'CONS FLAKT SHK IVAN CIVAN DESO TRST BORIS LUNR VLADIMIR'],
        ['TS:ShowYuri', undefined, 'INIT VIRUS BRUTE YURI YURIPR SLAV'],
        ['TS:ShowCivil', undefined, { packs: 'people', pick: /^CIV(?!AN)/ }, 'PRES HANDLER SKELETON CHARRED PARACH'],
        ['TS:ShowZombies', 'GI', 'ZCIVA ZCIVB ZCIVC ZCIVD ZSOLA ZSOLB ZDOG ZRUN ZSPIT ZBURST ZBRUTE ZBOSS'],
        ['TS:ShowAnimals', 'CIV1', 'DOG ADOG COW CAML ALL POLARB JOSH DLPH SQD EAGLE GULL CROW PIGEON']],
    ['buildings', 'TS:ShowBuildings',
        ['TS:ShowAllied', 'GI', { packs: 'allied', leave: /^(GAWALL|GASAND)_/ }], ['TS:ShowSoviet', 'CONS', { packs: 'soviet', leave: /^SCAFFOLD_/ }],
        ['TS:ShowTech', 'CIV1', { packs: 'town-tech' }],
        ['TS:ShowWalls', 'GI', yard('GAWALL'), yard('NAWALL'), yard('GASAND'), yard('CAFNCB'), yard('CAFNCW'), yard('CAFNCP'), yard('CAKRMW'),
            fence('FENCE_WHITE', 1), fence('FENCE_WIRE', 12), rows('FENCE_RAIL', 'FENCE_RAIL_1 FENCE_RAIL_2')],
        ['TS:ShowBridges', 'GI', highBridge('BRIDGE_X'), highBridge('BRIDGB_X'), railBridge(), lowBridge('LOBRDG'), lowBridge('LOBRDB')],
        ['TS:ShowWashington', 'CIV1', { packs: 'town-washington' }, placed('CAWA2', PENTAGON), { packs: 'town-monuments', leave: /^CAWA2/ }],
        ['TS:ShowNewYork', 'CIV1', 'CANEWY04 CANEWY05', { packs: 'town-newyork town-newyork-2', leave: /^CANEWY0[45]$/ }],
        ['TS:ShowParis', 'CIV1', { packs: 'town-paris town-paris-2' }], ['TS:ShowMoscow', 'CIV1', { packs: 'town-moscow' }],
        ['TS:ShowStates', 'CIV1', { packs: 'town-states' }], ['TS:ShowSouth', 'CIV1', placed('CASTL05', STADIUM), { packs: 'town-south', leave: /^CASTL05/ }],
        ['TS:ShowMexico', 'CIV1', { packs: 'town-mexico' }], ['TS:ShowCity', 'CIV1', { packs: 'town-city' }], ['TS:ShowVillage', 'CIV1', { packs: 'town' }],
        ['TS:ShowHouses', 'CIV1', { packs: 'town-houses' }], ['TS:ShowBlocks', 'CIV1', { packs: 'town-blocks town-blocks-2' }], ['TS:ShowOffices', 'CIV1', { packs: 'town-offices town-offices-2' }],
        ['TS:ShowStreet', 'CIV1', { packs: 'town-street', pick: /^(CALIT|LT_|CASTRT|TRFF|CASIN|SIGN|CAPOL|POLE)/ }],
        ['TS:ShowPark', 'CIV1', { packs: 'town-street', pick: /^(CAPARK|CAMSC|CAMOV|CAGARD|CAMISC0[34]|HDSTN|SPKR|CA\w\wFGL)/ }],
        ['TS:ShowScaffolds', 'CONS', { packs: 'soviet', pick: /^SCAFFOLD_/ }]],
    ['nature', 'TS:ShowNature',
        ['TS:ShowTrees', 'CIV1', { packs: 'nature', pick: /^(CHERRY|OAK|MAPLE|FIR|PINE|POPLAR|CYPRESS|BIRCH|WILLOW|PALM|CACTUS|BARE|BURNT)_/ }],
        ['TS:ShowMapTrees', 'CIV1', { packs: 'nature', pick: /^TREE/ }],
        ['TS:ShowPlants', 'CIV1', { packs: 'nature', pick: /^(BUSH|HEDGE|GRASS|REED|FERN|LILY|FLOWERS|BED)_/ }],
        ['TS:ShowWood', 'CIV1', { packs: 'nature', pick: /^(STUMP|LOGS?|BRUSH)_/ }], ['TS:ShowRocks', 'CIV1', { packs: 'nature', pick: /^(ROCK_|TROCK|SROCK|CLIFF_|SHORE_)/ }],
        ['TS:ShowOre', 'CONS', field('TIB', 'TIB', 20), field('TIB2', 'TIB2_', 20), field('TIB3', 'TIB3_', 20), field('GEM', 'GEM', 12), 'TIBTRE01 TIBTRE02 TIBTRE03'],
        ['TS:ShowIce', 'CIVSTM', 'ICE01 ICE02 ICE03 ICE04 ICE05']],
    ['pieces', 'TS:ShowPieces',
        ['TS:ShowShots', 'CONS', 'V3ROCKET DMISL DREDMISS CMISL DRAGON MEDUSA MISLCHEM 120MM CANISTER DISCUS ZBOMB SUBT NKMSLUP NKMSLDN TORPEDO PULSBALL'],
        ['TS:ShowDebris', 'GI', 'DPLATE DARMOUR DSKIRT DWHEEL DLINKS DHATCH DBARREL DENGINE DMOTOR DPIPE DBLADE DWING PIECE TIRE GASTANK 4TNKTURRET SONICTURRET MTRS MTRB CRYSTAL4'],
        ['TS:ShowSteel', 'GI', remains('GIRDER|ANGLE|TRUSS|PIPE|SHEET|DUCT|CABLE|GEAR|SPRING|AXLE|WHEEL|TRACK')],
        ['TS:ShowRubble', 'GI', remains('CONCRETE|SLAB|PILLAR|BRICK|TILE|STONE|PEBBLE|CLOD|HEAP')],
        ['TS:ShowTimber', 'GI', remains('PLANK|BOARDS|BEAM|SPLINTER|WINDOW|DOOR|CRATE|PALLET|LOG|BRANCH|FIR|LADDER|LEAF|TUFT|TUMBLEWEED')],
        ['TS:ShowHousehold', 'CIV1', remains('CHAIR|TABLE|BED|CUPBOARD|SOFA|STOVE|DRUM|JERRYCAN|BARREL|PAPER$')],
        ['TS:ShowKit', 'GI', remains('HELMET|HARDHAT|USHANKA|CAP|RIFLE|TUBE|BOOT|PACK|AMMOBOX|SHELL|BRASS|MAGAZINE|SANDBAG|GRAVE|CROSS|EMBERS|RAG|CLOTH|BONE|RIBS|SKULL|GIB')],
        ['TS:ShowFlotsam', 'GI', remains('RAFT|LIFE|MATTRESS|OAR|ROPE|BUOY|PAPERS|HATCH')],
        ['TS:ShowCargo', 'CIV1', 'CRATE WCRATE AMMO01 CAMISC01 CAMISC02 CAMISC05 CAMISC06', { packs: 'town-street', pick: /^(BOXES|CRAT\d|DRUM|PALET)/ }],
        ['TS:ShowSigns', 'GI', 'BEACON FLAG MINE_LAND MINE_SEA'],
        ['TS:ShowTracks', 'CIV1', railway(), rows('TRACKS_ALL', 'TRACKS01 TRACKS02 TRACKS03 TRACKS04 TRACKS05 TRACKS06 TRACKS07 TRACKS08 TRACKS09 TRACKS10 TRACKS11 TRACKS12 TRACKS13 TRACKS14 TRACKS15 TRACKS16'), 'TRTUNN01 TRTUNN02 TRTUNN03 TRTUNN04'],
        ['TS:ShowScars', 'GI', rows('CR', 'CRATER01 CRATER02 CRATER03 CRATER04 CRATER05 CRATER06 CRATER11 CRATER12'),
            rows('BURN', 'BURN01 BURN02 BURN03 BURN04 BURN05 BURN06 BURNT07 BURNT08 BURNT09 BURNT10 BURNT11 BURNT12')]],
];
/** What the visitor can look at, as far as the packs hold it. */
export function listExhibits(library: Pick<ModelLibrary, 'has' | 'list'>): ExhibitTab[] {
    return PLAN.map(([id, title, ...groups]) => ({
        id, title, groups: groups.map(([name, companion, ...members]) => ({
            title: name, companion,
            exhibits: members.flatMap((member) => typeof member === 'object' && 'pieces' in member ? [member] : listModels(member, library).map(single))
                .filter(({ pieces }) => pieces.every((piece) => library.has(piece.id))),
        })).filter(({ exhibits }) => exhibits.length),
    })).filter(({ groups }) => groups.length);
}
/** Where a model or an exhibit is shown, for an address or a wish by name. */
export function findExhibit(tabs: readonly ExhibitTab[], id: string): { tab: ExhibitTab; group: ExhibitGroup; exhibit: Exhibit } | undefined {
    let part: ReturnType<typeof findExhibit>;
    for (const tab of tabs) {
        for (const group of tab.groups) {
            for (const exhibit of group.exhibits) {
                if (exhibit.id === id) {
                    return { tab, group, exhibit };
                }
                part ??= exhibit.pieces.some((piece) => piece.id === id) ? { tab, group, exhibit } : undefined;
            }
        }
    }
    return part;
}
/** All exhibits of a group side by side. */
export function gatherGroup({ exhibits }: ExhibitGroup): Exhibit {
    const pieces = exhibits.flatMap((exhibit) => exhibit.pieces.length === 1 ? [{ id: exhibit.pieces[0].id }] : exhibit.pieces.every(({ at }) => !at) ? exhibit.pieces : [{ id: exhibit.pieces[0].id }]);
    return { id: '', pieces, ground: exhibits[0]?.ground };
}
/** @param names What the names begin with, a pattern */
function remains(names: string): Members {
    return { packs: 'pieces', pick: new RegExp(`^PC_(${names})`) };
}
function single(id: string): Exhibit {
    return { id, pieces: [{ id }], ground: groundOf(id) };
}
function groundOf(id: string): Surface | undefined {
    return WET.test(id) || SHIPS.has(id) ? Surface.Water : SANDY.test(id) ? Surface.Sand : ICY.test(id) ? Surface.Snow : undefined;
}
const SHIPS: ReadonlySet<string> = new Set('DEST AEGIS CARRIER LCRF CDEST SUB DRED HYD TRS VLAD BSUB YHVR CRUISE TUG'.split(' '));
function listModels(members: Members, library: Pick<ModelLibrary, 'list'>): string[] {
    if (typeof members === 'string') {
        return members.split(' ');
    }
    const { pick, leave } = members;
    return members.packs.split(' ').flatMap((name) => library.list().find((pack) => pack.name === name)?.models ?? [])
        .filter((id) => (!pick || pick.test(id)) && !leave?.test(id));
}
/** @param ids Names, set up in rows */
function rows(id: string, ids: string): Exhibit {
    return { id, pieces: ids.split(' ').map((piece) => ({ id: piece })) };
}
/** @param places Name and cell of every piece */
function placed(id: string, places: string): Exhibit {
    const words = places.split(' '), pieces: Piece[] = [];
    for (let i = 0; i < words.length; i += 3) {
        pieces.push({ id: words[i], at: [Number(words[i + 1]), Number(words[i + 2])] });
    }
    return { id, pieces };
}
function yard(id: string): Exhibit {
    const isWall = (x: number, z: number) => YARD[z]?.[x] === '#';
    const pieces = YARD.flatMap((row, z) => [...row].flatMap((sign, x): Piece[] => {
        const number = NEIGHBOURS.reduce((sum, [bit, dx, dz]) => sum + (isWall(x + dx, z + dz) ? bit : 0), 0);
        return sign === '#' ? [{ id: `${id}_${number}`, at: [x, z] }] : [];
    }));
    return { id, pieces };
}
/** A pasture: the fences count straight ones, corners, ends and a post, from their first number. */
function fence(id: string, first: number): Exhibit {
    const name = (step: number) => `FENCE${String(first + step).padStart(2, '0')}`;
    const [alongX, alongZ, cornerA, cornerB, cornerC, cornerD, endA, endB] = Array.from({ length: 8 }, (_, step) => name(step));
    return {
        id, pieces: [
            { id: cornerA, at: [0, 0] }, { id: alongX, at: [1, 0] }, { id: alongX, at: [2, 0] }, { id: cornerB, at: [3, 0] },
            { id: alongZ, at: [0, 1] }, { id: alongZ, at: [3, 1] }, { id: alongZ, at: [0, 2] }, { id: alongZ, at: [3, 2] },
            { id: cornerD, at: [0, 3] }, { id: endB, at: [1, 3] }, { id: endA, at: [2, 3] }, { id: cornerC, at: [3, 3] },
        ],
    };
}
function highBridge(id: string): Exhibit {
    const states = ['start', '', '', '', '', 'end'], damaged = ['start', '4', '5', '6', '', 'end'];
    return { id, pieces: states.map((state, x) => ({ id, at: [x, 0], state, damaged: damaged[x] })) };
}
function railBridge(): Exhibit {
    const damaged = ['', '4', '5', '6', '', ''];
    return { id: 'RAILBRDG_X', pieces: damaged.map((state, x) => ({ id: 'RAILBRDG_X', at: [x, 0], damaged: state })) };
}
function lowBridge(id: string): Exhibit {
    const numbers = ['19', '01', '02', '03', '04', '21'];
    return { id, pieces: numbers.map((number, x) => ({ id: `${id}${number}`, at: [x, 0] })), ground: Surface.Water };
}
/** Richest in the middle, as fields are, on ground where nothing grows. Every kind lies somewhere. */
function field(id: string, prefix: string, kinds: number): Exhibit {
    const pieces: Piece[] = [], reach = 3;
    for (let z = -reach; z <= reach; z++) {
        for (let x = -reach; x <= reach; x++) {
            const rich = Math.round(11.5 - Math.hypot(x, z) * 2.9);
            if (rich >= 0) {
                const kind = 1 + pieces.length * 7 % kinds;
                pieces.push({ id: prefix + String(kind).padStart(2, '0'), at: [x + reach, z + reach], state: String(Math.min(10, rich)), damaged: String(Math.max(0, rich - 7)) });
            }
        }
    }
    return { id, pieces, ground: Surface.Soil };
}
function railway(): Exhibit {
    return { id: 'TRACKS', pieces: [{ id: 'TRTUNN01', at: [0, 0] }, ...[1, 2, 3, 4].map((x): Piece => ({ id: 'TRACKS01', at: [x, 0] })), { id: 'TRACKS_END', at: [5, 0] }] };
}
