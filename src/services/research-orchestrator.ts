import type {
  CompanyIntel,
  ExtensionSettings,
  GroundingSource,
  PerformanceRating,
} from '@/shared/types';
import { fetchCompanyIntelFromFallbackLlm } from './fallback-llm';
import { fetchCompanyIntelFromGemini } from './gemini-client';
import {
  formatPublicDataContextBlock,
  gatherFreePublicLiveData,
  type PublicLiveData,
} from './public-data';
import { gatherTavilyWebContext } from './tavily-client';

export interface ResearchRequest {
  companyName: string;
  jobTitle: string;
  location?: string;
}

export interface OrchestratorDeps {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  now?: number;
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  return err instanceof Error && err.name === 'AbortError';
}

function dedupeSources(sources: GroundingSource[]): GroundingSource[] {
  const seen = new Set<string>();
  const out: GroundingSource[] = [];
  for (const s of sources) {
    if (!s.url || seen.has(s.url)) continue;
    seen.add(s.url);
    out.push(s);
    if (out.length >= 15) break;
  }
  return out;
}

function enrichIntelWithVerifiedPublicData(
  intel: CompanyIntel,
  publicData: PublicLiveData | null
): CompanyIntel {
  if (!publicData) return intel;

  const mergedSources = dedupeSources([
    ...intel.groundingSources,
    ...publicData.sources,
  ]);
  const usedSet = new Set<string>([
    ...(intel.dataSourcesUsed ?? []),
    ...publicData.sourcesUsed,
  ]);
  if (intel.groundingMode === 'live_search') {
    usedSet.add('Gemini Search');
  }

  const next: CompanyIntel = {
    ...intel,
    groundingSources: mergedSources,
    dataSourcesUsed: Array.from(usedSet),
  };

  // Fill ticker if Yahoo confirmed public equity and LLM omitted it
  if (publicData.yahoo && next.ownership.status === 'Unknown') {
    next.ownership = {
      status: 'Public',
      ticker: `${publicData.yahoo.ticker}${publicData.yahoo.exchange ? ` (${publicData.yahoo.exchange})` : ''}`,
      details: `${publicData.yahoo.companyName} — publicly traded${publicData.yahoo.sector ? ` in ${publicData.yahoo.sector}` : ''}.`,
    };
  }

  // Prefer verified official SEC EDGAR 4-quarter filings when available
  if (publicData.secQuarters.length > 0 && !next.quarterlyPerformance.available) {
    next.quarterlyPerformance = {
      available: true,
      summary: `Official quarterly figures sourced directly from SEC EDGAR filings (${publicData.secEntityName ?? next.companyName}).`,
      quarters: publicData.secQuarters,
    };
  }

  return next;
}

