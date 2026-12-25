import type { EventKind } from '@/tools/live/liveEvents';
import { LiveShow } from '@/tools/live/LiveShow';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
const NAME = 'liveinteraction';
/** The page for a broadcast whose viewers take part. The main menu leads to it. */
export class LiveInteractionTester {
    private static show?: LiveShow;
    static async main(strings: any, context: TestToolRuntimeContext = {}): Promise<void> {
        // The page knows the language only after this.
        TestToolSupport.useTexts(context);
        const root = context.rootElement, show = this.show = new LiveShow(strings, context, context.strings?.locale?.startsWith('zh') ? 'zh' : 'en', (isReady) => {
            if (isReady) {
                TestToolSupport.setState(NAME, { ready: true });
                root?.setAttribute('data-ra2-live-interaction-ready', '1');
            }
            else {
                root?.removeAttribute('data-ra2-live-interaction-ready');
            }
        });
        // For the console and for programs that try the page out.
        ((window as any).__ra2debug ??= {}).liveInteraction = { snapshot: () => this.snapshot(), emitMock: (kind: EventKind, details: object) => show.simulate(kind, details) };
        await show.open();
    }
    static destroy(): void {
        this.show?.dispose();
        this.show = undefined;
        delete (window as any).__ra2debug?.liveInteraction;
        TestToolSupport.clearState(NAME);
    }
    /** Those who fight, the upper side first. */
    static get battle(): { leftPlayer: any; rightPlayer: any } | undefined {
        const homes = this.show?.battle?.homes;
        return homes && { leftPlayer: homes.red.owner, rightPlayer: homes.blue.owner };
    }
    static focusTile(rx: number, ry: number): void {
        this.show?.page.stage?.lookAt({ rx: Math.round(rx), ry: Math.round(ry) });
    }
    private static snapshot(): object {
        const report = (side: 'red' | 'blue') => {
            const { alive, sent, lost, health } = this.show?.battle?.report(side) ?? { alive: 0, sent: 0, lost: 0, health: 0 };
            return { aliveUnits: alive, totalSpawned: sent, unitsLost: lost, baseHealth: health };
        };
        return { ready: !!this.show?.battle, left: report('red'), right: report('blue') };
    }
}
