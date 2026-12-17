import {
  DEFAULT_FALLBACK_MODELS,
  DEFAULT_MODELS,
  DEFAULT_SETTINGS,
} from '@/shared/constants';
import { DEMO_REPORTS } from '@/shared/demo-data';
import type {
  CompanyIntel,
  ExtensionSettings,
  FallbackLlmProvider,
  GeminiModelOption,
  JobContext,
  RuntimeMessage,
} from '@/shared/types';
import {
  formatIntelAsMarkdown,
  renderCompanyIntel,
  renderErrorState,
  renderLoadingState,
  renderOnboardingState,
  renderReadyToAnalyzeState,
  renderStoppedState,
} from './render';

const siteStatusEl = document.getElementById('siteStatus') as HTMLElement;
const inputCompany = document.getElementById('inputCompany') as HTMLInputElement;
const inputRole = document.getElementById('inputRole') as HTMLInputElement;
const lookupForm = document.getElementById('lookupForm') as HTMLFormElement;
const btnAnalyze = document.getElementById('btnAnalyze') as HTMLButtonElement;
const btnStop = document.getElementById('btnStop') as HTMLButtonElement;
const btnSyncTab = document.getElementById('btnSyncTab') as HTMLButtonElement;
const btnRefresh = document.getElementById('btnRefresh') as HTMLButtonElement;
const btnSettings = document.getElementById('btnSettings') as HTMLButtonElement;
const mainContent = document.getElementById('mainContent') as HTMLElement;

// Settings elements
const settingsDrawer = document.getElementById('settingsDrawer') as HTMLElement;
const btnCloseSettings = document.getElementById('btnCloseSettings') as HTMLButtonElement;
const settingsForm = document.getElementById('settingsForm') as HTMLFormElement;
const settingApiKey = document.getElementById('settingApiKey') as HTMLInputElement;
const settingModel = document.getElementById('settingModel') as HTMLSelectElement;
const settingCustomModel = document.getElementById('settingCustomModel') as HTMLInputElement;
const settingAutoAnalyze = document.getElementById('settingAutoAnalyze') as HTMLInputElement;
const settingCacheTtl = document.getElementById('settingCacheTtl') as HTMLSelectElement;
const settingPublicApis = document.getElementById('settingPublicApis') as HTMLInputElement;
const settingTavilyKey = document.getElementById('settingTavilyKey') as HTMLInputElement;
const settingFallbackProvider = document.getElementById('settingFallbackProvider') as HTMLSelectElement;
const fallbackLlmGroup = document.getElementById('fallbackLlmGroup') as HTMLElement;
const settingFallbackApiKey = document.getElementById('settingFallbackApiKey') as HTMLInputElement;
const settingFallbackModel = document.getElementById('settingFallbackModel') as HTMLInputElement;
const btnLoadModels = document.getElementById('btnLoadModels') as HTMLButtonElement;
const btnTestModel = document.getElementById('btnTestModel') as HTMLButtonElement;
const modelStatus = document.getElementById('modelStatus') as HTMLElement;
const cacheStatsText = document.getElementById('cacheStatsText') as HTMLElement;
const btnClearCache = document.getElementById('btnClearCache') as HTMLButtonElement;

let currentSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let availableModels: GeminiModelOption[] = [...DEFAULT_MODELS];
let activeJob: JobContext | null = null;
let lastAnalyzedSignature = '';
let lastIntel: CompanyIntel | null = null;
let activeRequestCounter = 0;
let activeRequestId: string | null = null;
let isFetching = false;
let lastAttemptTarget: { companyName: string; jobTitle: string; location?: string } | null = null;

function setFetchingState(fetching: boolean): void {
  isFetching = fetching;
  if (fetching) {
    btnAnalyze.classList.add('hidden');
    btnStop.classList.remove('hidden');
    btnRefresh.disabled = true;
  } else {
    btnStop.classList.add('hidden');
    btnAnalyze.classList.remove('hidden');
    btnAnalyze.disabled = false;
  }
}

async function sendRuntimeMessage<T = Record<string, unknown>>(
  message: RuntimeMessage
): Promise<T> {
  return (await chrome.runtime.sendMessage(message)) as T;
}

