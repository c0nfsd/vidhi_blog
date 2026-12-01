// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import keystatic from '@keystatic/astro';

const isDev = process.argv.includes('dev');

export default defineConfig({
  // The live address (Vercel). Change this if a custom domain is added.
  site: 'https://vidhi-blog.vercel.app',
  // 'ignore' so the Writing Desk's API routes (/api/keystatic/...) keep working.
  trailingSlash: 'ignore',
  integrations: [
    react(),
    sitemap(),
    // The Writing Desk (Keystatic) runs locally at /keystatic while `npm run dev` is running.
    // It will be switched to GitHub mode (writing online at /desk) when the site is deployed.
    ...(isDev ? [keystatic()] : []),
  ],
  redirects: {
    ...(isDev ? { '/desk': '/keystatic' } : {}),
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
