import { defineCollection, z } from 'astro:content';
import { glob, file } from 'astro/loaders';
import yaml from 'js-yaml';

/* The Writing Desk (Pages CMS, see .pages.yml) may write an empty optional field as nothing, as
   null or as "". All three mean "not set", so the default applies and the build never fails over it. */
const unset = (v: unknown) => (v === null || v === '' ? undefined : v);
const opt = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(unset, schema);

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    updated: opt(z.coerce.date().optional()),
    type: opt(z.enum(['essay', 'poem', 'letter', 'story']).default('essay')),
    lang: opt(z.enum(['en', 'hi', 'mixed']).default('en')),
    // Tidy subjects: trimmed, no blanks, and no repeats that differ only in case ("Law", "law").
    tags: opt(
      z
        .array(z.preprocess((t) => (t == null ? '' : String(t)), z.string()))
        .default([])
        .transform((tags) => {
          const seen = new Set<string>();
          return tags
            .map((t) => t.trim())
            .filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
        }),
    ),
    epigraph: opt(z.string().optional()),
    cover: opt(z.string().optional()),
    backdrop: opt(z.string().optional()),
    paper: opt(z.string().optional()),
    draft: opt(z.boolean().default(false)),
    legacyUrl: opt(z.string().optional()),
  }),
});

const site = defineCollection({
  loader: file('./src/content/site/settings.yaml', { parser: (text) => ({ settings: parseYaml(text) }) }),
  schema: z.object({
    title: z.string().default('Vidhi'),
    subtitle: z.string().optional().default(''),
    author: z.string().optional().default(''),
    penName: z.string().optional().default(''),
    citationPrefix: z.string().optional().default('WH'),
    dedication: z.string().optional().default(''),
    preface: z.string().optional().default(''),
  }),
});

/** The book settings file, written by the Writing Desk. A real YAML reader, so any valid way of
    writing it (quotes, folded or literal blocks, nulls) reads the same. A blank value is left out,
    so its default applies (the citation prefix stays "WH" rather than going missing). */
function parseYaml(text: string) {
  const data = (yaml.load(text) ?? {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) {
    const s = v == null ? '' : String(v).trim();
    if (s) out[k] = s;
  }
  return out;
}

export const collections = { posts, site };
