import type { GroundingSource, QuarterMetrics } from '@/shared/types';

export interface YahooFinanceSnapshot {
  ticker: string;
  exchange: string;
  companyName: string;
  sector?: string;
  industry?: string;
  currency: string;
  currentPrice?: number;
  priceChange12mPct?: number;
  high52w?: number;
  low52w?: number;
}

export interface RssNewsItem {
  title: string;
  link: string;
  pubDate: string;
  source: string;
}

export interface PublicLiveData {
  yahoo?: YahooFinanceSnapshot;
  secQuarters: QuarterMetrics[];
  secEntityName?: string;
  googleNews: RssNewsItem[];
  layoffNews: RssNewsItem[];
  sources: GroundingSource[];
  sourcesUsed: string[];
}

const SEC_REVENUE_TAGS = [
  'RevenueFromContractWithCustomerExcludingAssessedTax',
  'Revenues',
  'SalesRevenueNet',
  'RevenueFromContractWithCustomerIncludingAssessedTax',
  'SalesRevenueGoodsNet',
  'RevenuesNetOfInterestExpense',
];

let cachedSecTickers: Map<string, { cik: string; title: string }> | null = null;

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 7000,
  fetchImpl?: typeof fetch,
  parentSignal?: AbortSignal
): Promise<Response> {
  if (parentSignal?.aborted) {
    throw new DOMException('Request aborted by user', 'AbortError');
  }
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  parentSignal?.addEventListener('abort', onParentAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const reqInit: RequestInit = { ...init, signal: controller.signal };
    if (!fetchImpl || fetchImpl === globalThis.fetch) {
      return await globalThis.fetch(url, reqInit);
    }
    return await fetchImpl(url, reqInit);
  } finally {
    clearTimeout(timer);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

function normalizeCompanyForMatch(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(inc|inc\.|corp|corp\.|corporation|llc|ltd|ltd\.|co|co\.|plc|group|holdings|technologies|technology|software|platforms)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isLikelyCompanyMatch(targetCompany: string, candidateName: string): boolean {
  const target = normalizeCompanyForMatch(targetCompany);
  const cand = normalizeCompanyForMatch(candidateName);
  if (!target || !cand) return false;
  if (target === cand) return true;

  const targetTokens = target.split(' ').filter(Boolean);
  const candTokens = cand.split(' ').filter(Boolean);
  if (targetTokens.length === 0 || candTokens.length === 0) return false;

  // For single-word names like "Shopify" or "Stripe", require exact first-token match
  // to avoid false positives like "Stripe" matching unrelated companies.
  if (targetTokens.length === 1) {
    return candTokens[0] === targetTokens[0];
  }

  // Multi-word: all target tokens must appear in candidate
  return targetTokens.every((t) => candTokens.includes(t));
}

export async function fetchYahooCompanySnapshot(
  companyName: string,
  fetchImpl?: typeof fetch,
  signal?: AbortSignal
): Promise<YahooFinanceSnapshot | undefined> {
  try {
    const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
      companyName
    )}&quotesCount=6&newsCount=0`;
    const res = await fetchWithTimeout(searchUrl, { headers: { Accept: 'application/json' } }, 6000, fetchImpl, signal);
    if (!res.ok) return undefined;

    const data = (await res.json()) as {
      quotes?: Array<{
        symbol?: string;
        quoteType?: string;
        shortname?: string;
        longname?: string;
        exchDisp?: string;
        exchange?: string;
        sector?: string;
        industry?: string;
      }>;
    };

    const equity = (data.quotes ?? []).find((q) => {
      if (q.quoteType !== 'EQUITY' || !q.symbol) return false;
      // Prefer primary US/Canadian exchanges (skip OTC pink sheets with .F / .DE unless exact)
      const name = q.longname || q.shortname || '';
      return isLikelyCompanyMatch(companyName, name);
    });

    if (!equity?.symbol) return undefined;

    const snapshot: YahooFinanceSnapshot = {
      ticker: equity.symbol,
      exchange: equity.exchDisp || equity.exchange || '',
      companyName: equity.longname || equity.shortname || companyName,
      sector: equity.sector,
      industry: equity.industry,
      currency: 'USD',
    };

    // Fetch 1-year monthly chart for accurate 12m stock performance
    const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      equity.symbol
    )}?range=1y&interval=1mo`;
    const chartRes = await fetchWithTimeout(chartUrl, { headers: { Accept: 'application/json' } }, 6000, fetchImpl, signal);
    if (chartRes.ok) {
      const chartData = (await chartRes.json()) as {
        chart?: {
          result?: Array<{
            meta?: {
              currency?: string;
              regularMarketPrice?: number;
              fiftyTwoWeekHigh?: number;
              fiftyTwoWeekLow?: number;
            };
            indicators?: {
              quote?: Array<{ close?: Array<number | null> }>;
            };
          }>;
        };
      };

      const result = chartData.chart?.result?.[0];
      const meta = result?.meta;
      const closes = (result?.indicators?.quote?.[0]?.close ?? []).filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
      );

      if (meta?.currency) snapshot.currency = meta.currency;
      if (typeof meta?.regularMarketPrice === 'number') {
        snapshot.currentPrice = meta.regularMarketPrice;
      } else if (closes.length > 0) {
        snapshot.currentPrice = closes[closes.length - 1];
      }
      if (typeof meta?.fiftyTwoWeekHigh === 'number') snapshot.high52w = meta.fiftyTwoWeekHigh;
      if (typeof meta?.fiftyTwoWeekLow === 'number') snapshot.low52w = meta.fiftyTwoWeekLow;

      if (closes.length >= 2 && snapshot.currentPrice) {
        const firstClose = closes[0];
        snapshot.priceChange12mPct = Number(
          (((snapshot.currentPrice - firstClose) / firstClose) * 100).toFixed(1)
        );
      }
    }

    return snapshot;
  } catch {
    return undefined;
  }
}

