import { describe, expect, it, vi } from 'vitest';
import {
  extractGroundingSources,
  extractJsonObject,
  fetchCompanyIntelFromGemini,
  listAvailableGeminiModels,
} from '@/services/gemini-client';

const SAMPLE_JSON_PAYLOAD = {
  companyName: 'Datadog',
  roleAnalyzed: 'Senior Software Engineer',
  oneLineSummary: 'Cloud monitoring and security platform with strong enterprise retention.',
  worthApplyingSignal: 'Strong',
  worthApplyingReason: 'Healthy 25%+ growth, strong cash generation, and top-tier engineering pay.',
  businessModel: {
    type: 'B2B',
    explanation: 'Sells usage-based cloud observability SaaS to engineering and security teams.',
  },
  productsAndRevenue: {
    coreProducts: ['Infrastructure Monitoring', 'APM', 'Log Management', 'Cloud SIEM'],
    howTheyMakeMoney: 'Usage-based SaaS subscriptions billed per host, ingested GB, and active seats.',
  },
  ownership: {
    status: 'Public',
    ticker: 'DDOG (NASDAQ)',
    details: 'Publicly traded on NASDAQ (~$45B+ market cap).',
  },
  performance12m: {
    rating: 'Rapidly Growing',
    summary: 'Consistent mid-20% YoY revenue growth with strong non-GAAP operating margins.',
    indicators: [
      { label: 'Revenue Growth', value: '+26% YoY', sentiment: 'positive' },
      { label: 'Free Cash Flow', value: '28% margin', sentiment: 'positive' },
    ],
  },
  quarterlyPerformance: {
    available: true,
    summary: 'Beat revenue and EPS estimates in 4 consecutive quarters.',
    quarters: [
      {
        quarter: 'Q3 FY26',
        revenue: '$760M',
        yoyChange: '+25% YoY',
        epsOrProfit: 'Beat • $0.48 EPS',
        highlight: 'AI-native customer cohort reached 6% of ARR.',
      },
    ],
  },
  recentReleases12m: [
    {
      name: 'Bits AI SRE Agent',
      date: 'Jun 2026',
      summary: 'Autonomous incident investigation assistant across logs and traces.',
    },
  ],
  innovationOutlook: {
    summary: 'Doubling down on LLM observability, autonomous incident resolution, and cloud security.',
    themes: ['AI Observability', 'Cloud Security'],
    sources: ['DASH Keynote', 'Q3 Earnings Call'],
  },
  glassdoor: {
    rating: '4.1 / 5.0',
    reviewCount: '1,600+ reviews',
    pros: ['Strong engineering culture', 'Great compensation'],
    cons: ['Fast-paced workload'],
    summary: 'Well-rated engineering organization with competitive pay.',
  },
  levelsFyiSalary: {
    roleMatched: 'Senior Software Engineer (L4/L5)',
    usa: {
      available: true,
      totalCompRange: '$240K – $320K USD',
      baseSalary: '$185K – $220K',
      equityAndBonus: '$55K – $100K/yr',
      notes: 'NYC / Boston benchmarks',
    },
    canada: {
      available: true,
      totalCompRange: 'CA$170K – CA$225K CAD',
      baseSalary: 'CA$140K – CA$175K',
      equityAndBonus: 'CA$30K – CA$50K/yr',
      notes: 'Limited Canada sample size',
    },
    dataNote: 'Based on Levels.fyi self-reported data.',
  },
  layoffs12m: {
    status: 'None Reported',
    summary: 'No layoffs reported in the last 12 months.',
    events: [],
  },
  topNews12m: [
    {
      headline: 'Datadog expands LLM observability suite at DASH',
      date: 'Jun 2026',
      source: 'TechCrunch',
      url: 'https://techcrunch.com/example',
      whyItMatters: 'Shows strong product expansion into AI infrastructure workloads.',
    },
  ],
};

