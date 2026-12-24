import { EventType } from '@/game/event/EventType';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { isPackable } from './DefaultActionHandler';
import type { SelectionUpdate, UnitSelectionHandler } from './UnitSelectionHandler';
/** Keeps the player from packing up the base by accident: a selected yard drives away with the next click on the ground. */
export class PackUpGuard {
    private readonly disposables = new CompositeDisposable();
    private hasWarned = false;
    /** @param warn Tells the player what a click on the ground does */
    constructor(private readonly game: any, private readonly player: any, private readonly unitSelectionHandler: UnitSelectionHandler, private readonly warn: () => void) { }
    init(): void {
        const { onUserSelectionUpdate } = this.unitSelectionHandler;
        this.disposables.add(this.game.events.subscribe(EventType.ObjectMorph, this.handleMorph));
        onUserSelectionUpdate.subscribe(this.handleSelection);
        this.disposables.add(() => onUserSelectionUpdate.unsubscribe(this.handleSelection));
    }
    /** The game keeps the selection when a vehicle has unfolded. */
    private readonly handleMorph = ({ to }: { to: any }): void => {
        const selected = this.unitSelectionHandler.getSelectedUnits();
        if (to.owner === this.player && this.packsUp(to) && selected.includes(to)) {
            this.unitSelectionHandler.selectQuietly(selected.filter((unit) => unit !== to));
        }
    };
    private readonly handleSelection = ({ selection }: SelectionUpdate): void => {
        if (!this.hasWarned && selection.length === 1 && selection[0].owner === this.player && this.packsUp(selection[0])) {
            this.hasWarned = true;
            this.warn();
        }
    };
    private packsUp(gameObject: any): boolean {
        return isPackable(gameObject) && (!gameObject.rules.constructionYard || this.game.gameOpts.mcvRepacks);
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
