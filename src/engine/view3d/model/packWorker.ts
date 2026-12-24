import type { PackRequest, PackResponse } from './PackReader';
import { getBuffers, readPack } from './readPack';
const scope = self as unknown as {
    onmessage: ((event: MessageEvent<PackRequest>) => void) | null;
    postMessage(message: PackResponse, transfer?: Transferable[]): void;
};
scope.onmessage = async ({ data: { id, order } }) => {
    try {
        const pack = await readPack(order);
        scope.postMessage({ id, pack }, getBuffers(pack));
    }
    catch (error) {
        scope.postMessage({ id, error: String(error) });
    }
};