function populateModelSelect(
  models: GeminiModelOption[],
  selectedModel: string,
  keepMissingSelection = true
): void {
  settingModel.innerHTML = '';
  const allModels = [...models];
  const hasSelected = Boolean(selectedModel) && allModels.some((m) => m.id === selectedModel);
  if (keepMissingSelection && selectedModel && !hasSelected) {
    allModels.unshift({ id: selectedModel, displayName: `${selectedModel} (Saved)` });
  }
  for (const m of allModels) {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.displayName;
    settingModel.appendChild(opt);
  }
  settingModel.value = hasSelected
    ? selectedModel
    : allModels[0]?.id || DEFAULT_SETTINGS.model;
}

function syncFallbackVisibility(autoFillDefaultModel = false): void {
  const provider = settingFallbackProvider.value as FallbackLlmProvider;
  if (provider === 'none') {
    fallbackLlmGroup.classList.add('hidden');
  } else {
    fallbackLlmGroup.classList.remove('hidden');
    if (autoFillDefaultModel || !settingFallbackModel.value.trim()) {
      settingFallbackModel.value = DEFAULT_FALLBACK_MODELS[provider];
    }
  }
}

function hasAnyConfiguredLlm(): boolean {
  return (
    Boolean(currentSettings.apiKey.trim()) ||
    (currentSettings.fallbackProvider !== 'none' &&
      Boolean(currentSettings.fallbackApiKey.trim()))
  );
}

async function loadSettings(): Promise<void> {
  const res = await sendRuntimeMessage<{ ok: boolean; settings?: ExtensionSettings }>({
    type: 'GET_SETTINGS',
  });
  if (res?.ok && res.settings) {
    currentSettings = res.settings;
  }
  settingApiKey.value = currentSettings.apiKey;
  populateModelSelect(DEFAULT_MODELS, currentSettings.model);
  settingCustomModel.value = '';
  settingAutoAnalyze.checked = currentSettings.autoAnalyzeOnSwitch;
  settingCacheTtl.value = String(currentSettings.cacheTtlHours);
  settingPublicApis.checked = currentSettings.enablePublicDataApis;
  settingTavilyKey.value = currentSettings.tavilyApiKey;
  settingFallbackProvider.value = currentSettings.fallbackProvider;
  settingFallbackApiKey.value = currentSettings.fallbackApiKey;
  settingFallbackModel.value = currentSettings.fallbackModel;
  syncFallbackVisibility(false);
}

async function refreshCacheStats(): Promise<void> {
  const res = await sendRuntimeMessage<{ ok: boolean; stats?: { count: number } }>({
    type: 'GET_CACHE_STATS',
  });
  const count = res?.stats?.count ?? 0;
  cacheStatsText.textContent = `${count} cached company ${count === 1 ? 'briefing' : 'briefings'}`;
}

function openSettings(): void {
  settingsDrawer.classList.remove('hidden');
  void refreshCacheStats();
}

function closeSettings(): void {
  settingsDrawer.classList.add('hidden');
}

function showOnboarding(): void {
  btnRefresh.disabled = true;
  renderOnboardingState(mainContent, {
    hasApiKey: hasAnyConfiguredLlm(),
    onOpenSettings: openSettings,
    onLoadDemo: loadDemoReport,
  });
}

function loadDemoReport(key: 'shopify' | 'wealthsimple'): void {
  const demo = DEMO_REPORTS[key];
  if (!demo) return;
  inputCompany.value = demo.companyName;
  inputRole.value = demo.roleAnalyzed;
  siteStatusEl.textContent = 'Demo Preview Mode';
  lastIntel = demo;
  btnRefresh.disabled = false;
  renderCompanyIntel(mainContent, demo, {
    onOpenSettings: openSettings,
    onCopyMarkdown: copyMarkdown,
  });
}

function copyMarkdown(intel: CompanyIntel): void {
  const md = formatIntelAsMarkdown(intel);
  void navigator.clipboard.writeText(md);
}