export function buildPublicOnlySnapshot(
  req: ResearchRequest,
  publicData: PublicLiveData,
  llmErrorReason: string,
  now: number
): CompanyIntel {
  const y = publicData.yahoo;
  const pct = y?.priceChange12mPct;

  let rating: PerformanceRating = 'Average';
  if (typeof pct === 'number') {
    if (pct >= 25) rating = 'Rapidly Growing';
    else if (pct >= 5) rating = 'Good';
    else if (pct <= -25) rating = 'Bad';
    else if (pct <= -10) rating = 'Worsening';
  }

  const indicators: CompanyIntel['performance12m']['indicators'] = [];
  if (typeof y?.currentPrice === 'number') {
    indicators.push({
      label: 'Stock Price',
      value: `${y.currentPrice.toFixed(2)} ${y.currency}`,
      sentiment: 'neutral',
    });
  }
  if (typeof pct === 'number') {
    indicators.push({
      label: '12M Stock Return',
      value: `${pct >= 0 ? '+' : ''}${pct}%`,
      sentiment: pct >= 5 ? 'positive' : pct <= -10 ? 'negative' : 'neutral',
    });
  }
  if (publicData.secQuarters.length > 0) {
    const latestQ = publicData.secQuarters[publicData.secQuarters.length - 1];
    indicators.push({
      label: `Latest Quarter (${latestQ.quarter})`,
      value: `${latestQ.revenue} (${latestQ.yoyChange})`,
      sentiment: latestQ.yoyChange.startsWith('+') ? 'positive' : 'neutral',
    });
  }

  const layoffStatus: CompanyIntel['layoffs12m']['status'] =
    publicData.layoffNews.length > 0 ? 'Minor / Targeted' : 'None Reported';

  return {
    companyName: y?.companyName || req.companyName,
    roleAnalyzed: req.jobTitle || 'General Role',
    oneLineSummary: y
      ? `Public company (${y.ticker}) in ${[y.sector, y.industry].filter(Boolean).join(' / ') || 'public markets'}. Showing live Yahoo Finance, SEC EDGAR & Google News snapshot while AI quota is unavailable.`
      : `Live Google News & public data snapshot for ${req.companyName} while AI quota is unavailable.`,
    worthApplyingSignal:
      typeof pct === 'number' && pct >= 10
        ? 'Solid'
        : publicData.layoffNews.length > 0
          ? 'Cautious'
          : 'Mixed',
    worthApplyingReason:
      'Generated directly from free public APIs (zero AI calls). Retry later or configure a free Groq/OpenRouter fallback key in Settings for full AI synthesis.',
    businessModel: {
      type: 'Mix',
      explanation: y?.industry
        ? `Industry classification: ${y.industry}${y.sector ? ` (${y.sector})` : ''}. Full AI breakdown unavailable while quota is exhausted.`
        : 'AI quota reached — add a free Groq/OpenRouter fallback key in Settings for full business model analysis.',
    },
    productsAndRevenue: {
      coreProducts: y?.industry ? [y.industry] : [],
      howTheyMakeMoney:
        'Full product & monetization analysis requires an available AI provider (Gemini, Groq, or OpenRouter).',
    },
    ownership: y
      ? {
          status: 'Public',
          ticker: `${y.ticker}${y.exchange ? ` (${y.exchange})` : ''}`,
          details: `Verified via Yahoo Finance${y.sector ? ` · ${y.sector}` : ''}.`,
        }
      : {
          status: 'Private',
          details: 'No matching major public equity ticker found on Yahoo Finance (likely private or subsidiary).',
        },
    performance12m: {
      rating,
      summary: y
        ? `Based on live market & SEC filings: ${y.ticker} moved ${typeof pct === 'number' ? `${pct >= 0 ? '+' : ''}${pct}%` : 'N/A'} over the past 12 months.`
        : 'Limited public financial filings available (private company). Check live news below.',
      indicators,
    },
    quarterlyPerformance: {
      available: publicData.secQuarters.length > 0,
      summary:
        publicData.secQuarters.length > 0
          ? `Official last ${publicData.secQuarters.length} quarters pulled directly from SEC EDGAR XBRL filings.`
          : y
            ? 'No US SEC XBRL quarterly filings found for this ticker (e.g. non-US primary filer).'
            : 'Private company — no public quarterly SEC filings.',
      quarters: publicData.secQuarters,
    },
    recentReleases12m: [],
    innovationOutlook: {
      summary:
        'AI synthesis paused due to API rate/quota limit. Review the live news items below or add a free Groq/OpenRouter fallback key in Settings.',
      themes: y?.industry ? [y.industry] : [],
      sources: publicData.sourcesUsed,
    },
    glassdoor: {
      rating: 'Check link ↗',
      pros: [],
      cons: [],
      summary: 'Use the "View Glassdoor ↗" link above to inspect employee reviews directly.',
    },
    levelsFyiSalary: {
      roleMatched: req.jobTitle || 'General Role',
      usa: {
        available: false,
        totalCompRange: 'Check Levels.fyi ↗',
        notes: 'Click "Open Levels.fyi ↗" above for live US comp.',
      },
      canada: {
        available: false,
        totalCompRange: 'Check Levels.fyi ↗',
        notes: 'Click "Open Levels.fyi ↗" above for live Canada comp.',
      },
      dataNote:
        'Live public-data snapshot (AI quota reached). Add a free Groq/OpenRouter + Tavily key in Settings for automated salary synthesis.',
    },
    layoffs12m: {
      status: layoffStatus,
      summary:
        publicData.layoffNews.length > 0
          ? `Found ${publicData.layoffNews.length} recent news item(s) mentioning layoffs in the last 12 months — verify details below.`
          : 'No layoff headlines detected in Google News RSS scan over the last 12 months.',
      events: publicData.layoffNews.map((n) => ({
        date: n.pubDate,
        scale: n.source,
        details: n.title,
      })),
    },
    topNews12m: publicData.googleNews.slice(0, 3).map((n) => ({
      headline: n.title,
      date: n.pubDate,
      source: n.source,
      url: n.link || undefined,
      whyItMatters: 'Live headline from Google News RSS (last 12 months).',
    })),
    groundingSources: publicData.sources,
    generatedAt: now,
    modelUsed: 'Free Public APIs (No AI)',
    groundingMode: 'public_snapshot',
    groundingNote: `AI quota unavailable (${llmErrorReason}). Showing live Yahoo Finance, SEC EDGAR & Google News data directly.`,
    dataSourcesUsed: publicData.sourcesUsed,
    fromCache: false,
  };
}

