import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { aiUiTooltips, NO_TEAM_ID, OBS_COUNTRY_NAME, OBS_TEAM_ID, RANDOM_COLOR_NAME, RANDOM_START_POS } from '@/game/gameopts/constants';
import type { Available, SelectOption } from '@/gui/shell/parts';
import { LobbyType, PlayerStatus, SlotOccupation, SlotType, type SlotAction } from './viewmodel/lobby';
import type { LobbyFormModel, PlayerSlot } from './viewmodel/lobbyForm';
export type SeatThing = 'country' | 'color' | 'startPos' | 'team';
/** What only one player can have. */
export type SoleThing = 'color' | 'startPos';
/** A bot of the player, by its number. */
const CUSTOM = 'Custom:';
/** What a seat can be besides a computer player. */
export const OPEN = 'open', SHUT = 'shut';
const ACTION = 'action:';
/** The weapon a country has for itself, by its key in the texts. */
const SPECIALS: Readonly<Record<string, string>> = {
    Americans: 'Name:PARA', Alliance: 'Name:BEAGLE', French: 'Name:GTGCAN', Germans: 'Name:TNKD', British: 'Name:SNIPE',
    Africans: 'Name:DTRUCK', Arabs: 'Name:DESO', Confederation: 'Name:TERROR', Russians: 'Name:TTNK',
};
export const isHost = ({ lobbyType }: LobbyFormModel): boolean => lobbyType !== LobbyType.MultiplayerGuest;
export const isObserver = (slot: PlayerSlot): boolean => slot.type === SlotType.Observer || slot.country === OBS_COUNTRY_NAME;
/** Whether the player can change something of a seat, and why not just now. Undefined: it is not his, he only reads it. */
export function accessTo(form: LobbyFormModel, seat: number, thing: SeatThing): Available | undefined {
    const { strings, hostTeams, teamsAllowed, activeSlotIndex, playerSlots, zombies } = form, slot = playerSlots[seat], isOwn = seat === activeSlotIndex, host = isHost(form);
    if (slot?.occupation !== SlotOccupation.Occupied || (isObserver(slot) && (thing === 'color' || thing === 'startPos'))) {
        return undefined;
    }
    const isPlace = thing === 'startPos' || thing === 'team', byHost = hostTeams && isPlace;
    if (byHost ? !host && !isOwn : !isOwn && !(host && slot.type === SlotType.Ai)) {
        return undefined;
    }
    const why = byHost && !host ? 'TS:LobbyHostPicks'
        : !byHost && isOwn && slot.status === PlayerStatus.Ready ? 'TS:LobbyUnreadyFirst'
        : thing === 'team' && zombies ? 'TS:ZombieOneTeam'
        : thing === 'team' && !teamsAllowed ? 'TS:LobbyNoTeams' : undefined;
    return why ? { disabled: true, why: strings.get(why) } : {};
}
const nobody = { color: RANDOM_COLOR_NAME, startPos: RANDOM_START_POS } as const;
/** The seat that has this colour or start place already, -1 if it is free. */
function holderOf({ playerSlots }: LobbyFormModel, seat: number, thing: SoleThing, value: string | number): number {
    return value === nobody[thing] ? -1 : playerSlots.findIndex((slot, i) => slot && i !== seat && slot.occupation === SlotOccupation.Occupied && slot[thing] === value);
}
/** Gives a seat a colour or a start place. If another one has it the two change with each other, as far as the player may decide for both. */
export function take(form: LobbyFormModel, seat: number, thing: SoleThing, value: string | number): boolean {
    const put = (to: number, what: string | number): void => thing === 'color' ? form.onColorSelect(what as string, to) : form.onStartPosSelect(what as number, to);
    const holder = holderOf(form, seat, thing, value), mine = form.playerSlots[seat]![thing];
    if (holder < 0) {
        put(seat, value);
        return true;
    }
    const other = form.playerSlots[holder]!, access = isObserver(other) && holder === form.activeSlotIndex ? {} : accessTo(form, holder, thing);
    if (!access || access.disabled) {
        return false;
    }
    // Nobody may have the same one as somebody else, not even for a moment: a room would draw lots then.
    put(holder, nobody[thing]);
    put(seat, value);
    if (mine !== nobody[thing] && !isObserver(other)) {
        put(holder, mine);
    }
    return true;
}
/** Shows in a list that somebody has a colour or a place, and whether he can be asked for it. */
function takenBy(form: LobbyFormModel, seat: number, thing: SoleThing, value: string | number): Pick<SelectOption<never>, 'taken' | 'disabled' | 'hint' | 'why'> {
    const holder = holderOf(form, seat, thing, value), slot = form.playerSlots[holder];
    if (!slot || (isObserver(slot) && holder === form.activeSlotIndex)) {
        return {};
    }
    const access = accessTo(form, holder, thing), name = nameOf(form, slot);
    return access && !access.disabled
        ? { taken: true, hint: form.strings.get('TS:LobbySwap', name) }
        : { taken: true, disabled: true, why: form.strings.get('TS:LobbyTaken', name) };
}
export function countryOptions({ strings, availablePlayerCountries, countryUiNames, countryUiTooltips, activeSlotIndex, playerSlots }: LobbyFormModel, seat: number): SelectOption<string>[] {
    const toOption = (country: string): SelectOption<string> => ({
        value: country,
        text: strings.get(countryUiNames.get(country) ?? country),
        more: SPECIALS[country] && strings.get(SPECIALS[country]),
        hint: countryUiTooltips.has(country) ? strings.get(countryUiTooltips.get(country)!) : undefined,
    });
    // Who only watches is no country, he stands at the end. The computer has nothing to watch.
    const watches = availablePlayerCountries.includes(OBS_COUNTRY_NAME) && (seat === activeSlotIndex || playerSlots[seat]?.country === OBS_COUNTRY_NAME);
    return [...availablePlayerCountries.filter((country) => country !== OBS_COUNTRY_NAME), ...(watches ? [OBS_COUNTRY_NAME] : [])].map(toOption);
}
export function colorOptions(form: LobbyFormModel, seat: number): SelectOption<string>[] {
    const { strings, playerColors } = form;
    return [
        { value: RANDOM_COLOR_NAME, text: strings.get('GUI:RandomAsSymbols') },
        ...playerColors.map(({ name, code }) => ({ value: code, text: strings.get(`TS:Color:${name}`), ...takenBy(form, seat, 'color', code) })),
    ];
}
export function startOptions(form: LobbyFormModel, seat: number): SelectOption<number>[] {
    const { strings, maxSlots } = form;
    return [
        { value: RANDOM_START_POS, text: strings.get('GUI:RandomAsSymbols'), short: '?' },
        ...Array.from({ length: maxSlots }, (_, place) => ({ value: place, text: String(place + 1), ...takenBy(form, seat, 'startPos', place) })),
    ];
}
export const teamName = (team: number): string => String.fromCharCode(65 + team);
/** The team as it counts: whoever watches has none, and in some kinds of match nobody has one. */
export function teamOf({ teamsAllowed, zombies }: LobbyFormModel, slot: PlayerSlot): number {
    return isObserver(slot) ? OBS_TEAM_ID : zombies ? 0 : teamsAllowed ? slot.team : NO_TEAM_ID;
}
export function teamOptions({ strings, maxTeams, teamsRequired, teamsAllowed, activeSlotIndex, playerSlots }: LobbyFormModel, seat: number): SelectOption<number>[] {
    const none = strings.get('GUI:NoneAsSymbols'), slot = playerSlots[seat];
    return [
        ...(!teamsRequired || !teamsAllowed || slot?.team === NO_TEAM_ID ? [{ value: NO_TEAM_ID, text: none }] : []),
        ...Array.from({ length: maxTeams }, (_, team) => ({ value: team, text: teamName(team) })),
        ...(seat === activeSlotIndex || (slot && isObserver(slot)) ? [{ value: OBS_TEAM_ID, text: strings.get('GUI:Observer'), short: none }] : []),
    ];
}
const botKey = ({ aiDifficulty, customBotId }: PlayerSlot): string => customBotId ? CUSTOM + customBotId : AiDifficulty[aiDifficulty ?? AiDifficulty.Easy];
const botName = (strings: LobbyFormModel['strings'], key: string, name: string): string => key.startsWith(CUSTOM) ? name : strings.get(name);
/** Who sits there, in words. */
export function nameOf({ strings, availableAiNames }: LobbyFormModel, slot: PlayerSlot): string {
    if (slot.occupation !== SlotOccupation.Occupied) {
        return strings.get(slot.occupation === SlotOccupation.Closed ? 'GUI:Closed' : 'GUI:Open');
    }
    if (slot.type !== SlotType.Ai) {
        return slot.name ?? '';
    }
    const key = botKey(slot), name = availableAiNames.get(key);
    return name === undefined ? strings.get('GUI:AICustom') : botName(strings, key, name);
}
export interface SeatChoice {
    value: string;
    options: SelectOption<string>[];
    /** Does what was chosen. */
    choose(value: string): void;
}
/**
 * Who shall sit there: a computer player, somebody of the room, or nobody. Undefined if the player can only read it.
 * @param upload Opens the box with the bots of the player; what is uploaded there takes the seat
 */
