import type {
  CompanyIntel,
  GeminiModelOption,
  GroundingSource,
  PerformanceRating,
} from '@/shared/types';
import {
  buildResearchPrompt,
  COMPANY_INTEL_RESPONSE_SCHEMA,
} from './gemini-schema';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

// Always invoke native fetch with globalThis as receiver to avoid
// "Illegal invocation" on WorkerGlobalScope in MV3 service workers.
const defaultFetch: typeof fetch = (input, init) => globalThis.fetch(input, init);

export interface GeminiFetchParams {
  apiKey: string;
  model: string;
  companyName: string;
  jobTitle: string;
  location?: string;
  extraLiveContext?: string;
  onSearchRestrictedContext?: () => Promise<{ contextText: string; sources: GroundingSource[]; sourceLabel?: string }>;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  now?: number;
}

interface GeminiRawResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
    };
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export async function fetchCompanyIntelFromGemini(
  params: GeminiFetchParams
): Promise<CompanyIntel> {
  const {
    apiKey,
    model,
    companyName,
    jobTitle,
    location,
    extraLiveContext,
    onSearchRestrictedContext,
    signal,
    fetchImpl = defaultFetch,
    now = Date.now(),
  } = params;

  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Gemini API key is not configured. Open Settings to add your key.');
  }

  const cleanModel = model.trim().replace(/^models\//, '') || 'gemini-2.5-flash';
  const todayIso = new Date(now).toISOString().slice(0, 10);

  let groundingMode: CompanyIntel['groundingMode'] = 'live_search';
  let groundingNote: string | undefined;
  let extraSources: GroundingSource[] = [];
  let extraSourceLabel: string | undefined;

  // Attempt 1: Google Search Grounding + Strict JSON Schema
  let response = await callGenerateContent({
    apiKey: cleanKey,
    model: cleanModel,
    prompt: buildResearchPrompt({
      companyName,
      jobTitle,
      location,
      todayIso,
      extraLiveContext,
      includeRawJsonReminder: false,
    }),
    useStrictSchema: true,
    useSearchGrounding: true,
    signal,
    fetchImpl,
  });

  // Fallback A: Some models reject combining tools + responseSchema with HTTP 400.
  // Fallback B: Free-tier keys/models may restrict google_search grounding (400/403/429).
  if (!response.ok && (response.status === 400 || response.status === 403 || response.status === 429)) {
    const errText = await response.text().catch(() => '');
    const isSearchRestricted =
      /google_search|search grounding|grounding|billing|tier|paid|not supported for this model|search tool/i.test(
        errText
      );
    const isSchemaToolConflict =
      !isSearchRestricted &&
      response.status === 400 &&
      /response_mime_type|responseMimeType|response_schema|responseSchema|controlled generation|json mode|tools/i.test(
        errText
      );

    if (isSchemaToolConflict) {
      response = await callGenerateContent({
        apiKey: cleanKey,
        model: cleanModel,
        prompt: buildResearchPrompt({
          companyName,
          jobTitle,
          location,
          todayIso,
          extraLiveContext,
          includeRawJsonReminder: true,
        }),
        useStrictSchema: false,
        useSearchGrounding: true,
        signal,
        fetchImpl,
      });
    } else if (isSearchRestricted) {
      let combinedContext = extraLiveContext ?? '';
      if (onSearchRestrictedContext) {
        const extra = await onSearchRestrictedContext();
        if (extra.contextText) {
          combinedContext = [combinedContext, extra.contextText].filter(Boolean).join('\n\n');
          extraSources = extra.sources;
          extraSourceLabel = extra.sourceLabel;
        }
      }

      const hasExternalLiveData = Boolean(combinedContext.trim());
      groundingMode = hasExternalLiveData ? 'hybrid_free_sources' : 'model_knowledge';
      groundingNote = hasExternalLiveData
        ? 'Gemini Search Grounding unavailable on free tier — supplemented with live public data & web search.'
        : 'Live Google Search Grounding is restricted on this free-tier key/model. Showing model knowledge — verify latest quarters, layoffs & news via the quick links below.';

      response = await callGenerateContent({
        apiKey: cleanKey,
        model: cleanModel,
        prompt: buildResearchPrompt({
          companyName,
          jobTitle,
          location,
          todayIso,
          extraLiveContext: combinedContext,
          includeRawJsonReminder: false,
        }),
        useStrictSchema: true,
        useSearchGrounding: false,
        signal,
        fetchImpl,
      });
    } else {
      throw new Error(formatApiError(response.status, errText, cleanModel));
    }
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(formatApiError(response.status, errText, cleanModel));
  }

  const data = (await response.json()) as GeminiRawResponse;
  if (data.error?.message) {
    throw new Error(`Gemini API error: ${data.error.message}`);
  }

  const candidate = data.candidates?.[0];
  const rawText = (candidate?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('\n')
    .trim();

  if (!rawText) {
    throw new Error(
      `Gemini returned an empty response (finishReason: ${candidate?.finishReason ?? 'unknown'}). Try refreshing or switching models.`
    );
  }

  const parsed = extractJsonObject(rawText);
  const groundingSources = [
    ...extractGroundingSources(candidate?.groundingMetadata),
    ...extraSources,
  ];

  const normalized = normalizeCompanyIntel(parsed, {
    fallbackCompany: companyName,
    fallbackRole: jobTitle || 'General Role',
    groundingSources,
    modelUsed: cleanModel,
    groundingMode,
    groundingNote,
    generatedAt: now,
  });

  if (extraSourceLabel) {
    normalized.dataSourcesUsed = [extraSourceLabel];
  }
  return normalized;
}

async function callGenerateContent(opts: {
  apiKey: string;
  model: string;
  prompt: string;
  useStrictSchema: boolean;
  useSearchGrounding: boolean;
  signal?: AbortSignal;
  fetchImpl: typeof fetch;
}): Promise<Response> {
  if (opts.signal?.aborted) {
    throw new DOMException('Request aborted by user', 'AbortError');
  }

  const endpoint = `${GEMINI_API_BASE}/models/${encodeURIComponent(
    opts.model
  )}:generateContent?key=${encodeURIComponent(opts.apiKey)}`;

  const generationConfig: Record<string, unknown> = {
    temperature: 0.2,
  };

  if (opts.useStrictSchema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = COMPANY_INTEL_RESPONSE_SCHEMA;
  }

  const body: Record<string, unknown> = {
    contents: [
      {
        role: 'user',
        parts: [{ text: opts.prompt }],
      },
    ],
    generationConfig,
  };

  if (opts.useSearchGrounding) {
    body.tools = [{ google_search: {} }];
  }

  const reqInit: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    ...(opts.signal ? { signal: opts.signal } : {}),
  };

  const doFetch = opts.fetchImpl;
  if (doFetch === globalThis.fetch) {
    return globalThis.fetch(endpoint, reqInit);
  }

  return doFetch(endpoint, reqInit);
}

