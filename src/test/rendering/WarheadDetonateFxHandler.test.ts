import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { WarheadDetonateFxHandler } from '../../engine/renderable/fx/handler/WarheadDetonateFxHandler';
import { WarheadDetonateEvent } from '../../game/event/WarheadDetonateEvent';
import { GameEventBus } from '../../game/GameEventBus';

test('the bolt of a storm strikes the bottom of a crater, and the place in the match if nobody knows of any', () => {
    const places: THREE.Vector3Like[] = [];
    const events = new GameEventBus();
    const manager = {
        createTransientAnim: (_name: string, place: (anim: object) => void) => place({ setPosition: ({ x, y, z }: THREE.Vector3Like) => places.push({ x, y, z }) }),
        locateGround: undefined as ((place: THREE.Vector3Like) => THREE.Vector3Like | undefined) | undefined,
    };
    const game = { events, rules: { audioVisual: { weatherConBolts: ['WCLBOLT1'] } } };
    new WarheadDetonateFxHandler(game as any, manager).init();
    const strike = () => events.dispatch(new WarheadDetonateEvent({ rules: {} } as any, new THREE.Vector3(500, 0, 700) as any, undefined, true));
    strike();
    manager.locateGround = ({ x, y, z }) => ({ x: x + 60, y, z: z + 60 });
    strike();
    manager.locateGround = () => undefined;
    strike();
    expect(places).toEqual([{ x: 500, y: 0, z: 700 }, { x: 560, y: 0, z: 760 }, { x: 500, y: 0, z: 700 }]);
});
