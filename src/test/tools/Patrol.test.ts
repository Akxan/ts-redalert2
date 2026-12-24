import { expect, test } from 'bun:test';
import { Patrol, type Round } from '@/tools/world/Patrol';
interface Place {
    rx: number;
    ry: number;
}
function createRound(places: readonly Place[]): Round<Place> & { goals: Place[]; idle: boolean } {
    const round = { places, goals: [] as Place[], idle: true, isIdle: () => round.idle, getPlace: () => ({ rx: 0, ry: 0 }), goTo: (place: Place) => void round.goals.push(place) };
    return round;
}
const NEAR = { rx: 3, ry: 0 }, GOOD = { rx: 10, ry: 4 }, OTHER = { rx: 0, ry: 20 }, FAR = { rx: 90, ry: 0 };
test('a group goes on after a rest, neither around the corner nor across the map', () => {
    const round = createRound([NEAR, GOOD, OTHER, FAR]), patrol = new Patrol([round], () => 0.99);
    patrol.update();
    expect(round.goals).toEqual([OTHER]);
    round.idle = false;
    patrol.update();
    round.idle = true;
    [1, 2, 3].forEach(() => patrol.update());
    expect(round.goals).toHaveLength(1);
    patrol.update();
    expect(round.goals).toHaveLength(2);
});
test('whoever got an order from the visitor stays with it until all are sent round again', () => {
    const [round, other] = [createRound([GOOD]), createRound([GOOD])], patrol = new Patrol([round, other]);
    patrol.release(round);
    patrol.update();
    expect([round.goals.length, other.goals.length]).toEqual([0, 1]);
    expect([patrol.has(round), patrol.has(other)]).toEqual([false, true]);
    patrol.start();
    patrol.update();
    expect(round.goals).toHaveLength(1);
    patrol.stop();
    expect(patrol.has(other)).toBe(false);
});
test('nobody is sent anywhere when there is no place to go', () => {
    const round = createRound([NEAR, FAR]), patrol = new Patrol([round]);
    patrol.update();
    expect(round.goals).toEqual([]);
});
