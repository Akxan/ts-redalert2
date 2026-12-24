/**
 * How a meadow dies and comes back: all numbers in one place. Times are match seconds.
 *
 * Every place has one number for its turf: 0 = the meadow as it has always been, 1 = not a blade left. Whatever destroys
 * grass raises it, rest lets it fall again. What is seen at which number is told by `STAGES`.
 */
/** Rest until a bare place that lies alone among other bare ones is a meadow again, on a day like any other. */
export const FULL_SECONDS = 560;
/** How fast a place grows among dead ground, what living turf right beside it adds with its runners, and what turf all around it adds. */
export const ALONE = 0.5;
export const RUNNERS = 0.75;
export const TOGETHER = 0.4;
/** What is left of that speed on the last part of the way, from short grass to the old height: see `STAGES.closed`. */
export const RIPENING = 0.6;
/** Places grow at their own speed, patch by patch: the slowest and the fastest. */
export const SLOWEST = 0.76;
export const FASTEST = 1.34;
/** What the sky does to the speed. */
export const SUNSHINE = 0.12;
export const AFTER_RAIN = 0.2;
export const DROUGHT = 0.8;
/** Growth among stones, on sand and on bare hills compared with a meadow. */
export const POOR_GROUND = 0.7;
/** Growth on the bottom of a deep crater, its rim is as fast as a meadow. How deep that is, in world units. */
export const PIT_BOTTOM = 0.42;
export const PIT_DEPTH = 95;
/**
 * A hole with water has rushes instead of grass: in water up to this depth, on its banks up to this height above the land, and
 * always on the bottom of holes so deep, which never dries.
 */
export const RUSH_DEPTH = 14;
export const RUSH_BANK = 12;
export const RUSH_PIT = -56;
/** What tells rushes from grass: so much of the turf is always missing there. And seconds until they have come up where grass has stood. */
export const RUSHES = 0.04;
export const RUSH_SECONDS = 150;
/** What is missing of the turf in a crater that is older than the match. */
export const OLD_SCAR = 0.6;
/** Growth in earth that a hit or tracks have just turned over and that is still loose or liquid. */
export const RAW_EARTH = 0.6;
/**
 * Growth in a rut, as long as it is this deep: tracks have pressed the earth hard. The second number is for the time when less than
 * `TRACED` of the turf is missing: thin, short grass shows for long where they have gone.
 */
export const PACKED = 0.42;
export const TRACE = 0.2;
export const TRACED = 0.45;
export const PACKED_DEPTH = 0.3;
/** On a map where it is always winter only dry tufts look out of the snow. They are slower. */
export const WINTER = 0.5;
/** Snow that covers more than this lets nothing grow. */
export const SNOWED_IN = 0.3;
/** Depth of water below which nothing sprouts, and that drowns grass in so many seconds. */
export const FLOODED = 1.5;
export const DROWNING = 16;
export const DROWN_SECONDS = 260;
/** Seconds until a film of oil has killed what stands in it, and its least thickness. */
export const OIL_SECONDS = 75;
export const OILY = 0.1;
/** The same for a pool of blood: it only thins the grass out before it has dried. */
export const BLOOD_SECONDS = 210;
export const BLOODY = 0.4;
/** Seconds until grass that has withered has fallen to dust, and what is left of its strength is gone. */
export const WITHER_SECONDS = 70;
/** Seconds from the fire until nothing reminds of it any more: black, then grey, then the freshest green of all. */
export const ASH_SECONDS = 620;
/** What one press of a track, a wheel or a boot costs, and how much more in soaked earth. A heavy tank kills the grass after some six crossings. */
export const WEAR = 0.062;
export const WEAR_IN_MUD = 1.6;
/** One step of somebody who walks: where some forty men have gone in file a path is left. */
export const STEP_WEAR = 0.07;
/** World units beside a track or a wheel in which the grass is torn as well. */
export const TORN_BESIDE = 7;
/** Share of the earth that a track lays bare as long as the roots hold it. */
export const ROOTED = 0.3;
/** How much firmer living turf is than bare earth when rain has soaked the ground: as `TerrainPage.firmness`. */
export const ROOTS = 0.95;
/** Seconds until the workers around a new building have trodden down the grass at its walls. */
export const YARD_SECONDS = 9;
/**
 * What is seen of a place whose turf stands at a number:
 * above `sprouts` bare earth that dries and closes, below it the first pale shoots, one tuft after the other. At `closed` every tuft
 * is there, but short. What grew late goes on until 0.
 */
export const STAGES = { sprouts: 0.86, closed: 0.14, weeds: [0.7, 0.05] } as const;
/** What is left of the time since a fire: black until the first, grey from the second on, and the green of the shoots is fresher as long as anything is left. */
export const ASHES = { black: 0.94, grey: 0.8 } as const;
/** Seconds until moss has grown over the rubble of a house. */
export const MOSSY_SECONDS = 540;
/**
 * Young trees beside the stumps of fallen ones: seconds without a fight until the first shoot, seconds until it has its final size,
 * and that size as a share of the old tree. A fight closer than `SAPLING_PEACE` world units begins the time anew. They need a
 * place where this share of the turf is alive.
 */
export const SAPLING_REST = 100;
export const SAPLING_SECONDS = 460;
export const SAPLING_GROWN = 0.4;
export const SAPLING_PEACE = 1500;
export const SAPLING_NEEDS = 0.5;
