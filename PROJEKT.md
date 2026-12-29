# Headspace: project description

Read this first in a new chat about Headspace. Shared rules for all projects are in
`KarmaDonkey/projekt-nav` (`konventioner/gemensamt.md`, `konventioner/familjeappar.md`,
`monster/onedrive.md`); this project follows them.

## Handover (2026-12-29)

- **Live: v1.3**, published 2026-12-29 after the user's yes. Tested in a simulated iPhone only.
- **v1.4 (family folder) is built and tested against a simulated OneDrive, not published.** The user
  has not said yes to publishing.
- **Working with the user (Swedish in chat):** build only when told to ("bygg"), publish only
  after a yes to that version. Talking about a design, or a yes to it, is not a go-ahead. When
  asked to throw something away, remove all of it or say what is left. If unclear, ask and wait.
- **To publish:** pull request from the branch, squash merge, then check that the files on
  https://karmadonkey.github.io/Headspace/ match `main` (Pages can take a few minutes). GitHub
  deletes the branch after the merge. Mark the version as published in this file.
- **First thing to try after publishing v1.4:** that an invitation works between two real personal
  Microsoft accounts. Not confirmed. See "Family folder" for how it is meant to work.
- **Wish for the version after v1.4 (2026-12-29), not built:** the History of a note is too detailed.
  Show only "Created" and "Last modified".
- **v1.5:** Claude key from `familjeappar.json`. Proposed model Claude Opus 5.6 (30-day data
  retention). Abroad's `ai.js` and `vendor/` can be copied.
- **Other apps:** Ledger, Abroad and forening-bokforing still use `sharedWithMe`. The warning is
  in projekt-nav, `monster/onedrive.md`. Abroad's `sw.js` also deletes other apps' caches.
- **Tests:** `node --test` (merge rules) and `node tests/family.browser.mjs` (the whole app, two
  accounts and three devices against a simulated OneDrive; needs Playwright). Run both.
- **Not confirmed by the user:** whether the notes have been moved from the artifact, and the
  gestures on a real iPhone. The artifact is kept as a reserve.

## Status (2026-12-29)

- Moved from the branch `headspace` in `KarmaDonkey/Familjeappar` to this repository.
  `index.html` is the Claude-artifact version, unchanged.
- On GitHub Pages it opens, but Claude sorting and per-user storage only work inside Claude
  today (see "Depends on Claude today"). Notes are kept in `localStorage` as a backup.
- **v1.0 (family-app basics), published 2026-12-29:** manifest,
  service worker, version line, "← Familjeappar" link, storage keys with the app's name.
  Icon: a head with a check mark, chosen by the user. Do not change it unless asked.
- **v1.1 (export and import), published 2026-12-29.** "Backup" at
  the bottom of the page. The artifact has a "Copy all notes" button since 2026-12-29.
- **v1.2 (OneDrive for each person), published 2026-12-29.** Sign-in and sync confirmed by the
  user on iPhone and PC, against the real OneDrive.
