import { ProductionQueue, QueueStatus, QueueType } from '@/game/player/production/ProductionQueue';
/** Tells the local player how his orders in the sidebar go on. */
export class ProductionAnnouncer {
    private lastQueues = new Map<QueueType, {
        status: QueueStatus;
        size: number;
    }>();
    private knownNames: Set<string>;
    constructor(private eva: any, availableObjects: any[]) {
        this.knownNames = this.getNames(availableObjects);
    }
    handleAvailableObjects(availableObjects: any[]): void {
        const names = this.getNames(availableObjects);
        if ([...names].some((name) => !this.knownNames.has(name))) {
            this.eva.play('EVA_NewConstructionOptions');
        }
        this.knownNames = names;
    }
    /**
     * Queues also report every little progress.
     * @param isRepeated Whether the queue grew by itself
     */
    handleQueue({ type, status, currentSize }: ProductionQueue, isRepeated = false): void {
        const last = this.lastQueues.get(type) ?? { status: QueueStatus.Idle, size: 0 };
        this.lastQueues.set(type, { status, size: currentSize });
        if ((currentSize > last.size && !isRepeated) || (status === QueueStatus.Active && last.status === QueueStatus.OnHold)) {
            this.eva.play(type === QueueType.Infantry ? 'EVA_Training' : 'EVA_Building');
        }
        else if (status !== last.status && status === QueueStatus.OnHold) {
            this.eva.play('EVA_OnHold');
        }
        else if (status !== last.status && status === QueueStatus.Ready && [QueueType.Structures, QueueType.Armory].includes(type)) {
            this.eva.play('EVA_ConstructionComplete');
        }
    }
    private getNames(objects: any[]): Set<string> {
        return new Set(objects.map(({ name }) => name));
    }
}
