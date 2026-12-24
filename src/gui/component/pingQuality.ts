export enum PingQuality {
    Good = 1,
    Average = 2,
    Bad = 3
}
/** Up to 100 ms nobody feels a line, beyond 250 ms every order comes late. */
export function getPingQuality(ping: number): PingQuality {
    if (ping <= 100) {
        return PingQuality.Good;
    }
    return ping <= 250 ? PingQuality.Average : PingQuality.Bad;
}
