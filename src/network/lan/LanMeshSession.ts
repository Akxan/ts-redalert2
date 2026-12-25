import { asRecord, cleanPlayerName } from '@/network/online/gameOptions';
import { cleanChat } from '@/network/online/protocol';
import { EventDispatcher } from '@/util/event';
import { createUuid } from '@/util/uuid';
import { LanError } from './LanError';
import {
    cleanDescription, cleanPeer, decodeLanPacket, encodeLanPacket, type LanInvitePacket, type LanJoinResponsePacket,
    type LanPeerIdentity,
} from './lanPackets';
import { createRoomCode } from './roomCode';
import { findAddressProblem, nameAddress, type AddressProblem } from './SdpCandidateDiagnostics';

type Envelope =
    /** The first message on a new line, and again when the name changes. */
    | { type: 'hello'; self: LanPeerIdentity }
    | { type: 'leave' }
    /** Asks the receiver to connect to the target as well. */
    | { type: 'connect'; target: LanPeerIdentity }
    /** Offer or answer of a connection, passed on by somebody both are connected to. */
    | { type: 'signal'; source: LanPeerIdentity; targetPeerId: string; description: RTCSessionDescriptionInit }
    | { type: 'chat'; text: string }
    | { type: 'app'; payload: unknown };

interface Link {
    readonly role: 'inviter' | 'joiner' | 'offerer' | 'answerer';
    readonly pc: RTCPeerConnection;
    peer?: LanPeerIdentity;
    channel?: RTCDataChannel;
    isOpen: boolean;
    /** Runs while it is open whether the line comes about or comes back. */
    timer?: ReturnType<typeof setTimeout>;
}

interface PendingInvite {
    inviteId: string;
    link: Link;
}

export interface LanMemberSnapshot extends LanPeerIdentity {
    isSelf: boolean;
    isConnected: boolean;
}

export interface LanMeshSnapshot {
    self: LanPeerIdentity;
    roomId?: string;
    isInRoom: boolean;
    directPeerCount: number;
    members: LanMemberSnapshot[];
    activeCodeText: string;
    activeCodeKind?: 'invite' | 'join-response';
}

export type LanMeshNotice =
    | { kind: 'joined' | 'left' | 'lost'; name: string }
    | { kind: AddressProblem | 'no-answer' };

export interface LanMeshChatEntry {
    from: LanPeerIdentity;
    text: string;
    timestamp: number;
}

export interface LanMeshAppMessage {
    from: LanPeerIdentity;
    payload: unknown;
}

const GATHER_MILLIS = 10000;
const CONNECT_MILLIS = 30000;
/** Browsers report a line as disconnected after a few lost packets; mostly it comes back. */
const DISCONNECT_GRACE_MILLIS = 10000;
/** Lets the last messages out before the connection goes. */
const CLOSE_MILLIS = 500;
const MAX_MESSAGE_LENGTH = 256 * 1024;

/**
 * Direct connections between all computers of a room, without any server. The first one is made by hand with
 * two codes, the others by themselves: whoever is connected to both passes their descriptions on. Members
 * are those with a line to this computer. A message counts as coming from the other end of its line,
 * whatever it says about its sender.
 */
export class LanMeshSession {
    readonly onSnapshotChange = new EventDispatcher<this, LanMeshSnapshot>();
    readonly onNotice = new EventDispatcher<this, LanMeshNotice>();
    readonly onChat = new EventDispatcher<this, LanMeshChatEntry>();
    readonly onAppMessage = new EventDispatcher<this, LanMeshAppMessage>();

    private self: LanPeerIdentity;
    private roomId?: string;
    private readonly links = new Set<Link>();
    private readonly peers = new Map<string, Link>();
    private pendingInvite?: PendingInvite;
    private activeCode?: { kind: 'invite' | 'join-response'; text: string };

    constructor() {
        const id = createUuid();
        this.self = { id, name: `Commander ${id.slice(0, 4).toUpperCase()}` };
        globalThis.addEventListener?.('pagehide', () => this.leaveRoom());
    }

    getSnapshot(): LanMeshSnapshot {
        const others = [...this.peers.values()].map((link): LanMemberSnapshot => ({ ...link.peer!, isSelf: false, isConnected: link.isOpen }));
        return {
            self: this.getSelf(),
            roomId: this.roomId,
            isInRoom: this.roomId !== undefined,
            directPeerCount: others.filter((member) => member.isConnected).length,
            members: [{ ...this.self, isSelf: true, isConnected: true }, ...others],
            activeCodeText: this.activeCode?.text ?? '',
            activeCodeKind: this.activeCode?.kind,
        };
    }

    getSelf(): LanPeerIdentity {
        return { ...this.self };
    }

