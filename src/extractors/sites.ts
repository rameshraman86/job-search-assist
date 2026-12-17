import type { ExtractedJob, SiteExtractor } from './types';
import {
  cleanCompanyName,
  cleanJobTitle,
  cleanText,
  extractFromJsonLd,
  parseDocumentTitleFallback,
  queryFirstAttr,
  queryFirstElement,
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
    // Scope to the active right-hand job details pane first so we never read the 1st left-list card
    const detailRoot: ParentNode =
      queryFirstElement(doc, [
        '.jobs-search__job-details--wrapper',
        '.jobs-details__main-content',
        '.scaffold-layout__detail',
        '.job-view-layout',
        '.top-card-layout',
      ]) ?? doc;

    const companyRaw = queryFirstText(detailRoot, [
      '.job-details-jobs-unified-top-card__company-name a',
      '.job-details-jobs-unified-top-card__company-name',
      '.jobs-unified-top-card__company-name a',
      '.jobs-unified-top-card__company-name',
      '.topcard__org-name-link',
      '[data-test-id="job-details-company-name"]',
      '.jobs-details-top-card__company-url',
      'a[data-tracking-control-name="public_jobs_topcard-org-name"]',
      'a[href*="/company/"][data-test-app-aware-link]',
      'a[href*="/company/"]',
    ]);

    const titleRaw = queryFirstText(detailRoot, [
      '.job-details-jobs-unified-top-card__job-title h1',
      '.job-details-jobs-unified-top-card__job-title a',
      '.job-details-jobs-unified-top-card__job-title',
      '.jobs-unified-top-card__job-title h1',
      '.jobs-unified-top-card__job-title',
      '.top-card-layout__title',
      'h1.topcard__title',
      'h1.t-24',
      'h1',
    ]);

    const locationRaw = queryFirstText(detailRoot, [
      '.job-details-jobs-unified-top-card__primary-description-container .tvm__text',
      '.job-details-jobs-unified-top-card__bullet',
      '.jobs-unified-top-card__bullet',
      '.topcard__flavor--bullet',
    ]);

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (companyName && !/^linkedin$/i.test(companyName)) {
      return {
        companyName,
        jobTitle: jobTitle || 'Job Posting',
        location: cleanText(locationRaw) || undefined,
      };
    }

    const jsonLd = extractFromJsonLd(doc);
    if (jsonLd) return jsonLd;

    const fromTitle = parseDocumentTitleFallback(doc.title, /\s*\|\s*LinkedIn.*$/i);
    if (fromTitle && !/^linkedin$/i.test(fromTitle.companyName)) {
      return fromTitle;
    }
    return null;
  },
};