async function analyzeCompany(
  companyName: string,
  jobTitle: string,
  opts: { location?: string; forceRefresh?: boolean } = {}
): Promise<void> {
  const cleanCompany = companyName.trim();
  const cleanRole = jobTitle.trim() || 'General Role';
  if (!cleanCompany) return;

  // Cancel any previous in-flight request before starting a new one
  if (activeRequestId) {
    void sendRuntimeMessage({
      type: 'CANCEL_FETCH',
      payload: { requestId: activeRequestId },
    }).catch(() => {});
  }

  const requestCounter = ++activeRequestCounter;
  const reqId = `req-${Date.now()}-${requestCounter}`;
  activeRequestId = reqId;
  lastAttemptTarget = {
    companyName: cleanCompany,
    jobTitle: cleanRole,
    location: opts.location,
  };
  lastAnalyzedSignature = `${cleanCompany.toLowerCase()}|${cleanRole.toLowerCase()}`;

  setFetchingState(true);
  renderLoadingState(mainContent, cleanCompany, cleanRole);

  try {
    const res = await sendRuntimeMessage<{
      ok: boolean;
      intel?: CompanyIntel;
      error?: string;
      code?: string;
    }>({
      type: 'FETCH_COMPANY_INTEL',
      payload: {
        requestId: reqId,
        companyName: cleanCompany,
        jobTitle: cleanRole,
        location: opts.location,
        forceRefresh: opts.forceRefresh,
      },
    });

    if (requestCounter !== activeRequestCounter) return; // stopped or superseded

    if (res?.code === 'ABORTED') {
      lastIntel = null;
      btnRefresh.disabled = true;
      renderStoppedState(mainContent, {
        companyName: cleanCompany,
        jobTitle: cleanRole,
        onAnalyze: () => void analyzeCompany(cleanCompany, cleanRole, opts),
      });
      return;
    }

    if (!res?.ok || !res.intel) {
      lastIntel = null;
      btnRefresh.disabled = true;
      renderErrorState(
        mainContent,
        res?.error ?? 'Failed to fetch company briefing.',
        {
          isMissingKey: res?.code === 'MISSING_API_KEY',
          onRetry: () => void analyzeCompany(cleanCompany, cleanRole, { ...opts, forceRefresh: true }),
          onOpenSettings: openSettings,
          onLoadDemo: loadDemoReport,
        }
      );
      return;
    }

    lastIntel = res.intel;
    btnRefresh.disabled = false;
    renderCompanyIntel(mainContent, res.intel, {
      onOpenSettings: openSettings,
      onCopyMarkdown: copyMarkdown,
    });
  } catch (err: unknown) {
    if (requestCounter !== activeRequestCounter) return;
    lastIntel = null;
    btnRefresh.disabled = true;
    const msg = err instanceof Error ? err.message : String(err);
    renderErrorState(mainContent, msg, {
      onRetry: () => void analyzeCompany(cleanCompany, cleanRole, { ...opts, forceRefresh: true }),
      onOpenSettings: openSettings,
      onLoadDemo: loadDemoReport,
    });
  } finally {
    if (requestCounter === activeRequestCounter) {
      activeRequestId = null;
      setFetchingState(false);
    }
  }
}

function stopCurrentFetch(): void {
  if (!isFetching) return;
  const reqToCancel = activeRequestId;
  activeRequestCounter++;
  activeRequestId = null;
  lastIntel = null;
  lastAnalyzedSignature = '';
  setFetchingState(false);
  btnRefresh.disabled = true;

  if (reqToCancel) {
    void sendRuntimeMessage({
      type: 'CANCEL_FETCH',
      payload: { requestId: reqToCancel },
    }).catch(() => {});
  }

  const companyName = lastAttemptTarget?.companyName || inputCompany.value.trim();
  const jobTitle = lastAttemptTarget?.jobTitle || inputRole.value.trim();
  const location = lastAttemptTarget?.location || activeJob?.location;

  renderStoppedState(mainContent, {
    companyName,
    jobTitle,
    onAnalyze: () => void analyzeCompany(companyName, jobTitle, { location }),
  });
}

