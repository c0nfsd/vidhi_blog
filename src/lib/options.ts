/** Shared option lists used by both the site and the Writing Desk. */

export const PARTS = [
  { value: 'of-self', numeral: 'I', label: 'Of Self' },
  { value: 'of-society', numeral: 'II', label: 'Of Society & Civilisation' },
  { value: 'of-love', numeral: 'III', label: 'Of Love & Leaving' },
  { value: 'kavitayen', numeral: 'IV', label: 'कविताएँ' },
] as const;

export const TYPES = [
  { value: 'essay', label: 'Essay' },
  { value: 'poem', label: 'Poem' },
  { value: 'letter', label: 'Letter' },
  { value: 'story', label: 'Story' },
] as const;

export const LANGS = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिन्दी' },
  { value: 'mixed', label: 'Mixed' },
] as const;

/** Paper presets for the reading column (reader can change; author sets the default per post). */
export const PAPERS = [
  { value: 'ivory', label: 'Ivory' },
  { value: 'sepia', label: 'Sepia' },
  { value: 'ledger', label: 'Ledger' },
  { value: 'night', label: 'Night' },
  { value: 'ink', label: 'Ink' },
] as const;

/**
 * Backdrops behind the reading column. Phase 1 ships painted-wash backdrops made in CSS;
 * the gallery of public-domain Indian paintings is added in phase 4.
 */
export const BACKDROPS = [
  { value: 'none', label: 'Plain paper' },
  { value: 'dusk', label: 'Dusk' },
  { value: 'monsoon', label: 'Monsoon' },
  { value: 'indigo', label: 'Indigo ink' },
  { value: 'marigold', label: 'Marigold' },
  { value: 'chambers', label: 'Chambers' },
] as const;

export const partLabel = (v: string) => PARTS.find((p) => p.value === v);
