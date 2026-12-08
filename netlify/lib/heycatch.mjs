/* HeyCatch blog: shared code for the /blog functions.
   Guide: https://heycatch.ai/blog-agents.md

   - Articles are read live from the HeyCatch API on Netlify's servers, never
     from the visitor's browser, so visitors' IP addresses don't go to HeyCatch
     and the privacy policy doesn't change. Nothing is copied into this repo.
   - HEYCATCH_API_KEY is a Netlify environment variable (Site configuration →
     Environment variables). It's HeyCatch's publishable, read-only key for
     published articles. Missing or wrong key = the empty state, never a crash.
   - Articles go live only when Josh publishes them in HeyCatch (manual
     publishing). Keep "Publish automatically" off in HeyCatch Settings →
     Integrations.
   - Netlify's CDN caches pages for 5 minutes (stale copy for up to 10 more
     while it refetches), so new articles show up without a redeploy. */

import sanitizeHtml from 'sanitize-html';

export const SITE = 'https://lingueaseapp.com';
const API = 'https://api.heycatch.ai/v1';
const PAGE_SIZE = 50;

/* ---------- API ---------- */

function apiKey() {
  // Netlify.env exists in the Functions runtime; process.env everywhere else.
  const fromNetlify = globalThis.Netlify?.env?.get?.('HEYCATCH_API_KEY');
  return fromNetlify || process.env.HEYCATCH_API_KEY || '';
}

// Last good answers, kept while this function instance is warm, so an API
// hiccup shows the last content instead of an empty page.
const lastGood = new Map();

async function apiGet(path, params = {}) {
  const key = apiKey();
  if (!key) return { status: 0 };
  const url = new URL(API + path);
  url.searchParams.set('key', key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));

  const attempt = () => fetch(url, { signal: AbortSignal.timeout(6000) });
  try {
    let res = await attempt();
    if (res.status === 429) {
      // Wait once, as the API asks, but never long enough to time the page out.
      const wait = Math.min(Number(res.headers.get('retry-after')) || 1, 3);
      await new Promise((r) => setTimeout(r, wait * 1000));
      res = await attempt();
    }
    if (!res.ok) return { status: res.status };
    return { status: 200, data: await res.json() };
  } catch {
    return { status: 0 };
  }
}

/** Every published article, newest first. Pages through `total`, 50 at a time. */
export async function listArticles() {
  const all = [];
  let total = Infinity;
  for (let offset = 0; offset < total; offset += PAGE_SIZE) {
    const r = await apiGet('/articles', { limit: PAGE_SIZE, offset });
    if (r.status !== 200) {
      const cached = lastGood.get('list');
      return cached ? { ok: true, articles: cached, stale: true } : { ok: false, status: r.status, articles: [] };
    }
    total = Number(r.data.total) || 0;
    const page = Array.isArray(r.data.articles) ? r.data.articles : [];
    all.push(...page);
    if (page.length === 0) break; // safety: never loop on an empty page
  }
  lastGood.set('list', all);
  return { ok: true, articles: all };
}

/** Number of published articles (limit=1 request), or null if unknown. */
export async function countArticles() {
  const r = await apiGet('/articles', { limit: 1, offset: 0 });
  if (r.status !== 200) return null;
  return Number(r.data.total) || 0;
}

/** One article by slug. { status: 200, article } | { status: 404 } | { status: other } */
export async function getArticle(slug) {
  const r = await apiGet('/articles/' + encodeURIComponent(slug));
  if (r.status === 200 && r.data?.article) {
    lastGood.set('a:' + slug, r.data.article);
    return { status: 200, article: r.data.article };
  }
  if (r.status === 404) return { status: 404 };
  const cached = lastGood.get('a:' + slug);
  return cached ? { status: 200, article: cached } : { status: r.status || 503 };
}

/* ---------- Rendering helpers ---------- */

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

/** "2026-10-14" → "14 October 2026" (no time zone maths). */
export function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return '';
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

export function metaLine(a) {
  const parts = [];
  const date = formatDate(a.published || a.published_at);
  if (date) parts.push(`<time datetime="${esc(String(a.published || a.published_at).slice(0, 10))}">${date}</time>`);
  if (a.read_time) parts.push(`${esc(a.read_time)} min read`);
  return parts.join('<span aria-hidden="true"> · </span>');
}

const RTL = new Set(['ar', 'he', 'fa', 'ur']);

/** lang/dir attributes for the article wrapper when it isn't English. */
export function langAttrs(language) {
  const code = String(language || '').toLowerCase();
  const primary = code.split('-')[0];
  if (!primary || primary === 'en') return '';
  return ` lang="${esc(code)}"` + (RTL.has(primary) ? ' dir="rtl"' : '');
}

