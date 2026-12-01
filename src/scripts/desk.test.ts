/*
 * The Writing Desk (Pages CMS, .pages.yml) and the site must agree.
 * Run: npm test
 *
 * - every choice offered for Form, Language, Backdrop and Paper is one the site knows (and none
 *   the site knows is missing), so a save can never write a value the site would reject;
 * - every frontmatter field the site reads has a field in the desk;
 * - the book settings in the desk match the ones the site reads.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { TYPES, LANGS, PAPERS, BACKDROPS } from '../lib/options.ts';

type Field = { name: string; type: string; options?: { values?: { value: string }[] } };
type Entry = { name: string; type: string; path: string; fields: Field[] };
const config = yaml.load(readFileSync(new URL('../../.pages.yml', import.meta.url), 'utf8')) as {
  media: { input: string; output: string };
  settings: { content: { merge: boolean } };
  content: Entry[];
};
const posts = config.content.find((c) => c.name === 'posts')!;
const site = config.content.find((c) => c.name === 'site')!;
const field = (entry: Entry, name: string) => entry.fields.find((f) => f.name === name);
const values = (name: string) => field(posts, name)?.options?.values?.map((v) => v.value);

test('the desk offers exactly the choices the site knows', () => {
  assert.deepEqual(values('type'), TYPES.map((t) => t.value));
  assert.deepEqual(values('lang'), LANGS.map((t) => t.value));
  assert.deepEqual(values('paper'), PAPERS.map((t) => t.value));
  assert.deepEqual(values('backdrop'), BACKDROPS.map((t) => t.value));
});

test('every field the site reads can be written at the desk', () => {
  const schema = readFileSync(new URL('../content.config.ts', import.meta.url), 'utf8');
  const postsSchema = schema.slice(schema.indexOf('const posts'), schema.indexOf('const site'));
  const read = [...postsSchema.matchAll(/^\s{4}(\w+):/gm)].map((m) => m[1]).filter((k) => k !== 'legacyUrl');
  for (const k of read) assert.ok(field(posts, k), `the desk has no field for "${k}"`);
  assert.equal(field(posts, 'body')?.type, 'rich-text', 'the text of an entry is its body');
  assert.equal(config.settings.content.merge, true, 'fields the desk does not list (legacyUrl) must be kept');
});

test('the desk writes where the site reads', () => {
  assert.equal(posts.path, 'src/content/posts');
  assert.equal(site.path, 'src/content/site/settings.yaml');
  assert.equal(config.media.input, 'public/media');
  assert.equal(config.media.output, '/media');
  const schema = readFileSync(new URL('../content.config.ts', import.meta.url), 'utf8');
  const siteSchema = schema.slice(schema.indexOf('const site'));
  const read = [...siteSchema.matchAll(/^\s{4}(\w+):/gm)].map((m) => m[1]);
  assert.deepEqual(site.fields.map((f) => f.name).sort(), read.sort());
});
