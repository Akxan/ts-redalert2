/** Connects effect modules with each other. A listener that throws is dropped, the sender goes on. */
export class Signal<T> {
    private listeners: ((data: T) => void)[] = [];
    on(listener: (data: T) => void): void {
        this.listeners = [...this.listeners, listener];
    }
    emit(data: T): void {
        for (const listener of this.listeners) {
            try {
                listener(data);
            }
            catch (error) {
                console.error("An effect listener was dropped after an error", error);
                this.listeners = this.listeners.filter((other) => other !== listener);
            }
        }
    }
    clear(): void {
        this.listeners = [];
    }
}
