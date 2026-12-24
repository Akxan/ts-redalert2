import type { Strings } from '../../data/Strings';
import { ReactFormat } from '../ReactFormat';
import { QuestionBox, toParagraphs } from '../shell/parts';
/** Errors from the time before there is a menu, after which the start goes on. The others have a page of their own, StopPage.tsx. */
export class BasicErrorBoxApi {
    private readonly box = new QuestionBox();
    constructor(private readonly strings: Pick<Strings, 'get'>) { }
    /** @param way What the button does, if there is more to it than having read this */
    show(message: string, way = this.strings.get('GUI:Ok')): Promise<void> {
        return new Promise((resolve) => {
            const button = {
                label: way,
                onClick: () => {
                    this.destroy();
                    resolve();
                },
            };
            this.box.show({ kind: 'error', title: this.strings.get('TS:DialogError'), children: toParagraphs(message, ReactFormat.formatUrls), buttons: [button] });
        });
    }
    destroy(): void {
        this.box.close();
    }
}
