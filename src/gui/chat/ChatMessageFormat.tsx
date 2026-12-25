import { ChatRecipientType } from '@/network/chat/ChatMessage';
import { RECIPIENT_TEAM } from '@/network/gservConfig';
interface ChatMessageFormatProps {
    strings: {
        get: (key: string, ...args: any[]) => string;
    };
    localUsername: string;
}
export class ChatMessageFormat {
    private strings: ChatMessageFormatProps['strings'];
    private localUsername: string;
    constructor(strings: ChatMessageFormatProps['strings'], localUsername: string) {
        this.strings = strings;
        this.localUsername = localUsername;
    }
    formatPrefixPlain(message: {
        to: {
            type: ChatRecipientType;
            name: string;
        };
        from: string;
    }) {
        let prefix: string;
        if (message.to.type === ChatRecipientType.Channel) {
            prefix = message.to.name === RECIPIENT_TEAM
                ? this.strings.get("TS:ChatFromAllies", message.from)
                : this.strings.get("TS:ChatFrom", message.from);
        }
        else if (message.to.type === ChatRecipientType.Page) {
            prefix = this.strings.get("TS:PageFrom", message.from);
        }
        else {
            if (message.to.type !== ChatRecipientType.Whisper) {
                throw new Error("Unknown message type " + message.to.type);
            }
            prefix = message.from === this.localUsername
                ? this.strings.get("TS:To", message.to.name)
                : this.strings.get("TXT_FROM", message.from);
        }
        return prefix;
    }
}
