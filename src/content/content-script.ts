import { detectJobContext } from '@/extractors';
import type { JobContext, RuntimeMessage } from '@/shared/types';

let lastSignature = '';
let lastJob: JobContext | null = null;
let debounceTimer: number | null = null;

function buildSignature(job: JobContext | null): string {
  if (!job) return '';
  return `${job.site}|${job.companyName.toLowerCase()}|${job.jobTitle.toLowerCase()}`;
}

function scanAndNotify(force = false): JobContext | null {
  const detected = detectJobContext(document, window.location.href);
  const sig = buildSignature(detected);

  if (detected && (force || sig !== lastSignature)) {
    lastSignature = sig;
    lastJob = detected;
    try {
      chrome.runtime
        .sendMessage({
          type: 'JOB_DETECTED',
          payload: detected,
        } satisfies RuntimeMessage)
        .catch(() => {
          // Service worker may be asleep or side panel closed; ignore safely
        });
    } catch {
      // Extension context invalidated after reload
    }
  } else if (!detected) {
    lastJob = null;
  }

  return detected;
}

function scheduleScan(delayMs = 450): void {
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    scanAndNotify(false);
  }, delayMs);
}

// Respond immediately when the side panel or service worker requests current page job info
// (without re-broadcasting JOB_DETECTED so opening the side panel never double-fires)
chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (message?.type === 'EXTRACT_JOB_NOW') {
    const fresh = detectJobContext(document, window.location.href) ?? lastJob;
    if (fresh) {
      lastJob = fresh;
      lastSignature = buildSignature(fresh);
    }
    sendResponse({ ok: true, job: fresh });
    return true;
  }
  return false;
});

// Observe SPA DOM transitions (LinkedIn/Indeed/Glassdoor split-pane job switching)
const observer = new MutationObserver(() => {
  scheduleScan(500);
});

function startObservers(): void {
  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  // Track SPA URL changes via popstate + periodic lightweight href check
  let lastHref = window.location.href;
  window.addEventListener('popstate', () => {
    lastHref = window.location.href;
    scheduleScan(350);
  });

  window.setInterval(() => {
    if (window.location.href !== lastHref) {
      lastHref = window.location.href;
      scheduleScan(350);
    }
  }, 1000);

  // Initial scan after page settles
  scheduleScan(250);
  window.setTimeout(() => scanAndNotify(false), 1400);
}

startObservers();
