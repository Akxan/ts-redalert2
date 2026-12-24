/** What can go wrong while computers connect directly; the screen has a text for each. */
export type LanErrorCode =
    | 'unsupported' | 'unreadable' | 'already-in-room' | 'no-invitation' | 'other-invitation' | 'already-here' | 'nobody-there';

export class LanError extends Error {
    constructor(readonly code: LanErrorCode) {
        super(code);
        this.name = 'LanError';
    }
}
