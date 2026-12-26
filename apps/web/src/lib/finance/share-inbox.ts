export const SHARE_INBOX_CACHE_NAME = 'habitflow-share-inbox-v1';
const SHARE_INBOX_META_KEY = '/__share-inbox/meta.json';

export interface ConsumedWebShareInbox {
  files: File[];
  text: string;
  title?: string;
  url?: string;
}

interface StoredShareFileMeta {
  key: string;
  name?: string;
  type?: string;
  size?: number;
}

interface StoredShareInboxMeta {
  title?: string;
  text?: string;
  url?: string;
  files?: StoredShareFileMeta[];
  receivedAt?: number;
}

export async function consumeWebShareInbox(): Promise<ConsumedWebShareInbox | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;

  try {
    const cache = await window.caches.open(SHARE_INBOX_CACHE_NAME);
    const metaResponse = await cache.match(SHARE_INBOX_META_KEY);
    if (!metaResponse) return null;

    const meta = (await metaResponse.json().catch(() => null)) as StoredShareInboxMeta | null;
    const fileEntries = Array.isArray(meta?.files) ? meta.files.slice(0, 5) : [];

    const files: File[] = [];
    for (let i = 0; i < fileEntries.length; i++) {
      const entry = fileEntries[i];
      if (!entry?.key) continue;
      const imgResponse = await cache.match(entry.key);
      if (!imgResponse) continue;
      const blob = await imgResponse.blob();
      if (blob.size <= 0) continue;
      const mimeType = entry.type || blob.type || 'image/jpeg';
      const fileName = entry.name || `shared-receipt-${i + 1}.jpg`;
      files.push(new File([blob], fileName, { type: mimeType }));
    }

    const keys = await cache.keys();
    await Promise.all(keys.map((req) => cache.delete(req)));

    const title = typeof meta?.title === 'string' && meta.title.trim() ? meta.title.trim() : undefined;
    const text = typeof meta?.text === 'string' ? meta.text.trim() : '';
    const url = typeof meta?.url === 'string' && meta.url.trim() ? meta.url.trim() : undefined;

    if (files.length === 0 && !text && !title && !url) return null;

    return { files, text, title, url };
  } catch {
    return null;
  }
}
