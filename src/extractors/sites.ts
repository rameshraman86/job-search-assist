import type { ExtractedJob, SiteExtractor } from './types';
import {
  cleanCompanyName,
  cleanJobTitle,
  cleanText,
  extractFromJsonLd,
  parseDocumentTitleFallback,
  queryFirstAttr,
  queryFirstText,
  titleCaseSlug,
} from './utils';

function isHostMatch(hostname: string, domain: string): boolean {
  const host = hostname.toLowerCase();
  return host === domain || host.endsWith(`.${domain}`);
}

export const LINKEDIN_EXTRACTOR: SiteExtractor = {
  site: 'linkedin',
  siteLabel: 'LinkedIn',
  matches: (url) =>
    isHostMatch(url.hostname, 'linkedin.com') &&
    (url.pathname.startsWith('/jobs') || url.searchParams.has('currentJobId')),
  extract: (doc, _url): ExtractedJob | null => {
    const companyRaw = queryFirstText(doc, [
      '.job-details-jobs-unified-top-card__company-name a',
      '.job-details-jobs-unified-top-card__company-name',
      '.jobs-unified-top-card__company-name a',
      '.jobs-unified-top-card__company-name',
      '.topcard__org-name-link',
      '[data-test-id="job-details-company-name"]',
      '.jobs-details-top-card__company-url',
      'a[data-tracking-control-name="public_jobs_topcard-org-name"]',
    ]);

    const titleRaw = queryFirstText(doc, [
      '.job-details-jobs-unified-top-card__job-title h1',
      '.job-details-jobs-unified-top-card__job-title a',
      '.job-details-jobs-unified-top-card__job-title',
      '.jobs-unified-top-card__job-title h1',
      '.jobs-unified-top-card__job-title',
      '.top-card-layout__title',
      'h1.topcard__title',
      'h1.t-24',
    ]);

    const locationRaw = queryFirstText(doc, [
      '.job-details-jobs-unified-top-card__primary-description-container .tvm__text',
      '.job-details-jobs-unified-top-card__bullet',
      '.jobs-unified-top-card__bullet',
      '.topcard__flavor--bullet',
    ]);

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (companyName) {
      return {
        companyName,
        jobTitle: jobTitle || 'Job Posting',
        location: cleanText(locationRaw) || undefined,
      };
    }

    return (
      extractFromJsonLd(doc) ||
      parseDocumentTitleFallback(doc.title, /\s*\|\s*LinkedIn.*$/i)
    );
  },
};

export const INDEED_EXTRACTOR: SiteExtractor = {
  site: 'indeed',
  siteLabel: 'Indeed',
  matches: (url) => isHostMatch(url.hostname, 'indeed.com'),
  extract: (doc, _url): ExtractedJob | null => {
    const companyRaw = queryFirstText(doc, [
      '[data-testid="inlineHeader-companyName"] a',
      '[data-testid="inlineHeader-companyName"]',
      '[data-company-name="true"] a',
      '[data-company-name="true"]',
      '.jobsearch-InlineCompanyRating-companyHeader a',
      '.jobsearch-InlineCompanyRating-companyHeader',
      '.jobsearch-CompanyInfoContainer a[data-testid="company-name"]',
      '.icl-u-lg-mr--sm a',
    ]);

    const titleRaw = queryFirstText(doc, [
      'h1[data-testid="jobsearch-JobInfoHeader-title"] span',
      'h1[data-testid="jobsearch-JobInfoHeader-title"]',
      'h2[data-testid="jobsearch-JobInfoHeader-title"] span',
      'h2[data-testid="jobsearch-JobInfoHeader-title"]',
      '.jobsearch-JobInfoHeader-title span',
      '.jobsearch-JobInfoHeader-title',
    ]);

    const locationRaw = queryFirstText(doc, [
      '[data-testid="inlineHeader-companyLocation"]',
      '[data-testid="job-location"]',
      '.jobsearch-JobInfoHeader-subtitle > div:nth-child(2)',
    ]);

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (companyName) {
      return {
        companyName,
        jobTitle: jobTitle || 'Job Posting',
        location: cleanText(locationRaw) || undefined,
      };
    }

    return (
      extractFromJsonLd(doc) ||
      parseDocumentTitleFallback(doc.title, /\s*-\s*Indeed(\.[a-z.]+)?$/i)
    );
  },
};

