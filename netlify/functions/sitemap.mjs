/* /sitemap.xml: the site's pages plus /blog and every published article,
   with <lastmod> from each article's `updated` date. Named in /robots.txt. */

import { SITE, esc, listArticles } from '../lib/heycatch.mjs';

export const config = { path: '/sitemap.xml' };

const STATIC_PAGES = ['/', '/blog', '/support', '/privacy-policy', '/terms-of-use'];

export default async () => {
  const { ok, articles } = await listArticles();

  const urls = [
    ...STATIC_PAGES.map((p) => `  <url><loc>${SITE}${p === '/' ? '' : p}</loc></url>`),
    ...articles.map((a) => {
      const lastmod = String(a.updated || a.updated_at || a.published || '').slice(0, 10);
      return `  <url><loc>${esc(`${SITE}/blog/${encodeURIComponent(a.slug)}`)}</loc>${
        /^\d{4}-\d{2}-\d{2}$/.test(lastmod) ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
    }),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control': `public, durable, s-maxage=${ok ? 300 : 60}, stale-while-revalidate=600`,
    },
  });
};
