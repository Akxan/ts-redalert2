/** Hands a file to the player. The browser asks where to put it, if it can. */
export async function giveFile(name: string, content: Blob): Promise<void> {
    const { showSaveFilePicker } = window as { showSaveFilePicker?(options: { suggestedName: string }): Promise<FileSystemFileHandle> };
    if (!showSaveFilePicker) {
        return downloadFile(name, content);
    }
    const stream = await (await showSaveFilePicker.call(window, { suggestedName: name })).createWritable();
    await stream.write(content);
    return stream.close();
}
/** Into the folder for downloads. */
export function downloadFile(name: string, content: Blob): void {
    const url = URL.createObjectURL(content), link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    // Some browsers fetch it a moment later.
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}
/** @param accept Endings of file names, with commas between them. @returns Nothing if the player thinks better of it */
export function pickFile(accept: string): Promise<File | undefined> {
    const input = document.createElement('input');
    Object.assign(input, { type: 'file', accept });
    return new Promise((resolve) => {
        input.addEventListener('change', () => resolve(input.files?.[0]));
        input.addEventListener('cancel', () => resolve(undefined));
        input.click();
    });
}
