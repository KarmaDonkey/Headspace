# Headspace: project description

Read this first in a new chat about Headspace. Shared rules for all projects are in
`KarmaDonkey/projekt-nav` (`konventioner/gemensamt.md`, `konventioner/familjeappar.md`,
`monster/onedrive.md`); this project follows them.

## Status (2026-12-29)

- Moved from the branch `headspace` in `KarmaDonkey/Familjeappar` to this repository.
  `index.html` is the Claude-artifact version, unchanged.
- On GitHub Pages it opens, but Claude sorting and per-user storage only work inside Claude
  today (see "Depends on Claude today"). Notes are kept in `localStorage` as a backup.
- Nothing built for the standalone version yet. **Plan first; do not build until the user
  says so.**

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

- `db` and `user` capabilities: per-user storage (`localStorage` key `minnet` is a backup)
- `sample` capability: sorting of text and photos

## For the standalone version

- Replace the storage with OneDrive (per person, and shared where it makes sense), with
  export/import so existing notes can move over from the artifact
- Replace Claude sorting with a direct call using the key from `familjeappar.json`
- Add the family-app basics: `manifest.json`, icons, service worker, `APP_VERSION` and
  `CACHE_NAME`
- Alarms only sound while the app is open
- Gestures have mostly been tested in simulated touch, so test on a real iPhone
