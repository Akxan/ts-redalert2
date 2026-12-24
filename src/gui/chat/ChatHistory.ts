import { ChatRecipientType } from '@/network/chat/ChatMessage';
import { RECIPIENT_ALL } from '@/network/gservConfig';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
export class ChatHistory {
    readonly lastWhisperFrom = new BoxedVar<string | undefined>(undefined);
    readonly lastWhisperTo = new BoxedVar<string | undefined>(undefined);
    readonly lastComposeTarget = new BoxedVar<{
        type: ChatRecipientType;
        name: string;
    }>({
        type: ChatRecipientType.Channel,
        name: RECIPIENT_ALL,
    });
    private messages: any[] = [];
    private _onNewMessage = new EventDispatcher();
    get onNewMessage() {
        return this._onNewMessage.asEvent();
    }
    addChatMessage(message: any) {
        this.messages.push(message);
        this._onNewMessage.dispatch(this, message);
    }
    reset() {
        this.messages = [];
    }
    getAll() {
        return this.messages;
    }
}
