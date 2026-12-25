import { StorageKey, type LocalPrefs } from "@/LocalPrefs";
/** Controls of this game that nobody would guess. The browser keeps the numbers of what a player knows, so they stay as they are. */
export enum Lesson {
    /** The wheel brings the battlefield closer. */
    Zoom = 0,
    /** The mouse walks around it while the right button is held. */
    Turn = 1,
    /** A click with the middle button leads back to the usual view. */
    Reset = 2,
    /** The tiles in the corner select units, one or all of a kind. */
    Roster = 3,
    /** A double click selects all units of a kind on the screen. */
    SameKind = 4,
    /** A key and a click: the units fight whatever they meet. */
    AttackMove = 5,
    /** The view goes along with the pointer on the minimap. */
    Minimap = 6,
    /** The match stands still, but the player can look around and give orders. */
    Pause = 7,
    /** Two keys make a match slower and faster. */
    Speed = 8,
    /** A key leads to the place where something has happened. */
    LastEvent = 9,
    /** A key finds the miners that do nothing. */
    IdleMiner = 10,
    /** With Shift an order waits until the others are done. */
    Queue = 11,
    /** Ctrl and a click fire at rocks and cliffs until they break. */
    Breach = 12,
    /** Whoever only watches sees what one player sees with a number key, and everything again with the same key. */
    PlayerView = 13,
    /** Alt and a click on an icon of the sidebar build a unit again and again. */
    Repeat = 14
}
/** Lessons that belong together. */
export interface LessonPage {
    /** Name of the text. */
    readonly title: string;
    readonly lessons: readonly Lesson[];
}
/** Which special controls the player can use in the match on the screen, and which of them they have tried. */
export class ControlLessons {
    /** Changes with everything that is to be seen. */
    version = 0;
    /** Counts the matches. */
    match = 0;
    isOpen = false;
    /** Opened or closed by the player, who then decides alone. */
    isPinned = false;
    pages: readonly LessonPage[] = [];
    /** Index of the page on the screen. */
    page = 0;
    private readonly learned = new Set<Lesson>();
    private prefs?: Pick<LocalPrefs, "getItem" | "setItem">;
    get lessons(): readonly Lesson[] {
        return this.pages[this.page]?.lessons ?? [];
    }
    /** Whether the player knows all lessons of this page. */
    get isPageFinished(): boolean {
        return this.lessons.every((lesson) => this.learned.has(lesson));
    }
    /** What the player has learned in one match is known in all others. */
    remember(prefs: Pick<LocalPrefs, "getItem" | "setItem">): void {
        this.prefs = prefs;
        prefs.getItem(StorageKey.KnownControls)?.split(",").forEach((lesson) => this.learned.add(Number(lesson)));
    }
    /** A match begins. */
    begin(pages: readonly LessonPage[]): void {
        this.isPinned = false;
        this.match++;
        this.offer(pages);
        this.page = 0;
        this.isOpen = !this.isPageFinished || this.goOn();
    }
    /** @param pages What works from now on */
    offer(pages: readonly LessonPage[]): void {
        this.pages = pages;
        this.page = Math.max(0, Math.min(this.page, pages.length - 1));
        this.version++;
    }
    end(): void {
        this.offer([]);
    }
    learn(lesson: Lesson): void {
        if (!this.learned.has(lesson) && this.pages.some(({ lessons }) => lessons.includes(lesson))) {
            this.learned.add(lesson);
            this.version++;
            this.prefs?.setItem(StorageKey.KnownControls, [...this.learned].join());
        }
    }
    knows(lesson: Lesson): boolean {
        return this.learned.has(lesson);
    }
    toggle(): void {
        this.isPinned = true;
        this.isOpen = !this.isOpen;
        this.version++;
    }
    /** @param step 1 or -1. After the last page comes the first one. */
    turnPage(step: number): void {
        const { length } = this.pages;
        this.isPinned = true;
        this.page = (this.page + step + length) % length;
        this.version++;
    }
    /** Turns to a later page with something new on it, if there is one. */
    goOn(): boolean {
        const next = this.pages.findIndex(({ lessons }, i) => i > this.page && !lessons.every((lesson) => this.learned.has(lesson)));
        if (next < 0) {
            return false;
        }
        this.page = next;
        this.version++;
        return true;
    }
    /** Folds up after a while unless the player has opened it. */
    close(): void {
        if (this.isOpen && !this.isPinned) {
            this.isOpen = false;
            this.version++;
        }
    }
}
export const controlLessons = new ControlLessons();
