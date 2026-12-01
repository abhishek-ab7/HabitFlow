/**
 * Platform-neutral UUID v4 generator.
 * Uses globalThis.crypto.randomUUID() when available (modern browsers, Node 19+, polyfilled RN),
 * with a deterministic-format RFC 4122 v4 fallback for Hermes/Android environments
 * before a native generator (e.g. expo-crypto) is registered via setUuidGenerator().
 */

export type UuidGeneratorFn = () => string;

let customUuidGenerator: UuidGeneratorFn | null = null;

/**
 * Override the default UUID generator (e.g. with expo-crypto.randomUUID on Android).
 * Pass null to restore the built-in generator.
 */
export function setUuidGenerator(fn: UuidGeneratorFn | null): void {
  customUuidGenerator = fn;
}

function fallbackRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function fallbackUuidV4(): string {
  const bytes = fallbackRandomBytes(16);
  // RFC 4122 Section 4.4: set version (4) and variant (10xx) bits
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex: string[] = [];
  for (let i = 0; i < 16; i++) {
    hex.push(bytes[i].toString(16).padStart(2, '0'));
  }

  return (
    `${hex[0]}${hex[1]}${hex[2]}${hex[3]}-` +
    `${hex[4]}${hex[5]}-` +
    `${hex[6]}${hex[7]}-` +
    `${hex[8]}${hex[9]}-` +
    `${hex[10]}${hex[11]}${hex[12]}${hex[13]}${hex[14]}${hex[15]}`
  );
}

/**
 * Generate a standards-compliant RFC 4122 UUID v4 string.
 */
export function generateUuid(): string {
  if (customUuidGenerator) {
    return customUuidGenerator();
  }
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  return fallbackUuidV4();
}
