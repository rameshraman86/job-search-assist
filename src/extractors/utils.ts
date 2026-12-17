import type { ExtractedJob } from './types';

export function cleanText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanCompanyName(raw: string): string {
  let s = cleanText(raw);
  // Strip common noise suffixes/badges/ratings from job sites (Indeed, Glassdoor, LinkedIn)
  s = s.replace(/\s*\d+(\.\d+)?\s*(★|☆|out of 5|stars?).*$/i, '');
  s = s.replace(/\s*\(\d+(\.\d+)?\s*stars?\)/i, '');
  // Trailing standalone decimal rating like "Shopify 3.9" or "Atlassian4.1"
  s = s.replace(/\s*\d\.\d\s*$/, '');
  s = s.replace(/\s*·\s*Follow.*$/i, '');
  s = s.replace(/\s*logo$/i, '');
  s = s.replace(/^at\s+/i, '');
  s = s.replace(/\s*\|\s*.*$/, '');
  return cleanText(s);
}

export function cleanJobTitle(raw: string): string {
  let s = cleanText(raw);
  // Indeed appends "- job post" often in an adjacent span without leading space
  s = s.replace(/\s*[-–—]\s*job\s*post$/i, '');
  s = s.replace(/\s*\(new\)$/i, '');
  s = s.replace(/\s*new$/i, '');
  return cleanText(s);
}

export function queryFirstElement(
  root: ParentNode,
  selectors: string[]
): Element | null {
  for (const selector of selectors) {
    try {
      const el = root.querySelector(selector);
      if (el) return el;
    } catch {
      // Ignore unsupported selector
    }
  }
  return null;
}

export function queryFirstText(
  root: ParentNode,
  selectors: string[]
): string {
  for (const selector of selectors) {
    try {
      const el = root.querySelector(selector);
      if (!el) continue;
      const text = cleanText(el.textContent);
      if (text) return text;
    } catch {
      // Ignore invalid selector in older DOM engines
    }
  }
  return '';
}

export function queryFirstAttr(
  root: ParentNode,
  selectors: string[],
  attr: string
): string {
  for (const selector of selectors) {
    try {
      const el = root.querySelector(selector);
      if (!el) continue;
      const val = cleanText(el.getAttribute(attr));
      if (val) return val;
    } catch {
      // Ignore
    }
  }
  return '';
}

/**
 * Parse schema.org JobPosting from JSON-LD scripts (present on Built In, Indeed viewjob,
 * Greenhouse, Lever, Ashby, Workday, Glassdoor, LinkedIn standalone pages, etc.)
 */
export function extractFromJsonLd(doc: Document): ExtractedJob | null {
  const scripts = Array.from(
    doc.querySelectorAll('script[type="application/ld+json"]')
  );

  for (const script of scripts) {
    const raw = script.textContent?.trim();
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      const jobNode = findJobPostingNode(parsed);
      if (!jobNode) continue;

      const org = jobNode.hiringOrganization as
        | { name?: string }
        | string
        | undefined;
      const companyRaw = typeof org === 'string' ? org : org?.name ?? '';
      const titleRaw = typeof jobNode.title === 'string' ? jobNode.title : '';
      const location = extractJsonLdLocation(jobNode.jobLocation);

      const companyName = cleanCompanyName(companyRaw);
      const jobTitle = cleanJobTitle(titleRaw);

      if (companyName) {
        return {
          companyName,
          jobTitle: jobTitle || 'General Role',
          location: location || undefined,
        };
      }
    } catch {
      // Malformed JSON-LD block; skip safely
    }
  }
  return null;
}

function findJobPostingNode(
  node: unknown
): Record<string, unknown> | null {
  if (!node || typeof node !== 'object') return null;

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJobPostingNode(item);
      if (found) return found;
    }
    return null;
  }

  const record = node as Record<string, unknown>;
  const typeVal = record['@type'];
  if (
    typeVal === 'JobPosting' ||
    (Array.isArray(typeVal) && typeVal.includes('JobPosting'))
  ) {
    return record;
  }

  if (Array.isArray(record['@graph'])) {
    return findJobPostingNode(record['@graph']);
  }

  return null;
}

function extractJsonLdLocation(loc: unknown): string {
  if (!loc) return '';
  if (typeof loc === 'string') return cleanText(loc);
  if (Array.isArray(loc)) {
    for (const item of loc) {
      const res = extractJsonLdLocation(item);
      if (res) return res;
    }
    return '';
  }
  if (typeof loc === 'object') {
    const obj = loc as Record<string, unknown>;
    const addr = obj.address as Record<string, unknown> | string | undefined;
    if (typeof addr === 'string') return cleanText(addr);
    if (addr && typeof addr === 'object') {
      const parts = [
        addr.addressLocality,
        addr.addressRegion,
        addr.addressCountry,
      ]
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .map((p) => p.trim());
      if (parts.length > 0) return parts.join(', ');
    }
    if (typeof obj.name === 'string') return cleanText(obj.name);
  }
  return '';
}

export function titleCaseSlug(slug: string): string {
  return cleanText(
    decodeURIComponent(slug)
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

/**
 * Fallback parser for `<title>` patterns like:
 * - "Senior Software Engineer at Stripe | LinkedIn"
 * - "Senior Software Engineer @ Linear"
 * - "Staff Engineer - Shopify - Toronto, ON | Indeed.com"
 */
export function parseDocumentTitleFallback(
  title: string,
  siteStripPattern?: RegExp
): ExtractedJob | null {
  let cleaned = cleanText(title);
  if (!cleaned) return null;
  if (siteStripPattern) {
    cleaned = cleanText(cleaned.replace(siteStripPattern, ''));
  }

  // Pattern: "<Role> at <Company>" or "<Role> @ <Company>"
  const atMatch = cleaned.match(/^(.+?)\s+(?:at|@)\s+([^|\-–—]+)$/i);
  if (atMatch) {
    const jobTitle = cleanJobTitle(atMatch[1]);
    const companyName = cleanCompanyName(atMatch[2]);
    if (companyName && jobTitle) {
      return { companyName, jobTitle };
    }
  }

  // Pattern: "<Role> - <Company>" or "<Role> | <Company>"
  const parts = cleaned
    .split(/\s+[|\-–—]\s+/)
    .map((p) => cleanText(p))
    .filter(Boolean);
  if (parts.length >= 2) {
    const jobTitle = cleanJobTitle(parts[0]);
    const companyName = cleanCompanyName(parts[1]);
    if (companyName && jobTitle) {
      return { companyName, jobTitle };
    }
  }

  return null;
}
