import { describe, expect, it } from 'vitest';
import { buildCacheKey, normalizeKeySegment, normalizeRoleForCache } from '@/shared/storage';

describe('Cache key normalization', () => {
  it('strips corporate suffixes so Shopify Inc. and Shopify share a cache key', () => {
    expect(normalizeKeySegment('Shopify Inc.')).toBe('shopify');
    expect(normalizeKeySegment('Stripe, LLC')).toBe('stripe');
    expect(normalizeKeySegment('Wealthsimple Ltd.')).toBe('wealthsimple');
  });

  it('normalizes location noise in role titles for better cache hits', () => {
    expect(normalizeRoleForCache('Senior Software Engineer (Remote - Canada)')).toBe(
      'senior-software-engineer'
    );
    expect(
      buildCacheKey('Shopify Inc.', 'Senior Software Engineer (Toronto, Hybrid)')
    ).toBe(buildCacheKey('Shopify', 'Senior Software Engineer'));
  });

  it('keeps distinct roles at the same company separate for accurate salary lookup', () => {
    const swe = buildCacheKey('Shopify', 'Senior Software Engineer');
    const pm = buildCacheKey('Shopify', 'Senior Product Manager');
    expect(swe).not.toBe(pm);
  });
});