- **v1.3 (Settings page), published 2026-12-29.** A cogwheel replaces the theme button. Settings holds appearance, OneDrive, backup and About. The archive stays at
  the bottom of the main page (user's decision).
- **v1.4 (family folder) is built on the branch `claude/bold-bardeen-zf84l9`, not published yet.**
- **Build only when the user says so.** A yes to a design is not a go-ahead to build.
- **Ask before building each step, and before every publish to `main`.**

## Plan (approved step by step)

1. v1.0 Basics (see Status)
2. v1.1 Export and import (see Status and "Backup format")
3. v1.2 OneDrive for each person: `FamilyApps/Headspace Personal` (see "Sync")
4. v1.3 Settings page (see Status)
5. v1.4 Family folder `FamilyApps/Headspace` in the user's OneDrive, invitation, share per note
   (see "Family folder")
6. Shorter History: only "Created" and "Last modified" (wish, version number not decided)
7. v1.5 Claude sorting of text and photos
8. Later: a tile in Familjeappar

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
- **Alarms on shared notes: each person is asked**, per note, whether they may sound (changed
  2026-12-29; before that they were to ring for everyone). See "Alarms".
- **The Claude key may be stored in the family folder**, so the user's daughter can sort too
  (`familjeappar.json` is in each person's own OneDrive). Never in exports.
- **Keep Headspace's own look**, not the family apps' fonts.
- **Do not use `sharedWithMe`** to find the shared folder: Microsoft has retired it. Use an
  invitation link or QR code; test first that it works with personal Microsoft accounts.
- **Order, collapsed and hidden are per person**, also for shared notes. Steps are merged one by
  one, so two people can tick different steps at the same time. Sync needs automatic tests.

## Files

- `index.html`: the whole app. `APP_VERSION` is shown under Settings, About, with
  what is new in each version (`VERSIONS`; add an entry on every change).
- `sw.js`: network first, saved copy offline. Raise `CACHE_NAME` together with `APP_VERSION`.
  It removes only caches starting with `headspace-`, because all family apps share one address.
- `sync.js`: merge rules and which alarms are due, no network. Tests: `node --test` (`tests/sync.test.mjs`).
- `tests/family.browser.mjs`: browser test of the family folder.
- `onedrive.js`: Microsoft sign-in and file access, from Abroad but without `sharedWithMe`.
- `manifest.json`, `icons/` (32, 180, 192, 512 px)
- `localStorage`: `headspace.data.v1` and `headspace.ui.*.v1`. Data from the first version
  (`minnet`, `order`, `dateOrder`, `theme`) is copied once and the old keys are left alone.

## Backup format

`{"app":"headspace","schema":1,"exported":"<ISO time>","items":[...]}`, the same from the app and
the artifact. Import adds items whose id is missing and never overwrites. Alarms and timers that
have already passed are not shown again. Damaged items are cleaned or skipped. Never include the
Claude key.

## Sync (v1.2)

- File: `FamilyApps/Headspace Personal/headspace-personal.json` in the person's own OneDrive.
  Everything is also kept on the device, so the app works offline.
- Every field has its own time stamp (`m`), also inside steps. The newest change to a field wins.
  Removed items, steps and notes leave a time stamp for 180 days (`deleted`, `gone`).
- Writes use `If-Match` (or `If-None-Match: *` for a new file); on conflict: read, merge, write.
- A file that cannot be read, or is from a newer version, is never written over.
- `rang` (this device has finished with an alarm) stays on the device. What is in the file is `ack`,
  see "Alarms".
- Notes are not swapped while someone is editing, dragging or pressing; sync waits.
- Signing in with another Microsoft account than last time asks before adding the notes there.

## Family folder (v1.4)

- One person starts it under Settings, Family: `FamilyApps/Headspace/headspace-family.json` in their
  own OneDrive. The app never looks for it with `sharedWithMe`.
- **Invitation:** `/invite` with sign-in required, so only the invited Microsoft account gets in. The
  link (`#join=`) carries the folder's ids and OneDrive's address; it opens nothing by itself. Joining
  tries the ids first, then `/shares/...` with `Prefer: redeemSharingLink`.
- On iPhone the link opens in Safari, which does not share data with the Home Screen app. So the
  link can be pasted in Settings, Family.
- The folder is remembered in the personal file, so a person's other devices join by themselves.
  That file then has `schema: 2` (`views`, `family`), which v1.3 refuses to touch.
- Order, collapsed and hidden for shared notes are in the personal file (`views`), never in the
  family file. Archiving and deleting a shared note applies to everyone.
- Sharing keeps the note's id. It stays in the personal file until it is safe in the family file.
  "Make private" is only for the person who shared it, and gives the copy a new id, so later text
  cannot reach the family file.
- A note's history and notes follow with it when it is shared; the app says so first.
- Trouble with the family folder is shown in Settings and does not stop the personal sync.
- Removing a person is done in OneDrive.

## Alarms (v1.4)

- **Sound:** three triads, 30 seconds, three triads, 30 seconds, three triads, 30 seconds, two triads
  and two beeps. Then quiet. The message stays until OK (the user's own design).
- **Shared notes:** silent, with no message, until the person answers Yes on the note. The answer is
  personal, covers that note only, follows to the person's other devices and can be changed on the
  note. Whoever sets the alarm, starts the timer, or shares a note with an alarm on it is not asked.
- **OK counts on all of that person's devices** (`ack`: answered up to this time), not for others. While a message
  is up the app looks in OneDrive every 5 seconds, for 3 minutes. `answers()` moves only this when
  someone is in the middle of editing.
- **App closed or phone locked when the alarm came:** the message is shown without sound, all missed
  alarms together, unless already answered on another device.
- `ack` and `ring` are per person: in the personal file, never in the family file.
- Not tested on a real iPhone: the sound, and what happens when the phone is locked.

## Features today

- Paste, dictate (keyboard mic) or photograph notes; Claude sorts them into items
- Steps with timers, alarms, simple notes, phone numbers, change history with timestamps
- Tap text to edit; Edit mode for structure
- Press and hold a heading to reorder, or drag it to the bottom to hide it in "Backspace"
  (double-tap the bottom bar to get it back)
- Swipe left to archive; permanent delete from the archive
- Sort by creation date or manually; collapsible items with countdown on the header
- Light and dark mode
- Share a note with the family (Edit, Share with the family)

## Depends on Claude today

- `sample` capability: sorting of text and photos

## For the standalone version

- Replace Claude sorting with a direct call using the key from `familjeappar.json`
- Alarms only sound while the app is open
- Gestures have mostly been tested in simulated touch, so test on a real iPhone
