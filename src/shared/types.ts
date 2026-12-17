export type SupportedSite =
  | 'linkedin'
  | 'indeed'
  | 'builtin'
  | 'greenhouse'
  | 'lever'
  | 'ashby'
  | 'workday'
  | 'wellfound'
  | 'glassdoor'
  | 'generic'
  | 'manual';

export interface JobContext {
  companyName: string;
  jobTitle: string;
  location?: string;
  site: SupportedSite;
  siteLabel: string;
  url: string;
  detectedAt: number;
}

export type PerformanceRating =
  | 'Rapidly Growing'
  | 'Good'
  | 'Average'
  | 'Worsening'
  | 'Bad';

export type IndicatorSentiment = 'positive' | 'neutral' | 'negative';

export interface PerformanceIndicator {
  label: string;
  value: string;
  sentiment: IndicatorSentiment;
}

export interface QuarterMetrics {
  quarter: string;
  revenue: string;
  yoyChange: string;
  epsOrProfit: string;
  highlight: string;
}

export interface ProductRelease {
  name: string;
  date: string;
  summary: string;
}

export interface CountryCompensation {
  available: boolean;
  totalCompRange: string;
  baseSalary?: string;
  equityAndBonus?: string;
  notes: string;
}

export interface LayoffEvent {
  date: string;
  scale: string;
  details: string;
}

export interface NewsItem {
  headline: string;
  date: string;
  source: string;
  url?: string;
  whyItMatters: string;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface CompanyIntel {
  companyName: string;
  roleAnalyzed: string;
  oneLineSummary: string;
  worthApplyingSignal: 'Strong' | 'Solid' | 'Mixed' | 'Cautious';
  worthApplyingReason: string;
  businessModel: {
    type: 'B2B' | 'B2C' | 'B2B2C' | 'Mix';
    mixDetails?: string;
    explanation: string;
  };
  productsAndRevenue: {
    coreProducts: string[];
    howTheyMakeMoney: string;
  };
  ownership: {
    status: 'Public' | 'Private' | 'Subsidiary' | 'Unknown';
    ticker?: string;
    details: string;
  };
  performance12m: {
    rating: PerformanceRating;
    summary: string;
    indicators: PerformanceIndicator[];
  };
  quarterlyPerformance: {
    available: boolean;
    summary?: string;
    quarters: QuarterMetrics[];
  };
  recentReleases12m: ProductRelease[];
  innovationOutlook: {
    summary: string;
    themes: string[];
    sources: string[];
  };
  glassdoor: {
    rating: string;
    reviewCount?: string;
    recommendToFriend?: string;
    ceoApproval?: string;
    pros: string[];
    cons: string[];
    summary: string;
  };
  levelsFyiSalary: {
    roleMatched: string;
    usa: CountryCompensation;
    canada: CountryCompensation;
    dataNote: string;
  };
  layoffs12m: {
    status: 'None Reported' | 'Minor / Targeted' | 'Major Layoffs' | 'Unknown';
    summary: string;
    events: LayoffEvent[];
  };
  topNews12m: NewsItem[];
  groundingSources: GroundingSource[];
  generatedAt: number;
  modelUsed: string;
  groundingMode?: 'live_search' | 'hybrid_free_sources' | 'model_knowledge' | 'public_snapshot';
  groundingNote?: string;
  dataSourcesUsed?: string[];
  fromCache?: boolean;
  isDemo?: boolean;
}

export type FallbackLlmProvider = 'none' | 'groq' | 'openrouter';

export interface ExtensionSettings {
  apiKey: string;
  model: string;
  autoAnalyzeOnSwitch: boolean;
  cacheTtlHours: number;
  enablePublicDataApis: boolean;
  tavilyApiKey: string;
  fallbackProvider: FallbackLlmProvider;
  fallbackApiKey: string;
  fallbackModel: string;
}

export interface CachedIntelEntry {
  key: string;
  intel: CompanyIntel;
  cachedAt: number;
  expiresAt: number;
}

export interface GeminiModelOption {
  id: string;
  displayName: string;
}

// Chrome Runtime Messages
export type RuntimeMessage =
  | { type: 'JOB_DETECTED'; payload: JobContext; tabId?: number }
  | { type: 'GET_ACTIVE_JOB' }
  | { type: 'EXTRACT_JOB_NOW' }
  | {
      type: 'FETCH_COMPANY_INTEL';
      payload: {
        requestId?: string;
        companyName: string;
        jobTitle: string;
        location?: string;
        forceRefresh?: boolean;
      };
    }
  | { type: 'CANCEL_FETCH'; payload?: { requestId?: string } }
  | { type: 'GET_SETTINGS' }
  | { type: 'SAVE_SETTINGS'; payload: Partial<ExtensionSettings> }
  | { type: 'LIST_MODELS'; payload: { apiKey: string } }
  | { type: 'TEST_MODEL'; payload: { apiKey: string; model: string } }
  | { type: 'GET_CACHE_STATS' }
  | { type: 'CLEAR_CACHE' };
