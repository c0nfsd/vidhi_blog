import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getChapters, getSettings } from '../lib/book';

export async function GET(context: APIContext) {
  const settings = await getSettings();
  const chapters = [...(await getChapters())].reverse(); // copy: never reorder the shared list
  return rss({
    title: settings.title,
    description: settings.subtitle,
    site: context.site!,
    items: chapters.map((c) => ({
      title: c.post.data.title,
      pubDate: c.post.data.date,
      description: c.firstLine,
      link: `/read/${c.slug}/`,
      categories: c.post.data.tags,
    })),
  });
}
