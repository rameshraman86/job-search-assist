# Job Intel — Chrome Side Panel Extension

A standalone Chrome Extension (Manifest V3) that displays a concise, live **"Worth Applying?"** company briefing in Chrome's Side Panel whenever you browse job postings.

## What It Shows

For every detected (or manually entered) company & job role:

- **Executive Candidate Signal** — High-level verdict (`Strong`, `Solid`, `Mixed`, `Cautious`) with quick KPI strip
- **Business Model & Monetization** — `B2B`, `B2C`, `B2B2C`, or `Mix`, core products, and how they make money
- **Ownership Status** — `Public` (ticker, exchange, market cap) or `Private` (funding stage, valuation, backers)
- **Last 12 Months Performance** — Trajectory badge (`Rapidly Growing`, `Good`, `Average`, `Worsening`, `Bad`) plus concrete indicators
- **Last 4 Quarters Performance** — Revenue, YoY change, EPS/profitability, and highlights for public companies
- **Levels.fyi Salary Breakdown** — Matched to the advertised job role, split by **USA (USD)** and **Canada (CAD)**
- **Glassdoor Sentiment** — Rating, review count, recommend %, CEO approval, pros & cons
- **Reported Layoffs (Last 12M)** — Clear status badge + timeline if any rounds were reported
- **Product Releases (12M) & Future Innovation Outlook** — Notable recent launches and roadmap themes with sources
- **Top 3 News (Last 12M)** — Key stories a job seeker should know and *why each matters*
- **Verified Web Sources** — Grounding citations directly from Google Search + 1-click Markdown copy

## Supported Job Sites

Auto-detects company and job title (including SPA split-pane navigation) on:
- **LinkedIn** (`linkedin.com/jobs/*`)
- **Indeed** (`indeed.com`, `ca.indeed.com`, `*.indeed.com`)
- **Built In & Built In Toronto** (`builtin.com`, `builtintoronto.com`)
- **Greenhouse** (`boards.greenhouse.io`, `job-boards.greenhouse.io`)
- **Lever** (`jobs.lever.co`)
- **Ashby** (`jobs.ashbyhq.com`)
- **Workday** (`*.myworkdayjobs.com`)
- **Wellfound** (`wellfound.com`)
- **Glassdoor Jobs** (`glassdoor.com`, `glassdoor.ca`)
- Plus manual lookup for any other company or career page.

## Setup & Installation

### 1. Install dependencies & build
```bash
npm install
npm run build
```
This builds the ready-to-load Chrome extension into `dist/`.

### 2. Load into Chrome
1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `dist/` folder inside this project.
4. Pin **Job Intel** to your toolbar and click its icon to open the Side Panel.

### 3. Configure Gemini API Key & Free-Tier Resilience (Optional)
- Click the **Settings (gear)** icon inside the Side Panel.
- Paste a **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey) (stored locally in `chrome.storage.local` — no backend server needed).
- Click **Load models** → pick a **Flash** model → click **Test model** to verify support on your key.
- **Free-Tier Resilience (built-in & optional):**
  - **Free Live Public Data APIs** (ON by default, zero API key required): Automatically fetches **Yahoo Finance** (ticker & 12-month stock return), **SEC EDGAR** (official last 4 quarters revenue & EPS for US public companies), and **Google News RSS** (live 12-month news & layoff scan).
  - **Tavily Web Search (Optional)**: Add a free key (1,000 searches/mo) to provide live Glassdoor/Levels.fyi/product search if Gemini Search Grounding is restricted or on failover.
  - **Groq / OpenRouter Fallback LLM (Optional)**: Automatically takes over if Gemini hits a `429` rate/daily limit.
  - **Zero-AI Emergency Snapshot**: Even if all AI providers hit quota, public companies & news still display a live Yahoo/SEC/Google News snapshot instead of a blank error screen.
- Before adding a key, you can click **Demo: Shopify (Public)** or **Demo: Wealthsimple (Private)** to preview the full UI immediately.

## Development Scripts

```bash
npm run typecheck   # Run TypeScript strict type checking
npm test            # Run Vitest unit tests (extractors, Gemini client, cache)
npm run build       # Build extension bundle into dist/
npm run watch       # Rebuild automatically on file changes
```