export async function testGeminiModel(
  apiKey: string,
  model: string,
  fetchImpl: typeof fetch = defaultFetch
): Promise<{ ok: boolean; searchSupported: boolean; message: string }> {
  const cleanKey = apiKey.trim();
  const cleanModel = model.trim().replace(/^models\//, '');
  if (!cleanKey) {
    return { ok: false, searchSupported: false, message: 'Enter your Gemini API key first.' };
  }
  if (!cleanModel) {
    return { ok: false, searchSupported: false, message: 'Select a model first.' };
  }

  // Ping with google_search first
  const resWithSearch = await callGenerateContent({
    apiKey: cleanKey,
    model: cleanModel,
    prompt: 'Reply with the single word: OK',
    useStrictSchema: false,
    useSearchGrounding: true,
    fetchImpl,
  });

  if (resWithSearch.ok) {
    return {
      ok: true,
      searchSupported: true,
      message: `${cleanModel} works with Live Google Search Grounding!`,
    };
  }

  const errSearch = await resWithSearch.text().catch(() => '');

  // If 404 or auth error, don't bother testing without search
  if (resWithSearch.status === 401 || resWithSearch.status === 403 || resWithSearch.status === 404) {
    // Still check if 403 was specifically about google_search restriction
    if (resWithSearch.status !== 403 || !/search|grounding/i.test(errSearch)) {
      return {
        ok: false,
        searchSupported: false,
        message: formatApiError(resWithSearch.status, errSearch, cleanModel),
      };
    }
  }

  // Test without search grounding (free tier fallback)
  const resPlain = await callGenerateContent({
    apiKey: cleanKey,
    model: cleanModel,
    prompt: 'Reply with the single word: OK',
    useStrictSchema: false,
    useSearchGrounding: false,
    fetchImpl,
  });

  if (resPlain.ok) {
    return {
      ok: true,
      searchSupported: false,
      message: `${cleanModel} works in Free-Tier Model Knowledge mode (Live Search Grounding unavailable on this key/model).`,
    };
  }

  const errPlain = await resPlain.text().catch(() => '');
  return {
    ok: false,
    searchSupported: false,
    message: formatApiError(resPlain.status, errPlain, cleanModel),
  };
}

export async function listAvailableGeminiModels(
  apiKey: string,
  fetchImpl: typeof fetch = defaultFetch
): Promise<GeminiModelOption[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Enter your Gemini API key first.');
  }

  const modelsUrl = `${GEMINI_API_BASE}/models?key=${encodeURIComponent(cleanKey)}&pageSize=100`;
  const res =
    fetchImpl === globalThis.fetch
      ? await globalThis.fetch(modelsUrl)
      : await fetchImpl(modelsUrl);

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(formatApiError(res.status, errText, 'models'));
  }

  const data = (await res.json()) as {
    models?: Array<{
      name?: string;
      displayName?: string;
      supportedGenerationMethods?: string[];
    }>;
  };

  const models = (data.models ?? [])
    .filter((m) => {
      const id = (m.name ?? '').replace(/^models\//, '');
      const methods = m.supportedGenerationMethods ?? [];
      return (
        id.startsWith('gemini-') &&
        methods.includes('generateContent') &&
        !/embedding|imagen|veo|tts|audio|live|aqa|image|robotics|computer-use|learnlm|nano|customtools/i.test(
          id
        )
      );
    })
    .map((m) => {
      const id = (m.name ?? '').replace(/^models\//, '');
      return {
        id,
        displayName: m.displayName ? `${m.displayName} (${id})` : id,
      };
    });

  // Rank stable Flash models first (fastest + widest Google Search Grounding support),
  // followed by Pro models, then other Gemini models.
  models.sort((a, b) => rankModelForSearch(b.id) - rankModelForSearch(a.id) || b.id.localeCompare(a.id));
  return models;
}

export function rankModelForSearch(modelId: string): number {
  const id = modelId.toLowerCase();
  let score = 0;

  if (id.includes('flash') && !id.includes('lite')) score += 100;
  else if (id.includes('flash-lite')) score += 80;
  else if (id.includes('pro')) score += 60;
  else score += 20;

  // Prefer stable releases over preview / experimental / dated snapshots
  if (!id.includes('preview') && !id.includes('exp') && !/-\d{2}-\d{2}/.test(id)) {
    score += 25;
  }

  // Slight boost for newer major/minor versions (e.g. 3.8 > 2.5 > 2.0)
  const verMatch = id.match(/^gemini-(\d+(?:\.\d+)?)/);
  if (verMatch) {
    const ver = Number.parseFloat(verMatch[1]);
    if (Number.isFinite(ver)) {
      score += Math.min(ver * 3, 15);
    }
  }

  return score;
}

export function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();

  // Direct parse first
  try {
    const direct = JSON.parse(trimmed);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Try extracting fenced block or outermost braces
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    try {
      const fenced = JSON.parse(fenceMatch[1].trim());
      if (fenced && typeof fenced === 'object' && !Array.isArray(fenced)) {
        return fenced as Record<string, unknown>;
      }
    } catch {
      // Fall through to brace scan
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const sliced = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
        return sliced as Record<string, unknown>;
      }
    } catch {
      // Fall through to error
    }
  }

  throw new Error('Could not parse structured JSON from Gemini response. Try refreshing.');
}

