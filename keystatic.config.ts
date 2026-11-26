import { config, fields, collection, singleton } from '@keystatic/core';
import { PARTS, TYPES, LANGS, PAPERS, BACKDROPS } from './src/lib/options';

const opts = (list: readonly { value: string; label: string }[]) => list.map(({ value, label }) => ({ value, label }));

export default config({
  // Local mode: edits are written straight to the files in this folder.
  // Switch to { kind: 'github', repo: 'owner/name' } at deploy time to write online.
  storage: { kind: 'local' },
  ui: {
    brand: { name: 'Vidhi · Writing Desk' },
    navigation: { Writing: ['posts'], Book: ['site'] },
  },
  collections: {
    posts: collection({
      label: 'Chapters (posts)',
      slugField: 'title',
      path: 'src/content/posts/*',
      format: { contentField: 'content' },
      entryLayout: 'content',
      columns: ['title', 'date'],
      schema: {
        title: fields.slug({
          name: { label: 'Title' },
          slug: { label: 'Web address', description: 'Used in the link: /read/<this>/' },
        }),
        date: fields.date({ label: 'Publish date', defaultValue: { kind: 'today' }, validation: { isRequired: true } }),
        updated: fields.date({ label: 'Last updated' }),
        part: fields.select({ label: 'Part of the book', options: opts(PARTS), defaultValue: 'of-self' }),
        type: fields.select({
          label: 'Form',
          description: 'Poems keep every line break and are centred in the Reading Room.',
          options: opts(TYPES),
          defaultValue: 'essay',
        }),
        lang: fields.select({ label: 'Language', options: opts(LANGS), defaultValue: 'en' }),
        tags: fields.array(fields.text({ label: 'Tag' }), {
          label: 'Tags',
          description: 'These build the Index of subjects.',
          itemLabel: (p) => p.value,
        }),
        epigraph: fields.text({
          label: 'Epigraph',
          description: 'A line shown on the chapter page of the book. Leave empty to use the first line.',
        }),
        cover: fields.text({ label: 'Cover image path', description: 'Optional, e.g. /media/uploads/photo.jpg' }),
        backdrop: fields.select({
          label: 'Default backdrop',
          description: 'How this chapter opens. Readers can still change it.',
          options: [{ value: '', label: "Reader's choice" }, ...opts(BACKDROPS)],
          defaultValue: '',
        }),
        paper: fields.select({
          label: 'Default paper',
          options: [{ value: '', label: "Reader's choice" }, ...opts(PAPERS)],
          defaultValue: '',
        }),
        draft: fields.checkbox({ label: 'Draft (hidden from the site)', defaultValue: false }),
        legacyUrl: fields.text({ label: 'Old Blogger address', description: 'Set by the migration. Leave as is.' }),
        content: fields.markdoc({
          label: 'Text',
          extension: 'md',
          options: {
            // Images live in public/media/<post-slug>/ (same layout the migration uses).
            image: { directory: 'public/media', publicPath: '/media/' },
          },
        }),
      },
    }),
  },
  singletons: {
    site: singleton({
      label: 'Book settings',
      path: 'src/content/site/settings',
      format: { data: 'yaml' },
      schema: {
        title: fields.text({ label: 'Book title' }),
        subtitle: fields.text({ label: 'Subtitle' }),
        author: fields.text({ label: 'Author (as shown)' }),
        penName: fields.text({ label: 'Pen name', description: 'Shown large and blurred behind the book on the home page.' }),
        citationPrefix: fields.text({ label: 'Citation prefix', description: 'e.g. WH → “WH (2024) Ch. 6”' }),
        dedication: fields.text({ label: 'Dedication', multiline: true }),
        preface: fields.text({ label: 'Preface (About)', multiline: true }),
      },
    }),
  },
});
