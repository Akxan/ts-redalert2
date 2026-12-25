import { EventType } from '@/game/event/EventType';
import { HordeNews } from '@/game/event/HordeEvent';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { isNear, type FightWatch } from '@/gui/screen/game/alarm/FightWatch';
/** Pressed again within so many milliseconds the key goes on to the next place. */
const REPEAT_TIME = 3000;
/** How many places it remembers, of each sort. */
const MEMORY = 8;
/** Two places within so many tiles are on the same screen. */
const SAME_VIEW = 6;
interface Place {
    readonly rx: number;
    readonly ry: number;
}
/** Leads to where something has happened: first to fights, then to losses and other news, and in the end to finished units. */
export class LastRadarEventCmd {
    /** The newest ones first. */
    private news: Place[] = [];
    private finished: Place[] = [];
    private readonly visited: Place[] = [];
    private lastRun = -Infinity;
    constructor(private readonly player: any, private readonly fights: Pick<FightWatch, 'fights'>, private readonly mapPanningHelper: any, private readonly cameraPan: any) { }
    /** @returns False if nothing has happened yet */
    execute(): boolean {
        const now = performance.now(), places = this.getPlaces(), { visited } = this;
        if (now - this.lastRun >= REPEAT_TIME || !places.some((place) => !this.hasSeen(place))) {
            visited.length = 0;
        }
        this.lastRun = now;
        const next = places.find((place) => !this.hasSeen(place));
        if (!next) {
            return false;
        }
        visited.push({ rx: next.rx, ry: next.ry });
        this.cameraPan.setPan(this.mapPanningHelper.computeCameraPanFromTile(next.rx, next.ry));
        return true;
    }
    private hasSeen(place: Place): boolean {
        return this.visited.some((other) => isNear(place, other, SAME_VIEW));
    }
    /** The most important one first. */
    private getPlaces(): Place[] {
        const fights = [...this.fights.fights].sort((a, b) => b.hitAt - a.hitAt).map(({ tile }) => tile);
        return [...fights, ...this.news, ...this.finished];
    }
    private add(list: 'news' | 'finished', { rx, ry }: Place): void {
        this[list] = [{ rx, ry }, ...this[list]].slice(0, MEMORY);
    }
    handleGameEvent(event: any): void {
        const { type, target } = event;
        switch (type) {
            case EventType.RadarEvent:
                if (target === this.player) {
                    this.add('news', event.tile);
                }
                break;
            case EventType.Horde:
                if (event.news === HordeNews.Near || event.news === HordeNews.Few) {
                    event.places.forEach((tile: Place) => this.add('news', tile));
                }
                break;
            case EventType.BridgeRepair:
                if (event.source === this.player) {
                    this.add('news', event.tile);
                }
                break;
            case EventType.ObjectDestroy:
                if ((target.isUnit() && target.owner === this.player) || (target.isProjectile() && target.isNuke)) {
                    this.add('news', target.tile);
                }
                break;
            case EventType.FactoryProduceUnit:
                if (target.owner === this.player) {
                    this.add('finished', target.tile);
                }
                break;
            case EventType.SuperWeaponActivate:
                if ([SuperWeaponType.IronCurtain, SuperWeaponType.ChronoSphere].includes(target)) {
                    this.add('news', event.atTile2 ?? event.atTile);
                }
                break;
            case EventType.LightningStormManifest:
                this.add('news', target);
                break;
            default:
        }
    }
}
