export type AddressProblem = 'no-address' | 'hidden-address';

/**
 * Without a server between them, computers only find each other by the addresses in their descriptions.
 * Some browsers put a random name instead of the address, which many networks cannot resolve.
 */
export function findAddressProblem(description: RTCSessionDescriptionInit): AddressProblem | undefined {
    const addresses = (description.sdp ?? '')
        .split(/\r?\n/)
        .filter((line) => line.startsWith('a=candidate:'))
        .map((line) => line.trim().split(/\s+/)[4] ?? '');
    if (!addresses.length) {
        return 'no-address';
    }
    return addresses.every((address) => address.toLowerCase().endsWith('.local')) ? 'hidden-address' : undefined;
}