function applyDetectedJob(job: JobContext | null, allowAutoFetch = false): void {
  activeJob = job;

  if (!job) {
    siteStatusEl.textContent = 'No job posting detected on active tab';
    if (!lastIntel && !isFetching) {
      showOnboarding();
    }
    return;
  }

  siteStatusEl.textContent = `Detected on ${job.siteLabel}`;
  inputCompany.value = job.companyName;
  inputRole.value = job.jobTitle;

  const sig = `${job.companyName.toLowerCase()}|${job.jobTitle.toLowerCase()}`;
  const isNewJob = sig !== lastAnalyzedSignature;

  if (
    allowAutoFetch &&
    isNewJob &&
    !isFetching &&
    currentSettings.autoAnalyzeOnSwitch &&
    hasAnyConfiguredLlm()
  ) {
    void analyzeCompany(job.companyName, job.jobTitle, {
      location: job.location,
    });
    return;
  }

  if (!isFetching && (!lastIntel || isNewJob)) {
    lastIntel = null;
    btnRefresh.disabled = true;
    renderReadyToAnalyzeState(mainContent, {
      job,
      hasApiKey: hasAnyConfiguredLlm(),
      onAnalyze: () =>
        void analyzeCompany(job.companyName, job.jobTitle, {
          location: job.location,
        }),
      onOpenSettings: openSettings,
      onLoadDemo: loadDemoReport,
    });
  }
}

async function syncWithActiveTab(allowAutoFetch = false): Promise<void> {
  try {
    const res = await sendRuntimeMessage<{
      ok: boolean;
      job?: JobContext | null;
      tabUrl?: string;
    }>({ type: 'GET_ACTIVE_JOB' });
    applyDetectedJob(res?.job ?? null, allowAutoFetch);
  } catch {
    if (!isFetching && !lastIntel) {
      showOnboarding();
    }
  }
}

// Event Listeners
lookupForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const company = inputCompany.value.trim();
  const role = inputRole.value.trim() || 'General Role';
  if (!company) {
    inputCompany.focus();
    return;
  }
  siteStatusEl.textContent =
    activeJob && activeJob.companyName.toLowerCase() === company.toLowerCase()
      ? `Detected on ${activeJob.siteLabel}`
      : 'Manual Lookup';
  void analyzeCompany(company, role, { location: activeJob?.location });
});

btnStop.addEventListener('click', () => {
  stopCurrentFetch();
});

btnSyncTab.addEventListener('click', () => {
  lastAnalyzedSignature = '';
  void syncWithActiveTab(false);
});

btnRefresh.addEventListener('click', () => {
  const company = inputCompany.value.trim() || lastIntel?.companyName || '';
  const role = inputRole.value.trim() || lastIntel?.roleAnalyzed || 'General Role';
  if (!company) return;
  void analyzeCompany(company, role, {
    location: activeJob?.location,
    forceRefresh: true,
  });
});

btnSettings.addEventListener('click', openSettings);
btnCloseSettings.addEventListener('click', closeSettings);
settingsDrawer.addEventListener('click', (e) => {
  if (e.target === settingsDrawer) closeSettings();
});

btnLoadModels.addEventListener('click', async () => {
  const apiKey = settingApiKey.value.trim();
  if (!apiKey) {
    modelStatus.textContent = 'Enter your Gemini API key above first.';
    return;
  }
  modelStatus.textContent = 'Checking key and loading models...';
  btnLoadModels.disabled = true;
  try {
    const res = await sendRuntimeMessage<{
      ok: boolean;
      models?: GeminiModelOption[];
      error?: string;
    }>({
      type: 'LIST_MODELS',
      payload: { apiKey },
    });
    if (!res?.ok || !res.models?.length) {
      modelStatus.textContent = res?.error ?? 'No compatible models returned.';
      return;
    }
    availableModels = res.models;
    // Select the top recommended model if the current selection isn't in the live list
    populateModelSelect(availableModels, settingModel.value, false);
    modelStatus.textContent = `Loaded ${availableModels.length} compatible models (recommended Flash models listed first).`;
  } catch (err: unknown) {
    modelStatus.textContent = err instanceof Error ? err.message : String(err);
  } finally {
    btnLoadModels.disabled = false;
  }
});

