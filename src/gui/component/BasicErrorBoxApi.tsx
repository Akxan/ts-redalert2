import type { Strings } from '../../data/Strings';
import { ReactFormat } from '../ReactFormat';
import { QuestionBox, toParagraphs } from '../shell/parts';
/** Errors from the time before there is a menu. */
export class BasicErrorBoxApi {
    private readonly box = new QuestionBox();
    constructor(private readonly strings: Pick<Strings, 'get'>) { }
    /** @param fatal No button can help any more, so the box stays */
    show(message: string, fatal = false): Promise<void> {
        return new Promise((resolve) => {
            const button = {
                label: this.strings.get('GUI:Ok'),
                onClick: () => {
                    this.destroy();
                    resolve();
                },
            };
            this.box.show({ kind: 'error', title: this.strings.get('TS:DialogError'), children: toParagraphs(message, ReactFormat.formatUrls), buttons: fatal ? [] : [button] });
        });
    }
    destroy(): void {
        this.box.close();
    }
}
