import { expect, test } from "bun:test";
import { ToggleAllianceAction } from "@/game/action/ToggleAllianceAction";
import { Alliances } from "@/game/Alliances";
import { AllianceChangeEvent, AllianceEventType } from "@/game/event/AllianceChangeEvent";
import { GameEventBus } from "@/game/GameEventBus";
import { MessageList } from "@/gui/screen/game/component/hud/viewmodel/MessageList";
import { MatchNotices } from "@/gui/screen/game/MatchNotices";
import { EventDispatcher } from "@/util/event";
import { createGameOpts } from "./matchFixture";

const names = ["Anna", "Bernd", "Clara"];

/** A battle of three, and what each of them reads. */
function createBattle() {
    const players = names.map((name) => ({ name, color: { asHexString: () => name }, isAi: false, defeated: false, isCombatant: () => true }));
    const game: any = {
        events: new GameEventBus(),
        rules: { mpDialogSettings: { alliesAllowed: true, allyChangeAllowed: true } },
        traits: { filter: () => [] },
        getCombatants: () => players,
        onAllianceChange: (alliance: any, from: any, formed: boolean) =>
            game.events.dispatch(new AllianceChangeEvent(alliance, formed ? AllianceEventType.Formed : AllianceEventType.Broken, from)),
    };
    game.alliances = new Alliances({ getCombatants: () => players } as any);
    const event = () => new EventDispatcher<any, any>();
    const readers = names.map((_, localSlot) => {
        const messageList = new MessageList(10, 10, players[localSlot]);
        const session = { localSlot, players: [], isOnline: true, descriptor: { gameOpts: createGameOpts(names) }, onPlayersChange: event(), onLineChange: event(), onOver: event() };
        const context = {
            messageList, viewport: { value: {} }, uiScene: { add: () => { }, remove: () => { } }, jsxRenderer: { render: () => [{}] },
            strings: { get: (key: string, ...args: any[]) => [key, ...args].join(" ") }, audioSystem: { setMuted: () => { } },
        };
        new MatchNotices(session as any, { onLagStateChange: event(), onCatchUp: event() } as any, game, context as any).init({ showLine: () => { } } as any);
        return messageList;
    });
    return {
        toggle(from: number, to: number, isOn: boolean): void {
            const action: any = new ToggleAllianceAction(game);
            Object.assign(action, { player: players[from], toPlayer: players[to], toggle: isOn });
            action.process();
        },
        read: () => readers.map((list) => list.getAll().splice(0).map(({ text }) => text)),
    };
}

test("whoever is asked for an alliance reads it, and everybody learns who sides with whom and who breaks with whom", () => {
    const battle = createBattle();
    battle.toggle(0, 1, true);
    expect(battle.read()).toEqual([[], ["TS:NetAllianceOffer Anna GUI:Allies"], []]);
    battle.toggle(1, 0, true);
    expect(battle.read()).toEqual(names.map(() => ["TXT_HAS_ALLIED Bernd Anna"]));
    battle.toggle(0, 1, false);
    expect(battle.read()).toEqual(names.map(() => ["TXT_AT_WAR Anna Bernd"]));
});

test("an offer that is taken back is no declaration of war", () => {
    const battle = createBattle();
    battle.toggle(0, 1, true);
    battle.read();
    battle.toggle(0, 1, false);
    expect(battle.read()).toEqual([[], [], []]);
});
