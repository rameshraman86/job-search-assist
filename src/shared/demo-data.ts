import type { CompanyIntel } from './types';

export const DEMO_REPORTS: Record<string, CompanyIntel> = {
  shopify: {
    companyName: 'Shopify',
    roleAnalyzed: 'Senior Software Engineer',
    oneLineSummary:
      'Global commerce infrastructure platform powering millions of merchants with strong free cash flow and accelerating enterprise adoption.',
    worthApplyingSignal: 'Strong',
    worthApplyingReason:
      'Consistent 20%+ YoY revenue growth, healthy free cash flow margins, high engineering bar, and strong Canadian/US compensation.',
    businessModel: {
      type: 'B2B2C',
      mixDetails: 'B2B SaaS + B2B2C Payments & Consumer Shop App',
      explanation:
        'Primarily sells commerce software and infrastructure to businesses (B2B) while powering checkout, Shop Pay, and discovery directly for end consumers (B2B2C).',
    },
    productsAndRevenue: {
      coreProducts: [
        'Shopify Core & Shopify Plus (enterprise storefront SaaS)',
        'Shopify Payments & Shop Pay (payment processing)',
        'Shopify POS (in-person retail hardware & software)',
        'Shop App (consumer shopping & tracking marketplace)',
        'Shopify Capital & Markets (merchant financing & cross-border)',
      ],
      howTheyMakeMoney:
        'Two revenue engines: Merchant Solutions (~74% of revenue, mostly payment processing take-rates, FX, and shipping fees) and Subscription Solutions (~26%, recurring monthly SaaS plans).',
    },
    ownership: {
      status: 'Public',
      ticker: 'SHOP (NYSE / TSX)',
      details:
        'Publicly traded on NYSE and TSX (headquartered in Ottawa, remote-first "Digital by Design"). Large-cap tech leader.',
    },
    performance12m: {
      rating: 'Rapidly Growing',
      summary:
        'Delivered sustained 20%+ YoY revenue expansion over the past year while maintaining disciplined operating leverage and double-digit free cash flow margins following its logistics divestiture.',
      indicators: [
        { label: 'Revenue Growth', value: '~22–26% YoY', sentiment: 'positive' },
        { label: 'Free Cash Flow Margin', value: '16–20% range', sentiment: 'positive' },
        { label: 'Enterprise / B2B GMV', value: 'Rapid upmarket expansion', sentiment: 'positive' },
        { label: 'Valuation Sensitivity', value: 'High-multiple stock swings', sentiment: 'neutral' },
      ],
    },
    quarterlyPerformance: {
      available: true,
      summary:
        'Sample 4-quarter illustrative snapshot — switch to Live Mode with your Gemini API key for real-time filings.',
      quarters: [
        {
          quarter: 'Q4 (Sample)',
          revenue: '$2.81B',
          yoyChange: '+24% YoY',
          epsOrProfit: 'Beat • 21% FCF margin',
          highlight: 'Record Black Friday/Cyber Monday GMV; strong Shop Pay penetration.',
        },
        {
          quarter: 'Q1 (Sample)',
          revenue: '$2.36B',
          yoyChange: '+23% YoY',
          epsOrProfit: 'In-line • 15% FCF margin',
          highlight: 'International and B2B wholesale volumes outpaced core SMB growth.',
        },
        {
          quarter: 'Q2 (Sample)',
          revenue: '$2.54B',
          yoyChange: '+25% YoY',
          epsOrProfit: 'Beat • 17% FCF margin',
          highlight: 'Offline POS and European merchant attach rates accelerated.',
        },
        {
          quarter: 'Q3 (Sample)',
          revenue: '$2.68B',
          yoyChange: '+26% YoY',
          epsOrProfit: 'Beat • 19% FCF margin',
          highlight: 'AI-assisted storefront tools lifted Plus upgrades and retention.',
        },
      ],
    },
    recentReleases12m: [
      {
        name: 'Shopify Sidekick & Magic AI Suite',
        date: 'Last 12m',
        summary:
          'Expanded conversational AI assistant for merchant analytics, catalog generation, and workflow automation.',
      },
      {
        name: 'Shopify Editions (B2B & Managed Markets)',
        date: 'Last 12m',
        summary:
          'Shipped major B2B wholesale pricing, native tax/duty handling, and unified checkout extensibility.',
      },
      {
        name: 'POS Terminal & Tap-to-Pay Enhancements',
        date: 'Last 12m',
        summary:
          'Expanded omnichannel retail features across North America and Europe.',
      },
    ],
    innovationOutlook: {
      summary:
        'Heavy strategic investment in agentic commerce (AI assistants shopping and managing stores), enterprise replatforming away from legacy stacks, and global cross-border payments.',
      themes: ['Agentic Commerce AI', 'Enterprise B2B', 'Global Payments', 'Omnichannel POS'],
      sources: ['Shopify Editions', 'Quarterly Earnings Calls', 'Shopify Engineering Blog'],
    },
    glassdoor: {
      rating: '3.8 / 5.0',
      reviewCount: '3,900+ reviews',
      recommendToFriend: '~71%',
      ceoApproval: '~74%',
      pros: [
        'Digital-by-Design remote flexibility with strong engineering culture',
        'High-scale distributed systems & Ruby/React/Go craft',
        'Competitive equity & flexible total comp allocation (Flex Comp)',
      ],
      cons: [
        'Fast-paced reorgs and shifting team priorities',
        'Performance expectations and AI-adoption mandates are intense',
      ],
      summary:
        'Generally well-regarded for engineering autonomy, remote setup, and Flex Comp, balanced by high performance pressure and frequent project pivots.',
    },
    levelsFyiSalary: {
      roleMatched: 'Senior Software Engineer (L6 / Senior)',
      usa: {
        available: true,
        totalCompRange: '$210K – $275K USD',
        baseSalary: '$175K – $215K',
        equityAndBonus: '$35K – $60K/yr (Flex Comp)',
        notes: 'Sample Levels.fyi benchmark; live mode pulls latest reported US comp.',
      },
      canada: {
        available: true,
        totalCompRange: 'CA$175K – CA$235K CAD',
        baseSalary: 'CA$145K – CA$185K',
        equityAndBonus: 'CA$30K – CA$50K/yr (Flex Comp)',
        notes: 'Top-tier Canadian tech market pay (Toronto / Ottawa / Remote Canada).',
      },
      dataNote: 'Demo preview data. Add your Gemini API key in Settings for live Levels.fyi lookup.',
    },
    layoffs12m: {
      status: 'None Reported',
      summary:
        'No broad corporate layoff rounds reported in the last 12 months (unlike the major 2023 restructuring), though selective performance management and team reshuffling continue.',
      events: [],
    },
    topNews12m: [
      {
        headline: 'AI-first hiring & workflow mandate across engineering and product teams',
        date: 'Sample Preview',
        source: 'Industry Coverage',
        url: 'https://www.shopify.com/news',
        whyItMatters:
          'Candidates should expect strong emphasis on AI fluency and productivity tooling during interviews and day-to-day work.',
      },
      {
        headline: 'Enterprise B2B wins accelerate migration from legacy commerce suites',
        date: 'Sample Preview',
        source: 'Earnings Highlights',
        url: 'https://investors.shopify.com',
        whyItMatters:
          'Signals durable multi-year roadmap stability for enterprise platform, API, and data teams.',
      },
      {
        headline: 'Continued expansion of Shop Pay as a standalone checkout network',
        date: 'Sample Preview',
        source: 'Tech Press',
        url: 'https://www.shopify.com/news',
        whyItMatters:
          'Payments and fintech teams remain core growth drivers with strong headcount backing.',
      },
    ],
    groundingSources: [
      { title: 'Shopify Investor Relations (Demo)', url: 'https://investors.shopify.com' },
      { title: 'Shopify Newsroom (Demo)', url: 'https://www.shopify.com/news' },
    ],
    generatedAt: Date.now(),
    modelUsed: 'Demo Preview',
    isDemo: true,
  },

  wealthsimple: {
    companyName: 'Wealthsimple',
    roleAnalyzed: 'Senior Software Engineer',
    oneLineSummary:
      'Leading Canadian consumer fintech platform offering investing, high-interest cash accounts, tax filing, and crypto — privately held and rapidly scaling AUA.',
    worthApplyingSignal: 'Strong',
    worthApplyingReason:
      'Dominant Canadian fintech momentum, profitable/self-sustaining growth trajectory, and one of Toronto’s most sought-after product engineering cultures.',
    businessModel: {
      type: 'B2C',
      mixDetails: 'B2C Consumer Fintech (with minor B2B advisor tools)',
      explanation:
        'Directly serves Canadian retail consumers across investing, everyday banking/cash, tax filing, and retirement accounts.',
    },
    productsAndRevenue: {
      coreProducts: [
        'Self-Directed Stock & ETF Trading',
        'Managed Investing (Robo-advisor & Private Credit/Equity)',
        'Wealthsimple Cash (high-interest chequing & prepaid card)',
        'Wealthsimple Tax & Crypto Trading',
      ],
      howTheyMakeMoney:
        'Net interest spread on Cash/margin balances, FX conversion fees on USD trades, crypto spreads, management fees (0.2%–0.5% MER on managed portfolios), and interchange fees.',
    },
    ownership: {
      status: 'Private',
      details:
        'Private Canadian company majority-backed by Power Corporation of Canada (IGM Financial / Portag3). Headquartered in Toronto.',
    },
    performance12m: {
      rating: 'Rapidly Growing',
      summary:
        'Strong Assets Under Administration (AUA) expansion driven by high-net-worth Generation/Pinnacle client migrations from Canada’s Big 5 banks and rapid adoption of Cash & direct-deposit products.',
      indicators: [
        { label: 'AUA Growth', value: 'Rapid multi-billion CAD inflows', sentiment: 'positive' },
        { label: 'Client Base', value: '3M+ Canadians', sentiment: 'positive' },
        { label: 'Big-Bank Competition', value: 'Intensifying rate promos', sentiment: 'neutral' },
        { label: 'Rate Sensitivity', value: 'Interest rate cuts trim cash spread', sentiment: 'neutral' },
      ],
    },
    quarterlyPerformance: {
      available: false,
      summary:
        'Private company — does not file standalone quarterly public earnings (periodic AUA updates appear in Power Corp / IGM Financial filings).',
      quarters: [],
    },
    recentReleases12m: [
      {
        name: 'Credit Card & Everyday Banking Expansion',
        date: 'Last 12m',
        summary:
          'Expanded full-suite daily banking features including credit card rollout, bill pay, and wire transfers to challenge traditional banks.',
      },
      {
        name: 'Private Credit & Alternative Investments',
        date: 'Last 12m',
        summary:
          'Broadened access to private equity, private credit, and USD accounts for affluent retail clients.',
      },
    ],
    innovationOutlook: {
      summary:
        'Focused on becoming the primary financial operating system for Canadians — expanding lending/mortgages, credit products, AI-assisted financial planning, and active trading tools.',
      themes: ['Full-Stack Consumer Banking', 'Credit & Lending', 'Affluent Wealth Management', 'AI Financial Guidance'],
      sources: ['Wealthsimple Newsroom', 'IGM Financial Disclosures', 'BetaKit'],
    },
    glassdoor: {
      rating: '4.1 / 5.0',
      reviewCount: '500+ reviews',
      recommendToFriend: '~79%',
      ceoApproval: '~88%',
      pros: [
        'High-craft product & design focus with strong Toronto tech reputation',
        'Clear mission and visible customer impact across Canada',
        'Collaborative teams with strong engineering leadership',
      ],
      cons: [
        'Illiquid private equity until an IPO or secondary tender offer',
        'Regulated fintech compliance can slow certain launches',
      ],
      summary:
        'Consistently rated above average among Canadian fintechs for culture and product craft; main tradeoff is private equity liquidity.',
    },
    levelsFyiSalary: {
      roleMatched: 'Senior Software Engineer',
      usa: {
        available: false,
        totalCompRange: 'Not widely reported (Canada-focused)',
        notes: 'Wealthsimple primarily hires in Canada.',
      },
      canada: {
        available: true,
        totalCompRange: 'CA$165K – CA$220K CAD',
        baseSalary: 'CA$145K – CA$180K',
        equityAndBonus: 'CA$20K – CA$40K/yr (Private equity/options)',
        notes: 'Competitive Toronto market base; note private equity liquidity risk.',
      },
      dataNote: 'Demo preview data. Add your Gemini API key in Settings for live Levels.fyi lookup.',
    },
    layoffs12m: {
      status: 'None Reported',
      summary:
        'No layoffs reported in the last 12 months; actively hiring across engineering, product, and compliance in Canada.',
      events: [],
    },
    topNews12m: [
      {
        headline: 'AUA surges as Wealthsimple accelerates push into core Canadian banking',
        date: 'Sample Preview',
        source: 'BetaKit / Financial Post',
        url: 'https://newsroom.wealthsimple.com',
        whyItMatters:
          'Strong product-market fit and asset inflows reduce near-term layoff risk and support team growth.',
      },
      {
        headline: 'Secondary share tender offers and valuation markups from parent backers',
        date: 'Sample Preview',
        source: 'Canadian Business Press',
        url: 'https://newsroom.wealthsimple.com',
        whyItMatters:
          'Signals healthy investor confidence and occasional employee liquidity windows before any future IPO.',
      },
      {
        headline: 'Launch of new credit & lending products targeting Big 5 bank customers',
        date: 'Sample Preview',
        source: 'Fintech News',
        url: 'https://newsroom.wealthsimple.com',
        whyItMatters:
          'Creates greenfield engineering work in risk, underwriting, payments, and core ledger systems.',
      },
    ],
    groundingSources: [
      { title: 'Wealthsimple Newsroom (Demo)', url: 'https://newsroom.wealthsimple.com' },
    ],
    generatedAt: Date.now(),
    modelUsed: 'Demo Preview',
    isDemo: true,
  },
};
