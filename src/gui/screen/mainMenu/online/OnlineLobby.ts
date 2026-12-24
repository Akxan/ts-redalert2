import { ChatRecipientType } from '@/network/chat/ChatMessage';
import { RECIPIENT_ALL } from '@/network/gservConfig';
import { cleanPlayerName, type RoomOptions } from '@/network/online/gameOptions';
import type { OnlineClient, RoomChat } from '@/network/online/OnlineClient';
import type { ClientMessage, Fingerprint, OnlineErrorCode, RoomLeftReason, RoomState } from '@/network/online/protocol';
import { isServerReachable } from '@/network/online/serverAddress';
import { StorageKey, type LocalPrefs } from '@/LocalPrefs';
import { EventDispatcher } from '@/util/event';
import { findRoomChanges } from './roomChanges';
import { createRoomLink, getLinkedRoom, removeRoomFromLink } from './roomLink';
import { getMapTitle } from '@/gui/mapTitle';

const IN_ROOM_KEY = '_r_onlineInRoom';
const PASSWORD_KEY = '_r_onlinePassword';
const MAX_MESSAGES = 200;

export interface RoomMessage {
    /** A note of the game itself has no sender. */
    from?: string;
    to?: { type: ChatRecipientType; name: string };
    text: string;
    time: Date;
}

/** Why this player is not in his room any more; "gone" is a room the server has forgotten. */
export type RoomLoss = Exclude<RoomLeftReason, 'left'> | 'gone';

export interface JoinAttempt {
    roomId: string;
    password?: string;
}

interface Strings {
    get(key: string, ...args: any[]): string;
}

/**
 * Online play of this page: who the player is, which room he was invited to and what was said there. The
 * menu is built anew after every match; this lives as long as the page.
 */
export class OnlineLobby {
    /** Anything a screen shows is different. */
    readonly onChange = new EventDispatcher<this, void>();
    private _name: string;
    private _isNameMadeUp: boolean;
    private _isReachable = false;
    private _refusal?: OnlineErrorCode;
    private _messages: RoomMessage[] = [];
    private _attempt?: JoinAttempt;
    private isEntering = false;
    private loss?: RoomLoss;
    /** The room of the link this page was opened with. */
    private invitation?: string;
    private password?: string;
    private room?: RoomState;

    constructor(
        readonly client: OnlineClient, private readonly serverUrl: string, private readonly computeFingerprint: () => Fingerprint,
        private readonly strings: Strings, private readonly prefs: Pick<LocalPrefs, 'getItem' | 'setItem'>,
        private readonly page: Pick<Window, 'location' | 'history' | 'sessionStorage'> = window,
    ) {
        const savedName = cleanPlayerName(prefs.getItem(StorageKey.LanPlayerName));
        this._name = savedName || strings.get('TS:PlayerNameOf', Math.floor(1000 + Math.random() * 9000));
        this._isNameMadeUp = !savedName;
        this.password = page.sessionStorage.getItem(PASSWORD_KEY) ?? undefined;
        this.invitation = getLinkedRoom(page.location.href);
        client.onStatusChange.subscribe(this.handleStatus);
        client.onDelayChange.subscribe(this.changed);
        client.map.onChange.subscribe(this.changed);
        client.onRoomsChange.subscribe(this.handleRooms);
        client.onRoomChange.subscribe(this.handleRoom);
        client.onRoomLeft.subscribe(this.handleRoomLeft);
        client.onChat.subscribe(this.handleChat);
        client.onError.subscribe(this.handleError);
    }

    get name(): string {
        return this._name;
    }

    /** The game has given this player a name, and he has not said yet whether he keeps it. */
    get isNameMadeUp(): boolean {
        return this._isNameMadeUp;
    }

    get isReachable(): boolean {
        return this._isReachable;
    }

    /** The server did not let this computer in; nothing happens until the player tries again. */
    get refusal(): OnlineErrorCode | undefined {
        return this._refusal;
    }

    /** False as long as nobody was asked for the password of the server. */
    get hasPassword(): boolean {
        return this.password !== undefined;
    }

    get messages(): readonly RoomMessage[] {
        return this._messages;
    }

    /** The room the player has tried last to get into. */
    get attempt(): JoinAttempt | undefined {
        return this._attempt;
    }

    /** The page was opened with a link to a room, or loaded again by somebody who was in one. */
    get isExpected(): boolean {
        return this.invitation !== undefined || this.page.sessionStorage.getItem(IN_ROOM_KEY) !== null;
    }

    async checkServer(): Promise<void> {
        if (!this._isReachable) {
            this._isReachable = await isServerReachable(this.serverUrl);
            this.changed();
        }
    }

