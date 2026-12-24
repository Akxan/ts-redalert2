// Requests whose key does not stand in the code: which data answers them, and why. One line per place; a request that is
// neither followed nor explained here makes the audit fail, so nothing slips through when the code changes.
const names = (...origins) => ({ found }) => found.filter(({ origin }) => origins.includes(origin)).map(({ key }) => key);
const numbered = (stem, count) => () => Array.from({ length: count }, (_, index) => stem + (index + 1));
const fixed = (...keys) => () => keys;
const OBJECTS = ['building', 'infantry', 'vehicle', 'aircraft', 'terrain', 'overlay'];
/** [Colors] of the rules that players can take, in the order of the lobby. */
const PLAYER_COLORS = ['Gold', 'DarkRed', 'DarkBlue', 'DarkGreen', 'Orange', 'DarkSky', 'Purple', 'Magenta'];

const EXPLAINED = [
    { text: /gameModes?\b.*\.label|electedGameMode\.label/, words: names('mode'), why: 'kinds of match in mpmodescd.ini' },
    { file: /TooltipTextResolver|RosterTooltip|SidebarItemTooltip|SidebarCard|InfantryDisguise/, text: /uiName|^key$/i, words: names(...OBJECTS, 'super-weapon'), why: 'UIName in the rules' },
    { file: /SuperWeaponTimers/, text: /rules\.uiName/, words: ({ found }) => found.filter(({ hasTimer }) => hasTimer).map(({ key }) => key), why: 'UIName in the rules, only those with ShowTimer' },
    { file: /PlayerStatsCard/, text: /superWeapon\.rules\.uiName/, words: names('super-weapon'), why: 'UIName in the rules' },
    { file: /PlayerStatsCard/, text: /^uiName$/, words: names(...OBJECTS), why: 'UIName in the rules' },
    { file: /PlayerStatsCard/, text: /^key$/, words: names('country'), why: '"Name:" and the country' },
    { file: /SuperWeaponTimers/, text: /countdownTimer\.text/, words: names('trigger'), why: 'texts in the triggers of a map' },
    { file: /MapManifest/, text: /this\.uiName/, words: names('map'), why: 'lists of maps' },
    { file: /CountrySelect|LoadingScreen/, text: /countryUiNames/, words: (data) => [...names('country')(data), 'GUI:RandomEx', 'GUI:Observer'], why: 'countries in the rules' },
    { file: /CountrySelect/, text: /countryUiTooltips/, words: (data) => [...names('country-tooltip')(data), 'STT:PlayerSideRandom', 'STT:PlayerSideObserver'], why: 'countries in the rules' },
    { file: /LobbyForm/, text: /^name$/, words: fixed('GUI:AIDummy', 'GUI:AINormal', 'GUI:AICustom'), why: 'aiUiNames, handed over by PregameController without a type' },
    { file: /SidebarTabs/, text: /Tip:Tab/, words: numbered('Tip:Tab', 4), why: 'number of a tab' },
    { file: /ControlHints/, text: /^title$/, words: fixed(), why: 'titles of the pages in the same file, followed there' },
    { file: /MatchNotice/, text: /^key$/, words: fixed(), why: 'handed to write() in the same file, followed there' },
    { file: /TooltipHandler/, text: /invitation\.text/, words: fixed(), why: 'TS:Offer… of the orders, followed there' },
    { file: /PointerCaption/, text: /^name$/, words: fixed(), why: 'names of the modes that show a caption, followed there' },
    { file: /shell\/import|AboutScreen|options\/component|ReplayCard|ReplaySelScreen/, text: /^key$/, words: fixed(), why: 'a short `get` inside the page: the keys stand where it is called, in the same file or in its lists' },
    { file: /HomeNotes/, text: /mode\.label/, words: names('mode'), why: 'kinds of match in mpmodescd.ini' },
    { file: /MapFinder|MapCard/, text: /^label$/, words: names('mode'), why: 'kinds of match in mpmodescd.ini' },
    { file: /MapFinder|MapCard/, text: /^description$/, words: names('mode-tooltip'), why: 'kinds of match in mpmodescd.ini' },
    { file: /ReplaySelScreen|MatchRules/, text: /^mode$/, words: names('mode'), why: 'kinds of match in mpmodescd.ini' },
    { file: /component\/seats/, text: /countryUiNames/, words: (data) => [...names('country')(data), 'GUI:RandomEx', 'GUI:Observer'], why: 'countries in the rules' },
    { file: /component\/seats/, text: /countryUiTooltips/, words: (data) => [...names('country-tooltip')(data), 'STT:PlayerSideRandom', 'STT:PlayerSideObserver'], why: 'countries in the rules' },
    { file: /component\/seats/, text: /TS:Color:/, words: () => PLAYER_COLORS.map((name) => `TS:Color:${name}`), why: 'colours in the rules' },
    { file: /component\/seats/, text: /^name$/, words: fixed('GUI:AIDummy', 'GUI:AINormal', 'GUI:AICustom'), why: 'aiUiNames, handed over by PregameController without a type' },
    { file: /ResultPage/, text: /^country$/, words: names('country'), why: 'countries in the rules' },
    { file: /MatchPlayers/, text: /country\.key/, words: (data) => [...names('country')(data), 'GUI:Observer'], why: 'countries in the rules' },
    { file: /RoomPage/, text: /TS:NetStart:/, words: fixed(), why: 'StartObstacle of the room, followed' },
    { file: /SoundSheet/, text: /one\.name/, words: names('music'), why: 'theme.ini' },
];
const used = new Set();

/** What the data answers to a request that cannot be followed in the code. */
export function explain({ place, text }, data) {
    const found = EXPLAINED.find((entry) => (!entry.file || entry.file.test(place)) && entry.text.test(text));
    if (found) {
        used.add(found);
        return { words: found.words(data), why: found.why };
    }
    return undefined;
}
/** The explanations nobody needs any more. */
export const answersOf = () => ({ all: EXPLAINED, unused: EXPLAINED.filter((entry) => !used.has(entry)) });
