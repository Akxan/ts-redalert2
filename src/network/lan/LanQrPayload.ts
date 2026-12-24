import { asRecord, asText, cleanPlayerName } from '@/network/online/gameOptions';
import { LanError } from './LanError';

export interface LanPeerIdentity {
    id: string;
    name: string;
}

export interface LanInvitePacket {
    version: 1;
    kind: 'invite';
    roomId: string;
    inviteId: string;
    inviter: LanPeerIdentity;
    description: RTCSessionDescriptionInit;
}

export interface LanJoinResponsePacket {
    version: 1;
    kind: 'join-response';
    roomId: string;
    inviteId: string;
    inviterPeerId: string;
    joiner: LanPeerIdentity;
    description: RTCSessionDescriptionInit;
}

export type LanQrPacket = LanInvitePacket | LanJoinResponsePacket;

const PREFIX = 'ra2lan:json:';
const MAX_ID_LENGTH = 64;
const MAX_SDP_LENGTH = 64 * 1024;

export function encodeLanQrPacket(packet: LanQrPacket): string {
    return PREFIX + JSON.stringify(packet);
}

export function decodeLanQrPacket(text: string): LanQrPacket {
    const trimmed = text.trim();
    try {
        if (!trimmed.startsWith(PREFIX)) {
            throw new Error('Not a code of this game');
        }
        return cleanPacket(JSON.parse(trimmed.slice(PREFIX.length)));
    }
    catch (error) {
        console.warn('[LanQrPayload]', error);
        throw new LanError('unreadable');
    }
}

function cleanPacket(raw: unknown): LanQrPacket {
    const from = asRecord(raw);
    if (from.version !== 1) {
        throw new Error(`Version ${from.version}`);
    }
    const common = { version: 1, roomId: cleanId(from.roomId), inviteId: cleanId(from.inviteId) } as const;
    if (from.kind === 'invite') {
        return { ...common, kind: from.kind, inviter: cleanPeer(from.inviter), description: cleanDescription(from.description, 'offer') };
    }
    if (from.kind === 'join-response') {
        return {
            ...common, kind: from.kind, inviterPeerId: cleanId(from.inviterPeerId), joiner: cleanPeer(from.joiner),
            description: cleanDescription(from.description, 'answer'),
        };
    }
    throw new Error('Unknown kind of code');
}

export function cleanPeer(raw: unknown): LanPeerIdentity {
    const from = asRecord(raw);
    const id = cleanId(from.id);
    return { id, name: cleanPlayerName(from.name) || `Commander ${id.slice(0, 4)}` };
}

export function cleanDescription(raw: unknown, type: 'offer' | 'answer'): RTCSessionDescriptionInit {
    const from = asRecord(raw);
    if (from.type !== type) {
        throw new Error(`Not an ${type}`);
    }
    return { type, sdp: asText(from.sdp, MAX_SDP_LENGTH, 'sdp') };
}

function cleanId(raw: unknown): string {
    const id = asText(raw, MAX_ID_LENGTH, 'id');
    if (!/^[\w-]+$/.test(id)) {
        throw new Error('Not an id');
    }
    return id;
}
