const ROOM_PARAMETER = 'room';
const MAX_ROOM_ID_LENGTH = 32;

/** The address of this page with everything it was opened with, so a guest starts with the same mod. Each reads his own language. */
export function createRoomLink(pageUrl: string, roomId: string): string {
    const url = new URL(pageUrl);
    url.hash = '';
    url.searchParams.delete('lang');
    url.searchParams.set(ROOM_PARAMETER, roomId);
    return url.href;
}

export function removeRoomFromLink(pageUrl: string): string {
    const url = new URL(pageUrl);
    url.searchParams.delete(ROOM_PARAMETER);
    return url.href;
}

/** The room a link leads to. */
export function getLinkedRoom(url: string): string | undefined {
    return cleanRoomId(new URL(url).searchParams.get(ROOM_PARAMETER) ?? '') || undefined;
}

/** The room a player means who types its name or pastes the whole link. */
export function readRoomId(text: string): string {
    return cleanRoomId(/[?&]room=([^&#]+)/.exec(text)?.[1] ?? text);
}

function cleanRoomId(text: string): string {
    return text.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, MAX_ROOM_ID_LENGTH);
}
