import type { ChatHistory } from '@/gui/chat/ChatHistory';
import type { ChatMessageFormat } from '@/gui/chat/ChatMessageFormat';
import type { MessageList } from '@/gui/screen/game/component/hud/viewmodel/MessageList';
import { ChatRecipientType } from '@/network/chat/ChatMessage';
import { RECIPIENT_ALL, RECIPIENT_TEAM } from '@/network/gservConfig';
import type { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { ChatScope, MAX_CHAT_BYTES } from '@/network/online/matchMessages';
import type { MatchChat, MatchSession } from '@/network/online/MatchSession';
import { cleanChat } from '@/network/online/protocol';

interface Recipient {
    type: ChatRecipientType;
    name: string;
}

/** Chat during a network match. Own lines come back from the authority like those of the others. */
export class MatchChatHandler {
    constructor(
        private readonly session: MatchSession, private readonly messageList: MessageList, private readonly chatHistory: ChatHistory,
        private readonly format: ChatMessageFormat, private readonly localPlayer: any, private readonly game: any,
        private readonly replayRecorder: ReplayRecorder, private readonly mutedPlayers: ReadonlySet<string>,
    ) { }

    init(): void {
        this.session.onChat.subscribe(this.handleChat);
    }

    dispose(): void {
        this.session.onChat.unsubscribe(this.handleChat);
    }

    submitMessage(text: string, recipient: Recipient): void {
        const { humanPlayers } = this.session.descriptor.gameOpts;
        const cleaned = cleanChat(text.slice(0, MAX_CHAT_BYTES / 4));
        if (!cleaned) {
            return;
        }
        if (recipient.type === ChatRecipientType.Whisper) {
            const slot = humanPlayers.findIndex((player) => player.name === recipient.name);
            if (slot >= 0) {
                this.chatHistory.lastWhisperTo.value = recipient.name;
                this.session.sendChat(ChatScope.Private, [slot], cleaned);
            }
        }
        else if (recipient.name === RECIPIENT_TEAM) {
            const allies = this.game.alliances.getAllies(this.localPlayer).map((player: any) => player.name);
            const slots = humanPlayers.flatMap((player, slot) => allies.includes(player.name) ? slot : []);
            this.session.sendChat(ChatScope.Allies, slots, cleaned);
        }
        else {
            this.session.sendChat(ChatScope.All, [], cleaned);
        }
    }

    private readonly handleChat = ({ from, scope, text }: MatchChat): void => {
        const name = this.session.descriptor.gameOpts.humanPlayers[from]?.name;
        if (name === undefined || this.mutedPlayers.has(name)) {
            return;
        }
        const isOwn = from === this.session.localSlot;
        const message = {
            from: name,
            to: scope === ChatScope.Private
                ? { type: ChatRecipientType.Whisper, name: isOwn ? this.chatHistory.lastWhisperTo.value ?? name : this.localPlayer.name }
                : { type: ChatRecipientType.Channel, name: scope === ChatScope.Allies ? RECIPIENT_TEAM : RECIPIENT_ALL },
            text: cleanChat(text),
            time: new Date(),
        };
        if (scope === ChatScope.All) {
            this.replayRecorder.recordChatMessage(this.game.currentTick, name, message.text);
        }
        const color = scope === ChatScope.Private ? 'mediumpurple' : this.game.getPlayerByName(name).color.asHexString();
        this.messageList.addChatMessage(`${this.format.formatPrefixPlain(message)} ${message.text}`, color);
        this.chatHistory.addChatMessage(message);
        if (scope === ChatScope.Private && !isOwn) {
            this.chatHistory.lastWhisperFrom.value = name;
        }
    };
}
