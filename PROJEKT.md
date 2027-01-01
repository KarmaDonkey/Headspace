# Headspace: project description

Read this first in a new chat about Headspace. Shared rules for all projects are in
`KarmaDonkey/projekt-nav` (`konventioner/gemensamt.md`, `konventioner/familjeappar.md`,
`monster/onedrive.md`); this project follows them.

## Handover (2026-12-29)

- **Live: v1.23** (phone numbers go along to the shopping list), published 2027-01-01 after the user's yes.
  Tested in a simulated iPhone only.
- **Working with the user (Swedish in chat):** build only when told to ("bygg"), publish only
  after a yes to that version. Talking about a design, or a yes to it, is not a go-ahead. When
  asked to throw something away, remove all of it or say what is left. If unclear, ask and wait.
- **To publish:** pull request from the branch, squash merge, then check that the files on
  https://karmadonkey.github.io/Headspace/ match `main` (Pages can take a few minutes). GitHub
  deletes the branch after the merge. Mark the version as published in this file.
- **First thing to try from v1.4:** that an invitation works between two real personal
  Microsoft accounts. Not confirmed. See "Family folder" for how it is meant to work.
- **Other apps:** Ledger, Abroad and forening-bokforing still use `sharedWithMe`. The warning is
  in projekt-nav, `monster/onedrive.md`. Abroad's `sw.js` also deletes other apps' caches.
- **Tests:** `node --test` (merge rules) and `node tests/family.browser.mjs` (the whole app, two
  accounts and several devices against a simulated OneDrive and Claude; needs Playwright). Run both.
- **Not confirmed by the user:** whether the notes have been moved from the artifact, and the
  gestures on a real iPhone. The artifact is kept as a reserve.

## Status (2026-12-29)

- Moved from the branch `headspace` in `KarmaDonkey/Familjeappar` to this repository.
  `index.html` is the Claude-artifact version, unchanged.
- **v1.0 (family-app basics), published 2026-12-29:** manifest,
  service worker, version line, "← Familjeappar" link, storage keys with the app's name.
  Icon: a head with a check mark, chosen by the user. Do not change it unless asked.
- **v1.1 (export and import), published 2026-12-29.** "Backup" at
  the bottom of the page. The artifact has a "Copy all notes" button since 2026-12-29.
- **v1.2 (OneDrive for each person), published 2026-12-29.** Sign-in and sync confirmed by the
  user on iPhone and PC, against the real OneDrive.
