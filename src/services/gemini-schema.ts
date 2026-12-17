export const COMPANY_INTEL_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    companyName: { type: 'STRING', description: 'Canonical company name.' },
    roleAnalyzed: { type: 'STRING', description: 'Advertised role analyzed for salary lookup.' },
    oneLineSummary: {
      type: 'STRING',
      description: 'Crisp 1-2 sentence overview of what the company does and its current momentum.',
    },
    worthApplyingSignal: {
      type: 'STRING',
      enum: ['Strong', 'Solid', 'Mixed', 'Cautious'],
      description: 'High-level signal for a prospective job seeker.',
    },
    worthApplyingReason: {
      type: 'STRING',
      description: 'Concise 1-sentence justification of the signal.',
    },
    businessModel: {
      type: 'OBJECT',
      properties: {
        type: {
          type: 'STRING',
          enum: ['B2B', 'B2C', 'B2B2C', 'Mix'],
        },
        mixDetails: {
          type: 'STRING',
          description: 'Short qualifier if Mix or hybrid, e.g. "B2B SaaS + B2C Marketplace".',
        },
        explanation: {
          type: 'STRING',
          description: '1 crisp sentence explaining who buys from them.',
        },
      },
      required: ['type', 'explanation'],
    },
    productsAndRevenue: {
      type: 'OBJECT',
      properties: {
        coreProducts: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: '3 to 5 core products or services.',
        },
        howTheyMakeMoney: {
          type: 'STRING',
          description: '1-2 concise sentences explaining revenue streams and pricing/monetization.',
        },
      },
      required: ['coreProducts', 'howTheyMakeMoney'],
    },
    ownership: {
      type: 'OBJECT',
      properties: {
        status: {
          type: 'STRING',
          enum: ['Public', 'Private', 'Subsidiary', 'Unknown'],
        },
        ticker: {
          type: 'STRING',
          description: 'Ticker and exchange if public, e.g. "SHOP (NYSE/TSX)". Empty if private.',
        },
        details: {
          type: 'STRING',
          description: 'Market cap/exchange if public, or funding stage/valuation/parent/investors if private.',
        },
      },
      required: ['status', 'details'],
    },
    performance12m: {
      type: 'OBJECT',
      properties: {
        rating: {
          type: 'STRING',
          enum: ['Rapidly Growing', 'Good', 'Average', 'Worsening', 'Bad'],
        },
        summary: {
          type: 'STRING',
          description: '2-3 crisp sentences on overall performance in the last 12 months.',
        },
        indicators: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              label: { type: 'STRING' },
              value: { type: 'STRING' },
              sentiment: {
                type: 'STRING',
                enum: ['positive', 'neutral', 'negative'],
              },
            },
            required: ['label', 'value', 'sentiment'],
          },
          description: '3 to 5 concrete indicators backing the performance rating.',
        },
      },
      required: ['rating', 'summary', 'indicators'],
    },
    quarterlyPerformance: {
      type: 'OBJECT',
      properties: {
        available: {
          type: 'BOOLEAN',
          description: 'True if public company with reported quarterly results; false if private.',
        },
        summary: {
          type: 'STRING',
          description: '1-sentence trend summary across the last 4 quarters, or brief private-company note.',
        },
        quarters: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              quarter: { type: 'STRING', description: 'e.g. "Q3 FY26"' },
              revenue: { type: 'STRING', description: 'e.g. "$2.68B"' },
              yoyChange: { type: 'STRING', description: 'e.g. "+24% YoY"' },
              epsOrProfit: { type: 'STRING', description: 'EPS/Net income/FCF beat or miss' },
              highlight: { type: 'STRING', description: 'Short 1-line highlight' },
            },
            required: ['quarter', 'revenue', 'yoyChange', 'epsOrProfit', 'highlight'],
          },
          description: 'Last 4 reported quarters for public companies (oldest to newest or newest first, labeled clearly). Empty array if private.',
        },
      },
      required: ['available', 'quarters'],
    },
    recentReleases12m: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          date: { type: 'STRING', description: 'Month/Year or Quarter, e.g. "Sep 2026"' },
          summary: { type: 'STRING', description: '1 concise sentence describing the release/feature.' },
        },
        required: ['name', 'date', 'summary'],
      },
      description: '2 to 4 notable products or features released in the last 12 months.',
    },
    innovationOutlook: {
      type: 'OBJECT',
      properties: {
        summary: {
          type: 'STRING',
          description: '2-3 crisp sentences on future roadmap, R&D bets, and strategic outlook.',
        },
        themes: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: '2 to 4 short tags for key innovation bets.',
        },
        sources: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'Names of sources referenced (e.g. company blog, investor day, TechCrunch).',
        },
      },
      required: ['summary', 'themes', 'sources'],
    },
    glassdoor: {
      type: 'OBJECT',
      properties: {
        rating: { type: 'STRING', description: 'e.g. "4.0 / 5.0" or "Not available"' },
        reviewCount: { type: 'STRING', description: 'e.g. "1,200+ reviews"' },
        recommendToFriend: { type: 'STRING', description: 'e.g. "76%"' },
        ceoApproval: { type: 'STRING', description: 'e.g. "82%"' },
        pros: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: '2 to 3 concise recurring employee pros.',
        },
        cons: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: '2 to 3 concise recurring employee cons.',
        },
        summary: { type: 'STRING', description: '1-2 sentence synthesis of employee sentiment.' },
      },
      required: ['rating', 'pros', 'cons', 'summary'],
    },
    levelsFyiSalary: {
      type: 'OBJECT',
      properties: {
        roleMatched: {
          type: 'STRING',
          description: 'Closest role/level on Levels.fyi corresponding to the advertised job title.',
        },
        usa: {
          type: 'OBJECT',
          properties: {
            available: { type: 'BOOLEAN' },
            totalCompRange: { type: 'STRING', description: 'USD total comp range or "Not reported on Levels.fyi"' },
            baseSalary: { type: 'STRING' },
            equityAndBonus: { type: 'STRING' },
            notes: { type: 'STRING' },
          },
          required: ['available', 'totalCompRange', 'notes'],
        },
        canada: {
          type: 'OBJECT',
          properties: {
            available: { type: 'BOOLEAN' },
            totalCompRange: { type: 'STRING', description: 'CAD total comp range or "Not reported on Levels.fyi"' },
            baseSalary: { type: 'STRING' },
            equityAndBonus: { type: 'STRING' },
            notes: { type: 'STRING' },
          },
          required: ['available', 'totalCompRange', 'notes'],
        },
        dataNote: {
          type: 'STRING',
          description: 'Honest note on data freshness or availability on Levels.fyi.',
        },
      },
      required: ['roleMatched', 'usa', 'canada', 'dataNote'],
    },
    layoffs12m: {
      type: 'OBJECT',
      properties: {
        status: {
          type: 'STRING',
          enum: ['None Reported', 'Minor / Targeted', 'Major Layoffs', 'Unknown'],
        },
        summary: {
          type: 'STRING',
          description: '1-2 concise sentences summarizing layoff activity in the last 12 months.',
        },
        events: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              date: { type: 'STRING' },
              scale: { type: 'STRING', description: 'e.g. "~5% (~300 roles)"' },
              details: { type: 'STRING' },
            },
            required: ['date', 'scale', 'details'],
          },
        },
      },
      required: ['status', 'summary', 'events'],
    },
    topNews12m: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          headline: { type: 'STRING' },
          date: { type: 'STRING' },
          source: { type: 'STRING' },
          url: { type: 'STRING' },
          whyItMatters: {
            type: 'STRING',
            description: '1 crisp sentence explaining why a job seeker should care.',
          },
        },
        required: ['headline', 'date', 'source', 'whyItMatters'],
      },
      description: 'Exactly top 3 (or fewer if scarce) most important news stories in the last 12 months for a job candidate.',
    },
  },
  required: [
    'companyName',
    'roleAnalyzed',
    'oneLineSummary',
    'worthApplyingSignal',
    'worthApplyingReason',
    'businessModel',
    'productsAndRevenue',
    'ownership',
    'performance12m',
    'quarterlyPerformance',
    'recentReleases12m',
    'innovationOutlook',
    'glassdoor',
    'levelsFyiSalary',
    'layoffs12m',
    'topNews12m',
  ],
} as const;

