import { defineCollection, z } from 'astro:content';
import { glob, file } from 'astro/loaders';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional().nullable(),
    type: z.enum(['essay', 'poem', 'letter', 'story']).default('essay'),
    lang: z.enum(['en', 'hi', 'mixed']).default('en'),
    // Tidy subjects: trimmed, no blanks, and no repeats that differ only in case ("Law", "law").
    tags: z
      .array(z.string())
      .default([])
      .transform((tags) => {
        const seen = new Set<string>();
        return tags
          .map((t) => t.trim())
          .filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
      }),
    epigraph: z.string().optional().nullable(),
    cover: z.string().optional().nullable(),
    backdrop: z.string().optional().nullable(),
    paper: z.string().optional().nullable(),
    draft: z.boolean().default(false),
    legacyUrl: z.string().optional().nullable(),
  }),
});

const site = defineCollection({
  loader: file('./src/content/site/settings.yaml', { parser: (text) => ({ settings: parseYaml(text) }) }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().optional().default(''),
    author: z.string().optional().default(''),
    penName: z.string().optional().default(''),
    citationPrefix: z.string().optional().default('WH'),
    dedication: z.string().optional().default(''),
    preface: z.string().optional().default(''),
  }),
});

/** Tiny YAML reader for the flat key: value settings file Keystatic writes (supports | blocks). */
function parseYaml(text: string) {
  const out: Record<string, string> = {};
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\w+):\s?(.*)$/);
    if (!m) continue;
    let [, key, val] = m;
    if (/^[|>][-+]?$/.test(val.trim())) {
      const block: string[] = [];
      while (i + 1 < lines.length && (/^\s/.test(lines[i + 1]) || lines[i + 1] === '')) block.push(lines[++i].replace(/^ {2}/, ''));
      val = block.join('\n').trim();
    } else if (/^(['"]).*\1$/.test(val.trim())) {
      val = val.trim().startsWith('"') ? JSON.parse(val.trim()) : val.trim().slice(1, -1).replace(/''/g, "'");
    }
    out[key] = val;
  }
  return out;
}

export const collections = { posts, site };
