import { describe, expect, it } from 'vitest';
import {
  extractLast4QuartersFromSecFacts,
  formatCompactUsd,
  isLikelyCompanyMatch,
  parseGoogleNewsRssXml,
} from '@/services/public-data';

describe('Free public live data parsers', () => {
  it('accurately matches public company names without false positives', () => {
    expect(isLikelyCompanyMatch('Shopify', 'Shopify Inc.')).toBe(true);
    expect(isLikelyCompanyMatch('Datadog', 'Datadog, Inc.')).toBe(true);
    expect(isLikelyCompanyMatch('Palo Alto Networks', 'Palo Alto Networks, Inc.')).toBe(true);
    expect(isLikelyCompanyMatch('Wealthsimple', 'Simple Wealth Corp')).toBe(false);
    expect(isLikelyCompanyMatch('Stripe', 'Blue Stripe Holdings')).toBe(false);
  });

  it('extracts last 4 single quarters and computes YoY % from SEC EDGAR XBRL facts', () => {
    const mockFacts = {
      'us-gaap': {
        Revenues: {
          units: {
            USD: [
              // Prior year quarters (for YoY calculation)
              { start: '2024-01-01', end: '2024-03-31', val: 1000000000, fy: 2024, fp: 'Q1', form: '10-Q', filed: '2024-05-01' },
              { start: '2024-04-01', end: '2024-06-30', val: 1100000000, fy: 2024, fp: 'Q2', form: '10-Q', filed: '2024-08-01' },
              { start: '2024-07-01', end: '2024-09-30', val: 1200000000, fy: 2024, fp: 'Q3', form: '10-Q', filed: '2024-11-01' },
              { start: '2024-10-01', end: '2024-12-31', val: 1500000000, fy: 2024, fp: 'Q4', form: '10-K', filed: '2025-02-15' },
              // Full-year entry (should be filtered out because duration > 105 days)
              { start: '2024-01-01', end: '2024-12-31', val: 4800000000, fy: 2024, fp: 'FY', form: '10-K', filed: '2025-02-15' },
              // Latest 4 quarters
              { start: '2025-01-01', end: '2025-03-31', val: 1250000000, fy: 2025, fp: 'Q1', form: '10-Q', filed: '2025-05-01' },
              { start: '2025-04-01', end: '2025-06-30', val: 1320000000, fy: 2025, fp: 'Q2', form: '10-Q', filed: '2025-08-01' },
              { start: '2025-07-01', end: '2025-09-30', val: 1500000000, fy: 2025, fp: 'Q3', form: '10-Q', filed: '2025-11-01' },
              { start: '2025-10-01', end: '2025-12-31', val: 1800000000, fy: 2025, fp: 'Q4', form: '10-K', filed: '2026-02-15' },
            ],
          },
        },
        EarningsPerShareDiluted: {
          units: {
            'USD/shares': [
              { start: '2025-10-01', end: '2025-12-31', val: 0.62, fy: 2025, fp: 'Q4', form: '10-K', filed: '2026-02-15' },
            ],
          },
        },
        NetIncomeLoss: {
          units: {
            USD: [
              { start: '2025-10-01', end: '2025-12-31', val: 420000000, fy: 2025, fp: 'Q4', form: '10-K', filed: '2026-02-15' },
            ],
          },
        },
      },
    };

    const quarters = extractLast4QuartersFromSecFacts(mockFacts);
    expect(quarters).toHaveLength(4);
    expect(quarters[0].quarter).toBe('Q1 FY25');
    expect(quarters[0].revenue).toBe('$1.25B');
    expect(quarters[0].yoyChange).toBe('+25.0% YoY');
    expect(quarters[3].quarter).toBe('Q4 FY25');
    expect(quarters[3].revenue).toBe('$1.80B');
    expect(quarters[3].yoyChange).toBe('+20.0% YoY');
    expect(quarters[3].epsOrProfit).toBe('EPS $0.62 · Net $420.0M');
  });

  it('parses Google News RSS XML cleanly without DOMParser', () => {
    const xml = `
      <rss><channel>
        <item>
          <title><![CDATA[Shopify beats Q3 expectations &amp; raises outlook - Reuters]]></title>
          <link>https://news.google.com/rss/articles/abc</link>
          <pubDate>Thu, 12 Nov 2026 14:00:00 GMT</pubDate>
          <source url="https://www.reuters.com">Reuters</source>
        </item>
      </channel></rss>
    `;

    const items = parseGoogleNewsRssXml(xml, 5);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Shopify beats Q3 expectations & raises outlook');
    expect(items[0].source).toBe('Reuters');
    expect(items[0].link).toBe('https://news.google.com/rss/articles/abc');
  });

  it('formats compact USD figures cleanly', () => {
    expect(formatCompactUsd(2680000000)).toBe('$2.68B');
    expect(formatCompactUsd(-45200000)).toBe('-$45.2M');
  });
});
