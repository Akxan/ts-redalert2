import { PixelIcons } from '@/engine/gfx/pixel/PixelIcons';
import { getRockBlast } from '@/game/breach/rockPower';
import { LandType } from '@/game/type/LandType';
import type { TooltipDetails, TooltipRow } from './TooltipDetails';
interface RockSources {
    game: any;
    strings: { get(key: string, ...args: any[]): string };
    /** The player who looks, nobody when it is a recording. */
    player?: any;
    getSelectedUnits(): any[];
}
/** Below this a crack is not to be seen yet. */
const FIRST_CRACK = 0.01;
/** What the pointer tells about rock that shells can break, nothing for any other ground. */
export function describeRock(tile: any, { game, strings, player, getSelectedUnits }: RockSources): TooltipDetails | undefined {
    const state = game.breachTrait?.describe(tile);
    if (!state || (player && game.mapShroudTrait.getPlayerShroud(player)?.isShrouded(tile))) {
        return undefined;
    }
    const rows: TooltipRow[] = [], say = (tone: TooltipRow['tone'], key: string, ...args: any[]) => rows.push({ icon: PixelIcons.bolt, text: strings.get(key, ...args), tone });
    const { kind, damage, isHeld, isNeeded, stepsLeft } = state;
    if (kind === 'slope' && !stepsLeft) {
        return { title: strings.get('TS:RockWay'), rows };
    }
    if (isHeld) {
        say('bad', isNeeded ? 'TS:RockNeeded' : 'TS:RockHeld');
    }
    else if (player && !canBreakRock(getSelectedUnits(), player, game)) {
        say('bad', 'TS:RockTooHard');
    }
    else if (kind === 'slope') {
        say('cost', 'TS:RockStepsLeft', stepsLeft);
    }
    else if (damage >= FIRST_CRACK) {
        say('cost', 'TS:RockCracked', Math.floor(damage * 100));
    }
    else {
        say('plain', kind === 'wall' ? 'TS:RockWallHint' : 'TS:RockHint');
    }
    return { title: strings.get(getName(kind, tile, game)), rows, health: 1 - damage };
}
function getName(kind: string, tile: any, game: any): string {
    if (kind === 'wall') {
        return 'TS:RockWall';
    }
    if (kind === 'slope') {
        return tile.landType === LandType.Rubble ? 'TS:RockSlope' : 'TS:RockGravel';
    }
    const things = game.map.getObjectsOnTile(tile).filter((thing: any) => thing.isOverlay() || thing.isTerrain());
    if (things.some((thing: any) => thing.isOverlay() && thing.rules.isARock)) {
        return 'TS:RockBoulder';
    }
    return things.length ? 'TS:RockBarrier' : 'TS:RockGround';
}
/** Whether anyone of those who are selected has something that breaks rock. Without anybody selected there is nothing to complain about. */
function canBreakRock(units: any[], player: any, game: any): boolean {
    const { ivanWarhead, c4Warhead } = game.rules.combatDamage;
    const armed = units.filter((unit) => unit.owner === player && (unit.primaryWeapon || unit.secondaryWeapon));
    return !armed.length || armed.some((unit) => [unit.primaryWeapon, unit.secondaryWeapon].some((weapon) => {
        const { rules } = weapon?.warhead ?? {};
        return rules && getRockBlast(rules, weapon.rules.damage, rules.cellSpread, [ivanWarhead, c4Warhead]);
    }));
}
