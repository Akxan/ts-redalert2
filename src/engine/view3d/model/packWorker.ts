import type { PackRequest, PackResponse } from './PackReader';
import { getBuffers, readPack } from './readPack';
const scope = self as unknown as {
    onmessage: ((event: MessageEvent<PackRequest>) => void) | null;
    postMessage(message: PackResponse, transfer?: Transferable[]): void;
};
scope.onmessage = async ({ data: { folder, name } }) => {
    try {
        const pack = await readPack(folder, name);
        scope.postMessage({ name, pack }, getBuffers(pack));
    }
    catch (error) {
        scope.postMessage({ name, error: String(error) });
    }
};
