import type { MessageBoxApi } from './gui/component/MessageBoxApi';
import type { QuestionKind } from './gui/shell/parts';
interface StringsApi {
    get(key: string): string;
}
export class ErrorHandler {
    private messageBoxApi: Pick<MessageBoxApi, 'show' | 'current'>;
    private strings: StringsApi;
    /** The box with the last error. It may also go because its page does. */
    private box?: number;
    constructor(messageBoxApi: Pick<MessageBoxApi, 'show' | 'current'>, strings: StringsApi) {
        this.messageBoxApi = messageBoxApi;
        this.strings = strings;
    }
    /** @param way What the button says, and what kind of message it is: not everything that ends a match is a fault */
    handle(error: any, message: string, callback?: () => void, way?: { label: string; kind: QuestionKind }): void {
        // What goes wrong because of an error that the player still reads about is of no interest.
        if (this.box === undefined || this.box !== this.messageBoxApi.current) {
            if (callback) {
                this.messageBoxApi.show(message, way?.label ?? this.strings.get("GUI:Ok"), callback, { kind: way?.kind ?? 'error' });
            }
            else {
                // Nothing goes on here any more. Esc is pressed too easily to begin anew with it.
                this.messageBoxApi.show(message, this.strings.get('TS:ReloadPage'), () => window.location.reload(), { kind: 'error', onClose: () => undefined });
            }
            this.box = this.messageBoxApi.current;
        }
        console.error("Handled error:", error);
    }
}
