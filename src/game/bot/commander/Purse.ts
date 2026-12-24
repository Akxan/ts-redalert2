import type { ProductionApi } from '@/game/api/ProductionApi';
import { QueueStatus, QueueType } from '@/game/player/production/ProductionQueue';
const QUEUES = [QueueType.Structures, QueueType.Armory, QueueType.Vehicles, QueueType.Infantry, QueueType.Aircrafts, QueueType.Ships];
/** How much of its price has to be there before something is begun. Money that goes into five things at once finishes none of them. */
export enum Need {
    Urgent = 0.2,
    Soon = 0.4,
    Useful = 0.65,
    Nice = 1
}
/** The money that is not promised to anything yet. */
export class Purse {
    private free = 0;
    /** Kept for something that is more important than whatever comes after it. */
    private saved = 0;
    constructor(private readonly production: ProductionApi) { }
    open(credits: number): void {
        // What is on hold takes no money.
        const promised = QUEUES.map((queue) => this.production.getQueueData(queue)).filter(({ status }) => status !== QueueStatus.OnHold)
            .reduce((sum, { items }) => sum + items.reduce((all, { rules, quantity, spent }) => all + rules.cost * quantity - spent, 0), 0);
        this.free = credits - promised;
        this.saved = 0;
    }
    affords(cost: number, need: Need): boolean {
        return this.free - (need === Need.Urgent ? 0 : this.saved) >= cost * need;
    }
    /** There is more than that. */
    leaves(amount: number): boolean {
        return this.free > amount;
    }
    spend(cost: number): void {
        this.free -= cost;
    }
    /** Whatever comes later has to leave that much. */
    save(cost: number, need: Need): void {
        this.saved += cost * need;
    }
}
