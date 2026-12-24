/** What moves the air besides the weather. */
export enum AirKind {
    /** A rotor, or the cushion of a hovercraft. */
    Wash = 0,
    /** The front of an explosion and the pull back behind it. */
    Blast = 1,
    /** Gas from an engine or a muzzle. */
    Jet = 2,
    /** What something that passes leaves behind it. */
    Wake = 3,
    /** Above a fire. */
    Heat = 4,
    /** A dust devil, or air that turns in a corner between walls. */
    Whirl = 5
}
/** So many of each kind at the same time. */
export const MOST: Readonly<Record<AirKind, number>> = {
    [AirKind.Wash]: 48, [AirKind.Blast]: 48, [AirKind.Jet]: 48, [AirKind.Wake]: 48, [AirKind.Heat]: 72, [AirKind.Whirl]: 12,
};
/** Places that something which passes has been at, and numbers per place: x, y, z, its age in seconds and the height of the ground there. */
export const TRAIL = 14;
export const TRAIL_SIZE = 5;
/** Directions in which the shadow of walls is looked up for an explosion. */
export const RAYS = 48;
/** One of them, whatever kind it is. They are used again and again, so that nothing is allocated while a battle goes on. */
export class AirSource {
    kind = AirKind.Wash;
    /** Who speaks for it. */
    key?: object;
    /** World units: the blades, the middle of the explosion, the nozzle, the body, the foot of the fire. */
    x = 0;
    y = 0;
    z = 0;
    /** Direction of a jet with the length 1. Of all others their speed in world units per second. */
    dirX = 0;
    dirY = 0;
    dirZ = 0;
    /** Blade, fireball, nozzle, body, fire or wall of a whirl. */
    radius = 0;
    /** Up to where it is felt, from its middle along the ground. */
    reach = 0;
    /** World units per second: through the disc of a rotor, in the front, at the nozzle, above the fire, in the wall. */
    speed = 0;
    /** What its source asks for, and how far it has got to it, 0 to 1. */
    power = 0;
    strength = 0;
    /** Seconds until it dies down without another word from its source. */
    patience = 0;
    /** Ground below a rotor, or where the ground is for the others. */
    floor = 0;
    /** Way from a rotor to the place where its air arrives on the ground: behind it when it flies, and before the wind. */
    lagX = 0;
    lagZ = 0;
    /** Speed in its column, and on the ground where it is strongest. */
    column = 0;
    rush = 0;
    /** Speed of the machine as it is felt, without jerks, and where it was in the last frame. */
    driftX = 0;
    driftZ = 0;
    lastX = 0;
    lastZ = 0;
    /** How far the front of an explosion has come, now and in the last frame. */
    front = 0;
    before = 0;
    /** How much longer than usual it pulls back. */
    pull = 1;
    /** Of a wake: distance between its two whirls, how fast the air turns around them (world units² per second), and seconds between two places of its trail. */
    span = 0;
    lift = 0;
    /** Places of the trail that are filled, the first one is the latest. */
    count = 0;
    trail?: Float32Array;
    /** Steepest way up to the top of a wall for each direction, and how far that wall is away. */
    slopes?: Float32Array;
    walls?: Float32Array;
    /** Up to where the walls have been looked up. */
    traced = 0;
    /** Seconds since it was first told. */
    age = 0;
    /** Of rotors and explosions: what does not change within a frame, worked out once, because thousands of things ask in every one. */
    readonly hot = new Float64Array(16);
}
