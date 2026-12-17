import {
  DEFAULT_SETTINGS,
  MAX_CACHE_ENTRIES,
  STORAGE_KEYS,
} from './constants';
import type {
  CachedIntelEntry,
  CompanyIntel,
  ExtensionSettings,
} from './types';

/**
 * Normalize company + role into a deterministic cache key.
 * Strips noisy parentheticals, location tags, and casing differences
 * so "Senior Software Engineer (Remote - Canada)" and "Senior Software Engineer" hit the same entry.
 */
export function buildCacheKey(companyName: string, jobTitle: string): string {
  const normCompany = normalizeKeySegment(companyName);
  const normRole = normalizeRoleForCache(jobTitle);
  return `${normCompany}::${normRole || 'general'}`;
}

export function normalizeKeySegment(input: string): string {
  return input
    .toLowerCase()
    .replace(/\b(inc|inc\.|llc|ltd|ltd\.|corp|corp\.|co\.|limited|plc)\b/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
}

export function normalizeRoleForCache(title: string): string {
  return title
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ') // remove (Remote), (US/Canada), (Hybrid)
    .replace(/\b(remote|hybrid|onsite|on-site|canada|usa|us|toronto|nyc|sf)\b/gi, ' ')
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 64);
}

export async function getSettings(): Promise<ExtensionSettings> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const saved = result[STORAGE_KEYS.SETTINGS] as Partial<ExtensionSettings> | undefined;
  return {
    ...DEFAULT_SETTINGS,
    ...(saved ?? {}),
  };
}

export async function saveSettings(
  patch: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await getSettings();
  const next: ExtensionSettings = {
    ...current,
    ...patch,
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next });
  return next;
}

export async function getCachedIntel(
  companyName: string,
  jobTitle: string,
  now = Date.now()
): Promise<CompanyIntel | null> {
  const key = buildCacheKey(companyName, jobTitle);
  const storageKey = `${STORAGE_KEYS.CACHE_PREFIX}${key}`;
  const result = await chrome.storage.local.get(storageKey);
  const entry = result[storageKey] as CachedIntelEntry | undefined;

  if (!entry) return null;
  if (entry.expiresAt <= now) {
    await removeCacheKeys([key]);
    return null;
  }

  return {
    ...entry.intel,
    fromCache: true,
  };
}

export async function setCachedIntel(
  companyName: string,
  jobTitle: string,
  intel: CompanyIntel,
  ttlHours: number,
  now = Date.now()
): Promise<void> {
  const key = buildCacheKey(companyName, jobTitle);
  const storageKey = `${STORAGE_KEYS.CACHE_PREFIX}${key}`;
  const entry: CachedIntelEntry = {
    key,
    intel: { ...intel, fromCache: false },
    cachedAt: now,
    expiresAt: now + Math.max(1, ttlHours) * 60 * 60 * 1000,
  };

  const indexResult = await chrome.storage.local.get(STORAGE_KEYS.CACHE_INDEX);
  const index: string[] = Array.isArray(indexResult[STORAGE_KEYS.CACHE_INDEX])
    ? (indexResult[STORAGE_KEYS.CACHE_INDEX] as string[])
    : [];

  // Move key to front (LRU)
  const deduped = [key, ...index.filter((k) => k !== key)];
  const toEvict = deduped.slice(MAX_CACHE_ENTRIES);
  const kept = deduped.slice(0, MAX_CACHE_ENTRIES);

  await chrome.storage.local.set({
    [storageKey]: entry,
    [STORAGE_KEYS.CACHE_INDEX]: kept,
  });

  if (toEvict.length > 0) {
    await chrome.storage.local.remove(
      toEvict.map((k) => `${STORAGE_KEYS.CACHE_PREFIX}${k}`)
    );
  }
}

export async function removeCacheKeys(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const indexResult = await chrome.storage.local.get(STORAGE_KEYS.CACHE_INDEX);
  const index: string[] = Array.isArray(indexResult[STORAGE_KEYS.CACHE_INDEX])
    ? (indexResult[STORAGE_KEYS.CACHE_INDEX] as string[])
    : [];
  const nextIndex = index.filter((k) => !keys.includes(k));
  await chrome.storage.local.remove(
    keys.map((k) => `${STORAGE_KEYS.CACHE_PREFIX}${k}`)
  );
  await chrome.storage.local.set({ [STORAGE_KEYS.CACHE_INDEX]: nextIndex });
}

export async function getCacheStats(): Promise<{ count: number }> {
  const indexResult = await chrome.storage.local.get(STORAGE_KEYS.CACHE_INDEX);
  const index: string[] = Array.isArray(indexResult[STORAGE_KEYS.CACHE_INDEX])
    ? (indexResult[STORAGE_KEYS.CACHE_INDEX] as string[])
    : [];
  return { count: index.length };
}

export async function clearAllCache(): Promise<void> {
  const indexResult = await chrome.storage.local.get(STORAGE_KEYS.CACHE_INDEX);
  const index: string[] = Array.isArray(indexResult[STORAGE_KEYS.CACHE_INDEX])
    ? (indexResult[STORAGE_KEYS.CACHE_INDEX] as string[])
    : [];
  if (index.length > 0) {
    await chrome.storage.local.remove(
      index.map((k) => `${STORAGE_KEYS.CACHE_PREFIX}${k}`)
    );
  }
  await chrome.storage.local.set({ [STORAGE_KEYS.CACHE_INDEX]: [] });
}
