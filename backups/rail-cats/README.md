# Backup: the line-drawn cats on the Contents line

Saved on 4 December 2026, when the canvas cat garden (`src/components/CatPlayground.astro` +
`src/scripts/playground.ts`) took their place inside the Contents.

These files are outside `src/`, so the site does not build or ship them.

- `cats.ts`: the old SVG cats that walked along the blue progress line of the Contents
  (was `src/scripts/cats.ts`).
- `ContentsRail.astro`: the whole Contents component as it was, with the cats' floor
  (`<div class="rail-cats" data-cats></div>`), their styles (all the `.rail-cats` rules and the
  `float-up` / `steam` keyframes) and `<script src="../scripts/cats.ts"></script>`.

## To bring them back

1. Copy `cats.ts` back to `src/scripts/cats.ts`.
2. Copy `ContentsRail.astro` back to `src/components/ContentsRail.astro` (or put back just the
   pieces above).
3. If the garden should go, remove `<CatPlayground inRail />` from `ContentsRail.astro`.

`src/scripts/rail.ts` still sends the `rail:move` event the old cats listened to, so they work
again as soon as they're back.
