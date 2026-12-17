import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { detectJobContext } from '@/extractors';

function createDoc(html: string): Document {
  return new JSDOM(html).window.document;
}

describe('Multi-site job posting extractors', () => {
  it('extracts company, title, and location from LinkedIn split-pane view', () => {
    const doc = createDoc(`
      <html>
        <head><title>Senior Software Engineer | LinkedIn</title></head>
        <body>
          <div class="job-details-jobs-unified-top-card__company-name">
            <a href="/company/shopify/">Shopify</a>
          </div>
          <div class="job-details-jobs-unified-top-card__job-title">
            <h1>Senior Backend Engineer</h1>
          </div>
          <div class="job-details-jobs-unified-top-card__primary-description-container">
            <span class="tvm__text">Toronto, ON (Remote)</span>
          </div>
        </body>
      </html>
    `);

    const job = detectJobContext(
      doc,
      'https://www.linkedin.com/jobs/collections/recommended/?currentJobId=123456'
    );
    expect(job).not.toBeNull();
    expect(job?.site).toBe('linkedin');
    expect(job?.companyName).toBe('Shopify');
    expect(job?.jobTitle).toBe('Senior Backend Engineer');
    expect(job?.location).toBe('Toronto, ON (Remote)');
  });

  it('ignores non-job LinkedIn feed pages', () => {
    const doc = createDoc(`<html><body><h1>Feed</h1></body></html>`);
    const job = detectJobContext(doc, 'https://www.linkedin.com/feed/');
    expect(job).toBeNull();
  });

  it('extracts company and title from Indeed (including ca.indeed.com)', () => {
    const doc = createDoc(`
      <html>
        <body>
          <div data-testid="inlineHeader-companyName"><a href="#">Wealthsimple</a></div>
          <h1 data-testid="jobsearch-JobInfoHeader-title"><span>Staff Software Engineer - job post</span></h1>
          <div data-testid="inlineHeader-companyLocation">Toronto, ON</div>
        </body>
      </html>
    `);

    const job = detectJobContext(doc, 'https://ca.indeed.com/jobs?q=software&vjk=abc123');
    expect(job?.site).toBe('indeed');
    expect(job?.companyName).toBe('Wealthsimple');
    expect(job?.jobTitle).toBe('Staff Software Engineer');
    expect(job?.location).toBe('Toronto, ON');
  });

  it('extracts from Built In Toronto using DOM and JSON-LD fallback', () => {
    const doc = createDoc(`
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org/",
              "@type": "JobPosting",
              "title": "Senior Product Manager",
              "hiringOrganization": { "@type": "Organization", "name": "1Password" },
              "jobLocation": {
                "@type": "Place",
                "address": { "addressLocality": "Toronto", "addressRegion": "ON", "addressCountry": "CA" }
              }
            }
          </script>
        </head>
        <body><h1>Senior Product Manager</h1></body>
      </html>
    `);

    const job = detectJobContext(doc, 'https://www.builtintoronto.com/job/senior-product-manager/999');
    expect(job?.site).toBe('builtin');
    expect(job?.companyName).toBe('1Password');
    expect(job?.jobTitle).toBe('Senior Product Manager');
    expect(job?.location).toBe('Toronto, ON, CA');
  });

  it('extracts from Greenhouse job boards', () => {
    const doc = createDoc(`
      <html>
        <head><title>Job Application for Staff Frontend Engineer at Figma</title></head>
        <body>
          <div class="job__title"><h1>Staff Frontend Engineer</h1></div>
          <div class="job__location">San Francisco, CA / Remote</div>
        </body>
      </html>
    `);

    const job = detectJobContext(doc, 'https://job-boards.greenhouse.io/figma/jobs/481516');
    expect(job?.site).toBe('greenhouse');
    expect(job?.companyName).toBe('Figma');
    expect(job?.jobTitle).toBe('Staff Frontend Engineer');
    expect(job?.location).toBe('San Francisco, CA / Remote');
  });

  it('extracts from Lever using logo alt / URL slug fallback', () => {
    const doc = createDoc(`
      <html>
        <body>
          <a class="main-header-logo"><img alt="Stripe logo" /></a>
          <div class="posting-headline"><h2>Distributed Systems Engineer</h2></div>
          <div class="posting-categories"><div class="location">Toronto / Seattle</div></div>
        </body>
      </html>
    `);

    const job = detectJobContext(doc, 'https://jobs.lever.co/stripe/abcd-1234');
    expect(job?.site).toBe('lever');
    expect(job?.companyName).toBe('Stripe');
    expect(job?.jobTitle).toBe('Distributed Systems Engineer');
  });

  it('extracts from Ashby job board', () => {
    const doc = createDoc(`
      <html>
        <head><title>Senior Engineer at Linear</title></head>
        <body>
          <h1 class="ashby-job-posting-heading">Senior Full Stack Engineer</h1>
        </body>
      </html>
    `);

    const job = detectJobContext(doc, 'https://jobs.ashbyhq.com/linear/job-123');
    expect(job?.site).toBe('ashby');
    expect(job?.companyName).toBe('Linear');
    expect(job?.jobTitle).toBe('Senior Full Stack Engineer');
  });

  it('extracts from Workday using subdomain fallback', () => {
    const doc = createDoc(`
      <html>
        <body>
          <h2 data-automation-id="jobPostingHeader">Principal Cloud Architect</h2>
          <div data-automation-id="locations"><dd>Vancouver, BC</dd></div>
        </body>
      </html>
    `);

    const job = detectJobContext(
      doc,
      'https://salesforce.wd12.myworkdayjobs.com/External_Career_Site/job/Principal-Cloud-Architect'
    );
    expect(job?.site).toBe('workday');
    expect(job?.companyName).toBe('Salesforce');
    expect(job?.jobTitle).toBe('Principal Cloud Architect');
    expect(job?.location).toBe('Vancouver, BC');
  });

  it('extracts from Wellfound', () => {
    const doc = createDoc(`
      <html>
        <body>
          <a href="/company/cohere"><h2>Cohere</h2></a>
          <h1>Applied AI Engineer</h1>
        </body>
      </html>
    `);

    const job = detectJobContext(doc, 'https://wellfound.com/jobs/2941234-applied-ai-engineer');
    expect(job?.site).toBe('wellfound');
    expect(job?.companyName).toBe('Cohere');
    expect(job?.jobTitle).toBe('Applied AI Engineer');
  });

  it('extracts from Glassdoor Canada and strips rating stars', () => {
    const doc = createDoc(`
      <html>
        <body>
          <div data-test="employer-name">Atlassian 4.1 ★</div>
          <h1 data-test="job-title">Senior Platform Engineer</h1>
          <div data-test="location">Remote - Canada</div>
        </body>
      </html>
    `);

    const job = detectJobContext(doc, 'https://www.glassdoor.ca/Job/canada-engineer-jobs.htm');
    expect(job?.site).toBe('glassdoor');
    expect(job?.companyName).toBe('Atlassian');
    expect(job?.jobTitle).toBe('Senior Platform Engineer');
    expect(job?.location).toBe('Remote - Canada');
  });
});
