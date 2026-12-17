import {
  listAvailableGeminiModels,
  testGeminiModel,
} from '@/services/gemini-client';
import { researchCompanyIntel } from '@/services/research-orchestrator';
import {
  buildCacheKey,
  clearAllCache,
  getCachedIntel,
  getCacheStats,
  getSettings,
  saveSettings,
  setCachedIntel,
} from '@/shared/storage';
import type { CompanyIntel, JobContext, RuntimeMessage } from '@/shared/types';

// In-memory tracking of the latest detected job per tab + deduplication for in-flight API calls
const tabJobs = new Map<number, JobContext>();
const inFlightRequests = new Map<string, Promise<CompanyIntel>>();

// Clicking the extension toolbar icon opens the Side Panel automatically
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((err) => console.warn('[Job Intel] setPanelBehavior error:', err));
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabJobs.delete(tabId);
});

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, sender, sendResponse) => {
    handleMessage(message, sender)
      .then((res) => sendResponse(res))
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        sendResponse({ ok: false, error: msg });
      });
    return true; // keep message channel open for async response
  }
);

async function handleMessage(
  message: RuntimeMessage,
  sender: chrome.runtime.MessageSender
): Promise<Record<string, unknown>> {
  switch (message.type) {
    case 'JOB_DETECTED': {
      const tabId = sender.tab?.id ?? message.tabId;
      if (typeof tabId === 'number') {
        tabJobs.set(tabId, message.payload);
      }
      // Re-broadcast to any open Side Panel views with tabId attached
      chrome.runtime
        .sendMessage({
          type: 'JOB_DETECTED',
          payload: message.payload,
          tabId,
        } satisfies RuntimeMessage)
        .catch(() => {
          // Side panel may not be open right now
        });
      return { ok: true };
    }

    case 'GET_ACTIVE_JOB': {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true,
      });
      if (!activeTab?.id) {
        return { ok: true, job: null, tabUrl: '' };
      }

      // First ask the content script directly for freshest DOM extraction
      try {
        const fresh = (await chrome.tabs.sendMessage(activeTab.id, {
          type: 'EXTRACT_JOB_NOW',
        } satisfies RuntimeMessage)) as { ok?: boolean; job?: JobContext | null } | undefined;

        if (fresh?.job) {
          tabJobs.set(activeTab.id, fresh.job);
          return { ok: true, job: fresh.job, tabId: activeTab.id, tabUrl: activeTab.url ?? '' };
        }
      } catch {
        // Tab might not be on a matched job site or content script not yet loaded
      }

      return {
        ok: true,
        job: tabJobs.get(activeTab.id) ?? null,
        tabId: activeTab.id,
        tabUrl: activeTab.url ?? '',
      };
    }

    case 'FETCH_COMPANY_INTEL': {
      const { companyName, jobTitle, location, forceRefresh } = message.payload;
      const cleanCompany = companyName.trim();
      const cleanRole = jobTitle.trim() || 'General Role';
      if (!cleanCompany) {
        return { ok: false, error: 'Please provide a company name.' };
      }

      const settings = await getSettings();
      const cacheKey = buildCacheKey(cleanCompany, cleanRole);

      if (!forceRefresh) {
        const cached = await getCachedIntel(cleanCompany, cleanRole);
        if (cached) {
          return { ok: true, intel: cached };
        }
      }

      if (
        !settings.apiKey.trim() &&
        (settings.fallbackProvider === 'none' || !settings.fallbackApiKey.trim())
      ) {
        return {
          ok: false,
          code: 'MISSING_API_KEY',
          error:
            'Add your Gemini API key (or a free Groq/OpenRouter key) in Settings to fetch live company intelligence.',
        };
      }

      // Deduplicate concurrent fetches for the same company + role
      let pending = inFlightRequests.get(cacheKey);
      if (!pending) {
        pending = researchCompanyIntel(settings, {
          companyName: cleanCompany,
          jobTitle: cleanRole,
          location,
        })
          .then(async (intel) => {
            // Only cache full AI briefings (don't lock out a user for 7 days on an emergency no-AI snapshot)
            if (intel.groundingMode !== 'public_snapshot') {
              await setCachedIntel(
                cleanCompany,
                cleanRole,
                intel,
                settings.cacheTtlHours
              );
            }
            return intel;
          })
          .finally(() => {
            inFlightRequests.delete(cacheKey);
          });
        inFlightRequests.set(cacheKey, pending);
      }

      const intel = await pending;
      return { ok: true, intel };
    }

    case 'GET_SETTINGS': {
      const settings = await getSettings();
      return { ok: true, settings };
    }

    case 'SAVE_SETTINGS': {
      const settings = await saveSettings(message.payload);
      return { ok: true, settings };
    }

    case 'LIST_MODELS': {
      const models = await listAvailableGeminiModels(message.payload.apiKey);
      return { ok: true, models };
    }

    case 'TEST_MODEL': {
      const result = await testGeminiModel(
        message.payload.apiKey,
        message.payload.model
      );
      return { ok: true, result };
    }

    case 'GET_CACHE_STATS': {
      const stats = await getCacheStats();
      return { ok: true, stats };
    }

    case 'CLEAR_CACHE': {
      await clearAllCache();
      return { ok: true };
    }

    default:
      return { ok: false, error: 'Unknown message type' };
  }
}
