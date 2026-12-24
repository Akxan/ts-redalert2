/** Wrecks closer together than this share their ground, in world units. */
const REACH = 700;
/** So many whole wrecks fit into one place before units get lost among the scrap. */
const ROOM = 3;
const LEAST = 0.2;
/** Seconds until half of the scrap has sunk in, was moved away or made room for new things. */
const HALF_LIFE = 50;
const MAX_PLACES = 40;
/** Remembers where scrap lies. Where a lot is destroyed at one place, every further wreck leaves less. */
export class Crowding {
    private places: { x: number; z: number; amount: number }[] = [];
    /** Adds a wreck, `size` 1 = a tank. Returns how much of it may lie around, 1 = everything. */
    claim(x: number, z: number, size: number): number {
        const { places } = this;
        const amount = places.reduce((sum, place) => sum + place.amount * Math.max(0, 1 - Math.hypot(place.x - x, place.z - z) / REACH), 0);
        const share = Math.max(LEAST, 1 - amount / ROOM);
        if (places.length >= MAX_PLACES) {
            places.shift();
        }
        places.push({ x, z, amount: share * size });
        return share;
    }
    update(dt: number): void {
        const kept = Math.pow(0.5, dt / HALF_LIFE);
        for (const place of this.places) {
            place.amount *= kept;
        }
    }
}
