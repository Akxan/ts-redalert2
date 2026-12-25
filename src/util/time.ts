export async function sleep(milliseconds: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(() => resolve(), milliseconds);
    });
}
/** During long work. A hidden page draws nothing, and may have to wait a whole minute for each of its timers. */
export async function letPageDraw(): Promise<void> {
    if (!document.hidden) {
        await sleep(1);
    }
}