    connect(password = this.password): void {
        this._refusal = undefined;
        this.password = password;
        if (password !== undefined) {
            this.page.sessionStorage.setItem(PASSWORD_KEY, password);
        }
        this.prefs.setItem(StorageKey.LanPlayerName, this._name);
        this.client.connect({ name: this._name, fingerprint: this.computeFingerprint(), password });
    }

    disconnect(): void {
        this.page.sessionStorage.removeItem(IN_ROOM_KEY);
        this._refusal = undefined;
        this.client.disconnect();
    }

    /** Returns the name that holds: of an unfit one nothing may be left. */
    rename(name: string): string {
        this._isNameMadeUp = false;
        const cleaned = cleanPlayerName(name);
        if (cleaned && cleaned !== this._name) {
            this._name = cleaned;
            this.prefs.setItem(StorageKey.LanPlayerName, cleaned);
            this.client.rename(cleaned);
            this.changed();
        }
        return this._name;
    }

    createRoom(title: string, password: string | undefined, options: RoomOptions): void {
        this.enter({ type: 'create-room', title, password, options });
    }

    joinRoom(roomId: string, password?: string): void {
        this._attempt = { roomId, password };
        this.enter({ type: 'join-room', roomId, password });
    }

    /** The second click of a double click would come from somebody who is in a room already. */
    private enter(wish: ClientMessage): void {
        if (!this.isEntering) {
            this.isEntering = true;
            this.client.send(wish);
        }
    }

    /** A link that opens the game and leads into the room. */
    createLink(roomId: string): string {
        return createRoomLink(this.page.location.href, roomId);
    }

    /** Tells once why the player is out of his room. */
    takeLoss(): RoomLoss | undefined {
        const { loss } = this;
        this.loss = undefined;
        return loss;
    }

    addNote(text: string): void {
        this.addMessage({ text, time: new Date() });
    }

    private readonly changed = (): void => {
        this.onChange.dispatch(this);
    };

    private readonly handleStatus = (): void => {
        this.isEntering = false;
        this.changed();
    };

    /** The list only comes to somebody without a room. */
    private readonly handleRooms = (): void => {
        if (this.page.sessionStorage.getItem(IN_ROOM_KEY) !== null) {
            this.page.sessionStorage.removeItem(IN_ROOM_KEY);
            this.loss = 'gone';
        }
        const { invitation } = this;
        if (invitation !== undefined) {
            this.forgetInvitation();
            this.joinRoom(invitation);
        }
        this.changed();
    };

    /** It counts once: later the player may be elsewhere, and loads this page again. */
    private forgetInvitation(): void {
        this.invitation = undefined;
        this.page.history.replaceState(this.page.history.state, '', removeRoomFromLink(this.page.location.href));
    }

    private readonly handleRoom = (room: RoomState | undefined): void => {
        const before = this.room;
        this.room = room;
        this.isEntering = false;
        if (room) {
            this.page.sessionStorage.setItem(IN_ROOM_KEY, room.id);
            this.followInvitation(room);
        }
        if (room?.id !== before?.id) {
            this._messages = [];
        }
        else if (room && before) {
            findRoomChanges(before, room).forEach(({ kind, name }) =>
                this.addNote(this.strings.get(`TS:OnlineChange:${kind}`, ...(name === undefined ? [] : [kind === 'map' ? getMapTitle(room.options, this.strings) : name]))));
        }
        this.changed();
    };

    /** Opened in a tab that still has a seat elsewhere, a link leads out of there, but not out of a match. */
    private followInvitation(room: RoomState): void {
        const { invitation } = this;
        if (invitation === undefined) {
            return;
        }
        this.forgetInvitation();
        if (invitation !== room.id && !this.client.member?.playing) {
            this.client.send({ type: 'leave-room' });
            this.joinRoom(invitation);
        }
    }

    private readonly handleRoomLeft = (reason: RoomLeftReason): void => {
        this.page.sessionStorage.removeItem(IN_ROOM_KEY);
        this.loss = reason === 'left' ? undefined : reason;
        this.changed();
    };

    private readonly handleChat = ({ name, text }: RoomChat): void => {
        this.addMessage({ from: name, to: { type: ChatRecipientType.Channel, name: RECIPIENT_ALL }, text, time: new Date() });
    };

    private readonly handleError = (code: OnlineErrorCode): void => {
        this.isEntering = false;
        if (this.client.status === 'offline') {
            this._refusal = code;
        }
        else if (this.room) {
            this.addNote(this.strings.get(`TS:NetError:${code}`));
        }
        this.changed();
    };

    private addMessage(message: RoomMessage): void {
        this._messages = [...this._messages.slice(1 - MAX_MESSAGES), message];
        this.changed();
    }
}