export function seatChoice(form: LobbyFormModel, seat: number, upload?: (seat: number) => void): SeatChoice | undefined {
    const { strings, playerSlots, availableAiNames, lobbyType, activeSlotIndex, getSlotActions } = form, slot = playerSlots[seat];
    if (!slot) {
        return undefined;
    }
    const isAlone = lobbyType === LobbyType.Singleplayer, isBot = slot.type === SlotType.Ai, isPerson = slot.occupation === SlotOccupation.Occupied && !isBot;
    const actions = getSlotActions?.(seat) ?? [], canFill = isHost(form) && activeSlotIndex >= 0 && !isPerson, isOpen = slot.occupation === SlotOccupation.Open && !isAlone;
    const value = isPerson ? 'person' : isBot && slot.occupation === SlotOccupation.Occupied ? botKey(slot) : isOpen ? OPEN : SHUT, options: SelectOption<string>[] = [];
    if (!canFill && !actions.length) {
        return undefined;
    }
    if (isPerson || !canFill) {
        options.push({ value, text: nameOf(form, slot) });
    }
    else {
        availableAiNames.forEach((name, key) => {
            // One without a script is no opponent: the last line of the list leads to where one gets it.
            if (key !== 'Custom' || !upload || value === key) {
                const tooltip = aiUiTooltips.get(AiDifficulty[key as keyof typeof AiDifficulty]);
                options.push({ value: key, text: botName(strings, key, name), hint: tooltip && strings.get(tooltip) });
            }
        });
        if (!options.some((option) => option.value === value) && value !== OPEN && value !== SHUT) {
            options.push({ value, text: nameOf(form, slot), hint: strings.get('TS:BotMissing') });
        }
        if (!isAlone) {
            options.push({ value: OPEN, text: strings.get('GUI:Open') });
        }
        options.push({ value: SHUT, text: strings.get(isAlone ? 'GUI:None' : 'GUI:Closed'), hint: isAlone ? strings.get('STT:PlayerNone') : undefined });
    }
    const all: SlotAction[] = upload && canFill ? [...actions, { label: strings.get('GUI:BotUpload'), run: () => upload(seat) }] : actions;
    all.forEach(({ label }) => options.push({ value: ACTION + label, text: label }));
    return {
        value,
        options,
        choose: (next) => {
            const action = all.find(({ label }) => next === ACTION + label);
            if (action) {
                action.run();
            }
            else if (canFill && next !== value) {
                const id = next.startsWith(CUSTOM) ? next.slice(CUSTOM.length) : undefined;
                next === OPEN || next === SHUT
                    ? form.onSlotChange(next === OPEN ? SlotOccupation.Open : SlotOccupation.Closed, seat)
                    : form.onSlotChange(SlotOccupation.Occupied, seat, id ? AiDifficulty.Custom : AiDifficulty[next as keyof typeof AiDifficulty], id);
            }
        },
    };
}
export const isAction = (value: string): boolean => value.startsWith(ACTION);
