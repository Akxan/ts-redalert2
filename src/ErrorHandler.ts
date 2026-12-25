import type { MessageBoxApi } from './gui/component/MessageBoxApi';
interface StringsApi {
    get(key: string): string;
}
export class ErrorHandler {
    private messageBoxApi: Pick<MessageBoxApi, 'show'>;
    private strings: StringsApi;
    private isErrorState: boolean = false;
    constructor(messageBoxApi: Pick<MessageBoxApi, 'show'>, strings: StringsApi) {
        this.messageBoxApi = messageBoxApi;
        this.strings = strings;
    }
    handle(error: any, message: string, callback?: () => void): void {
        if (!this.isErrorState) {
            if (callback) {
                this.messageBoxApi.show(message, this.strings.get("GUI:Ok"), () => {
                    this.isErrorState = false;
                    callback();
                }, { kind: 'error' });
            }
            else {
                // Nothing goes on here any more. Esc is pressed too easily to begin anew with it.
                this.messageBoxApi.show(message, this.strings.get('TS:ReloadPage'), () => window.location.reload(), { kind: 'error', onClose: () => undefined });
            }
        }
        console.error("Handled error:", error);
        this.isErrorState = true;
    }
}