export const INDEED_EXTRACTOR: SiteExtractor = {
  site: 'indeed',
  siteLabel: 'Indeed',
  matches: (url) => isHostMatch(url.hostname, 'indeed.com'),
  extract: (doc, url): ExtractedJob | null => {
    // 1. Scope strictly to the active job detail pane (right side in split-pane or viewjob container)
    // so we NEVER accidentally grab the first card from the left search-results column.
    const detailPane = queryFirstElement(doc, [
      '#jobsearch-ViewjobPaneWrapper',
      '.jobsearch-RightPane',
      '.jobsearch-ViewJobLayout-jobDisplay',
      '#viewJobSSRRoot',
      '.fastviewjob',
      '[data-testid="viewJob-container"]',
      '.jobsearch-JobComponent',
    ]);

    if (detailPane) {
      const extracted = extractIndeedFromContainer(detailPane);
      if (extracted) return extracted;
    }

    // 2. If on split-pane search (`vjk=` or `jk=`), match the exact active job card in the left list
    const activeJobKey = url.searchParams.get('vjk') || url.searchParams.get('jk');
    if (activeJobKey) {
      const safeKey = activeJobKey.replace(/["\\]/g, '');
      const activeLink = queryFirstElement(doc, [
        `a[data-jk="${safeKey}"]`,
        `[data-jk="${safeKey}"]`,
      ]);
      const card =
        activeLink?.closest('.job_seen_beacon, .resultContent, li, [class*="cardOutline"]') ??
        queryFirstElement(doc, ['.vjs-highlight', '[aria-current="true"]']);
      if (card) {
        const cardCompany = cleanCompanyName(
          queryFirstText(card, [
            '[data-testid="company-name"]',
            '[data-company-name="true"]',
            '.companyName',
          ])
        );
        const cardTitle = cleanJobTitle(
          queryFirstText(card, [
            'h2.jobTitle span[title]',
            'h2.jobTitle a span',
            'h2.jobTitle',
            'a[data-jk] span',
          ])
        );
        const cardLocation = cleanText(
          queryFirstText(card, ['[data-testid="text-location"]', '.companyLocation'])
        );
        if (cardCompany && !/^indeed$/i.test(cardCompany)) {
          return {
            companyName: cardCompany,
            jobTitle: cardTitle || 'Job Posting',
            location: cardLocation || undefined,
          };
        }
      }
    }

    // 3. Standalone /viewjob page JSON-LD (always exact when present)
    const jsonLd = extractFromJsonLd(doc);
    if (jsonLd && !/^indeed$/i.test(jsonLd.companyName)) {
      return jsonLd;
    }

    // 4. Standalone /viewjob fallback without wrapper
    if (url.pathname.includes('viewjob') || activeJobKey) {
      const fallback = extractIndeedFromContainer(doc);
      if (fallback) return fallback;
    }

    // 5. Strict title fallback (guarding against "Job Search Canada | Indeed" landing pages)
    const titleFallback = parseDocumentTitleFallback(
      doc.title,
      /\s*[-|]\s*Indeed(\.[a-z.]+)?$/i
    );
    if (
      titleFallback &&
      !/^indeed$/i.test(titleFallback.companyName) &&
      !/^job search/i.test(titleFallback.jobTitle) &&
      !/\bjobs\b/i.test(titleFallback.companyName)
    ) {
      return titleFallback;
    }

    return null;
  },
};

function extractIndeedFromContainer(root: ParentNode): ExtractedJob | null {
  const companyRaw = queryFirstText(root, [
    '[data-testid="inlineHeader-companyName"] a',
    '[data-testid="inlineHeader-companyName"] span',
    '[data-testid="inlineHeader-companyName"]',
    '[data-company-name="true"] a',
    '[data-company-name="true"]',
    '.jobsearch-CompanyInfoContainer a[href*="/cmp/"]',
    '.jobsearch-CompanyInfoWithoutHeaderImage a[href*="/cmp/"]',
    'a[data-tn-element="companyName"]',
    '.jobsearch-InlineCompanyRating-companyHeader a',
    '.jobsearch-InlineCompanyRating-companyHeader',
    '[data-testid="company-name"]',
  ]);

  // Grab the inner span of Indeed's title heading first so hidden "- job post" sibling spans are avoided
  const titleEl = queryFirstElement(root, [
    'h1[data-testid="jobsearch-JobInfoHeader-title"]',
    'h2[data-testid="jobsearch-JobInfoHeader-title"]',
    '[data-testid="simpler-jobTitle"]',
    'h1.jobsearch-JobInfoHeader-title',
    'h2.jobsearch-JobInfoHeader-title',
    '.jobsearch-JobInfoHeader-title',
    'h1',
  ]);

  let titleRaw = '';
  if (titleEl) {
    // Prefer direct first child span text if Indeed splits title + "- job post" across spans
    const firstSpan = titleEl.querySelector(':scope > span:first-child');
    titleRaw = cleanText(firstSpan?.textContent || titleEl.textContent);
  }

  const locationRaw = queryFirstText(root, [
    '[data-testid="inlineHeader-companyLocation"]',
    '[data-testid="jobsearch-JobInfoHeader-companyLocation"]',
    '[data-testid="job-location"]',
    '.jobsearch-JobInfoHeader-subtitle > div:nth-child(2)',
  ]);

  const companyName = cleanCompanyName(companyRaw);
  const jobTitle = cleanJobTitle(titleRaw);

  if (companyName && !/^indeed$/i.test(companyName)) {
    return {
      companyName,
      jobTitle: jobTitle || 'Job Posting',
      location: cleanText(locationRaw) || undefined,
    };
  }
  return null;
}

export const BUILTIN_EXTRACTOR: SiteExtractor = {
  site: 'builtin',
  siteLabel: 'Built In',
  matches: (url) =>
    isHostMatch(url.hostname, 'builtin.com') ||
    isHostMatch(url.hostname, 'builtintoronto.com'),
  extract: (doc, url): ExtractedJob | null => {
    // On Built In job detail pages (/job/...), JSON-LD JobPosting is canonical and reliable
    const jsonLd = extractFromJsonLd(doc);
    if (jsonLd && !/^built\s*in/i.test(jsonLd.companyName)) {
      return jsonLd;
    }

    const detailRoot: ParentNode =
      queryFirstElement(doc, [
        '[data-id="job-detail"]',
        '.job-detail-container',
        'main',
      ]) ?? doc;

    const companyRaw = queryFirstText(detailRoot, [
      '[data-id="company-title"] a',
      '[data-id="company-title"]',
      'a[data-id="company-link"]',
      '.company-title-clamp',
      '.job-info-company-name',
      'a[href*="/company/"] h2',
      'a[href*="/company/"] span',
      'a[href^="/company/"]',
    ]);

    const titleRaw = queryFirstText(detailRoot, [
      'h1[data-id="job-title"]',
      '.job-header h1',
      'h1',
    ]);

    const locationRaw = queryFirstText(detailRoot, [
      '[data-id="job-location"]',
      '.job-location',
    ]);

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (companyName && !/^built\s*in/i.test(companyName)) {
      return {
        companyName,
        jobTitle: jobTitle || 'Job Posting',
        location: cleanText(locationRaw) || undefined,
      };
    }

    if (url.pathname.includes('/job/')) {
      const fromTitle = parseDocumentTitleFallback(
        doc.title,
        /\s*\|\s*Built In(\s+[A-Za-z]+)?$/i
      );
      if (fromTitle && !/^built\s*in/i.test(fromTitle.companyName)) {
        return fromTitle;
      }
    }
    return null;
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
      ]) ||
      jsonLd?.jobTitle ||
      '';

    const companyRaw =
      queryFirstText(doc, ['.company-name', '.header__company-name']) ||
      jsonLd?.companyName ||
      extractCompanyFromOgOrTitle(doc) ||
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
      queryFirstText(doc, ['h1.ashby-job-posting-heading', 'h1']) ||
      jsonLd?.jobTitle ||
      '';

    const companyRaw =
      jsonLd?.companyName ||
      parseCompanyFromAtTitle(doc.title) ||
      extractPathSlugCompany(url, 0);

    const locationRaw =
      queryFirstText(doc, ['.ashby-job-posting-left-pane-section p']) ||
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
    const detailRoot: ParentNode =
      queryFirstElement(doc, [
        '[data-test="JobDetail"]',
        '[role="dialog"]',
        '[class*="jobDetail"]',
        'main',
      ]) ?? doc;

    const companyRaw = queryFirstText(detailRoot, [
      'a[href^="/company/"] h2',
      'a[href^="/company/"] span',
      '[class*="companyName"] a',
      '[class*="companyName"]',
      '[data-test="StartupResult"] h2',
      'a[href^="/company/"]',
    ]);

    const titleRaw = queryFirstText(detailRoot, [
      'h1[class*="title"]',
      '[data-test="JobDetail"] h1',
      'h1',
    ]);

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (companyName && !/^wellfound$/i.test(companyName)) {
      return {
        companyName,
        jobTitle: jobTitle || 'Job Posting',
      };
    }

    const jsonLd = extractFromJsonLd(doc);
    if (jsonLd) return jsonLd;

    const fromTitle = parseDocumentTitleFallback(doc.title, /\s*\|\s*Wellfound.*$/i);
    if (fromTitle && !/^wellfound$/i.test(fromTitle.companyName)) {
      return fromTitle;
    }
    return null;
  },
};

