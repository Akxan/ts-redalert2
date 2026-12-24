export type EventListener<TSource = any, TData = any> = (data: TData, source: TSource) => void;
export interface IEvent<TSource = any, TData = any> {
    subscribe(listener: EventListener<TSource, TData>): void;
    subscribeOnce(listener: EventListener<TSource, TData>): void;
    unsubscribe(listener: EventListener<TSource, TData>): void;
}
export class EventDispatcher<TSource = any, TData = any> implements IEvent<TSource, TData> {
    private listeners: Set<EventListener<TSource, TData>>;
    constructor() {
        this.listeners = new Set<EventListener<TSource, TData>>();
    }
    subscribe(listener: EventListener<TSource, TData>): void {
        this.listeners.add(listener);
    }
    subscribeOnce(listener: EventListener<TSource, TData>): void {
        let onceListener: EventListener<TSource, TData> | undefined = (data: TData, source: TSource) => {
            listener(data, source);
            this.unsubscribe(onceListener!);
            onceListener = undefined;
        };
        this.subscribe(onceListener);
    }
    unsubscribe(listener: EventListener<TSource, TData>): void {
        this.listeners.delete(listener);
    }
    /** A listener that fails neither keeps the news from the others nor breaks off what the sender is doing. */
    dispatch(source: TSource, data?: TData): void {
        this.listeners.forEach((listener) => {
            try {
                listener(data as TData, source);
            }
            catch (error) {
                console.error('An event listener failed', error);
            }
        });
    }
    asEvent(): IEvent<TSource, TData> {
        return this;
    }
}
