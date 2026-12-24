/** What a computer player can do. None of them gets money, sight or speed that a person would not have. */
export interface Level {
    /** Ticks from one look at the match to the next. */
    readonly think: number;
    /** Refineries it wants in the end, and miners for each of them. */
    readonly refineries: number;
    readonly minersPerRefinery: number;
    /** War factories it wants in the end. */
    readonly factories: number;
    /** Worth in credits of the units that it has at least, more every 900 ticks up to the most, even before its base is ready. */
    readonly guard: { readonly growth: number; readonly most: number };
    /** The same for the time before its war factory stands: whatever goes into soldiers makes the first tank come later. */
    readonly watch: number;
    /** Share of the time in which its barracks and factories work. */
    readonly diligence: number;
    /** Units that fight, at most. */
    readonly mostUnits: number;
    /** It attacks after that many ticks, but not before so many real seconds, whatever the speed of the match is. */
    readonly firstAttack: { readonly ticks: number; readonly seconds: number };
    /** Real seconds from one attack to the next. */
    readonly pause: number;
    /** Worth in credits of the troop of a first attack, what it grows by in 900 ticks, and the most. */
    readonly wave: { readonly first: number; readonly growth: number; readonly most: number };
    /** How much stronger than what it knows of the enemy it wants to be, and below which odds a troop goes back. */
    readonly attackOdds: number;
    readonly retreatOdds: number;
    /** Troops that are on their way at the same time. */
    readonly troops: number;
    /** Towers against the ground beside those that an attack makes it build. */
    readonly towers: number;
    /** Engineers that are on their way to oil derricks at the same time. */
    readonly engineers: number;
    readonly scouts: number;
    /** Highest step of the technology: 1 = war factory, 2 = radar, 3 = laboratory. */
    readonly tech: 1 | 2 | 3;
    /** Aims with many at one and leaves nobody with a poor target. */
    readonly focuses: boolean;
    /** Tanks roll over people. */
    readonly crushes: boolean;
    /** Miners roll over people when nobody else can stop them. */
    readonly drafts: boolean;
    /** Damaged vehicles go to the repair depot. */
    readonly repairs: boolean;
    /** Small fast troops go for miners. */
    readonly raids: boolean;
    readonly superWeapons: boolean;
    /** Builds what is good against what the enemy has. */
    readonly counters: boolean;
}
export const BEGINNER: Level = {
    think: 45, refineries: 1, minersPerRefinery: 2, factories: 1, guard: { growth: 120, most: 1000 }, watch: 600, diligence: 0.5, mostUnits: 14,
    firstAttack: { ticks: 7200, seconds: 330 }, pause: 170, wave: { first: 1500, growth: 220, most: 5000 }, attackOdds: 0.5, retreatOdds: 0.2, troops: 1,
    towers: 1, engineers: 0, scouts: 0, tech: 2, focuses: false, crushes: false, drafts: false, repairs: false, raids: false, superWeapons: false, counters: false,
};
export const MEDIUM: Level = {
    think: 20, refineries: 2, minersPerRefinery: 2, factories: 1, guard: { growth: 350, most: 2500 }, watch: 700, diligence: 0.85, mostUnits: 32,
    firstAttack: { ticks: 5400, seconds: 190 }, pause: 75, wave: { first: 3000, growth: 450, most: 11000 }, attackOdds: 0.9, retreatOdds: 0.4, troops: 1,
    towers: 2, engineers: 2, scouts: 1, tech: 3, focuses: true, crushes: true, drafts: true, repairs: false, raids: false, superWeapons: true, counters: false,
};
export const HARD: Level = {
    think: 10, refineries: 4, minersPerRefinery: 2, factories: 2, guard: { growth: 300, most: 5000 }, watch: 700, diligence: 1, mostUnits: 60,
    firstAttack: { ticks: 4500, seconds: 0 }, pause: 0, wave: { first: 2600, growth: 330, most: 12000 }, attackOdds: 1.15, retreatOdds: 0.62, troops: 3,
    towers: 1, engineers: 4, scouts: 1, tech: 3, focuses: true, crushes: true, drafts: true, repairs: true, raids: true, superWeapons: true, counters: true,
};