    ensureLocalRoom(): LanMeshSnapshot {
        this.roomId ??= createRoomCode();
        this.dispatchSnapshot();
        return this.getSnapshot();
    }

    updateSelfName(name: string): void {
        const cleaned = cleanPlayerName(name);
        if (!cleaned || cleaned === this.self.name) {
            return;
        }
        this.self = { ...this.self, name: cleaned };
        this.broadcast({ type: 'hello', self: this.self });
        this.dispatchSnapshot();
    }

    isConnected(peerId: string): boolean {
        return this.peers.get(peerId)?.isOpen ?? false;
    }

    /** What is still waiting on the line to this peer. */
    getBufferedBytes(peerId: string): number {
        return this.peers.get(peerId)?.channel?.bufferedAmount ?? 0;
    }

    async createRoomInvite(): Promise<void> {
        this.ensureLocalRoom();
        this.dropPendingInvite();
        const link = this.createLink('inviter');
        const inviteId = createUuid();
        this.pendingInvite = { inviteId, link };
        try {
            await this.describe(link, 'offer');
        }
        catch (error) {
            console.error('[LanMeshSession] No invitation', error);
            this.close(link);
            throw new LanError('unsupported');
        }
        if (this.pendingInvite?.link === link) {
            this.showCode({
                version: 1, kind: 'invite', roomId: this.roomId!, inviteId, inviter: this.self, description: plain(link.pc.localDescription),
            });
        }
    }

    /** @param address Of the other computer, if somebody knows it: browsers do not write it into their description */
    async importPayload(text: string, address?: string): Promise<void> {
        const packet = decodeLanPacket(text);
        packet.description.sdp = nameAddress(packet.description.sdp ?? '', address);
        if (packet.kind === 'invite') {
            await this.acceptInvite(packet);
        }
        else {
            await this.acceptJoinResponse(packet);
        }
    }

    sendChat(text: string): void {
        const cleaned = cleanChat(text);
        if (!cleaned) {
            return;
        }
        if (![...this.peers.values()].some((link) => link.isOpen)) {
            throw new LanError('nobody-there');
        }
        this.broadcast({ type: 'chat', text: cleaned });
        this.onChat.dispatch(this, { from: this.getSelf(), text: cleaned, timestamp: Date.now() });
    }

    broadcastAppMessage(payload: unknown): void {
        this.broadcast({ type: 'app', payload });
    }

    sendAppMessage(peerId: string, payload: unknown): void {
        this.send(this.peers.get(peerId), { type: 'app', payload });
    }

    /** Asks one of two members who have no line to each other to connect to the other one. */
    requestConnection(peerId: string, targetPeerId: string): void {
        const target = this.peers.get(targetPeerId)?.peer;
        if (target) {
            this.send(this.peers.get(peerId), { type: 'connect', target });
        }
    }

    leaveRoom(): void {
        this.broadcast({ type: 'leave' });
        this.reset();
    }

    reset(): void {
        this.pendingInvite = undefined;
        [...this.links].forEach((link) => this.close(link));
        this.roomId = undefined;
        this.activeCode = undefined;
        this.dispatchSnapshot();
    }

    private async acceptInvite(packet: LanInvitePacket): Promise<void> {
        if (this.peers.size) {
            throw new LanError('already-in-room');
        }
        this.reset();
        this.roomId = packet.roomId;
        const link = this.createLink('joiner', packet.inviter);
        try {
            await link.pc.setRemoteDescription(packet.description);
            await this.describe(link, 'answer');
        }
        catch (error) {
            console.error('[LanMeshSession] Invitation not accepted', error);
            this.reset();
            throw new LanError('unreadable');
        }
        if (this.links.has(link)) {
            this.showCode({
                version: 1, kind: 'join-response', roomId: packet.roomId, inviteId: packet.inviteId, inviterPeerId: packet.inviter.id,
                joiner: this.self, description: plain(link.pc.localDescription),
            });
        }
    }

    private async acceptJoinResponse(packet: LanJoinResponsePacket): Promise<void> {
        const invite = this.pendingInvite;
        if (!invite) {
            throw new LanError('no-invitation');
        }
        if (packet.inviterPeerId !== this.self.id || packet.inviteId !== invite.inviteId) {
            throw new LanError('other-invitation');
        }
        if (packet.joiner.id === this.self.id || this.peers.has(packet.joiner.id)) {
            throw new LanError('already-here');
        }
        const { link } = invite;
        this.pendingInvite = undefined;
        this.activeCode = undefined;
        this.assign(link, packet.joiner);
        try {
            await link.pc.setRemoteDescription(packet.description);
        }
        catch (error) {
            console.error('[LanMeshSession] Reply not accepted', error);
            this.close(link);
            throw new LanError('unreadable');
        }
        this.dispatchSnapshot();
    }

