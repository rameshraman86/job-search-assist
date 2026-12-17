import type { SupportedSite } from '@/shared/types';

export interface ExtractedJob {
  companyName: string;
  jobTitle: string;
  location?: string;
}

export interface SiteExtractor {
  site: SupportedSite;
  siteLabel: string;
  matches: (url: URL) => boolean;
  extract: (doc: Document, url: URL) => ExtractedJob | null;
}
