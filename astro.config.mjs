// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // The live address (Vercel). Change this if a custom domain is added.
  site: 'https://vidhi-blog.vercel.app',
  // Both /read/x and /read/x/ open an entry.
  trailingSlash: 'ignore',
  // The Writing Desk is Pages CMS (app.pagescms.org, set up by .pages.yml): it edits the files in
  // the GitHub repository and Vercel rebuilds the site, so the site itself stays fully static.
  integrations: [sitemap()],
  redirects: {
    // Contents now lives below the book on the home page.
    '/contents': '/#contents',
    '/shelf': '/#contents',
  },
  markdown: {
    smartypants: true,
  },
  vite: {
    build: {
      // iPhones a few years old (iOS/Safari 15–17) need -webkit- prefixes for the frosted glass
      // (backdrop-filter) and the fades (mask-image); aiming the CSS at them makes the build add them.
      cssTarget: ['chrome107', 'edge107', 'firefox104', 'safari15', 'ios15'],
    },
  },
});
