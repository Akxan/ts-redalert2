export type AddressProblem = 'no-address';

/**
 * Without a server between them, computers only find each other by the addresses in their descriptions.
 * Some browsers put a random name instead of the address, see `nameAddress`.
 */
export function findAddressProblem(description: RTCSessionDescriptionInit): AddressProblem | undefined {
    return /^a=candidate:/m.test(description.sdp ?? '') ? undefined : 'no-address';
}

/**
 * Adds the address of a computer to a description in which its browser has hidden it behind a random name. Not every network
 * can look up such names, and the port beside them is the right one.
 */
export function nameAddress(sdp: string, address: string | undefined): string {
    if (!address || !/^[\d.]+$|^[\da-f:]+$/i.test(address)) {
        return sdp;
    }
    return sdp.replace(/^a=candidate:(\S+) (\d+ udp \d+) \S+\.local (\d+ typ host.*)$/gim, (line, foundation, before, after) =>
        `a=candidate:${foundation}9 ${before} ${address} ${after}\r\n${line}`);
}