export const GLASSDOOR_EXTRACTOR: SiteExtractor = {
  site: 'glassdoor',
  siteLabel: 'Glassdoor',
  matches: (url) =>
    isHostMatch(url.hostname, 'glassdoor.com') ||
    isHostMatch(url.hostname, 'glassdoor.ca'),
  extract: (doc, _url): ExtractedJob | null => {
    // Scope to the active right-hand job details panel so we don't grab the first left-column card
    const detailRoot: ParentNode =
      queryFirstElement(doc, [
        '[class*="JobDetails_jobDetailsContainer"]',
        '[data-test="job-details"]',
        '#JDCol',
        '.jobViewMinimal',
        'main',
      ]) ?? doc;

    const companyRaw = queryFirstText(detailRoot, [
      '[data-test="employer-name"]',
      '[class*="EmployerProfile_employerNameHeading"]',
      '[class*="EmployerProfile_compactEmployerName"]',
      '.css-87uc0g',
      '.e1tk4kwz1',
    ]);

    const titleRaw = queryFirstText(detailRoot, [
      '[data-test="job-title"]',
      'h1[id^="jd-job-title"]',
      '[class*="JobDetails_jobTitle"]',
      'h1',
    ]);

    const locationRaw = queryFirstText(detailRoot, [
      '[data-test="location"]',
      '[data-test="emp-location"]',
    ]);

    const companyName = cleanCompanyName(companyRaw);
    const jobTitle = cleanJobTitle(titleRaw);

    if (companyName && !/^glassdoor$/i.test(companyName)) {
      return {
        companyName,
        jobTitle: jobTitle || 'Job Posting',
        location: cleanText(locationRaw) || undefined,
      };
    }

    const jsonLd = extractFromJsonLd(doc);
    if (jsonLd) return jsonLd;

    const fromTitle = parseDocumentTitleFallback(doc.title, /\s*\|\s*Glassdoor.*$/i);
    if (fromTitle && !/^glassdoor$/i.test(fromTitle.companyName)) {
      return fromTitle;
    }
    return null;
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

function extractCompanyFromOgOrTitle(doc: Document): string {
  const ogTitle = queryFirstAttr(doc, ['meta[property="og:title"]'], 'content');
  const fromAt = parseCompanyFromAtTitle(ogTitle || doc.title);
  if (fromAt) return fromAt;
  return '';
}

function parseCompanyFromAtTitle(title: string): string {
  const match = cleanText(title).match(/\s+(?:at|@)\s+([^|\-–—]+?)(?:\s*[|\-–—]|$)/i);
  return match ? cleanCompanyName(match[1]) : '';
}