export const BUILTIN_EXTRACTOR: SiteExtractor = {
  site: 'builtin',
  siteLabel: 'Built In',
  matches: (url) =>
    isHostMatch(url.hostname, 'builtin.com') ||
    isHostMatch(url.hostname, 'builtintoronto.com'),
  extract: (doc, _url): ExtractedJob | null => {
    // Built In job detail pages always have rich JSON-LD + semantic headers
    const companyRaw = queryFirstText(doc, [
      '[data-id="company-title"] a',
      '[data-id="company-title"]',
      'a[data-id="company-link"]',
      '.company-title-clamp',
      '.job-info-company-name',
      'a[href*="/company/"] h2',
      'a[href*="/company/"] span',
      'a[href^="/company/"]',
    ]);

    const titleRaw = queryFirstText(doc, [
      'h1[data-id="job-title"]',
      '.job-header h1',
      'main h1',
      'h1',
    ]);

    const locationRaw = queryFirstText(doc, [
      '[data-id="job-location"]',
      '.job-location',
    ]);

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (companyName && jobTitle) {
      return {
        companyName,
        jobTitle,
        location: cleanText(locationRaw) || undefined,
      };
    }

    const jsonLd = extractFromJsonLd(doc);
    if (jsonLd) return jsonLd;

    if (companyName) {
      return {
        companyName,
        jobTitle: jobTitle || 'Job Posting',
        location: cleanText(locationRaw) || undefined,
      };
    }

    return parseDocumentTitleFallback(
      doc.title,
      /\s*\|\s*Built In(\s+[A-Za-z]+)?$/i
    );
  },
};

export const GREENHOUSE_EXTRACTOR: SiteExtractor = {
  site: 'greenhouse',
  siteLabel: 'Greenhouse',
  matches: (url) =>
    url.hostname.toLowerCase() === 'boards.greenhouse.io' ||
    url.hostname.toLowerCase() === 'job-boards.greenhouse.io',
  extract: (doc, url): ExtractedJob | null => {
    const jsonLd = extractFromJsonLd(doc);
    const titleRaw =
      queryFirstText(doc, [
        '.job__title h1',
        'h1.app-title',
        'main h1',
        'h1',
      ]) || jsonLd?.jobTitle || '';

    const companyRaw =
      queryFirstText(doc, [
        '.company-name',
        '.header__company-name',
      ]) ||
      jsonLd?.companyName ||
      extractCompanyFromOgSiteOrTitle(doc) ||
      extractPathSlugCompany(url, 0);

    const locationRaw =
      queryFirstText(doc, ['.job__location', '.location']) ||
      jsonLd?.location ||
      '';

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (!companyName) return null;
    return {
      companyName,
      jobTitle: jobTitle || 'Job Posting',
      location: cleanText(locationRaw) || undefined,
    };
  },
};

export const LEVER_EXTRACTOR: SiteExtractor = {
  site: 'lever',
  siteLabel: 'Lever',
  matches: (url) => url.hostname.toLowerCase() === 'jobs.lever.co',
  extract: (doc, url): ExtractedJob | null => {
    const jsonLd = extractFromJsonLd(doc);
    const titleRaw =
      queryFirstText(doc, ['.posting-headline h2', 'h2', 'h1']) ||
      jsonLd?.jobTitle ||
      '';

    const logoAlt = queryFirstAttr(doc, ['.main-header-logo img'], 'alt');
    const companyRaw =
      jsonLd?.companyName ||
      cleanCompanyName(logoAlt) ||
      extractPathSlugCompany(url, 0);

    const locationRaw =
      queryFirstText(doc, [
        '.posting-categories .location',
        '.sort-by-time.posting-category',
      ]) ||
      jsonLd?.location ||
      '';

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (!companyName) return null;
    return {
      companyName,
      jobTitle: jobTitle || 'Job Posting',
      location: cleanText(locationRaw) || undefined,
    };
  },
};

export const ASHBY_EXTRACTOR: SiteExtractor = {
  site: 'ashby',
  siteLabel: 'Ashby',
  matches: (url) => url.hostname.toLowerCase() === 'jobs.ashbyhq.com',
  extract: (doc, url): ExtractedJob | null => {
    const jsonLd = extractFromJsonLd(doc);
    const titleRaw =
      queryFirstText(doc, [
        'h1.ashby-job-posting-heading',
        'h1',
      ]) ||
      jsonLd?.jobTitle ||
      '';

    const companyRaw =
      jsonLd?.companyName ||
      parseCompanyFromAtTitle(doc.title) ||
      extractPathSlugCompany(url, 0);

    const locationRaw =
      queryFirstText(doc, [
        '.ashby-job-posting-left-pane-section p',
      ]) ||
      jsonLd?.location ||
      '';

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (!companyName) return null;
    return {
      companyName,
      jobTitle: jobTitle || 'Job Posting',
      location: cleanText(locationRaw) || undefined,
    };
  },
};

