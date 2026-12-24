import { isIPv6 } from 'node:net';

/**
 * Whoever has one IPv6 address has billions of them, all with the same first half. They have to count as one,
 * or limits for each address would limit nobody.
 */
export function visitorOf(address: string): string {
    // "::ffff:192.0.2.1" is a single IPv4 address.
    if (!isIPv6(address) || address.includes('.')) {
        return address;
    }
    const [start, end = []] = address.split('::').map((part) => part.split(':').filter(Boolean));
    const zeros = Array<string>(8 - start.length - end.length).fill('0');
    return [...start, ...zeros, ...end].slice(0, 4).join(':');
}