async function lookupSecCikByTicker(
  ticker: string,
  fetchImpl?: typeof fetch,
  signal?: AbortSignal
): Promise<{ cik: string; title: string } | undefined> {
  // Strip exchange suffixes like .TO for SEC lookup (SEC uses US listing ticker)
  const cleanTicker = ticker.toUpperCase().replace(/\.[A-Z]+$/, '');
  if (!cleanTicker) return undefined;

  if (!cachedSecTickers) {
    const res = await fetchWithTimeout(
      'https://www.sec.gov/files/company_tickers.json',
      { headers: { Accept: 'application/json' } },
      7000,
      fetchImpl,
      signal
    );
    if (!res.ok) return undefined;
    const raw = (await res.json()) as Record<
      string,
      { cik_str: number; ticker: string; title: string }
    >;
    const map = new Map<string, { cik: string; title: string }>();
    for (const entry of Object.values(raw)) {
      if (entry?.ticker && entry?.cik_str) {
        map.set(entry.ticker.toUpperCase(), {
          cik: String(entry.cik_str).padStart(10, '0'),
          title: entry.title,
        });
      }
    }
    cachedSecTickers = map;
  }

  return cachedSecTickers.get(cleanTicker);
}

interface SecFactUnit {
  start?: string;
  end?: string;
  val?: number;
  fy?: number;
  fp?: string;
  form?: string;
  filed?: string;
}