export const WORKDAY_EXTRACTOR: SiteExtractor = {
  site: 'workday',
  siteLabel: 'Workday',
  matches: (url) => isHostMatch(url.hostname, 'myworkdayjobs.com'),
  extract: (doc, url): ExtractedJob | null => {
    const jsonLd = extractFromJsonLd(doc);
    const titleRaw =
      queryFirstText(doc, [
        'h2[data-automation-id="jobPostingHeader"]',
        '[data-automation-id="jobPostingHeader"]',
        'h1',
      ]) ||
      jsonLd?.jobTitle ||
      '';

    // Workday subdomain is almost always <company>.wd5.myworkdayjobs.com
    const subdomain = url.hostname.split('.')[0] || '';
    const companyRaw =
      jsonLd?.companyName ||
      queryFirstAttr(doc, ['meta[property="og:site_name"]'], 'content') ||
      (subdomain && !/^wd\d+$/i.test(subdomain) ? titleCaseSlug(subdomain) : '');

    const locationRaw =
      queryFirstText(doc, [
        '[data-automation-id="locations"] dd',
        '[data-automation-id="locations"]',
      ]) ||
      jsonLd?.location ||
      '';

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (!companyName) return null;
    return {
      companyName,
      jobTitle: jobTitle || 'Job Posting',
      location: cleanText(locationRaw) || undefined,
    };
  },
};

export const WELLFOUND_EXTRACTOR: SiteExtractor = {
  site: 'wellfound',
  siteLabel: 'Wellfound',
  matches: (url) => isHostMatch(url.hostname, 'wellfound.com'),
  extract: (doc, _url): ExtractedJob | null => {
    const companyRaw = queryFirstText(doc, [
      '[data-test="StartupResult"] h2',
      'a[href^="/company/"] h2',
      'a[href^="/company/"] span',
      '[class*="companyName"] a',
      '[class*="companyName"]',
      'a[href^="/company/"]',
    ]);

    const titleRaw = queryFirstText(doc, [
      'h1[class*="title"]',
      '[data-test="JobDetail"] h1',
      'h1',
    ]);

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (companyName) {
      return {
        companyName,
        jobTitle: jobTitle || 'Job Posting',
      };
    }

    return (
      extractFromJsonLd(doc) ||
      parseDocumentTitleFallback(doc.title, /\s*\|\s*Wellfound.*$/i)
    );
  },
};

export const GLASSDOOR_EXTRACTOR: SiteExtractor = {
  site: 'glassdoor',
  siteLabel: 'Glassdoor',
  matches: (url) =>
    isHostMatch(url.hostname, 'glassdoor.com') ||
    isHostMatch(url.hostname, 'glassdoor.ca'),
  extract: (doc, _url): ExtractedJob | null => {
    const companyRaw = queryFirstText(doc, [
      '[data-test="employer-name"]',
      '[class*="EmployerProfile_employerNameHeading"]',
      '[class*="EmployerProfile_compactEmployerName"]',
      '.css-87uc0g',
      '.e1tk4kwz1',
    ]);

    const titleRaw = queryFirstText(doc, [
      '[data-test="job-title"]',
      'h1[id^="jd-job-title"]',
      '[class*="JobDetails_jobTitle"]',
      'h1',
    ]);

    const locationRaw = queryFirstText(doc, [
      '[data-test="location"]',
      '[data-test="emp-location"]',
    ]);

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (companyName) {
      return {
        companyName,
        jobTitle: jobTitle || 'Job Posting',
        location: cleanText(locationRaw) || undefined,
      };
    }

    return (
      extractFromJsonLd(doc) ||
      parseDocumentTitleFallback(doc.title, /\s*\|\s*Glassdoor.*$/i)
    );
  },
};

export const ALL_SITE_EXTRACTORS: SiteExtractor[] = [
  LINKEDIN_EXTRACTOR,
  INDEED_EXTRACTOR,
  BUILTIN_EXTRACTOR,
  GREENHOUSE_EXTRACTOR,
  LEVER_EXTRACTOR,
  ASHBY_EXTRACTOR,
  WORKDAY_EXTRACTOR,
  WELLFOUND_EXTRACTOR,
  GLASSDOOR_EXTRACTOR,
];

function extractPathSlugCompany(url: URL, segmentIndex: number): string {
  const segments = url.pathname.split('/').filter(Boolean);
  const slug = segments[segmentIndex];
  if (!slug || slug === 'jobs' || slug === 'embed') return '';
  return titleCaseSlug(slug);
}

function extractCompanyFromOgSiteOrTitle(doc: Document): string {
  const ogTitle = queryFirstAttr(doc, ['meta[property="og:title"]'], 'content');
  const fromAt = parseCompanyFromAtTitle(ogTitle || doc.title);
  if (fromAt) return fromAt;
  return '';
}

function parseCompanyFromAtTitle(title: string): string {
  const match = cleanText(title).match(/\bat\s+([^|\-–—]+?)(?:\s*[|\-–—]|$)/i);
  return match ? cleanCompanyName(match[1]) : '';
}
