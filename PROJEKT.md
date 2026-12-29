# Headspace: project description

Read this first in a new chat about Headspace. Shared rules for all projects are in
`KarmaDonkey/projekt-nav` (`konventioner/gemensamt.md`, `konventioner/familjeappar.md`,
`monster/onedrive.md`); this project follows them.

## Status (2026-12-29)

- Moved from the branch `headspace` in `KarmaDonkey/Familjeappar` to this repository.
  `index.html` is the Claude-artifact version, unchanged.
- On GitHub Pages it opens, but Claude sorting and per-user storage only work inside Claude
  today (see "Depends on Claude today"). Notes are kept in `localStorage` as a backup.
- **v1.0 (family-app basics), published 2026-12-29:** manifest,
  service worker, version line, "← Familjeappar" link, storage keys with the app's name.
  Icon: a head with a check mark, chosen by the user. Do not change it unless asked.
- **v1.1 (export and import) is built on a branch, not published to `main` yet.** "Backup" at
  the bottom of the page. The artifact has a "Copy all notes" button since 2026-12-29.
- **Ask before building each step, and before every publish to `main`.**

## Plan (approved step by step)

1. v1.0 Basics (see Status)
2. v1.1 Export and import (see Status and "Backup format")
3. v1.2 OneDrive for each person: `FamilyApps/Headspace Personal`. Needs the redirect address
   `https://karmadonkey.github.io/Headspace/` in Ledger's app registration (the user adds it).
4. v1.3 Family folder `FamilyApps/Headspace` in the user's OneDrive, invitation, share per note
5. v1.4 Claude sorting of text and photos
6. Later: a tile in Familjeappar

## Decisions (2026-12-29)

- **For the whole family**, one of the family apps, with a tile in Familjeappar once it works
  standalone.
- **Own repository** (this one), public, GitHub Pages, like Ledger, Shoppinglist and Abroad.
- **Storage and sync via OneDrive**, using the family apps' OneDrive pattern and Ledger's app
  registration, as Abroad does.
- **Claude key:** no new key and no server. Read the existing Claude key from
  `familjeappar.json` in OneDrive, as Abroad does. The key never goes into the HTML or the
  repository.
- **Language:** the app's interface is in English; note content is kept as written.

- **Private by default.** Each note is private until it is shared with the family.
- **Alarms on shared notes ring for everyone** who has the app open.
- **The Claude key may be stored in the family folder**, so the user's daughter can sort too
  (`familjeappar.json` is in each person's own OneDrive). Never in exports.
- **Keep Headspace's own look**, not the family apps' fonts.
- **Do not use `sharedWithMe`** to find the shared folder: Microsoft has retired it. Use an
  invitation link or QR code; test first that it works with personal Microsoft accounts.
- **Order, collapsed and hidden are per person**, also for shared notes. Steps are merged one by
  one, so two people can tick different steps at the same time. Sync needs automatic tests.

## Files

- `index.html`: the whole app. `APP_VERSION` is shown at the bottom of the page.
- `sw.js`: network first, saved copy offline. Raise `CACHE_NAME` together with `APP_VERSION`.
  It removes only caches starting with `headspace-`, because all family apps share one address.
- `manifest.json`, `icons/` (32, 180, 192, 512 px)
- `localStorage`: `headspace.data.v1` and `headspace.ui.*.v1`. Data from the first version
  (`minnet`, `order`, `dateOrder`, `theme`) is copied once and the old keys are left alone.

## Backup format

`{"app":"headspace","schema":1,"exported":"<ISO time>","items":[...]}`, the same from the app and
the artifact. Import adds items whose id is missing and never overwrites. Alarms and timers that
have already passed do not ring again. Damaged items are cleaned or skipped. Never include the
Claude key.

## Features today

- Paste, dictate (keyboard mic) or photograph notes; Claude sorts them into items
- Steps with timers, alarms, simple notes, phone numbers, change history with timestamps
- Tap text to edit; Edit mode for structure
- Press and hold a heading to reorder, or drag it to the bottom to hide it in "Backspace"
  (double-tap the bottom bar to get it back)
- Swipe left to archive; permanent delete from the archive
- Sort by creation date or manually; collapsible items with countdown on the header
- Light and dark mode

## Depends on Claude today

- `db` and `user` capabilities: per-user storage (`localStorage` is a backup)
- `sample` capability: sorting of text and photos

## For the standalone version

- Replace the storage with OneDrive (per person, and shared where it makes sense), with
  export/import so existing notes can move over from the artifact
- Replace Claude sorting with a direct call using the key from `familjeappar.json`
- Alarms only sound while the app is open
- Gestures have mostly been tested in simulated touch, so test on a real iPhone
