import type {
  CompanyIntel,
  CountryCompensation,
  JobContext,
  PerformanceRating,
} from '@/shared/types';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function externalLink(href: string, label: string, className?: string): HTMLAnchorElement {
  const a = el('a', className, label);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

function pill(text: string, variant: 'default' | 'green' | 'amber' | 'red' | 'accent' = 'default'): HTMLSpanElement {
  const cls = variant === 'default' ? 'pill' : `pill pill-${variant}`;
  return el('span', cls, text);
}

function signalVariant(signal: CompanyIntel['worthApplyingSignal']): 'green' | 'amber' | 'red' {
  if (signal === 'Strong' || signal === 'Solid') return 'green';
  if (signal === 'Mixed') return 'amber';
  return 'red';
}

function performanceVariant(rating: PerformanceRating): 'green' | 'amber' | 'red' {
  if (rating === 'Rapidly Growing' || rating === 'Good') return 'green';
  if (rating === 'Average') return 'amber';
  return 'red';
}

function layoffVariant(status: CompanyIntel['layoffs12m']['status']): 'green' | 'amber' | 'red' | 'default' {
  if (status === 'None Reported') return 'green';
  if (status === 'Minor / Targeted') return 'amber';
  if (status === 'Major Layoffs') return 'red';
  return 'default';
}

function formatRelativeTime(timestamp: number): string {
  const diffMin = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.round(diffHrs / 24);
  return `${diffDays}d ago`;
}

export function renderOnboardingState(
  container: HTMLElement,
  opts: {
    hasApiKey: boolean;
    onOpenSettings: () => void;
    onLoadDemo: (key: 'shopify' | 'wealthsimple') => void;
  }
): void {
  container.innerHTML = '';

  const card = el('section', 'card state-card');
  const title = el(
    'h2',
    undefined,
    opts.hasApiKey
      ? 'Open a job posting to get started'
      : 'Instant Company Briefings on Job Sites'
  );
  const desc = el(
    'p',
    undefined,
    opts.hasApiKey
      ? 'Browse LinkedIn, Indeed, Built In Toronto, Greenhouse, Lever, Ashby, Workday, Wellfound, or Glassdoor — or type any company above.'
      : 'Add your Gemini API key in Settings for live Google-Search-grounded company intel, or preview a sample briefing below.'
  );

  card.append(title, desc);

  if (!opts.hasApiKey) {
    const setupBtn = el('button', 'primary-btn full-width', 'Add Gemini API Key');
    setupBtn.type = 'button';
    setupBtn.addEventListener('click', opts.onOpenSettings);
    card.appendChild(setupBtn);
  }

  const demoLabel = el('p', 'tiny-note', 'Preview how a briefing looks:');
  demoLabel.style.marginTop = '14px';
  const btnRow = el('div', 'demo-btn-row');

  const btnShopify = el('button', 'secondary-btn', 'Demo: Shopify (Public)');
  btnShopify.type = 'button';
  btnShopify.addEventListener('click', () => opts.onLoadDemo('shopify'));

  const btnWealthsimple = el('button', 'secondary-btn', 'Demo: Wealthsimple (Private)');
  btnWealthsimple.type = 'button';
  btnWealthsimple.addEventListener('click', () => opts.onLoadDemo('wealthsimple'));

  btnRow.append(btnShopify, btnWealthsimple);
  card.append(demoLabel, btnRow);

  const sitesCard = el('section', 'card');
  sitesCard.appendChild(el('h3', 'section-title', 'Auto-Supported Job Sites'));
  const pills = el('div', 'pill-row');
  for (const name of [
    'LinkedIn',
    'Indeed',
    'Built In Toronto',
    'Built In',
    'Greenhouse',
    'Lever',
    'Ashby',
    'Workday',
    'Wellfound',
    'Glassdoor',
  ]) {
    pills.appendChild(pill(name));
  }
  sitesCard.appendChild(pills);

  container.append(card, sitesCard);
}

export function renderReadyToAnalyzeState(
  container: HTMLElement,
  opts: {
    job: JobContext;
    hasApiKey: boolean;
    onAnalyze: () => void;
    onOpenSettings: () => void;
    onLoadDemo: (key: 'shopify' | 'wealthsimple') => void;
  }
): void {
  container.innerHTML = '';

  const card = el('section', 'card state-card');
  const badgeRow = el('div', 'demo-btn-row');
  badgeRow.style.marginTop = '0';
  badgeRow.style.marginBottom = '10px';
  badgeRow.appendChild(pill(`Detected on ${opts.job.siteLabel}`, 'accent'));
  card.appendChild(badgeRow);

  card.appendChild(el('h2', undefined, opts.job.companyName));
  const roleLine = opts.job.location
    ? `${opts.job.jobTitle} · ${opts.job.location}`
    : opts.job.jobTitle;
  card.appendChild(el('p', undefined, roleLine));

  if (opts.hasApiKey) {
    const analyzeBtn = el('button', 'primary-btn full-width', 'Analyze Company');
    analyzeBtn.type = 'button';
    analyzeBtn.addEventListener('click', opts.onAnalyze);
    card.appendChild(analyzeBtn);
  } else {
    const setupBtn = el('button', 'primary-btn full-width', 'Add API Key to Analyze');
    setupBtn.type = 'button';
    setupBtn.addEventListener('click', opts.onOpenSettings);
    card.appendChild(setupBtn);

    const demoRow = el('div', 'demo-btn-row');
    const btnShopify = el('button', 'secondary-btn', 'Demo: Shopify');
    btnShopify.type = 'button';
    btnShopify.addEventListener('click', () => opts.onLoadDemo('shopify'));
    const btnWealthsimple = el('button', 'secondary-btn', 'Demo: Wealthsimple');
    btnWealthsimple.type = 'button';
    btnWealthsimple.addEventListener('click', () => opts.onLoadDemo('wealthsimple'));
    demoRow.append(btnShopify, btnWealthsimple);
    card.appendChild(demoRow);
  }

  container.appendChild(card);
}

export function renderStoppedState(
  container: HTMLElement,
  opts: {
    companyName: string;
    jobTitle: string;
    onAnalyze: () => void;
  }
): void {
  container.innerHTML = '';

  const card = el('section', 'card state-card');
  card.appendChild(el('h2', undefined, 'Stopped by User'));
  const target = opts.companyName
    ? `${opts.companyName}${opts.jobTitle ? ` (${opts.jobTitle})` : ''}`
    : 'this company';
  card.appendChild(
    el(
      'p',
      undefined,
      `You stopped pulling information for ${target}. Click Analyze below whenever you want to rerun and pull details.`
    )
  );

  const rerunBtn = el('button', 'primary-btn full-width', 'Analyze');
  rerunBtn.type = 'button';
  rerunBtn.addEventListener('click', opts.onAnalyze);
  card.appendChild(rerunBtn);

  container.appendChild(card);
}

export function renderLoadingState(
  container: HTMLElement,
  companyName: string,
  jobTitle: string
): void {
  container.innerHTML = '';

  const card = el('section', 'card');
  const header = el('div', 'loading-header');
  header.appendChild(el('div', 'spinner'));
  const textWrap = el('div');
  textWrap.appendChild(
    el('strong', undefined, `Researching ${companyName}...`)
  );
  textWrap.appendChild(
    el(
      'p',
      'field-hint',
      `Searching 12m performance, financials, Glassdoor, Levels.fyi (${jobTitle || 'role'}), layoffs & news`
    )
  );
  header.appendChild(textWrap);
  card.appendChild(header);

  card.appendChild(el('div', 'skeleton-line w-85'));
  card.appendChild(el('div', 'skeleton-line w-100'));
  card.appendChild(el('div', 'skeleton-line w-60'));

  const card2 = el('section', 'card');
  card2.appendChild(el('div', 'skeleton-line w-60'));
  card2.appendChild(el('div', 'skeleton-line w-100'));
  card2.appendChild(el('div', 'skeleton-line w-85'));

  container.append(card, card2);
}

export function renderErrorState(
  container: HTMLElement,
  message: string,
  opts: {
    isMissingKey?: boolean;
    onRetry: () => void;
    onOpenSettings: () => void;
    onLoadDemo: (key: 'shopify' | 'wealthsimple') => void;
  }
): void {
  container.innerHTML = '';
  const card = el('section', 'card error-card');
  card.appendChild(
    el('strong', undefined, opts.isMissingKey ? 'Gemini API Key Required' : 'Could not fetch company intel')
  );
  card.appendChild(el('p', undefined, message));

  const actions = el('div', 'demo-btn-row');
  actions.style.justifyContent = 'flex-start';

  if (opts.isMissingKey) {
    const btnSettings = el('button', 'primary-btn', 'Open Settings');
    btnSettings.style.padding = '7px 12px';
    btnSettings.type = 'button';
    btnSettings.addEventListener('click', opts.onOpenSettings);

    const btnDemo = el('button', 'secondary-btn', 'Try Demo Briefing');
    btnDemo.type = 'button';
    btnDemo.addEventListener('click', () => opts.onLoadDemo('shopify'));
    actions.append(btnSettings, btnDemo);
  } else {
    const btnRetry = el('button', 'primary-btn', 'Retry');
    btnRetry.style.padding = '7px 12px';
    btnRetry.type = 'button';
    btnRetry.addEventListener('click', opts.onRetry);

    const btnSettings = el('button', 'secondary-btn', 'Settings');
    btnSettings.type = 'button';
    btnSettings.addEventListener('click', opts.onOpenSettings);
    actions.append(btnRetry, btnSettings);
  }

  card.appendChild(actions);
  container.appendChild(card);
}

export function renderCompanyIntel(
  container: HTMLElement,
  intel: CompanyIntel,
  opts: {
    onOpenSettings: () => void;
    onCopyMarkdown: (intel: CompanyIntel) => void;
  }
): void {
  container.innerHTML = '';

  // Mode banners (Demo / Hybrid Free Sources / Model Knowledge / Public Snapshot)
  if (intel.isDemo) {
    const banner = el('div', 'demo-banner');
    banner.appendChild(
      el('span', undefined, 'Demo Preview — add your Gemini API key for live briefings.')
    );
    const keyBtn = el('button', 'link-btn', 'Add Key');
    keyBtn.type = 'button';
    keyBtn.addEventListener('click', opts.onOpenSettings);
    banner.appendChild(keyBtn);
    container.appendChild(banner);
  } else if (intel.groundingMode === 'public_snapshot' || intel.groundingMode === 'model_knowledge') {
    const banner = el('div', 'demo-banner');
    banner.appendChild(
      el(
        'span',
        undefined,
        intel.groundingNote ??
          'Running in fallback mode — verify latest quarters, layoffs & news via quick links.'
      )
    );
    const cfgBtn = el('button', 'link-btn', 'Settings');
    cfgBtn.type = 'button';
    cfgBtn.addEventListener('click', opts.onOpenSettings);
    banner.appendChild(cfgBtn);
    container.appendChild(banner);
  } else if (intel.groundingMode === 'hybrid_free_sources' && intel.groundingNote) {
    const banner = el('div', 'info-banner', intel.groundingNote);
    container.appendChild(banner);
  }

  // 1. Hero & Executive Verdict
  const hero = el('section', 'card hero-card');
  const heroTitle = el('h2', 'company-heading', intel.companyName);
  const roleSub = el('p', 'role-subtitle', `Role benchmarked: ${intel.roleAnalyzed}`);
  hero.append(heroTitle, roleSub);

  const badgeRow = el('div', 'pill-row');
  const bmLabel = intel.businessModel.mixDetails
    ? `${intel.businessModel.type} · ${intel.businessModel.mixDetails}`
    : intel.businessModel.type;
  badgeRow.appendChild(pill(bmLabel, 'accent'));

  const ownLabel =
    intel.ownership.status === 'Public' && intel.ownership.ticker
      ? `Public · ${intel.ownership.ticker}`
      : intel.ownership.status;
  badgeRow.appendChild(pill(ownLabel));
  hero.appendChild(badgeRow);

  hero.appendChild(el('p', 'hero-summary', intel.oneLineSummary));

  // Worth applying box
  const verdict = el('div', 'verdict-box');
  const verdictHead = el('div', 'verdict-header');
  verdictHead.appendChild(el('span', undefined, 'Candidate Signal'));
  verdictHead.appendChild(
    pill(intel.worthApplyingSignal, signalVariant(intel.worthApplyingSignal))
  );
  verdict.appendChild(verdictHead);
  if (intel.worthApplyingReason) {
    verdict.appendChild(el('p', 'verdict-reason', intel.worthApplyingReason));
  }
  hero.appendChild(verdict);

  // Quick KPI strip
  const kpiStrip = el('div', 'kpi-strip');

  const kpiPerf = el('div', 'kpi-tile');
  kpiPerf.append(
    el('span', 'kpi-label', '12M Trend'),
    el('span', 'kpi-value', intel.performance12m.rating)
  );

  const kpiGd = el('div', 'kpi-tile');
  kpiGd.append(
    el('span', 'kpi-label', 'Glassdoor'),
    el('span', 'kpi-value', intel.glassdoor.rating)
  );

  const kpiLayoff = el('div', 'kpi-tile');
  kpiLayoff.append(
    el('span', 'kpi-label', 'Layoffs (12m)'),
    el('span', 'kpi-value', intel.layoffs12m.status)
  );

  kpiStrip.append(kpiPerf, kpiGd, kpiLayoff);
  hero.appendChild(kpiStrip);
  container.appendChild(hero);

  // 2. Business Model, Products & Ownership
  const bizCard = el('section', 'card');
  bizCard.appendChild(el('h3', 'section-title', 'Business Model, Products & Ownership'));

  const bmP = el('p', 'body-text');
  bmP.style.marginTop = '6px';
  bmP.append(el('strong', undefined, `${intel.businessModel.type}: `), intel.businessModel.explanation);
  bizCard.appendChild(bmP);

  if (intel.productsAndRevenue.coreProducts.length > 0) {
    const prodPills = el('div', 'pill-row');
    for (const p of intel.productsAndRevenue.coreProducts) {
      prodPills.appendChild(pill(p));
    }
    bizCard.appendChild(prodPills);
  }

  const revBlock = el('div', 'sub-block');
  const revP = el('p', 'body-text');
  revP.append(el('strong', undefined, 'How they make money: '), intel.productsAndRevenue.howTheyMakeMoney);
  revBlock.appendChild(revP);

  const ownP = el('p', 'body-text');
  ownP.style.marginTop = '6px';
  ownP.append(
    el('strong', undefined, `${intel.ownership.status}${intel.ownership.ticker ? ` (${intel.ownership.ticker})` : ''}: `),
    intel.ownership.details
  );
  revBlock.appendChild(ownP);
  bizCard.appendChild(revBlock);
  container.appendChild(bizCard);

  // 3. 12-Month Performance & Indicators
  const perfCard = el('section', 'card');
  const perfHeader = el('div', 'card-header');
  perfHeader.appendChild(el('h3', 'section-title', 'Last 12 Months Performance'));
  perfHeader.appendChild(
    pill(intel.performance12m.rating, performanceVariant(intel.performance12m.rating))
  );
  perfCard.appendChild(perfHeader);
  perfCard.appendChild(el('p', 'body-text', intel.performance12m.summary));

  if (intel.performance12m.indicators.length > 0) {
    const indList = el('div', 'indicator-list');
    for (const ind of intel.performance12m.indicators) {
      const row = el('div', 'indicator-row');
      const left = el('div', 'indicator-left');
      left.append(el('span', `dot dot-${ind.sentiment}`), el('span', undefined, ind.label));
      row.append(left, el('span', 'indicator-val', ind.value));
      indList.appendChild(row);
    }
    perfCard.appendChild(indList);
  }
  container.appendChild(perfCard);

  // 4. Last 4 Quarters Performance (Public Companies)
  const qCard = el('section', 'card');
  const qHeader = el('div', 'card-header');
  qHeader.appendChild(el('h3', 'section-title', 'Last 4 Quarters Performance'));
  qHeader.appendChild(
    pill(
      intel.quarterlyPerformance.available ? 'Public Filings' : intel.ownership.status,
      intel.quarterlyPerformance.available ? 'accent' : 'default'
    )
  );
  qCard.appendChild(qHeader);

  if (intel.quarterlyPerformance.summary) {
    qCard.appendChild(el('p', 'body-text', intel.quarterlyPerformance.summary));
  }

  if (intel.quarterlyPerformance.available && intel.quarterlyPerformance.quarters.length > 0) {
    const qList = el('div', 'quarter-list');
    for (const q of intel.quarterlyPerformance.quarters) {
      const item = el('div', 'quarter-item');
      const top = el('div', 'quarter-top');
      top.append(el('span', undefined, q.quarter), el('span', undefined, `${q.revenue} (${q.yoyChange})`));
      const metrics = el('div', 'quarter-metrics');
      metrics.appendChild(el('span', undefined, q.epsOrProfit));
      item.append(top, metrics);
      if (q.highlight) {
        item.appendChild(el('p', 'quarter-highlight', q.highlight));
      }
      qList.appendChild(item);
    }
    qCard.appendChild(qList);
  } else if (!intel.quarterlyPerformance.summary) {
    qCard.appendChild(
      el('p', 'body-text', 'Private company — quarterly financial filings are not publicly reported.')
    );
  }
  container.appendChild(qCard);

  // 5. Levels.fyi Salary (USA & Canada)
  const salCard = el('section', 'card');
  const salHeader = el('div', 'card-header');
  salHeader.appendChild(el('h3', 'section-title', 'Levels.fyi Salary Estimate'));
  const levelsQuery = encodeURIComponent(`${intel.companyName} ${intel.levelsFyiSalary.roleMatched}`);
  salHeader.appendChild(
    externalLink(
      `https://www.levels.fyi/t/software-engineer?search=${levelsQuery}`,
      'Open Levels.fyi ↗',
      'link-btn'
    )
  );
  salCard.appendChild(salHeader);
  salCard.appendChild(
    el('p', 'body-text', `Matched role: ${intel.levelsFyiSalary.roleMatched}`)
  );

  const compGrid = el('div', 'comp-grid');
  compGrid.append(
    renderCountryComp('USA (USD)', intel.levelsFyiSalary.usa),
    renderCountryComp('Canada (CAD)', intel.levelsFyiSalary.canada)
  );
  salCard.appendChild(compGrid);

  if (intel.levelsFyiSalary.dataNote) {
    salCard.appendChild(el('p', 'tiny-note', intel.levelsFyiSalary.dataNote));
  }
  container.appendChild(salCard);

  // 6. Glassdoor Reviews
  const gdCard = el('section', 'card');
  const gdHeader = el('div', 'card-header');
  gdHeader.appendChild(el('h3', 'section-title', 'Glassdoor Reviews'));
  gdHeader.appendChild(
    externalLink(
      `https://www.glassdoor.com/Search/results.htm?keyword=${encodeURIComponent(intel.companyName)}`,
      'View Glassdoor ↗',
      'link-btn'
    )
  );
  gdCard.appendChild(gdHeader);

  const gdStats = el('div', 'gd-stats');
  gdStats.appendChild(pill(`★ ${intel.glassdoor.rating}`, 'accent'));
  if (intel.glassdoor.reviewCount) gdStats.appendChild(pill(intel.glassdoor.reviewCount));
  if (intel.glassdoor.recommendToFriend) {
    gdStats.appendChild(pill(`Recommend: ${intel.glassdoor.recommendToFriend}`));
  }
  if (intel.glassdoor.ceoApproval) {
    gdStats.appendChild(pill(`CEO: ${intel.glassdoor.ceoApproval}`));
  }
  gdCard.appendChild(gdStats);
  gdCard.appendChild(el('p', 'body-text', intel.glassdoor.summary));

  if (intel.glassdoor.pros.length > 0 || intel.glassdoor.cons.length > 0) {
    const pcGrid = el('div', 'pros-cons-grid');

    const prosBox = el('div', 'pc-box');
    prosBox.appendChild(el('h4', 'pc-title pros', 'Pros'));
    const prosList = el('ul', 'clean-list');
    for (const p of intel.glassdoor.pros) {
      prosList.appendChild(el('li', undefined, p));
    }
    prosBox.appendChild(prosList);

    const consBox = el('div', 'pc-box');
    consBox.appendChild(el('h4', 'pc-title cons', 'Cons'));
    const consList = el('ul', 'clean-list');
    for (const c of intel.glassdoor.cons) {
      consList.appendChild(el('li', undefined, c));
    }
    consBox.appendChild(consList);

    pcGrid.append(prosBox, consBox);
    gdCard.appendChild(pcGrid);
  }
  container.appendChild(gdCard);

  // 7. Layoffs (Last 12 Months)
  const layoffCard = el('section', 'card');
  const layoffHeader = el('div', 'card-header');
  layoffHeader.appendChild(el('h3', 'section-title', 'Reported Layoffs (Last 12M)'));
  const layoffRight = el('div', 'field-row');
  layoffRight.appendChild(
    externalLink(
      `https://www.google.com/search?q=${encodeURIComponent(`${intel.companyName} layoffs last 12 months`)}`,
      'Verify ↗',
      'link-btn'
    )
  );
  layoffRight.appendChild(
    pill(intel.layoffs12m.status, layoffVariant(intel.layoffs12m.status))
  );
  layoffHeader.appendChild(layoffRight);
  layoffCard.appendChild(layoffHeader);
  layoffCard.appendChild(el('p', 'body-text', intel.layoffs12m.summary));

  if (intel.layoffs12m.events.length > 0) {
    const evList = el('div', 'timeline-list');
    for (const ev of intel.layoffs12m.events) {
      const item = el('div', 'timeline-item');
      const head = el('div', 'timeline-head');
      head.append(
        el('span', 'timeline-title', ev.scale),
        el('span', 'timeline-date', ev.date)
      );
      item.append(head, el('p', 'timeline-desc', ev.details));
      evList.appendChild(item);
    }
    layoffCard.appendChild(evList);
  }
  container.appendChild(layoffCard);

  // 8. Recent Product Releases (12M) & Innovation Outlook
  const prodCard = el('section', 'card');
  prodCard.appendChild(el('h3', 'section-title', 'Product Releases (12M) & Future Outlook'));

  if (intel.recentReleases12m.length > 0) {
    const relList = el('div', 'timeline-list');
    for (const r of intel.recentReleases12m) {
      const item = el('div', 'timeline-item');
      const head = el('div', 'timeline-head');
      head.append(
        el('span', 'timeline-title', r.name),
        el('span', 'timeline-date', r.date)
      );
      item.append(head, el('p', 'timeline-desc', r.summary));
      relList.appendChild(item);
    }
    prodCard.appendChild(relList);
  } else {
    const noneP = el('p', 'body-text', 'No major public product launches identified in the last 12 months.');
    noneP.style.marginTop = '6px';
    prodCard.appendChild(noneP);
  }

  const outlookBlock = el('div', 'sub-block');
  const outlookTitle = el('h4', 'section-title', 'Innovation Outlook');
  outlookTitle.style.marginBottom = '5px';
  outlookBlock.appendChild(outlookTitle);
  outlookBlock.appendChild(el('p', 'body-text', intel.innovationOutlook.summary));

  if (intel.innovationOutlook.themes.length > 0) {
    const themePills = el('div', 'pill-row');
    for (const t of intel.innovationOutlook.themes) {
      themePills.appendChild(pill(t, 'accent'));
    }
    outlookBlock.appendChild(themePills);
  }
  if (intel.innovationOutlook.sources.length > 0) {
    outlookBlock.appendChild(
      el('p', 'tiny-note', `Sources referenced: ${intel.innovationOutlook.sources.join(' · ')}`)
    );
  }
  prodCard.appendChild(outlookBlock);
  container.appendChild(prodCard);

  // 9. Top 3 News (Last 12 Months)
  const newsCard = el('section', 'card');
  const newsHeader = el('div', 'card-header');
  newsHeader.appendChild(el('h3', 'section-title', 'Top 3 News to Know (Last 12M)'));
  newsHeader.appendChild(
    externalLink(
      `https://news.google.com/search?q=${encodeURIComponent(intel.companyName)}`,
      'Google News ↗',
      'link-btn'
    )
  );
  newsCard.appendChild(newsHeader);

  if (intel.topNews12m.length > 0) {
    const newsList = el('div', 'timeline-list');
    intel.topNews12m.forEach((n, idx) => {
      const item = el('div', 'news-card');
      const headNode = n.url
        ? externalLink(n.url, `${idx + 1}. ${n.headline} ↗`, 'news-headline')
        : el('div', 'news-headline', `${idx + 1}. ${n.headline}`);
      const meta = el('div', 'news-meta', `${n.source} · ${n.date}`);
      const why = el('p', 'news-why');
      why.append(el('strong', undefined, 'Why it matters: '), n.whyItMatters);
      item.append(headNode, meta, why);
      newsList.appendChild(item);
    });
    newsCard.appendChild(newsList);
  } else {
    const emptyNews = el('p', 'body-text', 'No major news headlines found in the past 12 months.');
    emptyNews.style.marginTop = '6px';
    newsCard.appendChild(emptyNews);
  }
  container.appendChild(newsCard);

  // 10. Grounding Sources & Footer Meta
  if (intel.groundingSources.length > 0) {
    const srcCard = el('section', 'card');
    const details = el('details', 'sources-details');
    details.appendChild(
      el('summary', undefined, `Verified Web Sources (${intel.groundingSources.length})`)
    );
    const list = el('ul', 'sources-list');
    for (const s of intel.groundingSources) {
      const li = el('li');
      li.appendChild(externalLink(s.url, s.title));
      list.appendChild(li);
    }
    details.appendChild(list);
    srcCard.appendChild(details);
    container.appendChild(srcCard);
  }

  const footer = el('div', 'footer-meta');
  const sourcesSuffix =
    intel.dataSourcesUsed && intel.dataSourcesUsed.length > 0
      ? ` · Sources: ${intel.dataSourcesUsed.join(', ')}`
      : '';
  const freshnessText = `${intel.fromCache ? 'Cached' : 'Live'} · ${intel.modelUsed}${sourcesSuffix} · ${formatRelativeTime(intel.generatedAt)}`;
  footer.appendChild(el('span', undefined, freshnessText));

  const copyBtn = el('button', 'link-btn', 'Copy Markdown');
  copyBtn.type = 'button';
  copyBtn.addEventListener('click', () => {
    opts.onCopyMarkdown(intel);
    copyBtn.textContent = 'Copied!';
    window.setTimeout(() => {
      copyBtn.textContent = 'Copy Markdown';
    }, 1500);
  });
  footer.appendChild(copyBtn);
  container.appendChild(footer);
}

function renderCountryComp(label: string, comp: CountryCompensation): HTMLElement {
  const box = el('div', 'comp-card');
  box.appendChild(el('div', 'comp-country', label));
  box.appendChild(
    el('div', comp.available ? 'comp-total' : 'comp-total unavailable', comp.totalCompRange)
  );
  if (comp.baseSalary) {
    box.appendChild(el('div', 'comp-detail', `Base: ${comp.baseSalary}`));
  }
  if (comp.equityAndBonus) {
    box.appendChild(el('div', 'comp-detail', `Equity/Bonus: ${comp.equityAndBonus}`));
  }
  if (comp.notes) {
    box.appendChild(el('p', 'comp-note', comp.notes));
  }
  return box;
}

export function formatIntelAsMarkdown(intel: CompanyIntel): string {
  const lines: string[] = [
    `# ${intel.companyName} — Job Intel Briefing`,
    `**Role:** ${intel.roleAnalyzed} | **Signal:** ${intel.worthApplyingSignal} | **Model:** ${intel.businessModel.type} | **Ownership:** ${intel.ownership.status}${intel.ownership.ticker ? ` (${intel.ownership.ticker})` : ''}`,
    ``,
    `> ${intel.oneLineSummary}`,
    ``,
    `## Products & Revenue`,
    `- **Core Products:** ${intel.productsAndRevenue.coreProducts.join(', ')}`,
    `- **Monetization:** ${intel.productsAndRevenue.howTheyMakeMoney}`,
    ``,
    `## 12-Month Performance (${intel.performance12m.rating})`,
    intel.performance12m.summary,
    ...intel.performance12m.indicators.map((i) => `- **${i.label}:** ${i.value}`),
    ``,
  ];

  if (intel.quarterlyPerformance.available && intel.quarterlyPerformance.quarters.length > 0) {
    lines.push(`## Last 4 Quarters`);
    for (const q of intel.quarterlyPerformance.quarters) {
      lines.push(`- **${q.quarter}:** ${q.revenue} (${q.yoyChange}) | ${q.epsOrProfit} — ${q.highlight}`);
    }
    lines.push('');
  }

  lines.push(
    `## Levels.fyi Salary (${intel.levelsFyiSalary.roleMatched})`,
    `- **USA:** ${intel.levelsFyiSalary.usa.totalCompRange}`,
    `- **Canada:** ${intel.levelsFyiSalary.canada.totalCompRange}`,
    ``,
    `## Glassdoor (${intel.glassdoor.rating})`,
    intel.glassdoor.summary,
    ``,
    `## Layoffs (Last 12M): ${intel.layoffs12m.status}`,
    intel.layoffs12m.summary,
    ``,
    `## Top 3 News (Last 12M)`,
    ...intel.topNews12m.map(
      (n, idx) => `${idx + 1}. **${n.headline}** (${n.source}, ${n.date}) — ${n.whyItMatters}`
    )
  );

  return lines.join('\n');
}
