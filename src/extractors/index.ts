import type { JobContext } from '@/shared/types';
import { ALL_SITE_EXTRACTORS } from './sites';
import { extractFromJsonLd } from './utils';

export function detectJobContext(
  doc: Document,
  href: string,
  now = Date.now()
): JobContext | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }

  for (const extractor of ALL_SITE_EXTRACTORS) {
    if (!extractor.matches(url)) continue;
    const extracted = extractor.extract(doc, url);
    if (extracted && extracted.companyName) {
      return {
        companyName: extracted.companyName,
        jobTitle: extracted.jobTitle,
        location: extracted.location,
        site: extractor.site,
        siteLabel: extractor.siteLabel,
        url: href,
        detectedAt: now,
      };
    }
    return null;
  }

  // Generic JSON-LD JobPosting fallback if invoked on another job board
  const generic = extractFromJsonLd(doc);
  if (generic && generic.companyName) {
    return {
      companyName: generic.companyName,
      jobTitle: generic.jobTitle,
      location: generic.location,
      site: 'generic',
      siteLabel: url.hostname.replace(/^www\./, ''),
      url: href,
      detectedAt: now,
    };
  }

  return null;
}

export { ALL_SITE_EXTRACTORS } from './sites';
