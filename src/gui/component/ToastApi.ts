import { NoticeBox, noticeTime, type NoticeMessage } from '@/gui/shell/parts';
/** More at once would be a wall of words. */
const MOST = 5;
/** Short messages that go by themselves, in the menus and in a match. */
export class ToastApi {
    private readonly box = new NoticeBox();
    private notes: readonly NoticeMessage[] = [];
    private count = 0;
    push(text: string): void {
        const note = { id: this.count++, text };
        this.show([...this.notes, note].slice(-MOST));
        setTimeout(() => this.show(this.notes.filter((other) => other !== note)), noticeTime(text));
    }
    destroy(): void {
        this.show([]);
    }
    private show(notes: readonly NoticeMessage[]): void {
        this.notes = notes;
        this.box.show(notes);
    }
}
