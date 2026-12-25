import React from 'react';
import { OBS_COUNTRY_NAME, RANDOM_COUNTRY_NAME, RANDOM_START_POS } from '@/game/gameopts/constants';
import { Cell, ColourChip, Icon, NationFlag, Plate, ReadyCell, Row, Select, Table, type Available, type SelectOption } from '@/gui/shell/parts';
import { nationOfCountry, nations } from '@/gui/shell/world';
import './lobby.css';
import { accessTo, colorOptions, countryOptions, isAction, isObserver, nameOf, seatChoice, startOptions, take, teamName, teamOf, teamOptions, type SeatThing } from './seats';
import { LobbyType, PlayerStatus, SlotOccupation, SlotType } from './viewmodel/lobby';
import type { LobbyFormModel, PlayerSlot } from './viewmodel/lobbyForm';
export interface PlayersPlateProps {
    form: LobbyFormModel;
    /** The country that is looked at in an open list, nothing when it closes: the map flies there. */
    onLook?(country: string | undefined): void;
    /** Opens the box with the bots of the player. What is uploaded there takes the seat. */
    onUpload?(seat: number): void;
}
/** Widths of the columns: alone, and in a room, where one also sees who is ready. The second ones are for 4:3. */
const ALONE = ['minmax(0, 1.25fr) minmax(0, 1.3fr) 5.1rem 5.1rem 5.1rem', 'minmax(0, 1.15fr) minmax(0, 1.3fr) 4.5rem 4.5rem 4.5rem'];
const ROOM = ['minmax(0, 1.35fr) minmax(0, 1.15fr) 4.7rem 4.7rem 4.7rem 5.9rem', 'minmax(0, 1.25fr) minmax(0, 1.22fr) 4.4rem 4.1rem 3.8rem 5.8rem'];
const SIDES = { allied: 'var(--blue)', soviet: 'var(--red)', neutral: '#8fa3bf' };
const markOf = (country: string): React.ReactElement => country === OBS_COUNTRY_NAME ? <span className="lobby-eye"><Icon name="eye"/></span> : <NationFlag nation={country}/>;
/** The players of a match: who, for which country, in which colour, where and with whom. The same table alone and in a room. */
export const PlayersPlate: React.FC<PlayersPlateProps> = ({ form, onLook, onUpload }) => {
    const { strings, lobbyType, playerSlots, activeSlotIndex, mapTitle, maxSlots } = form, isRoom = lobbyType !== LobbyType.Singleplayer;
    const label = { who: strings.get('GUI:Players'), country: strings.get('GUI:Side'), color: strings.get('GUI:Color'), startPos: strings.get('GUI:StartPosition'), team: strings.get('GUI:Team') };
    const own = nationOfCountry(playerSlots[activeSlotIndex]?.country), [columns, narrow] = isRoom ? ROOM : ALONE;
    const pick = <T, >(thing: SeatThing, access: Available, value: T, options: readonly SelectOption<T>[], onChange: (value: T) => void, more?: object): React.ReactElement => (
        <Select label={label[thing]} hint={strings.get(HINTS[thing])} {...access} value={value} options={options} onChange={onChange} {...more}/>);
    const row = (slot: PlayerSlot | undefined, seat: number): React.ReactElement => {
        if (!slot) {
            const hint = strings.get('TS:LobbyNoPlace', mapTitle, maxSlots);
            return <Row key={seat}><Cell idle hint={hint}>{strings.get('GUI:Closed')}</Cell>{Array.from({ length: isRoom ? 5 : 4 }, (_, i) => <Cell key={i} idle hint={hint}/>)}</Row>;
        }
        const isTaken = slot.occupation === SlotOccupation.Occupied, isOwn = seat === activeSlotIndex, watches = isTaken && isObserver(slot);
        const access = (thing: SeatThing): Available | undefined => accessTo(form, seat, thing), country = access('country'), color = access('color'), start = access('startPos'), team = access('team');
        const nation = countryOptions(form, seat).find(({ value }) => value === slot.country)?.text ?? slot.country, teamId = teamOf(form, slot);
        return (<Row key={seat} own={isOwn} shut={!isTaken && !isRoom}>
          <Seat form={form} slot={slot} seat={seat} label={label.who} onUpload={onUpload}/>
          {country ? pick('country', country, slot.country, countryOptions(form, seat).map((option) => ({ ...option, mark: markOf(option.value) })), (value) => form.onCountrySelect(value, seat), { onLook })
                : <Cell idle={!isTaken}>{isTaken ? markOf(slot.country) : <NationFlag nation={RANDOM_COUNTRY_NAME} dim/>}{nation}</Cell>}
          {color ? pick('color', color, slot.color, colorOptions(form, seat).map((option) => ({ ...option, mark: <ColourChip colour={option.value || undefined}/> })), (value) => void take(form, seat, 'color', value), { markOnly: true })
                : <Cell idle={!isTaken || watches}>{watches ? '' : isTaken ? <ColourChip colour={slot.color || undefined}/> : '?'}</Cell>}
          {start ? pick('startPos', start, slot.startPos, startOptions(form, seat), (value) => void take(form, seat, 'startPos', value))
                : <Cell idle={!isTaken || watches}>{watches ? '' : isTaken && slot.startPos !== RANDOM_START_POS ? String(slot.startPos + 1) : '?'}</Cell>}
          {team ? pick('team', team, teamId, teamOptions(form, seat), (value) => form.onTeamSelect(value, seat))
                : <Cell idle={!isTaken || teamId < 0}>{teamId < 0 || !isTaken ? strings.get('GUI:NoneAsSymbols') : teamName(teamId)}</Cell>}
          {isRoom && (isTaken && slot.type !== SlotType.Ai ? <ReadyCell ready={slot.status !== PlayerStatus.NotReady} text={strings.get(slot.status === PlayerStatus.Host ? 'TS:LanHost' : slot.status === PlayerStatus.Ready ? 'TS:LanIsReady' : 'TS:LanNotReady')}/> : <Cell idle/>)}
        </Row>);
    };
    return (<Plate className="lobby-players" style={{ '--side': SIDES[own ? nations[own].side : 'neutral'] } as React.CSSProperties}>
      <Table label={label.who} head={[...Object.values(label), ...(isRoom ? [strings.get('TS:LanSetReady')] : [])]} columns={columns} narrow={narrow} folds>{playerSlots.map(row)}</Table>
    </Plate>);
};
/** What the foot says about a cell. */
const HINTS: Record<SeatThing, string> = { country: 'STT:HostComboCountry', color: 'STT:HostComboColor', startPos: 'STT:HostComboStart', team: 'STT:HostComboTeam' };
interface SeatProps extends Pick<PlayersPlateProps, 'form' | 'onUpload'> {
    slot: PlayerSlot;
    seat: number;
    label: string;
}
/** First cell: the name of a person, or the list of those who can be put there. */
const Seat: React.FC<SeatProps> = ({ form, slot, seat, label, onUpload }) => {
    const { strings, lobbyType, activeSlotIndex } = form, isAlone = lobbyType === LobbyType.Singleplayer, choice = seatChoice(form, seat, onUpload);
    const isPerson = slot.occupation === SlotOccupation.Occupied && slot.type !== SlotType.Ai, mark = slot.status === PlayerStatus.Host && isPerson ? <Icon name="host"/> : undefined;
    const delay = isPerson && slot.ping !== undefined && seat !== activeSlotIndex ? strings.get('TS:PingValue', Math.round(slot.ping)) : undefined;
    const kind = delay ? 'delayed' : slot.occupation === SlotOccupation.Occupied && !isPerson ? 'computer' : undefined;
    if (!choice) {
        return <Cell strong={isPerson} idle={slot.occupation !== SlotOccupation.Occupied} aside={delay} className={kind}>{mark}{nameOf(form, slot)}</Cell>;
    }
    const options = choice.options.map((option) => ({ ...option, mark: isAction(option.value) ? <Icon name={onUpload ? 'load' : 'next'} className="lobby-act"/> : option.value === choice.value ? mark : undefined }));
    return (<div className="lobby-seat">
      <Select label={label} hint={isPerson ? undefined : strings.get(isAlone ? 'STT:SkirmishComboAiPlayer' : 'STT:HostComboPlayer')} value={choice.value} options={options} onChange={choice.choose} className={kind}/>
      {delay && <small>{delay}</small>}
    </div>);
};
