import { inflate } from 'pako';

export function decompressB64ToJson(base64String: string): Record<string, unknown> {
    const b64ToString = decompressB64ToString(base64String);
    return JSON.parse(b64ToString);
}

export function decompressB64ToString(base64String: string): string {
    const binaryString = atob(base64String);

    const charCodes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
        charCodes[i] = binaryString.charCodeAt(i);
    }

    return inflate(charCodes, { toText: true });
}
