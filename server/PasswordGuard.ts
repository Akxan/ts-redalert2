import { createHash, timingSafeEqual } from 'node:crypto';
import { AddressLimits } from './AddressLimits';

/** A password that nobody finds out by trying: each address has a few tries at once, then one every ten seconds. */
export class PasswordGuard {
    private readonly digest: Buffer;
    private readonly tries = new AddressLimits(5, 0.1);

    constructor(private readonly password: string) {
        this.digest = digest(password);
    }

    /** Without a password everybody may come in. */
    get isLocked(): boolean {
        return this.password !== '';
    }

    admits(password: string, address: string): boolean {
        if (!this.isLocked) {
            return true;
        }
        if (!this.tries.take(address, Date.now())) {
            return false;
        }
        const isRight = timingSafeEqual(digest(password), this.digest);
        if (isRight) {
            this.tries.forget(address);
        }
        return isRight;
    }

    forgetOld(now: number): void {
        this.tries.forgetOld(now);
    }
}

function digest(text: string): Buffer {
    return createHash('sha256').update(text).digest();
}