export async function researchCompanyIntel(
  settings: ExtensionSettings,
  req: ResearchRequest,
  deps: OrchestratorDeps = {}
): Promise<CompanyIntel> {
  const { fetchImpl, signal, now = Date.now() } = deps;
  if (signal?.aborted) {
    throw new DOMException('Request aborted by user', 'AbortError');
  }
  const hasGeminiKey = Boolean(settings.apiKey.trim());
  const hasFallbackLlm =
    settings.fallbackProvider !== 'none' && Boolean(settings.fallbackApiKey.trim());

  // 1. Gather zero-cost live public signals (Yahoo Finance + SEC EDGAR + Google News RSS)
  const publicData = settings.enablePublicDataApis
    ? await gatherFreePublicLiveData(req.companyName, fetchImpl, signal)
    : null;

  if (signal?.aborted) {
    throw new DOMException('Request aborted by user', 'AbortError');
  }

  const publicContextText = publicData ? formatPublicDataContextBlock(publicData) : '';
  const hasUsablePublicData = Boolean(
    publicData &&
      (publicData.yahoo || publicData.secQuarters.length > 0 || publicData.googleNews.length > 0)
  );

  // Lazy Tavily fetcher (only invoked if Gemini search grounding is restricted or we fail over)
  let tavilyPromise: ReturnType<typeof gatherTavilyWebContext> | null = null;
  const getTavilyOnce = () => {
    if (!tavilyPromise) {
      tavilyPromise = gatherTavilyWebContext({
        apiKey: settings.tavilyApiKey,
        companyName: req.companyName,
        jobTitle: req.jobTitle,
        signal,
        fetchImpl,
      });
    }
    return tavilyPromise;
  };

  let geminiErrorMsg = '';

  // 2. Primary Provider: Gemini
  if (hasGeminiKey) {
    try {
      const intel = await fetchCompanyIntelFromGemini({
        apiKey: settings.apiKey,
        model: settings.model,
        companyName: req.companyName,
        jobTitle: req.jobTitle,
        location: req.location,
        extraLiveContext: publicContextText || undefined,
        onSearchRestrictedContext: settings.tavilyApiKey.trim()
          ? async () => {
              const tav = await getTavilyOnce();
              return {
                contextText: tav.contextText,
                sources: tav.sources,
                sourceLabel: tav.contextText ? 'Tavily Search' : undefined,
              };
            }
          : undefined,
        signal,
        fetchImpl,
        now,
      });

      return enrichIntelWithVerifiedPublicData(intel, publicData);
    } catch (err: unknown) {
      if (isAbortError(err, signal)) throw err;
      geminiErrorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  if (signal?.aborted) {
    throw new DOMException('Request aborted by user', 'AbortError');
  }

  // 3. Automatic Failover LLM: Groq or OpenRouter (+ Tavily + Free Public APIs)
  if (hasFallbackLlm && settings.fallbackProvider !== 'none') {
    const tav = settings.tavilyApiKey.trim()
      ? await getTavilyOnce()
      : { contextText: '', sources: [] };

    if (signal?.aborted) {
      throw new DOMException('Request aborted by user', 'AbortError');
    }

    const combinedContext = [publicContextText, tav.contextText]
      .filter(Boolean)
      .join('\n\n');
    const combinedSources = dedupeSources([
      ...(publicData?.sources ?? []),
      ...tav.sources,
    ]);
    const sourcesUsed = [
      ...(publicData?.sourcesUsed ?? []),
      ...(tav.contextText ? ['Tavily Search'] : []),
    ];

    try {
      const fallbackIntel = await fetchCompanyIntelFromFallbackLlm({
        provider: settings.fallbackProvider,
        apiKey: settings.fallbackApiKey,
        model: settings.fallbackModel,
        companyName: req.companyName,
        jobTitle: req.jobTitle,
        location: req.location,
        extraLiveContext: combinedContext || undefined,
        groundingSources: combinedSources,
        dataSourcesUsed: sourcesUsed,
        failoverReason: geminiErrorMsg
          ? `Gemini unavailable (${geminiErrorMsg.slice(0, 90)}) — switched to fallback.`
          : undefined,
        signal,
        fetchImpl,
        now,
      });

      return enrichIntelWithVerifiedPublicData(fallbackIntel, publicData);
    } catch (fallbackErr: unknown) {
      if (isAbortError(fallbackErr, signal)) throw fallbackErr;
      const fbMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
      geminiErrorMsg = geminiErrorMsg
        ? `${geminiErrorMsg} | Fallback failed: ${fbMsg}`
        : fbMsg;
    }
  }

  // 4. Zero-LLM Emergency Live Public Snapshot (if Gemini hit 429/error & we have live public data)
  if ((hasGeminiKey || hasFallbackLlm) && hasUsablePublicData && publicData) {
    return buildPublicOnlySnapshot(
      req,
      publicData,
      geminiErrorMsg || 'Rate limit reached',
      now
    );
  }

  // If no keys configured at all, let UI show clean API-key onboarding
  if (!hasGeminiKey && !hasFallbackLlm) {
    const err = new Error(
      'Add your Gemini API key (or a free Groq/OpenRouter key) in Settings to fetch company intelligence.'
    ) as Error & { code?: string };
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  throw new Error(geminiErrorMsg || 'Failed to fetch company intel.');
}