btnTestModel.addEventListener('click', async () => {
  const apiKey = settingApiKey.value.trim();
  const chosenModel = settingCustomModel.value.trim() || settingModel.value;
  if (!apiKey) {
    modelStatus.textContent = 'Enter your Gemini API key above first.';
    return;
  }
  modelStatus.textContent = `Testing ${chosenModel}...`;
  btnTestModel.disabled = true;
  try {
    const res = await sendRuntimeMessage<{
      ok: boolean;
      result?: { ok: boolean; searchSupported: boolean; message: string };
      error?: string;
    }>({
      type: 'TEST_MODEL',
      payload: { apiKey, model: chosenModel },
    });
    if (res?.ok && res.result) {
      modelStatus.textContent = res.result.message;
    } else {
      modelStatus.textContent = res?.error ?? 'Model test failed.';
    }
  } catch (err: unknown) {
    modelStatus.textContent = err instanceof Error ? err.message : String(err);
  } finally {
    btnTestModel.disabled = false;
  }
});

settingFallbackProvider.addEventListener('change', () => {
  syncFallbackVisibility(true);
});

settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const chosenModel =
    settingCustomModel.value.trim() || settingModel.value || DEFAULT_SETTINGS.model;
  const fallbackProvider = (settingFallbackProvider.value as FallbackLlmProvider) || 'none';

  const res = await sendRuntimeMessage<{ ok: boolean; settings?: ExtensionSettings }>({
    type: 'SAVE_SETTINGS',
    payload: {
      apiKey: settingApiKey.value.trim(),
      model: chosenModel,
      autoAnalyzeOnSwitch: settingAutoAnalyze.checked,
      cacheTtlHours: Number(settingCacheTtl.value) || DEFAULT_SETTINGS.cacheTtlHours,
      enablePublicDataApis: settingPublicApis.checked,
      tavilyApiKey: settingTavilyKey.value.trim(),
      fallbackProvider,
      fallbackApiKey: settingFallbackApiKey.value.trim(),
      fallbackModel:
        settingFallbackModel.value.trim() ||
        (fallbackProvider !== 'none'
          ? DEFAULT_FALLBACK_MODELS[fallbackProvider]
          : DEFAULT_SETTINGS.fallbackModel),
    },
  });

  if (res?.ok && res.settings) {
    currentSettings = res.settings;
    populateModelSelect(availableModels, currentSettings.model, true);
    settingCustomModel.value = '';
  }

  closeSettings();

  if (activeJob && !lastIntel && !isFetching) {
    renderReadyToAnalyzeState(mainContent, {
      job: activeJob,
      hasApiKey: hasAnyConfiguredLlm(),
      onAnalyze: () =>
        void analyzeCompany(activeJob!.companyName, activeJob!.jobTitle, {
          location: activeJob!.location,
        }),
      onOpenSettings: openSettings,
      onLoadDemo: loadDemoReport,
    });
  } else if (!lastIntel && !isFetching) {
    showOnboarding();
  }
});

btnClearCache.addEventListener('click', async () => {
  await sendRuntimeMessage({ type: 'CLEAR_CACHE' });
  await refreshCacheStats();
});

// Listen for real-time job updates pushed from content scripts via background worker
chrome.runtime.onMessage.addListener((message: RuntimeMessage) => {
  if (message?.type === 'JOB_DETECTED') {
    // Only react if this update came from the currently active tab
    chrome.tabs
      .query({ active: true, lastFocusedWindow: true })
      .then(([activeTab]) => {
        if (!message.tabId || activeTab?.id === message.tabId) {
          applyDetectedJob(message.payload, true);
        }
      })
      .catch(() => {
        applyDetectedJob(message.payload, true);
      });
  }
});

// Re-sync whenever user switches tabs or finishes navigating in the active tab
chrome.tabs.onActivated.addListener(() => {
  void syncWithActiveTab(false);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'complete' || changeInfo.url) {
    chrome.tabs
      .query({ active: true, lastFocusedWindow: true })
      .then(([activeTab]) => {
        if (activeTab?.id === tabId) {
          void syncWithActiveTab(false);
        }
      })
      .catch(() => {});
  }
});

// Initialize Side Panel (never auto-runs on open; populates detected job and waits for Analyze)
async function init(): Promise<void> {
  await loadSettings();
  await syncWithActiveTab(false);
}

void init();
