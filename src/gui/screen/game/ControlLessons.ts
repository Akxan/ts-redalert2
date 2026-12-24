/** Controls of this game that nobody would guess. */
export enum Lesson {
    /** The wheel brings the battlefield closer. */
    Zoom = 0,
    /** The mouse walks around it while the right button is held. */
    Turn = 1,
    /** A click with the middle button leads back to the usual view. */
    Reset = 2,
    /** The tiles in the corner select units, one or all of a kind. */
    Roster = 3
}
/** Which special controls the player can use in the match on the screen, and which of them they have tried. */
class ControlLessons {
    /** Changes with everything that is to be seen. */
    version = 0;
    /** Counts the matches. */
    match = 0;
    isOpen = false;
    /** Opened or closed by the player, who then decides alone. */
    isPinned = false;
    private offered: readonly Lesson[] = [];
    private readonly learned = new Set<Lesson>();
    get lessons(): readonly Lesson[] {
        return this.offered;
    }
    get isFinished(): boolean {
        return this.offered.every((lesson) => this.learned.has(lesson));
    }
    /** A match begins. */
    begin(lessons: readonly Lesson[]): void {
        this.learned.clear();
        this.isPinned = false;
        this.isOpen = true;
        this.match++;
        this.offer(lessons);
    }
    /** @param lessons What works from now on, from the first to the last */
    offer(lessons: readonly Lesson[]): void {
        this.offered = lessons;
        this.version++;
    }
    end(): void {
        this.offer([]);
    }
    learn(lesson: Lesson): void {
        if (!this.learned.has(lesson) && this.offered.includes(lesson)) {
            this.learned.add(lesson);
            this.version++;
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
    /** Folds up after a while unless the player has opened it. */
    close(): void {
        if (this.isOpen && !this.isPinned) {
            this.isOpen = false;
            this.version++;
        }
    }
}
export const controlLessons = new ControlLessons();
