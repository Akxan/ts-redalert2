export type LiveMode = 'mock' | 'live';
export type EventKind = 'room-enter' | 'gift' | 'guard' | 'super-chat' | 'like' | 'danmaku' | 'live-start' | 'live-end' | 'unknown';
/** Something a viewer of the broadcast has done, as the local live service tells it. */
export interface LiveEvent {
    id: string;
    kind: EventKind;
    cmd: string;
    timestamp: number;
    uname?: string;
    message?: string;
    giftNum?: number;
    price?: number;
    totalPrice?: number;
    likeCount?: number;
}
/** What the local live service says about itself. */
export interface LiveStatus {
    mode: LiveMode;
    connected: boolean;
    connecting: boolean;
    sessionActive: boolean;
    eventCount: number;
    lastError?: string | null;
    lastEventAt?: number | null;
    anchor?: { roomId?: number; uname?: string; openId?: string } | null;
}
/** Red is at home at the top of the map, blue at the bottom. */
export type LiveSide = 'red' | 'blue';
export type UnitRole = 'soldier' | 'elite' | 'light' | 'heavy';
export interface Wave {
    side: LiveSide;
    /** Text key. */
    reason: string;
    units: Partial<Record<UnitRole, number>>;
    /** They have fought before. */
    isVeteran?: boolean;
}
/** From this price on a gift is a big one, and from this one on it brings a tank. */
const BIG_GIFT = 2000, GIFT = 500;
const MOST_LIKES = 5;
const BLUE_WORDS = /蓝|下|right|blue|bottom|azul|abajo|derecha/i, TANK_WORDS = /坦克|tan(k|que)/i;
/** @returns Who comes because of it, undefined if nobody does */
export function planWave({ kind, likeCount, totalPrice, price, giftNum, message }: LiveEvent): Wave | undefined {
    switch (kind) {
        case 'room-enter':
            return { side: 'red', reason: 'TS:LiveReasonEnter', units: { soldier: 1 } };
        case 'like':
            return { side: 'red', reason: 'TS:LiveReasonLike', units: { soldier: Math.max(1, Math.min(MOST_LIKES, likeCount ?? 1)) } };
        case 'gift': {
            const total = totalPrice ?? (price ?? 0) * (giftNum ?? 1);
            return total >= BIG_GIFT ? { side: 'blue', reason: 'TS:LiveReasonBigGift', units: { elite: 6, heavy: 2 }, isVeteran: true }
                : { side: 'blue', reason: 'TS:LiveReasonGift', ...total >= GIFT ? { units: { elite: 3, light: 1 }, isVeteran: true } : { units: { elite: 2 } } };
        }
        case 'guard':
            return { side: 'blue', reason: 'TS:LiveReasonGuard', units: { elite: 5, heavy: 1 }, isVeteran: true };
        case 'super-chat':
            return { side: 'blue', reason: 'TS:LiveReasonSuper', units: { elite: 4, heavy: 2 }, isVeteran: true };
        case 'danmaku':
            return { side: BLUE_WORDS.test(message ?? '') ? 'blue' : 'red', reason: 'TS:LiveReasonChat', units: { soldier: 2, ...TANK_WORDS.test(message ?? '') ? { light: 1 } : {} } };
        case 'live-start':
            return { side: 'red', reason: 'TS:LiveReasonStart', units: { soldier: 3, light: 1 } };
        case 'live-end':
            return { side: 'blue', reason: 'TS:LiveReasonEnd', units: { elite: 3, heavy: 1 } };
        default:
            return undefined;
    }
}
/** Longer names would cover the battle. */
const LONGEST_NAME = 10;
export function shortenName(name: string | undefined): string {
    return (name ?? '').replace(/\s+/g, ' ').trim().slice(0, LONGEST_NAME);
}
