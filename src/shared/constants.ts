import type { ExtensionSettings, GeminiModelOption } from './types';

export const DEFAULT_MODELS: GeminiModelOption[] = [
  { id: 'gemini-3.8-flash', displayName: 'Gemini 3.8 Flash (Fast + Grounded)' },
  { id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash (Balanced)' },
  { id: 'gemini-2.5-pro', displayName: 'Gemini 2.5 Pro (Deep Research)' },
  { id: 'gemini-3-flash-preview', displayName: 'Gemini 3 Flash Preview' },
];

export const DEFAULT_FALLBACK_MODELS: Record<'groq' | 'openrouter', string> = {
  groq: 'llama-3.3-70b-versatile',
  openrouter: 'meta-llama/llama-3.3-70b-instruct:free',
};

export const DEFAULT_SETTINGS: ExtensionSettings = {
  apiKey: '',
  model: 'gemini-2.5-flash',
  autoAnalyze: false, // Free-tier friendly default: click Analyze for jobs you care about
  cacheTtlHours: 168, // 7 days
  enablePublicDataApis: true,
  tavilyApiKey: '',
  fallbackProvider: 'none',
  fallbackApiKey: '',
  fallbackModel: 'llama-3.3-70b-versatile',
};

export const STORAGE_KEYS = {
  SETTINGS: 'job_intel_settings',
  CACHE_INDEX: 'job_intel_cache_index',
  CACHE_PREFIX: 'job_intel_cache:',
  LAST_JOB_BY_TAB: 'job_intel_tab_jobs',
} as const;

export const MAX_CACHE_ENTRIES = 60;

export const SITE_LABELS: Record<string, string> = {
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  builtin: 'Built In',
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  ashby: 'Ashby',
  workday: 'Workday',
  wellfound: 'Wellfound',
  glassdoor: 'Glassdoor',
  generic: 'Job Board',
  manual: 'Manual Lookup',
};