export function extractLast4QuartersFromSecFacts(
  facts: Record<string, unknown>
): QuarterMetrics[] {
  const usGaap = (facts['us-gaap'] ?? facts['ifrs-full']) as
    | Record<string, { units?: Record<string, SecFactUnit[]> }>
    | undefined;
  if (!usGaap) return [];

  let revUnits: SecFactUnit[] = [];
  for (const tag of SEC_REVENUE_TAGS) {
    const candidate = usGaap[tag]?.units?.USD;
    if (candidate && candidate.length > 0) {
      revUnits = candidate;
      break;
    }
  }
  if (revUnits.length === 0) return [];

  const epsUnits = usGaap.EarningsPerShareDiluted?.units?.['USD/shares'] ?? [];
  const netIncomeUnits = usGaap.NetIncomeLoss?.units?.USD ?? [];

  const singleQuarters = filterSingleQuarterFacts(revUnits);
  if (singleQuarters.length === 0) return [];

  // Deduplicate by end date (keeping most recently filed entry)
  const byEnd = new Map<string, SecFactUnit>();
  for (const item of singleQuarters) {
    if (!item.end) continue;
    const existing = byEnd.get(item.end);
    if (!existing || (item.filed ?? '') > (existing.filed ?? '')) {
      byEnd.set(item.end, item);
    }
  }

  const sortedDesc = Array.from(byEnd.values()).sort((a, b) =>
    (b.end ?? '').localeCompare(a.end ?? '')
  );

  const epsByEnd = indexLatestByEnd(filterSingleQuarterFacts(epsUnits));
  const netByEnd = indexLatestByEnd(filterSingleQuarterFacts(netIncomeUnits));

  const latest4 = sortedDesc.slice(0, 4).reverse(); // oldest -> newest

  return latest4.map((q) => {
    const endDate = q.end ?? '';
    const revVal = q.val ?? 0;
    const label = formatQuarterLabel(q);

    // Find same quarter ~1 year earlier (330-400 days prior) for exact YoY %
    const priorYear = findPriorYearQuarter(sortedDesc, endDate);
    let yoyChange = 'N/A';
    if (priorYear && typeof priorYear.val === 'number' && priorYear.val > 0) {
      const pct = ((revVal - priorYear.val) / priorYear.val) * 100;
      yoyChange = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% YoY`;
    }

    const eps = epsByEnd.get(endDate);
    const net = netByEnd.get(endDate);
    const profitParts: string[] = [];
    if (typeof eps?.val === 'number') {
      profitParts.push(`EPS $${eps.val.toFixed(2)}`);
    }
    if (typeof net?.val === 'number') {
      profitParts.push(`Net ${formatCompactUsd(net.val)}`);
    }

    return {
      quarter: label,
      revenue: formatCompactUsd(revVal),
      yoyChange,
      epsOrProfit: profitParts.length > 0 ? profitParts.join(' · ') : 'Reported in SEC filing',
      highlight: `SEC ${q.form ?? '10-Q'} period ended ${endDate}`,
    };
  });
}

function filterSingleQuarterFacts(units: SecFactUnit[]): SecFactUnit[] {
  return units.filter((u) => {
    if (typeof u.val !== 'number' || !u.start || !u.end) return false;
    if (u.form && !['10-Q', '10-K', '6-K', '20-F'].includes(u.form)) return false;
    const startMs = Date.parse(u.start);
    const endMs = Date.parse(u.end);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
    const days = (endMs - startMs) / (1000 * 60 * 60 * 24);
    // Single fiscal quarter spans roughly 75 to 105 days
    return days >= 75 && days <= 105;
  });
}

function indexLatestByEnd(units: SecFactUnit[]): Map<string, SecFactUnit> {
  const map = new Map<string, SecFactUnit>();
  for (const u of units) {
    if (!u.end) continue;
    const prev = map.get(u.end);
    if (!prev || (u.filed ?? '') > (prev.filed ?? '')) {
      map.set(u.end, u);
    }
  }
  return map;
}

function findPriorYearQuarter(
  sortedDesc: SecFactUnit[],
  endDate: string
): SecFactUnit | undefined {
  const targetMs = Date.parse(endDate);
  if (!Number.isFinite(targetMs)) return undefined;
  return sortedDesc.find((candidate) => {
    if (!candidate.end) return false;
    const candMs = Date.parse(candidate.end);
    const diffDays = (targetMs - candMs) / (1000 * 60 * 60 * 24);
    return diffDays >= 335 && diffDays <= 395;
  });
}

function formatQuarterLabel(q: SecFactUnit): string {
  const fp = q.fp && /^Q[1-4]$/.test(q.fp) ? q.fp : '';
  const fyShort = q.fy ? `FY${String(q.fy).slice(-2)}` : '';
  if (fp && fyShort) return `${fp} ${fyShort}`;
  if (q.end) {
    const d = new Date(q.end);
    if (!Number.isNaN(d.getTime())) {
      const qNum = Math.floor(d.getUTCMonth() / 3) + 1;
      return `Q${qNum} ${d.getUTCFullYear()}`;
    }
  }
  return q.end ?? 'Quarter';
}

export function formatCompactUsd(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(0)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

export async function fetchSecQuarterlyFinancials(
  ticker: string,
  fetchImpl?: typeof fetch,
  signal?: AbortSignal
): Promise<{ quarters: QuarterMetrics[]; entityName?: string; cik?: string }> {
  try {
    const entry = await lookupSecCikByTicker(ticker, fetchImpl, signal);
    if (!entry) return { quarters: [] };

    const factsUrl = `https://data.sec.gov/api/xbrl/companyfacts/CIK${entry.cik}.json`;
    const res = await fetchWithTimeout(
      factsUrl,
      { headers: { Accept: 'application/json' } },
      8000,
      fetchImpl,
      signal
    );
    if (!res.ok) return { quarters: [] };

    const data = (await res.json()) as {
      entityName?: string;
      facts?: Record<string, unknown>;
    };
    const quarters = data.facts ? extractLast4QuartersFromSecFacts(data.facts) : [];
    return {
      quarters,
      entityName: data.entityName || entry.title,
      cik: entry.cik,
    };
  } catch {
    return { quarters: [] };
  }
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseGoogleNewsRssXml(xml: string, limit = 6): RssNewsItem[] {
  const items: RssNewsItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    const linkRaw = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '';
    const pubDateRaw = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '';
    const sourceRaw = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '';

    let title = decodeXmlEntities(titleRaw);
    const source = decodeXmlEntities(sourceRaw) || 'Google News';
    // Google News titles end with " - Source Name"; trim duplicate suffix
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(source.length + 3)).trim();
    }

    const link = decodeXmlEntities(linkRaw);
    const pubDate = formatRssDate(decodeXmlEntities(pubDateRaw));

    if (title) {
      items.push({ title, link, pubDate, source });
    }
  }

  return items;
}