describe('Gemini client & parsing', () => {
  it('extracts JSON from fenced markdown blocks cleanly', () => {
    const raw = 'Here is the report:\n```json\n{"companyName":"Acme","ok":true}\n```';
    expect(extractJsonObject(raw)).toEqual({ companyName: 'Acme', ok: true });
  });

  it('deduplicates grounding citations cleanly', () => {
    const sources = extractGroundingSources({
      groundingChunks: [
        { web: { uri: 'https://investors.datadoghq.com', title: 'Datadog IR' } },
        { web: { uri: 'https://investors.datadoghq.com', title: 'Duplicate' } },
        { web: { uri: 'https://www.levels.fyi/companies/datadog/salaries' } },
      ],
    });
    expect(sources).toEqual([
      { title: 'Datadog IR', url: 'https://investors.datadoghq.com' },
      { title: 'levels.fyi', url: 'https://www.levels.fyi/companies/datadog/salaries' },
    ]);
  });

  it('sends google_search tool + responseSchema and parses grounded response', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: { parts: [{ text: JSON.stringify(SAMPLE_JSON_PAYLOAD) }] },
              groundingMetadata: {
                groundingChunks: [
                  { web: { uri: 'https://investors.datadoghq.com', title: 'Datadog IR' } },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const intel = await fetchCompanyIntelFromGemini({
      apiKey: 'AIzaTestKey',
      model: 'gemini-2.5-flash',
      companyName: 'Datadog',
      jobTitle: 'Senior Software Engineer',
      fetchImpl: mockFetch,
      now: 1797542400000,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/models/gemini-2.5-flash:generateContent?key=AIzaTestKey');
    const body = JSON.parse(String(init.body));
    expect(body.tools).toEqual([{ google_search: {} }]);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseSchema).toBeDefined();

    expect(intel.companyName).toBe('Datadog');
    expect(intel.ownership.ticker).toBe('DDOG (NASDAQ)');
    expect(intel.levelsFyiSalary.canada.totalCompRange).toBe('CA$170K – CA$225K CAD');
    expect(intel.groundingSources).toHaveLength(1);
  });

  it('retries without responseSchema if a model rejects tools + responseMimeType with 400', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { message: 'Controlled generation response_mime_type cannot be used with tools.' },
          }),
          { status: 400 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: '```json\n' + JSON.stringify(SAMPLE_JSON_PAYLOAD) + '\n```' }],
                },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const intel = await fetchCompanyIntelFromGemini({
      apiKey: 'AIzaTestKey',
      model: 'gemini-legacy-test',
      companyName: 'Datadog',
      jobTitle: 'Senior Software Engineer',
      fetchImpl: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String((mockFetch.mock.calls[1] as [string, RequestInit])[1].body));
    expect(secondBody.generationConfig.responseSchema).toBeUndefined();
    expect(intel.companyName).toBe('Datadog');
  });

  it('filters generateContent-capable Gemini models and ranks stable Flash models first', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          models: [
            {
              name: 'models/gemini-4-argon',
              displayName: 'Gemini 4 Argon',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/gemini-2.5-pro',
              displayName: 'Gemini 2.5 Pro',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/gemini-2.5-flash',
              displayName: 'Gemini 2.5 Flash',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/gemini-3.8-flash',
              displayName: 'Gemini 3.8 Flash',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/gemini-embedding-2',
              displayName: 'Gemini Embedding 2',
              supportedGenerationMethods: ['embedContent'],
            },
          ],
        }),
        { status: 200 }
      )
    );

    const models = await listAvailableGeminiModels('AIzaTestKey', mockFetch);
    expect(models.map((m) => m.id)).toEqual([
      'gemini-3.8-flash',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
      'gemini-4-argon',
    ]);
  });

  it('never invokes fetch with an internal options object as `this` (WorkerGlobalScope safety)', async () => {
    const strictFetch = function (this: unknown): Promise<Response> {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Failed to execute 'fetch' on 'WorkerGlobalScope': Illegal invocation");
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: JSON.stringify(SAMPLE_JSON_PAYLOAD) }] } },
            ],
          }),
          { status: 200 }
        )
      );
    } as typeof fetch;

    const intel = await fetchCompanyIntelFromGemini({
      apiKey: 'AIzaTestKey',
      model: 'gemini-2.5-flash',
      companyName: 'Datadog',
      jobTitle: 'Senior Software Engineer',
      fetchImpl: strictFetch,
    });

    expect(intel.companyName).toBe('Datadog');
  });

  it('gracefully falls back to model_knowledge mode when google_search is restricted on free tier', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { message: 'google_search grounding requires a paid tier billing account.' },
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: JSON.stringify(SAMPLE_JSON_PAYLOAD) }] } },
            ],
          }),
          { status: 200 }
        )
      );

    const intel = await fetchCompanyIntelFromGemini({
      apiKey: 'AIzaFreeTierKey',
      model: 'gemini-2.5-flash',
      companyName: 'Datadog',
      jobTitle: 'Senior Software Engineer',
      fetchImpl: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String((mockFetch.mock.calls[1] as [string, RequestInit])[1].body));
    expect(secondBody.tools).toBeUndefined();
    expect(intel.groundingMode).toBe('model_knowledge');
    expect(intel.groundingNote).toContain('free-tier');
  });
});
