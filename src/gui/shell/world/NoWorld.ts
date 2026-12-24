import { EventDispatcher } from '@/util/event';
import type { Place, Point, WorldMap } from './WorldMap';
/** For pages that have something else behind them: during a match the battle goes on there. */
export class NoWorld implements WorldMap {
    readonly element = document.createElement('div');
    readonly onMove = new EventDispatcher<WorldMap, void>().asEvent();
    flyTo(): void { }
    setFreePart(): void { }
    light(): void { }
    ring(): void { }
    lead(): void { }
    flags(): void { }
    points(): void { }
    setDaylight(): void { }
    leanTo(): void { }
    pointOf(): Point {
        return { x: 0, y: 0 };
    }
    placeAt(): Place & { readonly turn: number } {
        return { lon: 0, lat: 0, turn: 0 };
    }
    setQuality(): void { }
    pause(): void { }
    resize(): void { }
    dispose(): void { }
}