function formatRssDate(raw: string): string {
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return raw || 'Last 12m';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export async function fetchGoogleNewsRss(
  query: string,
  limit = 6,
  fetchImpl?: typeof fetch,
  signal?: AbortSignal
): Promise<RssNewsItem[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
      query
    )}&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetchWithTimeout(url, {}, 6000, fetchImpl, signal);
    if (!res.ok) return [];
    const xml = await res.text();
    return parseGoogleNewsRssXml(xml, limit);
  } catch {
    return [];
  }
}

export async function gatherFreePublicLiveData(
  companyName: string,
  fetchImpl?: typeof fetch,
  signal?: AbortSignal
): Promise<PublicLiveData> {
  if (signal?.aborted) {
    throw new DOMException('Request aborted by user', 'AbortError');
  }
  const cleanCompany = companyName.trim();
  const sources: GroundingSource[] = [];
  const sourcesUsed: string[] = [];

  const [yahoo, googleNews, layoffNews] = await Promise.all([
    fetchYahooCompanySnapshot(cleanCompany, fetchImpl, signal),
    fetchGoogleNewsRss(`"${cleanCompany}" when:1y`, 6, fetchImpl, signal),
    fetchGoogleNewsRss(`"${cleanCompany}" layoffs OR "job cuts" when:1y`, 3, fetchImpl, signal),
  ]);

  if (signal?.aborted) {
    throw new DOMException('Request aborted by user', 'AbortError');
  }

  let secQuarters: QuarterMetrics[] = [];
  let secEntityName: string | undefined;

  if (yahoo?.ticker) {
    sourcesUsed.push('Yahoo Finance');
    sources.push({
      title: `Yahoo Finance (${yahoo.ticker})`,
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(yahoo.ticker)}`,
    });

    const sec = await fetchSecQuarterlyFinancials(yahoo.ticker, fetchImpl, signal);
    if (sec.quarters.length > 0) {
      secQuarters = sec.quarters;
      secEntityName = sec.entityName;
      sourcesUsed.push('SEC EDGAR');
      if (sec.cik) {
        sources.push({
          title: `SEC EDGAR Filings (${yahoo.ticker})`,
          url: `https://www.sec.gov/edgar/browse/?CIK=${sec.cik}`,
        });
      }
    }
  }

  if (googleNews.length > 0) {
    sourcesUsed.push('Google News RSS');
    for (const item of googleNews.slice(0, 3)) {
      if (item.link) {
        sources.push({ title: `${item.source}: ${item.title}`, url: item.link });
      }
    }
  }

  return {
    yahoo,
    secQuarters,
    secEntityName,
    googleNews,
    layoffNews,
    sources,
    sourcesUsed,
  };
}

export function formatPublicDataContextBlock(data: PublicLiveData): string {
  const lines: string[] = [];

  if (data.yahoo) {
    const y = data.yahoo;
    const pricePart =
      typeof y.currentPrice === 'number'
        ? `Current Price: ${y.currentPrice.toFixed(2)} ${y.currency}`
        : '';
    const perfPart =
      typeof y.priceChange12mPct === 'number'
        ? `12M Stock Change: ${y.priceChange12mPct >= 0 ? '+' : ''}${y.priceChange12mPct}%`
        : '';
    lines.push(
      `[VERIFIED YAHOO FINANCE DATA]`,
      `Public Equity: ${y.companyName} | Ticker: ${y.ticker} (${y.exchange}) | ${[y.sector, y.industry].filter(Boolean).join(' / ')}`,
      [pricePart, perfPart].filter(Boolean).join(' | ')
    );
  }

  if (data.secQuarters.length > 0) {
    lines.push(`[VERIFIED SEC EDGAR LAST 4 QUARTERS — USE THESE EXACT NUMBERS]`);
    for (const q of data.secQuarters) {
      lines.push(`- ${q.quarter}: Revenue ${q.revenue} (${q.yoyChange}) | ${q.epsOrProfit} | ${q.highlight}`);
    }
  }

  if (data.googleNews.length > 0) {
    lines.push(`[VERIFIED LIVE GOOGLE NEWS RSS HEADLINES (LAST 12M)]`);
    for (const n of data.googleNews) {
      lines.push(`- [${n.pubDate}] (${n.source}) ${n.title} | URL: ${n.link}`);
    }
  }

  if (data.layoffNews.length > 0) {
    lines.push(`[LIVE LAYOFFS NEWS SCAN (LAST 12M)]`);
    for (const n of data.layoffNews) {
      lines.push(`- [${n.pubDate}] (${n.source}) ${n.title}`);
    }
  }

  return lines.join('\n');
}
