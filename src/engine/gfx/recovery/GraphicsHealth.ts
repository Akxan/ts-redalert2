import { BoxedVar } from '@/util/BoxedVar';
import { askForContext, isBlock, type Answer } from './askForContext';
/** What became of the picture since the page was opened. */
export enum GraphicsState {
    /** Everything is drawn as the player wants it. */
    Fine,
    /** The system has reset the graphics card. The browser usually gives it back after a second. */
    Lost,
    /** The picture is back. Until the page is closed the card gets less to do. */
    Careful,
    /** The browser does not let this page draw any more. */
    Blocked
}
/** What the player wants to know about the match while there is no picture. */
export interface UnseenMatch {
    /** Nobody else takes part, so it stands still until it can be seen again. */
    readonly isHeld: boolean;
    /** Its recording up to now is stored. */
    isSaved: boolean;
}
/** Milliseconds without a picture before the browser is asked whether it would still give one, and between two questions. */
const ASK_AFTER = 3000, ASK_EVERY = 5000;
/** After so many milliseconds the browser does not give back the old picture any more. */
const GIVE_UP_AFTER = 8000;
/**
 * Follows the graphics card from one reset to the next. Whoever draws reports here, whoever wants to know what the
 * player should be told or whether the match may go on looks at the state.
 */
export class GraphicsHealth {
    readonly state = new BoxedVar(GraphicsState.Fine);
    /** The match that is being played. */
    match?: UnseenMatch;
    private count = 0;
    private lostAt = 0;
    private nextQuestion = 0;
    private reason = '';
    /** @param ask Asks the browser whether this page would get another picture */
    constructor(private readonly ask: () => Answer = askForContext) { }
    /** Nothing can be seen at the moment. */
    get isBroken(): boolean {
        const { value } = this.state;
        return value === GraphicsState.Lost || value === GraphicsState.Blocked;
    }
    /** How often the card was reset since the page was opened. */
    get losses(): number {
        return this.count;
    }
    /** True if the browser shuts out only this page. Chrome does so after two resets within two minutes, and until they are over. */
    get passesByItself(): boolean {
        return isBlock(this.reason);
    }
    /** @param now Milliseconds of a clock */
    lose(now: number): void {
        this.count++;
        this.lostAt = now;
        this.nextQuestion = now + ASK_AFTER;
        this.change(GraphicsState.Lost);
    }
    /**
     * Every now and then as long as the card is away.
     * @returns True if it is time to go on with a new canvas: the browser would give one, but keeps the old one
     */
    check(now: number): boolean {
        if (!this.isBroken || now < this.nextQuestion) {
            return false;
        }
        this.nextQuestion = now + ASK_EVERY;
        const { isGranted, reason } = this.ask(), isLate = now - this.lostAt >= GIVE_UP_AFTER;
        // While the browser starts its graphics anew it may refuse for other reasons. Only a block is certain at once.
        if (!isGranted && (isLate || isBlock(reason))) {
            this.refuse(reason);
        }
        return isGranted && isLate;
    }
    /** The browser has said no. */
    refuse(reason: string): void {
        this.reason = reason;
        if (this.state.value !== GraphicsState.Blocked) {
            console.warn(`The browser gives this page no picture any more: ${reason || 'no reason given'}`);
            this.change(GraphicsState.Blocked);
        }
    }
    /** A whole picture is on the screen again. */
    recover(): void {
        if (this.isBroken) {
            this.change(GraphicsState.Careful);
        }
    }
    private change(state: GraphicsState): void {
        try {
            this.state.value = state;
        }
        catch (error) {
            // Somebody who only wanted to know must not keep the picture from coming back.
            console.error('Not everybody has heard of the graphics card', error);
        }
    }
}
let instance: GraphicsHealth | undefined;
export function getGraphicsHealth(): GraphicsHealth {
    return instance ??= new GraphicsHealth();
}
