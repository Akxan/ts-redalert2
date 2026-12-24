import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { Engine } from "@/engine/Engine";
import { MapList } from "@/engine/MapList";
import { createMapLibrary } from "@/network/online/browserClient";
import { digestMap } from "@/network/online/MapTransfer";

const map = (name: string) => new TextEncoder().encode(`[Basic]\nName=${name}\n[Map]\n[IsoMapPack5]\n`);

/** Folder of maps of the player, in memory. */
function createFolder(files: Map<string, Uint8Array>): FileSystemDirectoryHandle {
    return {
        entries: () => files.entries(),
        removeEntry: async (name: string) => void files.delete(name),
        getFileHandle: async (name: string, { create = false } = {}) => {
            if (!files.has(name) && !create) {
                throw new DOMException("No such file", "NotFoundError");
            }
            return {
                getFile: async () => new File([files.get(name)! as Uint8Array<ArrayBuffer>], name),
                createWritable: async () => ({ write: async (bytes: Uint8Array) => void files.set(name, bytes), close: async () => { } }),
            };
        },
    } as unknown as FileSystemDirectoryHandle;
}

describe("the maps of this computer", () => {
    const original = map("Original");
    const library = createMapLibrary({ load: async (name: string) => VirtualFile.fromBytes(original, name) });
    const files = new Map<string, Uint8Array>();
    const list = new MapList({ getAll: () => [] } as any);
    list.addFromMapFile(VirtualFile.fromBytes(original, "mp03t4.map"));
    const spies = [spyOn(Engine, "getMapDir").mockResolvedValue(createFolder(files)), spyOn(Engine, "getMapList").mockReturnValue(list)];

    afterAll(() => spies.forEach((spy) => spy.mockRestore()));

    test("a map is only found as the same file", async () => {
        expect(await library.find("mp03t4.map", digestMap(original))).toEqual(original);
        expect(await library.find("mp03t4.map", digestMap(map("Changed")))).toBeUndefined();
    });

    test("a map of another player is there the next time, but never in the place of one the game has", async () => {
        await library.keep("own.map", map("Own"));
        await library.keep("OWN.map", map("Own as well"));
        await library.keep("MP03T4.map", map("Changed"));
        expect([...files.keys()]).toEqual(["own.map"]);
        expect(list.getAll().map((entry) => entry.uiName)).toEqual(["NOSTR:Original", "NOSTR:Own"]);
    });

    test("the game lists it after the next start", async () => {
        const { rfs, vfs } = Engine;
        const modes = spyOn(Engine, "getMpModes").mockReturnValue({ getAll: () => [] } as any);
        await Engine.initRfs(createFolder(new Map()));
        Engine.rfs!.addDirectoryHandle(createFolder(files));
        Engine.vfs = new VirtualFileSystem(Engine.rfs, console);
        expect((await Engine.loadMapList()).getAll().map((entry) => entry.uiName)).toEqual(["NOSTR:Own"]);
        Object.assign(Engine, { rfs, vfs });
        modes.mockRestore();
    });
});
