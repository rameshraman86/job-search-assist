import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/shared/constants';
import { researchCompanyIntel } from '@/services/research-orchestrator';

const MOCK_GROQ_INTEL = {
  companyName: 'Shopify',
  roleAnalyzed: 'Senior Software Engineer',
  oneLineSummary: 'Global commerce platform with strong cash flow.',
  worthApplyingSignal: 'Strong',
  worthApplyingReason: 'Consistent growth and strong compensation.',
  businessModel: { type: 'B2B2C', explanation: 'Merchant SaaS + checkout payments.' },
  productsAndRevenue: {
    coreProducts: ['Shopify Plus', 'Shop Pay'],
    howTheyMakeMoney: 'Subscriptions + payment take rates.',
  },
  ownership: { status: 'Public', ticker: 'SHOP', details: 'NYSE / TSX listed.' },
  performance12m: {
    rating: 'Rapidly Growing',
    summary: 'Strong 12-month growth.',
    indicators: [{ label: '12M Stock', value: '+35%', sentiment: 'positive' }],
  },
  quarterlyPerformance: { available: false, quarters: [] },
  recentReleases12m: [],
  innovationOutlook: { summary: 'AI commerce focus.', themes: ['AI'], sources: ['Tavily'] },
  glassdoor: { rating: '3.9 / 5.0', pros: ['Remote'], cons: ['Fast pace'], summary: 'Solid.' },
  levelsFyiSalary: {
    roleMatched: 'Senior SWE',
    usa: { available: true, totalCompRange: '$220K USD', notes: '' },
    canada: { available: true, totalCompRange: 'CA$190K CAD', notes: '' },
    dataNote: 'From Tavily.',
  },
  layoffs12m: { status: 'None Reported', summary: 'None.', events: [] },
  topNews12m: [],
};

function createMockFetch(opts: {
  geminiStatus: number;
  groqOk?: boolean;
}) {
  return vi.fn(async (url: string | URL | Request): Promise<Response> => {
    const u = String(url);

    if (u.includes('query1.finance.yahoo.com/v1/finance/search')) {
      return new Response(
        JSON.stringify({
          quotes: [
            {
              symbol: 'SHOP',
              quoteType: 'EQUITY',
              longname: 'Shopify Inc.',
              exchDisp: 'NYSE',
              sector: 'Technology',
              industry: 'Software - Application',
            },
          ],
        }),
        { status: 200 }
      );
    }

    if (u.includes('query1.finance.yahoo.com/v8/finance/chart/SHOP')) {
      return new Response(
        JSON.stringify({
          chart: {
            result: [
              {
                meta: { currency: 'USD', regularMarketPrice: 120 },
                indicators: { quote: [{ close: [80, 95, 110, 120] }] },
              },
            ],
          },
        }),
        { status: 200 }
      );
    }

    if (u.includes('sec.gov/files/company_tickers.json')) {
      return new Response(
        JSON.stringify({ '0': { cik_str: 1594805, ticker: 'SHOP', title: 'SHOPIFY INC.' } }),
        { status: 200 }
      );
    }

    if (u.includes('data.sec.gov/api/xbrl/companyfacts')) {
      return new Response(
        JSON.stringify({
          entityName: 'SHOPIFY INC.',
          facts: {
            'us-gaap': {
              Revenues: {
                units: {
                  USD: [
                    { start: '2025-07-01', end: '2025-09-30', val: 2100000000, fy: 2025, fp: 'Q3', form: '10-Q', filed: '2025-11-01' },
                    { start: '2026-07-01', end: '2026-09-30', val: 2680000000, fy: 2026, fp: 'Q3', form: '10-Q', filed: '2026-11-01' },
                  ],
                },
              },
            },
          },
        }),
        { status: 200 }
      );
    }

    if (u.includes('news.google.com/rss')) {
      const isLayoff = u.includes('layoffs');
      return new Response(
        isLayoff
          ? '<rss><channel></channel></rss>'
          : '<rss><channel><item><title>Shopify launches new AI tools - TechCrunch</title><link>https://news.google.com/1</link><pubDate>Tue, 10 Nov 2026 10:00:00 GMT</pubDate><source>TechCrunch</source></item></channel></rss>',
        { status: 200 }
      );
    }

    if (u.includes('api.tavily.com/search')) {
      return new Response(
        JSON.stringify({
          answer: 'Shopify Senior SWE earns CA$190K in Canada and $220K in USA.',
          results: [{ title: 'Levels.fyi Shopify', url: 'https://levels.fyi/companies/shopify', content: 'Comp details' }],
        }),
        { status: 200 }
      );
    }

    if (u.includes('generativelanguage.googleapis.com')) {
      return new Response(
        JSON.stringify({ error: { message: 'Quota exceeded for quota metric' } }),
        { status: opts.geminiStatus }
      );
    }

    if (u.includes('api.groq.com/openai/v1/chat/completions')) {
      if (opts.groqOk) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(MOCK_GROQ_INTEL) } }],
          }),
          { status: 200 }
        );
      }
      return new Response('Rate limited', { status: 429 });
    }

    return new Response('Not found', { status: 404 });
  }) as unknown as typeof fetch;
}