export function buildResearchPrompt(params: {
  companyName: string;
  jobTitle: string;
  location?: string;
  todayIso: string;
  extraLiveContext?: string;
  includeRawJsonReminder?: boolean;
}): string {
  const {
    companyName,
    jobTitle,
    location,
    todayIso,
    extraLiveContext,
    includeRawJsonReminder,
  } = params;

  const lines = [
    `You are an expert career & equity research analyst creating a concise, scannable "Worth Applying?" briefing for a job seeker.`,
    `Today's date is ${todayIso}. Gather up-to-date, verified information covering the LAST 12 MONTHS (ending ${todayIso}).`,
    ``,
    `Target Company: ${companyName}`,
    `Advertised Role: ${jobTitle || 'General Role'}`,
    location ? `Job Location Context: ${location}` : '',
    ``,
    `STYLE & ACCURACY RULES:`,
    `- Keep every section concise, high-signal, and scannable — NOT a long Wikipedia article.`,
    `- Never fabricate financial figures, Glassdoor scores, Levels.fyi salaries, or layoff events. If verified data is not available, clearly say "Not reported" or set available=false and explain briefly.`,
    `- Prioritize facts from the last 12 months (relative to ${todayIso}). If VERIFIED LIVE CONTEXT is provided below (Yahoo Finance, SEC EDGAR filings, Google News RSS, or Tavily web search), treat those verified numbers and headlines as authoritative.`,
    ``,
    `REQUIRED COVERAGE:`,
    `1. Business Model: Is it B2B, B2C, B2B2C, or Mix? Explain briefly.`,
    `2. Core Products & Monetization: What are their main products and how do they make money?`,
    `3. Ownership: Public (include stock ticker, exchange, approx market cap) or Private (funding stage, valuation, key backers/parent).`,
    `4. 12-Month Performance: Rate as "Rapidly Growing", "Good", "Average", "Worsening", or "Bad" with 3-5 concrete indicators (revenue growth, profitability/FCF, stock or valuation trend, ARR/user momentum, churn/headwinds).`,
    `5. Last 4 Quarters Performance (Public companies ONLY): Provide the last 4 reported fiscal quarters with quarter label, revenue, YoY %, EPS/profitability (beat/miss or margin), and a 1-line highlight. If private, set available=false and quarters=[].`,
    `6. Products / Features Released (Last 12 Months): 2-4 notable launches or major updates.`,
    `7. Future Innovation Outlook: Strategic bets, AI/product roadmap from their official site, blog, earnings calls, or reputable tech/industry outlets (name the sources).`,
    `8. Glassdoor Reviews: Overall rating (out of 5), review count, recommend %, CEO approval % if found, plus 2-3 recurring pros and 2-3 recurring cons.`,
    `9. Levels.fyi Salary for "${jobTitle || 'General Role'}": Provide Levels.fyi compensation specifically for "${companyName}" and this role, broken down separately for USA (USD) and Canada (CAD). Include total comp range, base, equity/bonus if reported. If Levels.fyi has no data for a country, set available=false honestly.`,
    `10. Reported Layoffs (Last 12 Months): Classify as "None Reported", "Minor / Targeted", "Major Layoffs", or "Unknown" with dates/scale/teams if any occurred in the past 12 months.`,
    `11. Top 3 News (Last 12 Months): The 3 most important recent stories any job seeker must know (acquisitions, leadership changes, funding, lawsuits, RTO, major wins/losses) with why each matters to a candidate.`,
  ].filter(Boolean);

  if (extraLiveContext?.trim()) {
    lines.push(
      '',
      '=== VERIFIED LIVE EXTERNAL CONTEXT ===',
      extraLiveContext.trim(),
      '=== END LIVE CONTEXT ==='
    );
  }

  if (includeRawJsonReminder) {
    lines.push(
      '',
      'CRITICAL OUTPUT FORMAT: Return ONLY a single valid JSON object with these exact top-level keys: companyName, roleAnalyzed, oneLineSummary, worthApplyingSignal ("Strong"|"Solid"|"Mixed"|"Cautious"), worthApplyingReason, businessModel ({type, mixDetails, explanation}), productsAndRevenue ({coreProducts, howTheyMakeMoney}), ownership ({status, ticker, details}), performance12m ({rating, summary, indicators: [{label, value, sentiment}]}), quarterlyPerformance ({available, summary, quarters: [{quarter, revenue, yoyChange, epsOrProfit, highlight}]}), recentReleases12m ([{name, date, summary}]), innovationOutlook ({summary, themes, sources}), glassdoor ({rating, reviewCount, recommendToFriend, ceoApproval, pros, cons, summary}), levelsFyiSalary ({roleMatched, usa: {available, totalCompRange, baseSalary, equityAndBonus, notes}, canada: {available, totalCompRange, baseSalary, equityAndBonus, notes}, dataNote}), layoffs12m ({status, summary, events: [{date, scale, details}]}), topNews12m ([{headline, date, source, url, whyItMatters}]). Do NOT include markdown prose outside the JSON.'
    );
  }

  return lines.join('\n');
}
