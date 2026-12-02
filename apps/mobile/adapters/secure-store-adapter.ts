import * as SecureStore from 'expo-secure-store';

export const SECURE_STORE_CHUNK_SIZE = 1800;

export interface SecureStoreBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export interface ChunkedStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

function countKey(key: string): string {
  return `${key}__count`;
}

function chunkKey(key: string, index: number): string {
  return `${key}__chunk_${index}`;
}

function parseChunkCount(raw: string | null): number {
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Splits values larger than 1800 characters across `<key>__chunk_0..N` + `<key>__count`
 * so Android Keystore's 2KB per-entry limit never truncates Supabase JWT sessions.
 */
export function createChunkedSecureStoreAdapter(
  backend: SecureStoreBackend = SecureStore
): ChunkedStorageAdapter {
  async function deleteChunkRange(key: string, fromIndex: number, toExclusive: number): Promise<void> {
    for (let i = fromIndex; i < toExclusive; i += 1) {
      await backend.deleteItemAsync(chunkKey(key, i));
    }
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const count = parseChunkCount(await backend.getItemAsync(countKey(key)));
      if (count > 0) {
        const parts: string[] = [];
        for (let i = 0; i < count; i += 1) {
          const part = await backend.getItemAsync(chunkKey(key, i));
          if (part === null) {
            return null;
          }
          parts.push(part);
        }
        return parts.join('');
      }
      return backend.getItemAsync(key);
    },

    async setItem(key: string, value: string): Promise<void> {
      const prevCount = parseChunkCount(await backend.getItemAsync(countKey(key)));

      if (value.length <= SECURE_STORE_CHUNK_SIZE) {
        if (prevCount > 0) {
          await deleteChunkRange(key, 0, prevCount);
          await backend.deleteItemAsync(countKey(key));
        }
        await backend.setItemAsync(key, value);
        return;
      }

      const chunks: string[] = [];
      for (let offset = 0; offset < value.length; offset += SECURE_STORE_CHUNK_SIZE) {
        chunks.push(value.slice(offset, offset + SECURE_STORE_CHUNK_SIZE));
      }

      for (let i = 0; i < chunks.length; i += 1) {
        await backend.setItemAsync(chunkKey(key, i), chunks[i]);
      }
      await backend.setItemAsync(countKey(key), String(chunks.length));

      if (prevCount > chunks.length) {
        await deleteChunkRange(key, chunks.length, prevCount);
      }

      // Clear any previous unchunked single-key entry
      await backend.deleteItemAsync(key).catch(() => undefined);
    },

    async removeItem(key: string): Promise<void> {
      const count = parseChunkCount(await backend.getItemAsync(countKey(key)));
      if (count > 0) {
        await deleteChunkRange(key, 0, count);
        await backend.deleteItemAsync(countKey(key));
      }
      await backend.deleteItemAsync(key);
    },
  };
}
