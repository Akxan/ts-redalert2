import type { GameApi } from '@/game/api/GameApi';
import { FactoryType } from '@/game/rules/TechnoRules';
import { SpeedType } from '@/game/type/SpeedType';
import { Bot } from '../Bot';
import { Architect } from './Architect';
import { Errands } from './Errands';
import { General } from './General';
import type { Level } from './levels';
import { Orders } from './Orders';
import { Purse } from './Purse';
import { Recruiter, worthOfPlanes } from './Recruiter';
import { distance, nearest, type Place, Sight } from './Sight';
/** Ticks by which computer players look at the match one after the other. */
const APART = 3;
/** Cells from the yard at which an enemy comes into the base. */
const EDGE = 13;
/** Ticks from one look for the way of the enemy to the next. */
const FRONT_CHECK = 1800;
/** Everything of a computer player that begins with the match. */
interface Staff {
    readonly sight: Sight;
    readonly orders: Orders;
    readonly purse: Purse;
    readonly architect: Architect;
    readonly recruiter: Recruiter;
    readonly general: General;
    readonly errands: Errands;
}
/**
 * A computer player in three levels, see `levels.ts`. It plays by the rules of everybody: it sees what its units see, pays what others pay
 * and gives orders as a person does. All computers of a match work it out by themselves, so it uses nothing but the match and its random numbers.
 */
export class CommanderBot extends Bot {
    private staff?: Staff;
    private offset = 0;
    private front?: Place;
    private frontAt = -Infinity;
    private step = 0;
    private hasFailed = false;
    constructor(name: string, country: string, private readonly level: Level) {
        super(name, country);
    }
    override onGameStart(api: GameApi): void {
        const { level, name, productionApi, actionsApi } = this, purse = new Purse(productionApi), sight = new Sight(api, name), orders = new Orders(actionsApi, () => api.getCurrentTick(), (rx, ry) => !!api.mapApi.getTile(rx, ry));
        this.staff = {
            sight, orders, purse, architect: new Architect(sight, actionsApi, productionApi, purse, level), recruiter: new Recruiter(sight, actionsApi, productionApi, purse, level),
            general: new General(api, sight, orders, level), errands: new Errands(api, sight, orders, actionsApi, level),
        };
        this.staff.recruiter.scoutsWanted = level.scouts;
        this.offset = api.getPlayers().indexOf(name) * APART;
    }
    override onGameTick(api: GameApi): void {
        const { staff, level, offset } = this;
        if (!staff || (api.getCurrentTick() + offset) % level.think || api.isPlayerDefeated(this.name)) {
            return;
        }
        try {
            this.act(api, staff);
        }
        catch (error) {
            // All computers of a match come to the same place here: one look is lost, and nobody loses the match.
            this.hasFailed || console.error(`Computer player "${this.name}" has lost its thread`, error);
            this.hasFailed = true;
        }
    }
    private act(api: GameApi, staff: Staff): void {
        const { level } = this;
        const { sight, orders, purse, architect, recruiter, general, errands } = staff;
        sight.update();
        if (this.hasLost()) {
            this.actionsApi.quitGame();
            return;
        }
        this.lookForFront(api);
        const { needsShips, isAlarmed, isPressed, fear } = general, isDue = this.step++ % 2 === 0;
        if (isDue) {
            purse.open(sight.credits);
            Object.assign(architect, { needsShips, fear, isPressed, front: this.front ?? sight.home });
            architect.update(worthOfPlanes(sight.enemies.values()));
            Object.assign(recruiter, { needsShips, isAlarmed, isPressed, engineersWanted: errands.engineersWanted, wantsYard: level.repairs && !sight.buildings.some(({ rules }) => rules.constructionYard) && !sight.others.some(({ rules }) => rules.deploysInto) });
            recruiter.update(architect.isGrown);
        }
        sight.others.push(...sight.army.filter(({ id }) => errands.isScout(id)));
        sight.army = sight.army.filter(({ id }) => !errands.isScout(id));
        general.update(this.front ?? sight.home);
        errands.update(general.foe, general.troops, general.rally, general.drafted);
        orders.flush();
    }
    /** Nothing is left that fights or could make somebody who does. */
    private hasLost(): boolean {
        const { sight: { army, buildings, others } } = this.staff!;
        return !army.length && !buildings.some(({ rules }) => rules.factory !== FactoryType.None) && !others.some(({ rules }) => rules.deploysInto);
    }
    /** The place at which the way of the nearest enemy comes to the base. The dead come from anywhere: there it is the side of those that were seen last. */
    private lookForFront(api: GameApi): void {
        const { general: { foe: rival }, sight: { home, tick, enemies } } = this.staff!, foe = rival?.isHorde ? nearest([...enemies.values()], home) : rival;
        if (!foe || tick < this.frontAt + FRONT_CHECK) {
            return;
        }
        this.frontAt = tick;
        const start = api.mapApi.getTile(home.rx, home.ry), end = api.mapApi.getTile(foe.rx, foe.ry), way = distance(home, foe) || 1;
        const nodes: Place[] = start && end ? api.mapApi.findPath(SpeedType.Track, false, { tile: end, onBridge: false }, { tile: start, onBridge: false }).map(({ tile }: any) => ({ rx: tile.rx, ry: tile.ry })) : [];
        const edge = nodes.filter((node) => distance(node, home) >= EDGE).sort((a, b) => distance(a, home) - distance(b, home))[0];
        this.front = edge ?? { rx: Math.round(home.rx + (foe.rx - home.rx) * EDGE / way), ry: Math.round(home.ry + (foe.ry - home.ry) * EDGE / way) };
    }
}
