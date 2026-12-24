/** How much every address has open at the moment. */
export class AddressCounts {
    private readonly counts = new Map<string, number>();

    of(address: string): number {
        return this.counts.get(address) ?? 0;
    }

    add(address: string): void {
        this.counts.set(address, this.of(address) + 1);
    }

    remove(address: string): void {
        const count = this.of(address) - 1;
        if (count) {
            this.counts.set(address, count);
        }
        else {
            this.counts.delete(address);
        }
    }
}
