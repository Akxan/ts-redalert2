import { beforeEach, expect, mock, test } from 'bun:test';

type Fake = { onmessage?(): void; onerror?(event: object): void; terminate(): void };
let load: () => Promise<typeof import('@/platform/moduleWorkers')>;
let count = 0;
beforeEach(() => {
    // The answer is kept, so every test needs a module of its own.
    const query = `?${count++}`;
    load = () => import(`../../platform/moduleWorkers.ts${query}`);
});

test('a worker that answers is a module', async () => {
    const { supportsModuleWorkers } = await load(), terminate = mock();
    const create = () => {
        const worker: Fake = { terminate };
        queueMicrotask(() => worker.onmessage!());
        return worker as unknown as Worker;
    };
    expect(await supportsModuleWorkers(create)).toBe(true);
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(await supportsModuleWorkers(() => { throw new Error('asked twice'); })).toBe(true);
});

test('one that takes the words for a mistake is not', async () => {
    const { supportsModuleWorkers } = await load();
    const create = () => {
        const worker: Fake = { terminate: mock() };
        queueMicrotask(() => worker.onerror!({ preventDefault() { } }));
        return worker as unknown as Worker;
    };
    expect(await supportsModuleWorkers(create)).toBe(false);
});

test('neither is one that does not even start', async () => {
    const { supportsModuleWorkers } = await load();
    expect(await supportsModuleWorkers(() => { throw new DOMException('no', 'SecurityError'); })).toBe(false);
});
