import type {
  CompanyIntel,
  FallbackLlmProvider,
  GroundingSource,
} from '@/shared/types';
import {
  extractJsonObject,
  normalizeCompanyIntel,
} from './gemini-client';
import { buildResearchPrompt } from './gemini-schema';

export interface FallbackLlmParams {
  provider: Exclude<FallbackLlmProvider, 'none'>;
  apiKey: string;
  model: string;
  companyName: string;
  jobTitle: string;
  location?: string;
  extraLiveContext?: string;
  groundingSources: GroundingSource[];
  dataSourcesUsed: string[];
  failoverReason?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  now?: number;
}

const PROVIDER_ENDPOINTS: Record<Exclude<FallbackLlmProvider, 'none'>, string> = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
};

const PROVIDER_LABELS: Record<Exclude<FallbackLlmProvider, 'none'>, string> = {
  groq: 'Groq',
  openrouter: 'OpenRouter',
};

export async function fetchCompanyIntelFromFallbackLlm(
  params: FallbackLlmParams
): Promise<CompanyIntel> {
  const {
    provider,
    apiKey,
    model,
    companyName,
    jobTitle,
    location,
    extraLiveContext,
    groundingSources,
    dataSourcesUsed,
    failoverReason,
    signal,
    fetchImpl,
    now = Date.now(),
  } = params;

  if (signal?.aborted) {
    throw new DOMException('Request aborted by user', 'AbortError');
  }

  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error(`Fallback ${PROVIDER_LABELS[provider]} API key is empty.`);
  }

  const cleanModel =
    model.trim() ||
    (provider === 'groq'
      ? 'llama-3.3-70b-versatile'
      : 'meta-llama/llama-3.3-70b-instruct:free');

  const todayIso = new Date(now).toISOString().slice(0, 10);
  const prompt = buildResearchPrompt({
    companyName,
    jobTitle,
    location,
    todayIso,
    extraLiveContext,
    includeRawJsonReminder: true,
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cleanKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://job-intel-extension.local';
    headers['X-Title'] = 'Job Intel Extension';
  }

  const doFetch =
    !fetchImpl || fetchImpl === globalThis.fetch
      ? (u: string, init: RequestInit) => globalThis.fetch(u, init)
      : fetchImpl;

  const res = await doFetch(PROVIDER_ENDPOINTS[provider], {
    method: 'POST',
    headers,
    ...(signal ? { signal } : {}),
    body: JSON.stringify({
      model: cleanModel,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a precise company research assistant. Output ONLY valid JSON matching the requested schema.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `${PROVIDER_LABELS[provider]} fallback failed (${res.status}): ${errText.slice(0, 180)}`
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim() ?? '';
  if (!content) {
    throw new Error(`${PROVIDER_LABELS[provider]} returned an empty response.`);
  }

  const parsed = extractJsonObject(content);
  const hasLiveData = Boolean(extraLiveContext?.trim());
  const noteParts: string[] = [];
  if (failoverReason) noteParts.push(failoverReason);
  noteParts.push(
    hasLiveData
      ? `Synthesized via ${PROVIDER_LABELS[provider]} using live data (${dataSourcesUsed.join(', ')}).`
      : `Synthesized via ${PROVIDER_LABELS[provider]} (add a free Tavily key in Settings for full web search during failover).`
  );

  const normalized = normalizeCompanyIntel(parsed, {
    fallbackCompany: companyName,
    fallbackRole: jobTitle || 'General Role',
    groundingSources,
    modelUsed: `${PROVIDER_LABELS[provider]} · ${cleanModel}`,
    groundingMode: hasLiveData ? 'hybrid_free_sources' : 'model_knowledge',
    groundingNote: noteParts.join(' '),
    generatedAt: now,
  });

  return {
    ...normalized,
    dataSourcesUsed: [...dataSourcesUsed, PROVIDER_LABELS[provider]],
  };
}
