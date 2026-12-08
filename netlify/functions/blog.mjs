/* /blog and /blog/{slug}: articles written in HeyCatch, rendered in the
   site's own layout on Netlify's servers. Shared code: netlify/lib/heycatch.mjs */

import {
  SITE, esc, listArticles, getArticle, metaLine, langAttrs, clean,
  withTableOfContents, jsonLdTag, page, notFoundPage, htmlResponse,
} from '../lib/heycatch.mjs';

export const config = { path: ['/blog', '/blog/*'] };

export default async (req) => {
  const { pathname } = new URL(req.url);
  const rest = pathname.replace(/^\/blog\/?/, '').replace(/\/+$/, '');

  if (!rest) return indexPage();
  if (rest.includes('/')) return htmlResponse(notFoundPage(), { status: 404, cdnSeconds: 60 });
  return articlePage(decodeURIComponent(rest));
};

async function indexPage() {
  const { ok, articles } = await listArticles();

  const list = articles.length
    ? `<ul class="blog-list">
${articles.map((a) => `    <li class="blog-list__item">
      <a class="blog-list__title" href="/blog/${encodeURIComponent(a.slug)}">${esc(a.title)}</a>
      <p class="blog-meta">${metaLine(a)}</p>
    </li>`).join('\n')}
  </ul>`
    : `<p class="blog-empty">No articles yet.</p>`;

  const html = page({
    title: 'Blog — Linguease',
    description: 'Articles from Linguease on learning a language in the moments you already have.',
    canonical: `${SITE}/blog`,
    body: `
  <a class="doc-back" href="/">← Linguease</a>
  <h1>Blog</h1>
  ${list}`,
  });

  // An empty or failed list is re-checked after a minute; a full one after five.
  return htmlResponse(html, { cdnSeconds: ok && articles.length ? 300 : 60 });
}

async function articlePage(slug) {
  const r = await getArticle(slug);
  if (r.status === 404) return htmlResponse(notFoundPage(), { status: 404, cdnSeconds: 60 });
  if (r.status !== 200) {
    // API down or key missing, and nothing cached: a plain "try again" page.
    const html = page({
      title: 'Blog — Linguease',
      body: `
  <a class="doc-back" href="/blog">← Blog</a>
  <h1>This article didn't load</h1>
  <p class="blog-empty">Please try again in a minute.</p>`,
    });
    return htmlResponse(html, { status: 503, cdnSeconds: 0 });
  }

  const a = r.article;
  const canonical = `${SITE}/blog/${encodeURIComponent(a.slug || slug)}`;
  const image = a.hero_image_url || a.featured_image || '';
  const body = withTableOfContents(clean(a.content_html));

  const html = page({
    title: a.title,
    description: a.meta_description,
    canonical,
    ogType: 'article',
    head: jsonLdTag(a.jsonLd, canonical),
    body: `
  <a class="doc-back" href="/blog">← Blog</a>
  <article class="article"${langAttrs(a.language)}>
    <h1>${esc(a.title)}</h1>
    <p class="blog-meta">${metaLine(a)}</p>
    ${/^https:\/\//i.test(image) ? `<img class="article__image" src="${esc(image)}" alt="" />` : ''}
    <div class="article__body">
${body}
    </div>
  </article>`,
  });

  return htmlResponse(html);
}
