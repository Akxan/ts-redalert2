export type Tree = { [name: string]: Tree | string };
/** A folder like the browser hands out, kept in a plain object. */
export function openFolder(tree: Tree, name = ''): FileSystemDirectoryHandle {
    const file = (child: string) => ({
        kind: 'file', name: child,
        getFile: async () => new File([tree[child] as string], child, { lastModified: 1000 }),
        createWritable: async () => {
            let text = '';
            return { write: async (part: Blob) => void (text += await part.text()), close: async () => void (tree[child] = text), abort: async () => undefined };
        },
    });
    const get = (child: string): unknown => (typeof tree[child] === 'string' ? file(child) : openFolder(tree[child] as Tree, child));
    const missing = (): never => { throw new DOMException('missing', 'NotFoundError'); };
    return {
        kind: 'directory', name,
        entries: async function* () {
            for (const child of Object.keys(tree)) {
                yield [child, get(child)];
            }
        },
        getFileHandle: async (child: string, options?: { create?: boolean }) => (typeof tree[child] === 'string' ? get(child) : options?.create && !tree[child] ? (tree[child] = '', get(child)) : missing()),
        getDirectoryHandle: async (child: string, options?: { create?: boolean }) => (typeof tree[child] === 'object' ? get(child) : options?.create && tree[child] === undefined ? (tree[child] = {}, get(child)) : missing()),
        removeEntry: async (child: string) => (tree[child] === undefined ? missing() : void delete tree[child]),
    } as unknown as FileSystemDirectoryHandle;
}
