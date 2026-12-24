/** A server on which one can have an account. */
export interface AccountRegion {
    id: string;
    label: string;
    /** Its owner has not closed it. */
    available: boolean;
}
export interface AccountWish {
    regionId: string;
    user: string;
    pass: string;
}
export interface AccountQueue {
    position: number;
    /** 0 if nobody knows. */
    avgWaitSeconds: number;
}
/** What the page for accounts asks of the servers. */
export interface AccountService {
    readonly limits: { minName: number; maxName: number; maxPassword: number };
    listRegions(): Promise<AccountRegion[]>;
    /** Whether the server answers at all. */
    isAnswering(region: AccountRegion): Promise<boolean>;
    /** @returns What the server has to say to those who come */
    login(wish: AccountWish, onQueue: (queue: AccountQueue) => void): Promise<unknown[]>;
    create(wish: AccountWish): Promise<void>;
    /** Nobody waits any more: hangs up. */
    cancel(): void;
    /** What everybody should know today. */
    news?(): Promise<string>;
}
/** The server has answered, but does not let the player in. */
export class AccountError extends Error {
    /** @param key Text that says why; without it the server says so itself */
    constructor(message: string, readonly key?: 'TXT_BADPASS' | 'TS:OutdatedClient' | 'TS:ServerFull') {
        super(message);
        this.name = 'AccountError';
    }
}