export function extractGroundingSources(
  metadata?: {
    groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
  }
): GroundingSource[] {
  const chunks = metadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const chunk of chunks) {
    const url = chunk.web?.uri?.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    sources.push({
      title: chunk.web?.title?.trim() || safeHostname(url),
      url,
    });
    if (sources.length >= 12) break;
  }

  return sources;
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Web Source';
  }
}

function formatApiError(status: number, bodyText: string, model: string): string {
  let detail = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    detail = parsed.error?.message ?? '';
  } catch {
    detail = bodyText.slice(0, 180);
  }

  if (status === 401 || status === 403) {
    return `Invalid or unauthorized Gemini API key (${status}). ${detail}`.trim();
  }
  if (status === 404) {
    const reason = detail ? ` (${detail})` : '';
    return `Model "${model}" is not available for your API key${reason}. Open Settings → "Load available models" and pick a Flash model (e.g. gemini-2.5-flash or gemini-3.8-flash).`;
  }
  if (status === 429) {
    const reason = detail ? ` (${detail})` : '';
    return `Gemini API rate limit or quota exceeded (429)${reason}. Wait a moment or check your Google AI Studio quota.`;
  }
  return `Gemini API error (${status}): ${detail || 'Request failed.'}`;
}

export function normalizeCompanyIntel(
  raw: Record<string, unknown>,
  ctx: {
    fallbackCompany: string;
    fallbackRole: string;
    groundingSources: GroundingSource[];
    modelUsed: string;
    groundingMode?: CompanyIntel['groundingMode'];
    groundingNote?: string;
    generatedAt: number;
  }
): CompanyIntel {
  const asObj = (v: unknown): Record<string, unknown> =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : {};
  const asStr = (v: unknown, fallback = ''): string =>
    typeof v === 'string' && v.trim() ? v.trim() : fallback;
  const asStrArr = (v: unknown): string[] =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
      : [];

  const bm = asObj(raw.businessModel);
  const pr = asObj(raw.productsAndRevenue);
  const own = asObj(raw.ownership);
  const perf = asObj(raw.performance12m);
  const qp = asObj(raw.quarterlyPerformance);
  const inno = asObj(raw.innovationOutlook);
  const gd = asObj(raw.glassdoor);
  const lvl = asObj(raw.levelsFyiSalary);
  const lvlUs = asObj(lvl.usa);
  const lvlCa = asObj(lvl.canada);
  const lay = asObj(raw.layoffs12m);

  const validRatings: PerformanceRating[] = [
    'Rapidly Growing',
    'Good',
    'Average',
    'Worsening',
    'Bad',
  ];
  const rawRating = asStr(perf.rating, 'Average') as PerformanceRating;
  const rating: PerformanceRating = validRatings.includes(rawRating)
    ? rawRating
    : 'Average';

  const validSignals = ['Strong', 'Solid', 'Mixed', 'Cautious'] as const;
  const rawSignal = asStr(raw.worthApplyingSignal, 'Solid');
  const worthApplyingSignal = (validSignals as readonly string[]).includes(rawSignal)
    ? (rawSignal as CompanyIntel['worthApplyingSignal'])
    : 'Solid';

  const validBmTypes = ['B2B', 'B2C', 'B2B2C', 'Mix'] as const;
  const rawBmType = asStr(bm.type, 'Mix');
  const bmType = (validBmTypes as readonly string[]).includes(rawBmType)
    ? (rawBmType as CompanyIntel['businessModel']['type'])
    : 'Mix';

  const validOwn = ['Public', 'Private', 'Subsidiary', 'Unknown'] as const;
  const rawOwn = asStr(own.status, 'Unknown');
  const ownStatus = (validOwn as readonly string[]).includes(rawOwn)
    ? (rawOwn as CompanyIntel['ownership']['status'])
    : 'Unknown';

  const validLayoff = [
    'None Reported',
    'Minor / Targeted',
    'Major Layoffs',
    'Unknown',
  ] as const;
  const rawLayoff = asStr(lay.status, 'Unknown');
  const layoffStatus = (validLayoff as readonly string[]).includes(rawLayoff)
    ? (rawLayoff as CompanyIntel['layoffs12m']['status'])
    : 'Unknown';

  const indicators = Array.isArray(perf.indicators)
    ? perf.indicators
        .map((item) => {
          const obj = asObj(item);
          const sent = asStr(obj.sentiment, 'neutral');
          const sentiment: CompanyIntel['performance12m']['indicators'][number]['sentiment'] =
            sent === 'positive' || sent === 'negative' || sent === 'neutral'
              ? sent
              : 'neutral';
          return {
            label: asStr(obj.label),
            value: asStr(obj.value),
            sentiment,
          };
        })
        .filter((i) => i.label && i.value)
    : [];

  const quarters = Array.isArray(qp.quarters)
    ? qp.quarters
        .map((q) => {
          const obj = asObj(q);
          return {
            quarter: asStr(obj.quarter),
            revenue: asStr(obj.revenue, 'N/A'),
            yoyChange: asStr(obj.yoyChange, 'N/A'),
            epsOrProfit: asStr(obj.epsOrProfit, 'N/A'),
            highlight: asStr(obj.highlight),
          };
        })
        .filter((q) => q.quarter)
        .slice(0, 4)
    : [];

  const recentReleases12m = Array.isArray(raw.recentReleases12m)
    ? raw.recentReleases12m
        .map((r) => {
          const obj = asObj(r);
          return {
            name: asStr(obj.name),
            date: asStr(obj.date, 'Last 12m'),
            summary: asStr(obj.summary),
          };
        })
        .filter((r) => r.name)
        .slice(0, 5)
    : [];

  const layoffEvents = Array.isArray(lay.events)
    ? lay.events
        .map((e) => {
          const obj = asObj(e);
          return {
            date: asStr(obj.date, 'Last 12m'),
            scale: asStr(obj.scale, 'Unspecified'),
            details: asStr(obj.details),
          };
        })
        .filter((e) => e.details || e.scale !== 'Unspecified')
    : [];

  const topNews12m = Array.isArray(raw.topNews12m)
    ? raw.topNews12m
        .map((n) => {
          const obj = asObj(n);
          const url = asStr(obj.url);
          return {
            headline: asStr(obj.headline),
            date: asStr(obj.date, 'Last 12m'),
            source: asStr(obj.source, 'News'),
            url: url && /^https?:\/\//i.test(url) ? url : undefined,
            whyItMatters: asStr(obj.whyItMatters),
          };
        })
        .filter((n) => n.headline)
        .slice(0, 3)
    : [];

  return {
    companyName: asStr(raw.companyName, ctx.fallbackCompany),
    roleAnalyzed: asStr(raw.roleAnalyzed, ctx.fallbackRole),
    oneLineSummary: asStr(
      raw.oneLineSummary,
      `Company briefing for ${ctx.fallbackCompany}.`
    ),
    worthApplyingSignal,
    worthApplyingReason: asStr(raw.worthApplyingReason),
    businessModel: {
      type: bmType,
      mixDetails: asStr(bm.mixDetails) || undefined,
      explanation: asStr(bm.explanation, 'Business model details not specified.'),
    },
    productsAndRevenue: {
      coreProducts: asStrArr(pr.coreProducts),
      howTheyMakeMoney: asStr(
        pr.howTheyMakeMoney,
        'Revenue model details not publicly disclosed.'
      ),
    },
    ownership: {
      status: ownStatus,
      ticker: asStr(own.ticker) || undefined,
      details: asStr(own.details, 'Ownership details not publicly disclosed.'),
    },
    performance12m: {
      rating,
      summary: asStr(
        perf.summary,
        'Limited public performance data available for the past 12 months.'
      ),
      indicators,
    },
    quarterlyPerformance: {
      available: Boolean(qp.available) && quarters.length > 0,
      summary: asStr(qp.summary) || undefined,
      quarters,
    },
    recentReleases12m,
    innovationOutlook: {
      summary: asStr(
        inno.summary,
        'No detailed public innovation roadmap found.'
      ),
      themes: asStrArr(inno.themes),
      sources: asStrArr(inno.sources),
    },
    glassdoor: {
      rating: asStr(gd.rating, 'Not reported'),
      reviewCount: asStr(gd.reviewCount) || undefined,
      recommendToFriend: asStr(gd.recommendToFriend) || undefined,
      ceoApproval: asStr(gd.ceoApproval) || undefined,
      pros: asStrArr(gd.pros),
      cons: asStrArr(gd.cons),
      summary: asStr(gd.summary, 'Glassdoor review summary unavailable.'),
    },
    levelsFyiSalary: {
      roleMatched: asStr(lvl.roleMatched, ctx.fallbackRole),
      usa: {
        available: Boolean(lvlUs.available),
        totalCompRange: asStr(
          lvlUs.totalCompRange,
          'Not reported on Levels.fyi'
        ),
        baseSalary: asStr(lvlUs.baseSalary) || undefined,
        equityAndBonus: asStr(lvlUs.equityAndBonus) || undefined,
        notes: asStr(lvlUs.notes, ''),
      },
      canada: {
        available: Boolean(lvlCa.available),
        totalCompRange: asStr(
          lvlCa.totalCompRange,
          'Not reported on Levels.fyi'
        ),
        baseSalary: asStr(lvlCa.baseSalary) || undefined,
        equityAndBonus: asStr(lvlCa.equityAndBonus) || undefined,
        notes: asStr(lvlCa.notes, ''),
      },
      dataNote: asStr(lvl.dataNote, ''),
    },
    layoffs12m: {
      status: layoffStatus,
      summary: asStr(lay.summary, 'No layoff information found.'),
      events: layoffEvents,
    },
    topNews12m,
    groundingSources: ctx.groundingSources,
    generatedAt: ctx.generatedAt,
    modelUsed: ctx.modelUsed,
    groundingMode: ctx.groundingMode ?? 'live_search',
    groundingNote: ctx.groundingNote,
    fromCache: false,
  };
}
