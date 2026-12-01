# Writing on Vidhi

Your Writing Desk is **Pages CMS**. You write there, press **Save**, and about a minute later the
entry is on the site: in the book, in the Contents and in the RSS feed. Entry numbers, page numbers
and citations are all worked out for you.

## Signing in

1. Open the invitation email from Pages CMS and follow its link.
2. Sign in with **the same email address the invitation was sent to**. You don't need a GitHub account.
3. Next time, go straight to **https://app.pagescms.org** and sign in the same way.

## Writing a new entry

Open **Writings** and add a new entry. Fill in:

| Field | What to put |
|---|---|
| **Title** | The title, in English or Hindi. The entry's web address is made from it when you first save (*Desk Test* → `/read/desk-test/`, *सुबह की धूप* → `/read/सुबह-की-धूप/`) and never changes after, even if you edit the title, so links people have saved keep working. |
| **Publish date** | The date shown on the entry. The book is in date order. |
| **Form** | *Essay*, *Poem*, *Letter* or *Story*. Poems are centred and keep every line. |
| **Language** | *English*, *हिन्दी* or *Mixed*. This picks the right fonts. |
| **Tags** | Optional subjects (e.g. *Law*, *कविता*). Readers can tap a tag to see every entry on it. Use the same spelling each time. |
| **Text** | The entry itself. |
| **Draft** | Tick it to save without publishing. Untick it when the entry is ready. |

The rest is optional: an **Epigraph** for the book's chapter page (otherwise the first line is
used), **Last updated**, a **Cover image** for when the entry is shared, and a default **Backdrop**
and **Paper** (readers can still change these).

Press **Save**. The entry is on the site a minute or two later. Refresh the page to see it.

### Poems

- At the end of each line, press **Shift + Enter**. This keeps the lines together in one stanza.
- Between stanzas, press **Enter**. This leaves a gap.
- Set **Form** to *Poem*.

### Pictures

Use the image button in the text editor to upload a picture. It's stored with the site.

## Changing or hiding an entry

- **To fix something:** open the entry, edit it and press **Save**. Opening and saving an old entry
  without changes leaves it exactly as it was on the site.
- **To hide it:** tick **Draft** and save. It disappears from the site but nothing is lost.
- **Deleting** removes it for good, and its links stop working. Hiding it is usually better.

## Book settings

**Book settings** holds the book's title, subtitle, the author's name as shown, the pen name (the
big blurred name behind the book), the citation prefix (*WH* in "WH (2024) No. 6"), the dedication
and the preface.

## If something looks wrong

Every save is kept in the site's history, so nothing is ever lost and any change can be undone.
If an entry doesn't appear after a few minutes, check that **Draft** is unticked, then tell the
person who looks after the site.

---

## For the maintainer (one-time setup)

1. Sign in at **https://app.pagescms.org** with the GitHub account that owns `c0nfsd/vidhi_blog`.
2. When asked, install the Pages CMS GitHub App on **only** this repository.
3. Open the repository in Pages CMS. It reads `.pages.yml` and shows **Writings** and **Book settings**.
4. Try it: add an entry with **Draft** ticked and save. Check that a commit appears on `main` and
   that Vercel deploys. The draft must not appear on the site. Then delete the test entry.
5. Invite the author by email under the repository's **Collaborators** settings in Pages CMS.
6. The repository is public, so Vercel's free plan deploys every save. (On a private repository
   it only deploys the owner's own commits, and blocks desk saves.) Saves are signed by the Pages
   CMS app (`commit.identity: app` in `.pages.yml`), so no writer's email appears in the history.
   Keep secrets out of the repository: anything committed is public.

How it fits together: Pages CMS commits to `main`, and Vercel builds every push to `main`. The
site's content rules (`src/content.config.ts`) accept anything the desk writes. A build that fails
anyway leaves the previous version live, and Vercel shows the error. `npm test` checks that
`.pages.yml` offers the same choices as `src/lib/options.ts`.
