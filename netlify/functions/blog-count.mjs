/* /api/blog-count: { "total": n } so the homepage can show its "Blog" link
   only once there's something to read. The visitor's browser asks this site,
   never HeyCatch. */

import { countArticles } from '../lib/heycatch.mjs';

export const config = { path: '/api/blog-count' };

export default async () => {
  const total = await countArticles();
  return new Response(JSON.stringify({ total: total ?? 0 }), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control': `public, durable, s-maxage=${total === null ? 60 : 300}, stale-while-revalidate=600`,
    },
  });
};