/** Sanitise HeyCatch's content_html: keep text structure, drop anything active. */
export function clean(html) {
  return sanitizeHtml(String(html ?? ''), {
    allowedTags: ['h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'a', 'strong', 'em', 'b', 'i',
      'code', 'pre', 'blockquote', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
      'caption', 'br', 'hr', 'sup', 'sub'],
    allowedAttributes: {
      a: ['href', 'title', 'rel'],
      h2: ['id'],
      h3: ['id'],
      th: ['colspan', 'rowspan', 'scope'],
      td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    transformTags: {
      // Links to other sites open normally but can't reach back into this page.
      a: (tag, attribs) => {
        const href = attribs.href || '';
        const external = /^https?:\/\//i.test(href) && !href.startsWith(SITE);
        return { tagName: 'a', attribs: external ? { ...attribs, rel: 'noopener' } : attribs };
      },
    },
  });
}

/** Table of contents from the sanitised HTML: every <h2 id> except the FAQ. */
export function withTableOfContents(safeHtml) {
  const items = [];
  const re = /<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g;
  let m;
  while ((m = re.exec(safeHtml))) {
    if (m[1] === 'faq') continue;
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    if (text) items.push(`<li><a href="#${m[1]}">${text}</a></li>`);
  }
  if (!items.length) return safeHtml;
  const toc = `<nav class="toc" aria-labelledby="toc-title"><h2 id="toc-title" class="toc__title">Table of contents</h2><ol>${items.join('')}</ol></nav>`;

  // Right after the Key takeaways list, if there is one; otherwise on top.
  const kt = /<h2>\s*Key takeaways\s*<\/h2>\s*<(ul|ol)>[\s\S]*?<\/\1>/i.exec(safeHtml);
  if (kt) {
    const end = kt.index + kt[0].length;
    return safeHtml.slice(0, end) + toc + safeHtml.slice(end);
  }
  return toc + safeHtml;
}

/** JSON-LD for <head>, with every "<" written as \u003c. */
export function jsonLdTag(jsonLd, canonical) {
  if (!jsonLd || typeof jsonLd !== 'object' || Array.isArray(jsonLd) || !Object.keys(jsonLd).length) return '';
  const data = { ...jsonLd };
  if (!data.url) {
    data.url = canonical;
    data.mainEntityOfPage = canonical;
  }
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/* ---------- Page shell (same layout as /support) ---------- */

export function page({ title, description, canonical, ogType = 'website', head = '', body }) {
  const metaDesc = description
    ? `
  <meta name="description" content="${esc(description)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta name="twitter:description" content="${esc(description)}" />`
    : '';
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>${metaDesc}
  ${canonical ? `<link rel="canonical" href="${esc(canonical)}" />` : ''}
  <meta property="og:type" content="${ogType}" />
  <meta property="og:site_name" content="Linguease" />
  <meta property="og:title" content="${esc(title)}" />
  ${canonical ? `<meta property="og:url" content="${esc(canonical)}" />` : ''}
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="${esc(title)}" />
  <link rel="icon" type="image/svg+xml" href="/assets/logo.svg" />
  <link rel="preload" href="/fonts/InstrumentSerif-Regular.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/styles/site.css?v=20261204d" />
  <link rel="stylesheet" href="/styles/blog.css?v=20261208" />
  ${head}
  <script type="module" src="/heycatch.js?v=20261207"></script>
</head>
<body>

<div class="container doc">
${body}
</div>

<footer class="site-footer">
  <div class="container site-footer__inner">
    <div class="brand" style="font-size:16px;">
      <span class="brand__mark" style="width:20px;height:20px;"><img src="/assets/logo.svg" alt="" /></span>
      <span>Linguease</span>
    </div>
    <div class="site-footer__links">
      <a href="/blog">Blog</a>
      <a href="/privacy-policy">Privacy</a>
      <a href="/terms-of-use">Terms</a>
      <a href="/support">Support</a>
      <a href="mailto:support@lingueaseapp.com">Contact</a>
    </div>
    <div class="muted">© 2026 Linguease</div>
  </div>
</footer>

</body>
</html>
`;
}

export function notFoundPage() {
  return page({
    title: 'Page not found — Linguease',
    body: `
  <a class="doc-back" href="/blog">← Blog</a>
  <h1>Page not found</h1>
  <p class="blog-empty">There's no article at this address. It may have moved or been taken down.</p>
  <p><a class="blog-link" href="/blog">See all articles</a></p>`,
  });
}

/* ---------- Responses with the right caching ---------- */

export function htmlResponse(html, { status = 200, cdnSeconds = 300 } = {}) {
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    // Browsers always ask again; Netlify's CDN keeps it for a few minutes.
    'Cache-Control': 'public, max-age=0, must-revalidate',
    'Netlify-CDN-Cache-Control': cdnSeconds > 0
      ? `public, durable, s-maxage=${cdnSeconds}, stale-while-revalidate=600`
      : 'no-store',
  };
  return new Response(html, { status, headers });
}