    private createLink(role: Link['role'], peer?: LanPeerIdentity): Link {
        if (typeof RTCPeerConnection === 'undefined') {
            throw new LanError('unsupported');
        }
        const link: Link = { role, pc: new RTCPeerConnection({ iceServers: [] }), isOpen: false };
        this.links.add(link);
        link.pc.addEventListener('connectionstatechange', () => this.watch(link));
        if (role === 'inviter' || role === 'offerer') {
            this.attach(link, link.pc.createDataChannel('ra2-lan-room', { ordered: true }));
        }
        else {
            link.pc.addEventListener('datachannel', (event) => this.attach(link, event.channel));
        }
        if (peer) {
            this.assign(link, peer);
        }
        this.dispatchSnapshot();
        return link;
    }

    /** From now on the line belongs to this peer. Only a joiner waits for as long as his host needs to read the code. */
    private assign(link: Link, peer: LanPeerIdentity): void {
        link.peer = peer;
        this.peers.set(peer.id, link);
        if (link.role !== 'joiner') {
            link.timer = setTimeout(() => this.lose(link), CONNECT_MILLIS);
        }
    }

    private attach(link: Link, channel: RTCDataChannel): void {
        link.channel = channel;
        channel.addEventListener('open', () => this.handleOpen(link));
        channel.addEventListener('close', () => this.lose(link));
        channel.addEventListener('message', (event) => this.receive(link, event.data));
    }

    private async describe(link: Link, type: 'offer' | 'answer'): Promise<void> {
        await link.pc.setLocalDescription(type === 'offer' ? await link.pc.createOffer() : await link.pc.createAnswer());
        await gatherAddresses(link.pc);
    }

    private showCode(packet: LanInvitePacket | LanJoinResponsePacket): void {
        const problem = findAddressProblem(packet.description);
        if (problem) {
            this.onNotice.dispatch(this, { kind: problem });
        }
        this.activeCode = { kind: packet.kind, text: encodeLanPacket(packet) };
        this.dispatchSnapshot();
    }

    private watch(link: Link): void {
        const state = link.pc.connectionState;
        if (!this.links.has(link)) {
            return;
        }
        if (state === 'failed' || state === 'closed') {
            this.lose(link);
        }
        else if (link.isOpen) {
            clearTimeout(link.timer);
            if (state === 'disconnected') {
                this.waitForReturn(link);
            }
        }
    }

    private waitForReturn(link: Link): void {
        const since = performance.now();
        link.timer = setTimeout(() => {
            // After a standstill of this page the news that the line is back may lie behind this timer.
            if (performance.now() - since > DISCONNECT_GRACE_MILLIS * 1.5) {
                this.waitForReturn(link);
            }
            else {
                this.lose(link);
            }
        }, DISCONNECT_GRACE_MILLIS);
    }

    private handleOpen(link: Link): void {
        if (!this.links.has(link) || !link.peer) {
            return;
        }
        clearTimeout(link.timer);
        link.isOpen = true;
        this.send(link, { type: 'hello', self: this.self });
        if (link.role === 'inviter') {
            this.peers.forEach((other) => other !== link && this.send(other, { type: 'connect', target: link.peer! }));
        }
        if (link.role === 'joiner') {
            this.activeCode = undefined;
        }
        this.onNotice.dispatch(this, { kind: 'joined', name: link.peer.name });
        this.dispatchSnapshot();
    }

    /** The line broke without a farewell, or never came about. */
    private lose(link: Link): void {
        if (!this.links.has(link)) {
            return;
        }
        this.close(link);
        if (link.isOpen) {
            this.onNotice.dispatch(this, { kind: 'lost', name: link.peer!.name });
        }
        else if (link.role === 'inviter' || link.role === 'joiner') {
            this.onNotice.dispatch(this, { kind: 'no-answer' });
        }
        if (link.role === 'joiner' && !link.isOpen) {
            this.reset();
        }
        else {
            this.dispatchSnapshot();
        }
    }

    private close(link: Link): void {
        clearTimeout(link.timer);
        this.links.delete(link);
        if (link.peer && this.peers.get(link.peer.id) === link) {
            this.peers.delete(link.peer.id);
        }
        link.channel?.close();
        setTimeout(() => link.pc.close(), CLOSE_MILLIS);
    }

    private dropPendingInvite(): void {
        const link = this.pendingInvite?.link;
        this.pendingInvite = undefined;
        this.activeCode = undefined;
        if (link) {
            this.close(link);
        }
    }