describe('Hybrid research orchestrator failover chain', () => {
  it('automatically fails over to Groq + Tavily + Yahoo/SEC when Gemini hits 429', async () => {
    const mockFetch = createMockFetch({ geminiStatus: 429, groqOk: true });

    const intel = await researchCompanyIntel(
      {
        ...DEFAULT_SETTINGS,
        apiKey: 'AIzaGeminiKey',
        enablePublicDataApis: true,
        tavilyApiKey: 'tvly-free-key',
        fallbackProvider: 'groq',
        fallbackApiKey: 'gsk_free_key',
        fallbackModel: 'llama-3.3-70b-versatile',
      },
      { companyName: 'Shopify', jobTitle: 'Senior Software Engineer' },
      { fetchImpl: mockFetch }
    );

    expect(intel.modelUsed).toContain('Groq');
    expect(intel.groundingMode).toBe('hybrid_free_sources');
    // Verified SEC EDGAR quarterly data is merged even if fallback LLM omitted it
    expect(intel.quarterlyPerformance.available).toBe(true);
    expect(intel.quarterlyPerformance.quarters[intel.quarterlyPerformance.quarters.length - 1].revenue).toBe('$2.68B');
    expect(intel.dataSourcesUsed).toEqual(
      expect.arrayContaining(['Yahoo Finance', 'SEC EDGAR', 'Google News RSS', 'Tavily Search', 'Groq'])
    );
  });

  it('returns a Zero-AI Live Public Snapshot when Gemini hits 429 and no fallback LLM is set', async () => {
    const mockFetch = createMockFetch({ geminiStatus: 429, groqOk: false });

    const intel = await researchCompanyIntel(
      {
        ...DEFAULT_SETTINGS,
        apiKey: 'AIzaGeminiKey',
        enablePublicDataApis: true,
        fallbackProvider: 'none',
        fallbackApiKey: '',
      },
      { companyName: 'Shopify', jobTitle: 'Senior Software Engineer' },
      { fetchImpl: mockFetch }
    );

    expect(intel.groundingMode).toBe('public_snapshot');
    expect(intel.modelUsed).toBe('Free Public APIs (No AI)');
    expect(intel.ownership.ticker).toContain('SHOP');
    expect(intel.performance12m.rating).toBe('Rapidly Growing'); // +50% 12m stock move
    expect(intel.quarterlyPerformance.available).toBe(true);
    expect(intel.topNews12m).toHaveLength(1);
    expect(intel.topNews12m[0].headline).toContain('Shopify launches new AI tools');
  });

  it('aborts immediately without returning partial info when user clicks Stop', async () => {
    const controller = new AbortController();
    controller.abort();
    const mockFetch = createMockFetch({ geminiStatus: 200, groqOk: true });

    await expect(
      researchCompanyIntel(
        {
          ...DEFAULT_SETTINGS,
          apiKey: 'AIzaGeminiKey',
          enablePublicDataApis: true,
        },
        { companyName: 'Shopify', jobTitle: 'Senior Software Engineer' },
        { fetchImpl: mockFetch, signal: controller.signal }
      )
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(mockFetch).not.toHaveBeenCalled();
  });
});
