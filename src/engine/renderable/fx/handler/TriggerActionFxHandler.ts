import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { Coords } from '@/game/Coords';
import { EventType } from '@/game/event/EventType';
interface Game {
    events: {
        subscribe: (event: EventType, handler: (event: any) => void) => {
            dispose: () => void;
        };
    };
}
interface RenderableManager {
    createTransientAnim: (name: string, callback: (anim: any) => void) => any;
}
interface TriggerAnimEvent {
    type: EventType;
    name: string;
    tile: {
        rx: number;
        ry: number;
        z: number;
    };
}
/** Animations that the script of a map asks for. */
export class TriggerActionFxHandler {
    private readonly disposables = new CompositeDisposable();
    constructor(private readonly game: Game, private readonly renderableManager: RenderableManager) { }
    init(): void {
        this.disposables.add(this.game.events.subscribe(EventType.TriggerAnim, ({ name, tile }: TriggerAnimEvent) => {
            this.renderableManager.createTransientAnim(name, (anim) => anim.setPosition(Coords.tile3dToWorld(tile.rx + 0.5, tile.ry + 0.5, tile.z)));
        }));
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