    private receive(link: Link, data: unknown): void {
        if (!this.links.has(link) || !link.peer) {
            return;
        }
        try {
            if (typeof data !== 'string' || data.length > MAX_MESSAGE_LENGTH) {
                throw new Error('Not a text of a sensible length');
            }
            this.handle(link, link.peer, asRecord(JSON.parse(data)));
        }
        catch (error) {
            console.error(`[LanMeshSession] Message of ${link.peer.name} ignored`, error);
        }
    }

    private handle(link: Link, peer: LanPeerIdentity, message: Record<string, unknown>): void {
        switch (message.type) {
            case 'hello':
                link.peer = { id: peer.id, name: cleanPeer(message.self).name };
                this.dispatchSnapshot();
                break;
            case 'leave':
                this.close(link);
                this.onNotice.dispatch(this, { kind: 'left', name: peer.name });
                this.dispatchSnapshot();
                break;
            case 'connect':
                void this.offer(cleanPeer(message.target), link);
                break;
            case 'signal':
                this.handleSignal(link, peer, message);
                break;
            case 'chat':
                this.onChat.dispatch(this, { from: { ...peer }, text: cleanChat(message.text), timestamp: Date.now() });
                break;
            case 'app':
                this.onAppMessage.dispatch(this, { from: { ...peer }, payload: message.payload });
                break;
        }
    }

    private handleSignal(link: Link, peer: LanPeerIdentity, message: Record<string, unknown>): void {
        const source = cleanPeer(message.source);
        const { targetPeerId } = message;
        if (targetPeerId !== this.self.id) {
            if (source.id === peer.id && typeof targetPeerId === 'string') {
                this.send(this.peers.get(targetPeerId), message as Envelope);
            }
            return;
        }
        const existing = this.peers.get(source.id);
        if (asRecord(message.description).type === 'answer') {
            if (existing?.role === 'offerer' && existing.pc.signalingState === 'have-local-offer') {
                existing.pc.setRemoteDescription(cleanDescription(message.description, 'answer')).catch((error) => this.giveUp(existing, error));
            }
            return;
        }
        // Both may have been asked to connect at the same time; then the offer of the smaller id counts.
        if (source.id === this.self.id || existing?.isOpen || (existing?.role === 'offerer' && this.self.id < source.id)) {
            return;
        }
        if (existing) {
            this.close(existing);
        }
        void this.answer(source, cleanDescription(message.description, 'offer'), link);
    }

    private async offer(target: LanPeerIdentity, relay: Link): Promise<void> {
        if (target.id === this.self.id || this.peers.has(target.id)) {
            return;
        }
        const link = this.createLink('offerer', target);
        try {
            await this.describe(link, 'offer');
            this.signal(link, relay);
        }
        catch (error) {
            this.giveUp(link, error);
        }
    }

    private async answer(source: LanPeerIdentity, description: RTCSessionDescriptionInit, relay: Link): Promise<void> {
        const link = this.createLink('answerer', source);
        try {
            await link.pc.setRemoteDescription(description);
            await this.describe(link, 'answer');
            this.signal(link, relay);
        }
        catch (error) {
            this.giveUp(link, error);
        }
    }

    private signal(link: Link, relay: Link): void {
        if (this.links.has(link)) {
            this.send(relay, { type: 'signal', source: this.self, targetPeerId: link.peer!.id, description: plain(link.pc.localDescription) });
        }
    }

    private giveUp(link: Link, error: unknown): void {
        if (this.links.has(link)) {
            console.error(`[LanMeshSession] No line to ${link.peer?.name}`, error);
            this.close(link);
            this.dispatchSnapshot();
        }
    }

    private broadcast(message: Envelope): void {
        this.peers.forEach((link) => this.send(link, message));
    }

    private send(link: Link | undefined, message: Envelope): void {
        if (!link?.isOpen || link.channel?.readyState !== 'open') {
            return;
        }
        try {
            link.channel.send(JSON.stringify(message));
        }
        catch (error) {
            console.error(`[LanMeshSession] Line to ${link.peer?.name} is of no use any more`, error);
            this.lose(link);
        }
    }

    private dispatchSnapshot(): void {
        this.onSnapshotChange.dispatch(this, this.getSnapshot());
    }
}

function plain(description: RTCSessionDescription | null): RTCSessionDescriptionInit {
    return { type: description!.type, sdp: description!.sdp };
}

/** The codes carry all addresses at once. When the search takes too long, those found so far have to do. */
async function gatherAddresses(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') {
        return;
    }
    await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, GATHER_MILLIS);
        pc.addEventListener('icegatheringstatechange', () => {
            if (pc.iceGatheringState === 'complete') {
                clearTimeout(timer);
                resolve();
            }
        });
    });
}
