import type { GroundingSource } from '@/shared/types';

export interface TavilySearchBundle {
  contextText: string;
  sources: GroundingSource[];
}

interface TavilyApiResponse {
  answer?: string;
  results?: Array<{
    title?: string;
    url?: string;
    content?: string;
  }>;
}

async function runSingleTavilyQuery(
  apiKey: string,
  query: string,
  fetchImpl?: typeof fetch
): Promise<TavilyApiResponse | null> {
  const doFetch = !fetchImpl || fetchImpl === globalThis.fetch
    ? (u: string, init: RequestInit) => globalThis.fetch(u, init)
    : fetchImpl;

  try {
    const res = await doFetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: 'basic',
        max_results: 5,
        include_answer: true,
      }),
    });
    if (!res.ok) return null;
    return (await res.json()) as TavilyApiResponse;
  } catch {
    return null;
  }
}

/**
 * Runs 2 focused live web searches via Tavily (free tier: 1,000 searches/month)
 * to supply real-time Glassdoor, Levels.fyi (US & Canada), product launches,
 * layoffs, and innovation context when Gemini search grounding is unavailable
 * or when failing over to Groq / OpenRouter.
 */
export async function gatherTavilyWebContext(params: {
  apiKey: string;
  companyName: string;
  jobTitle: string;
  fetchImpl?: typeof fetch;
}): Promise<TavilySearchBundle> {
  const cleanKey = params.apiKey.trim();
  if (!cleanKey) return { contextText: '', sources: [] };

  const { companyName, jobTitle, fetchImpl } = params;
  const [bizRes, careerRes] = await Promise.all([
    runSingleTavilyQuery(
      cleanKey,
      `${companyName} business model products 12 month performance new features roadmap layoffs`,
      fetchImpl
    ),
    runSingleTavilyQuery(
      cleanKey,
      `${companyName} glassdoor rating reviews levels.fyi "${jobTitle || 'Software Engineer'}" salary USA Canada`,
      fetchImpl
    ),
  ]);

  const sections: string[] = [];
  const sources: GroundingSource[] = [];
  const seen = new Set<string>();

  const collect = (label: string, data: TavilyApiResponse | null) => {
    if (!data) return;
    const lines: string[] = [`[TAVILY LIVE WEB SEARCH: ${label}]`];
    if (data.answer) {
      lines.push(`Summary: ${data.answer}`);
    }
    for (const r of data.results ?? []) {
      const title = r.title?.trim() || 'Web Result';
      const url = r.url?.trim() || '';
      const snippet = (r.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 320);
      if (snippet) {
        lines.push(`- ${title}: ${snippet}`);
      }
      if (url && !seen.has(url)) {
        seen.add(url);
        sources.push({ title, url });
      }
    }
    if (lines.length > 1) {
      sections.push(lines.join('\n'));
    }
  };

  collect('Company, Products, Performance & Layoffs', bizRes);
  collect('Glassdoor & Levels.fyi US/Canada Comp', careerRes);

  return {
    contextText: sections.join('\n\n'),
    sources: sources.slice(0, 10),
  };
}