- **v1.3 (Settings page), published 2026-12-29.** A cogwheel replaces the theme button. Settings holds appearance, OneDrive, backup and About. The archive stays at
  the bottom of the main page (user's decision).
- **v1.4 (family folder and new alarms), published 2026-12-29.** Not yet confirmed by the user.
- **v1.5 (Claude sorting, History, alarm pause), published 2026-12-29.** The user: "Allt ser bra ut".
- **v1.6 (steps as a bullet list), published 2026-12-29.** Not yet confirmed by the user.
- **v1.7 (text on the lines, ⋯ instead of Edit), published 2026-12-30.** Not yet confirmed by the user.
- **v1.8 (folded corner opens and closes a note, more room for the title), published 2026-12-30.**
  GitHub kept the Pages build queued for hours, so it was started again with a new commit on `main`.
  Not yet confirmed by the user. The corner on closed notes is the user's own sketch.
- **v1.9 (save status in the strip at the bottom, Add closes by itself), published 2026-12-31.**
  To check on a real iPhone: that the strip goes back
  to the bottom after typing. The user's screenshot showed it pushed up as far as the page was scrolled;
  it could not be reproduced in the simulated iPhone.
- The strip at the bottom staying in place after typing (v1.9) is confirmed by the user's screenshot 2026-12-31.
- **v1.10 (web and e-mail addresses), published 2026-12-31.** To check on a real iPhone: which browser a web address opens in from the Home Screen app, and
  the menu for links in the text. The new wording to Claude is not tested with a real key.
- **v1.23 (phone numbers to the shopping list), published 2027-01-01.** See "Sums and the shopping list".
- **v1.22, published 2027-01-01.** Look up a place, in the editor, has the name from the note (`mayBe`, `guess` in links.js). The
  user writes "Från Bombay Taj", so a capital letter and no word for the kind of place must be enough.
- **v1.21 (Not my computer), published 2027-01-01.** From "Nödåtkomst utan telefon" in projekt-nav. See its own section.
- **v1.20, published 2026-12-31:** the strip that opens Backspace is meant to be a little hidden (the user), so it shows the
  page's lines, and is white only when a note goes on behind it (`paper` in index.html).
- **v1.19 (places saved before, one row for Archive and Memories), published 2026-12-31.** The user's ideas.
- **v1.18 (sums in ordinary text), published 2026-12-31.** The user saw on their iPhone that these were missed, and that
  a thing added to a new shop worked.
- **v1.17 (Memories, the shopping list connects by itself, + New shop), published 2026-12-31.** To check on a real iPhone: swiping right.
- **v1.16 (sums and the shopping list), published 2026-12-31.** Tested only against a
  made-up list. To check with the real one: connecting, and that Shoppinglist shows the things at once.
- **v1.15 (timers and alarms from any text), published 2026-12-31.**
- **v1.14 (looking up places), published 2026-12-31.** Tested only with made-up answers. To check: a real search, what it costs, and selecting words on an iPhone.
- **v1.13 (iPhone calendar), published 2026-12-31.** The user has to try it on their iPhone.
- **v1.12 (maps and calendar), published 2026-12-31.** To check on
  a real iPhone: that the share sheet offers Calendar, and that Maps opens from the Home Screen app.
- **v1.11 (photos), published 2026-12-31.** To check on a
  real iPhone: taking a photo from the Home Screen app, pinch zoom, Share, and how Claude reads a real letter.
- Claude sorting with a real key confirmed by the user 2026-12-30 (dictated Swedish text, two alarms).
- **Build only when the user says so.** A yes to a design is not a go-ahead to build.
- **Ask before building each step, and before every publish to `main`.**

## Plan (approved step by step)

1. v1.0 Basics (see Status)
2. v1.1 Export and import (see Status and "Backup format")
3. v1.2 OneDrive for each person: `FamilyApps/Headspace Personal` (see "Sync")
4. v1.3 Settings page (see Status)
5. v1.4 Family folder `FamilyApps/Headspace` in the user's OneDrive, invitation, share per note
   (see "Family folder")
6. v1.5 Claude sorting of text and photos (see "Claude"), and History with only "Created" and
   "Last modified"
7. A tile in Familjeappar: published 2026-12-29 (Familjeappar v1.7)
8. v1.6 Steps as a normal bullet list: Enter gives a new step (see Features)
9. v1.7 Text on the lines, ⋯ instead of Edit, Save as is without a repeated title, Add says why
   Claude cannot sort
10. v1.8 Folded corner instead of the triangle, alarm time and ⋯ further to the right
11. v1.9 Save status small and centred in the strip at the bottom (problems stay at the top), Add closes
    when a note is saved, with Undo for 10 seconds (a tap on the message closes it)
12. v1.10 Web and e-mail addresses, Settings Links (Collected or In the text), readable titles from Claude
13. v1.11 Photos on notes, for receipts and letters (see "Photos"). Left out: pasting pictures, PDFs, text search
14. v1.12 Street addresses open in Maps, named places are found in Maps, dates and alarms go to the calendar (see
    "Maps and calendar"). v1.13: a new way to the iPhone calendar
    - v1.14 Look up a place with Claude (see "Looking up places")
    - v1.15 Timers and alarms from any text in a note (see "Alarms")
    - v1.16 Sums and Add to shopping list (see their own section)
    - v1.17 Memories, for notes to keep but not in the active list (see its own section)
15. Discussed, not decided: a record button. Claude takes no audio, so a speech-to-text service is
    needed. ElevenLabs Scribe is recommended (own key; answers calls from the app's address, as do
    OpenAI and Gemini). Its storage and training terms are not checked yet.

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
- `links.js`: finds addresses in text. `photos.js`: photos on this device.
- `sums.js`: finds and works out sums. `shopping.js`: puts things on Gemensam in Shoppinglist. Each has its own tests.
- `ai.js`: the call to Claude, from Abroad. `vendor/`: Anthropic's SDK, bundled, with its license.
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

## Claude (v1.5)

- Add, "Sort it for me" (text) or "From photo". The new notes are private. "Undo" removes them.
- **Key:** the person's own, read from `familjeappar.json` (Abroad writes it; Headspace only reads).
  Kept in `localStorage` (`headspace.claudeKey.v1`), removed at sign-out. Otherwise the one shared in the
  family folder. The buttons are hidden without a key.
- **Sharing the key** is off until its owner turns it on in Settings, Claude. It is then in the family
  file (`claude`, `schema: 2`), readable by everyone in the folder. Never in the personal file or exports.
- **Model:** Claude Opus 5.6, which needs 30-day data retention at Anthropic. Effort medium, answers
  bound to a schema, fallback to another Claude model if the first declines.
- Only the text under Add, or the photo (at most 2000 px), is sent. Never other notes.

## Looking up places (v1.14)

- With a Claude key, named places get "Look up" (and Maps beside it). Also from words selected in a note, and from Edit.
  `links.js` also finds kinds of places, such as "ring vårdcentralen" or "Ersboda vårdcentral".
- `findPlaces` in `ai.js`: Claude searches (at most 5) and opens pages (at most 4), and answers in a fixed form with up
  to 6 places. It must leave out what it did not find. Sent: the name, its line and the area. Nothing is sent before a tap.
- The person picks the place, then what to save. "Look for what is missing" searches once more for that place only.
- Saved in the note as `places: [{ id, ts, q, name, address, phone, hours, web, src }]`, merged by id, newest `ts` wins.
  `schema: 4`, so that older versions, which would drop them, leave the file alone until they are updated.
- The area is the **home town**, `home: { ts, town }` in the personal file (never in the family file), so it is the same
  on all the person's devices. A town on the same line goes first.
- The cost shown is worked out from the tokens and searches with the prices in `ai.js` (`PRICE`); change them with the model.

### Places saved before (v1.19)

- When a note names a place that another note has saved, a row 📍 offers its details (`savedIn`, and `named` in `links.js`).
  Kennys, Kenny's and Kenny are the same word; Kenneth is only close, so then the row asks "Did you mean". Nothing is
  sent, and nothing is chosen for the person: Use these, Look up again, Search for another one, Open the note.
- It looks in the list, Archive and Memories, never in Backspace. A note that is deleted takes its places with it.
- `at` on a place: when the details were found, if they were copied from another note (`ts` is when it was saved here).
- A name that other notes only mention: Look up first offers to read those notes, before a search that costs.
- A note in Backspace that someone else archives stays in Backspace, and does not show in Archive.

## Maps and calendar (v1.12)

- `links.js` finds street addresses (Swedish, English, Thai Soi), dates (Swedish and English month names, or
  2027-01-15) and named places after på, till, från, vid, at or from. Only the way it is written decides; nothing is looked up.
- Maps: a link to `maps.apple.com/?q=` on Apple devices, otherwise Google Maps. The address leaves the app only on a tap.
- Dates: a date without a year is the first one after the note was written. A time on the same line is used if
  there is only one; otherwise the event is all day. Dates that have passed get no row. The alarm gets one too.
- A date and a time on the same line also set the alarm on that date (before v1.12: on the next such time).
- Calendar: a web page cannot open the calendar directly, so the app hands over an `.ics` file. The user tried it on
  2026-12-31: the iPhone share sheet does not offer Calendar. Others report that iPhone only does so for a file at a
  real https address. So since v1.13, on iPhone and iPad, the event is saved as `event-<id>.ics` in the person's own
  `Headspace Personal` and opened through its temporary OneDrive address. It is removed at the first sync after ten
  minutes (`headspace.events.v1` lists what is left). **Not confirmed on a real iPhone.** If it does not work, the
  next thing to try is a shortcut in Apple's Shortcuts app. Share as a file, Google and Outlook.com are still there.
- Settings, Links: On/Off for these suggestions, saved per device in `headspace.ui.suggest.v1`.

## Photos (v1.11)

- **Each photo is a file of its own**, `photo-<id>.jpg`, next to the notes file: in `Headspace Personal`, or in
  the family folder when the note is shared. The note only has `photos: [{ id, ts }]`. A photo is added or
  removed (`gone`), never changed. `schema: 3` when a file has photos, so that older versions, which would
  drop them, leave it alone.
- **On the device** (`photos.js`, IndexedDB `headspace-photos`): a small picture of each photo seen, and the 60
  large ones used last. Photos that are not uploaded yet always stay.
- **`headspace.photos.v1`** holds what is left to do. `put`: make sure the photo is in the folder where its note
  is (before the notes are saved). `del`: remove a file once the notes are saved and no note there uses it.
  A photo that cannot be uploaded is told about at the top and never stops the notes from being saved.
- Photos are drawn again as JPEG, at most about 1.1 MB. That also removes where the photo was taken.
- Under Add the person chooses: keep, keep and let Claude sort, or let Claude sort without keeping. With several
  notes from Claude the photos go with the first. If Claude cannot sort, the photos are kept as a note.
- Not in the backup export. Known gap: a photo that someone else added in the last moment before a note was
  made private or deleted can be left behind as a file in the family folder.

## Sums and the shopping list (v1.16)

- **Sums:** a row 🧮 with the whole sum and its answer; a tap writes the answer after it, or corrects the one there.
  Plus and times always count; minus and divided by only as words or with spaces around them (11-19, 1/2). Two amounts or
  more in a list ("Mat 150") are added up only when the note is about money. No code is run, nothing goes to Claude.
- **Amounts in ordinary text (v1.18):** "Glass 50kr, öl 10kr blir" gets 60 kr (`prose` in `sums.js`), each line by itself, also in
  notes. Without a currency only when the text is about money. Not ranges, changes of price, prices each or mixed currencies.
- **Shopping list:** Gemensam in Shoppinglist (`KarmaDonkey/Shoppinglist`) is one row, `lists`, in the user's Supabase
  project: `{ activeTrip: { stores: [{ id, name, items: [{ id, t, qty, cat, by, d }] }] }, archive, members, barcodes }`.
  If that format changes, `shopping.js` must change too, like Gustaf. Shoppinglist fills in `cat` itself.
- **Phone number (v1.23):** `phone` on a shop in Shoppinglist gives it a call button. When it has none, a number saved with a place
  in any note, never in Backspace, is offered (`numbersFor`), ticked when the names are the same apart from a word such as
  Restaurang. Otherwise the person can look it up and comes back. A number that is there is never changed.
- The family apps share one address, so when Shoppinglist keeps its connection in the same storage
  (`shoppinglista-sync-v1`: url, anonKey, code) Headspace uses it by itself (`autoShop`, since v1.17). Only read, never changed. A
  changed one is taken over once; after Disconnect only the person connects again. On iPhone
  each Home Screen icon has its own storage, so both must be opened from Familjeappar for that. Not confirmed on an iPhone.
- Otherwise the connection is what "Kopiera allt" in Shoppinglist gives. It is kept on the device and in the personal file in
  OneDrive (`shop`), never in the family file, the export or the code. Sign out removes it from the device.
- Saving is only done if nobody changed the row since it was read (`updated_at`), or else it reads again. Shoppinglist
  itself saves the whole list without that check, so we look once more after 2.5 s and add again if all of it is gone.
- Personlig lives only on the phone in Shoppinglist, so it cannot be reached: Copy as a list is for that.
- 🛒 shows when the title or a line says handla, köp, inköp, buy and so on; under ⋯ it is always there. Nothing is
  added without a tap. What was added is written as a note on the card.

## Memories (v1.17)

- For notes to keep but not in the active list (the user's idea). Swipe right, or ⋯; swipe left still archives. The
  archive is the step before deleting, so there is no delete in Memories.
- `kept` on the note (a time). Archiving clears it, and an archived note can be moved to Memories. A note moved there loses its
  alarm and running timers, and nothing in it rings or offers a timer. Undo puts everything back.
- Archive (left) and Memories (right, near the thumb) are on one row, without icons; one is open at a time (v1.19).
  Newest first, with a search in titles, texts, steps, notes and places. The cards work
  as in the list. A shared note is moved for the whole family.
- Notes in Backspace never show there, nor in its search or number.
- Files with kept notes have schema 5, so an older app does not touch them.
- A swipe from the left edge of an iPhone screen may be taken as "back": start a bit in.

## Not my computer (v1.21)

For a borrowed computer. Chosen next to Sign in with Microsoft, or in Settings, OneDrive.

- `guest` is read once at start from `sessionStorage` (`headspace.guest`), the only thing kept, for this tab, because it
  has to live through the sign-in. All other storage goes through `store`, which is then the memory of the page. **New code
  must use `store`, never `localStorage` directly.** Photos are in memory too (`HeadspacePhotos.forget`), and no service worker.
- Microsoft always asks which account (`select_account`), as someone else may be signed in. A reload means signing in again.
- Sign out saves what is left, empties the page, removes what Headspace has in the browser (`wipe`) and signs out of
  Microsoft. Notes or a sign-in that were on the computer before are neither read nor removed, nor other apps' data.
- A tab that is closed leaves no notes, but Microsoft can still be signed in. No page can sign out while it closes.
- Off in this mode: Claude (the person's key is never fetched), export and import, calendar files, sharing a photo as a file,
  inviting. A key that is shared with the family is part of the family file, so it is in memory but not used.
- Signing out of Microsoft is only tested with a made-up sign-in page.

## Alarms (v1.4)

- **Sound:** three triads, 10 seconds, three triads, 10 seconds, three triads, 10 seconds, two triads
  and two beeps. Then quiet. The message stays until OK (the user's own design; the pause was 30 seconds in v1.4).
- **Shared notes:** silent, with no message, until the person answers Yes on the note. The answer is
  personal, covers that note only, follows to the person's other devices and can be changed on the
  note. Whoever sets the alarm, starts the timer, or shares a note with an alarm on it is not asked.
- **OK counts on all of that person's devices** (`ack`: answered up to this time), not for others. While a message
  is up the app looks in OneDrive every 5 seconds, for 3 minutes. `answers()` moves only this when
  someone is in the middle of editing.
- **App closed or phone locked when the alarm came:** the message is shown without sound, all missed
  alarms together, unless already answered on another device.
- `ack` and `ring` are per person: in the personal file, never in the family file.
- **From any text (v1.15):** a length of time ("sov i 10 min") in the title, the text or a note gets a row that starts a
  timer, as a step of its own. A clock time ("kl 14:30"), also in a step, gets a row that sets the alarm. Nothing is set
  without a tap, because old text can be about the past. No row when a step or the alarm already has it. Same On/Off as
  the other suggestions. `timesIn` in index.html.
- Not tested on a real iPhone: the sound, and what happens when the phone is locked.

## Features today

- Paste, dictate (keyboard mic) or photograph notes; Claude sorts them into items
- Lined paper: each card draws its own lines (`--rule`), and all heights are whole lines of 32px. Tested.
- Steps are written like a bullet list, on the card and in Edit: Enter gives a new step below (in the
  middle of the text it splits the step, at the start it gives an empty one above), Enter on an empty
  step ends the list, backspace on an empty step removes it. A step put between two others gets a
  place number (`p`) between theirs, so the order is the same on every device.
- Steps with timers, alarms, simple notes, phone numbers. History shows when a note was created and
  last modified (old detailed lines are still in the data, but not shown, and no new ones are written)
- Web addresses, e-mail addresses and phone numbers (`links.js`) get a row each under the text, or with
  Settings, Links, In the text: they are links where they stand, and a tap asks Open, Copy or Edit. The
  choice is kept on the device. Not shown on collapsed notes. The label always starts with the real site.
- Photos on notes: 📎, thumbnails, full screen with zoom, Share and Remove
- Tap text to edit; Edit mode for structure
- Press and hold a heading to reorder, or drag it to the bottom to hide it in "Backspace".
  Backspace is for what the user does not want others to see, so it is discreet on purpose: never show its notes,
  titles or number anywhere else
  (double-tap the bottom bar to get it back)
- Swipe left to archive; permanent delete from the archive
- Sort by creation date or manually; collapsible items with countdown on the header
- Light and dark mode
- Share a note with the family (Edit, Share with the family)

## Known limits

- Alarms only sound while the app is open
- Gestures have mostly been tested in simulated touch, so test on a real iPhone
