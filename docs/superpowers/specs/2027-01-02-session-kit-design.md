# Session Kit: handouts, secret notes, roll requests, and a history that writes itself

Status: approved by Kiana 2027-01-02, who added that players can choose not to keep handouts and can organize them. Mockup: `session-kit-mockup/session-v2.html` (version 1, with a to-do list, was dropped).

## Why

Kiana loves the secret notes and handouts, but already keeps track of a great deal for their campaign and doesn't want
another list to maintain. What goes missing is who has what and who knows what: who holds the brooch, whether a potion was
used, whether the players were ever told something. Kiana's friend, who runs their own campaign on the same site, should be
able to use this too and may have no other notes.

## Goals

1. Send a handout (words, a picture or both) or a secret note to everyone or to chosen players. They keep it.
2. Ask players for a roll and see the results together.
3. Tiny Tome writes down what was sent, answered and rolled, by itself.
4. Anyone who wants to can jot one line, keep a jot in view across sessions, and save the night to the Journal.
5. Rollable tables, including the GM's own.

**Not in this project:** music (Kiana: unnecessary), a session plan or to-do list, pasting in a run sheet (agreed for later,
see the end), notes between players.

**It fails if:** it needs upkeep to be useful; a player can see a note, reply or handout meant for someone else, a DC, or the
GM's history; a campaign that never uses it looks or works differently apart from the new tabs; or a message is lost
without anyone being told.

## Approaches

| | How | Trade-off |
|---|---|---|
| **1. Send and remember (Kiana picked this)** | History is a by-product of sending, plus optional jots. | Only knows what went through the app or was jotted. |
| 2. Also read the GM's run sheet (Kiana: later) | Paste a run sheet; its handouts are ready to send. | More to build; paste again after changes; no use to someone without one. |
| 3. Move all campaign notes into Tiny Tome | Threads, secrets and NPCs live here. | A huge move, and Kiana's vault already does it well. |

## What the GM sees

**Campaign page:** two new tabs, **Session** and **Tables**. The page still opens on Characters, as now. On both new tabs, three
buttons: Ask for a roll, Send a handout, Secret note.

**Session tab**
- *Keep in mind:* jots the GM chose to keep, until cleared. Hidden when empty.
- *Tonight:* the jot box, then everything since the last save, newest first. Nobody presses "start". A sent item has
  **Take back**, which removes it from the players' pages (they may already have read it, and the box says so).
- *Save tonight to the Journal:* shows the summary; Save makes an ordinary Journal entry the GM can edit, titled with the
  date. **Copy the text** is for people who keep notes elsewhere. Saved lines stay in each player's history.
- *Rolls:* the current request. *Ready to send:* handouts that are written and waiting. *Party:* HP, AC and passive
  Perception. Pressing a name shows **what they have and know**, by date, across all sessions. Jots that mention a name count.

**Ask for a roll:** who, which skill, save or ability check, normal, advantage or disadvantage, an optional DC, and "Tell them if
they passed" (off). The GM can roll for anyone who hasn't answered, and cancel a request.

**Tables tab:** a list of tables, Roll, Jot it, Send as a note, Edit, New, Delete. A table is a name and one result per line, so a
list can be pasted in. A few starter tables, written for this app, can be edited or deleted.

## What a player sees

- A new handout or note opens over their sheet. **Keep it** or **Don't keep it** closes it. With several waiting, they open one after another,
  oldest first. It never covers a field they are typing in: then a bar at the top says something has arrived.
- A **Handouts** tab appears once they have been sent something. Notes say "Only you can see this". There they can
  sort things into folders they name, and get rid of things. What they got rid of sits under "Not kept" and can be brought back.
  The GM's history says "not kept" beside it.
- Notes have **Write back**. Only the GM sees the reply.
- A roll request shows one button that rolls with the bonus from their own sheet, or a box for what their real d20 shows
  (two boxes with advantage or disadvantage). The bonus is added for them.
- If they are offline, a reply or roll stays on screen, marked as not sent, until it goes through.

## How it is stored (my calls)

- `users/{gm}/characters/{char}/mail/{id}`: what one player was sent (`kind` note, handout or roll; text, time). One copy per player, so nobody's record names the others. The DC is never in it.
- `users/{gm}/characters/{char}/replies/{id}`: a player's answer: `to`, and either text up to 500 characters, or a die result
  with its bonus. The GM's app checks it against the open request and copies it into the history.
- `users/{gm}/campaigns/{id}/log/{id}`, `handouts/{id}` and `tables/{id}`: GM only. Kept out of the campaign record, which has a
  size limit and is joined and rewritten on every edit.
- Pictures are made smaller before saving, as portraits are, to fit one record (under 700 KB).
- New files: `session-rules.js` (pure: checks, summary text, name matching, roll maths), `session-store.js` (database),
  `session-view.js` (screens). `app.js` only gets small hooks.

- `handoutShelf` on the character, `{mailId: {folder, away}}`, holds what the player has opened, sorted and not kept. Players can
  already save their own character, so this needs no new rule, follows them to another device, and the GM can see it.
- Pictures have their own records beside `mail` and `handouts`, loaded only when opened, so a long history stays quick on a phone.

**Rules:** a player may read `mail` and may create, but not change or delete, `replies` under a character that is shared with them.
Replies have a fixed list of fields and sizes.

**Privacy depends on the lock.** Knowing a character's id is what opens its records, and those ids stay readable in the campaign
record until the privacy lock is on. **Nothing here is released before the lock is live.** A campaign
locks once its GM opens the new version, which they must do to send anything. What remains after that: someone who
is given another player's own link can read that player's notes, just as they can already open their sheet.

**Keeping data safe:** deleting a campaign or character deletes its mail, replies, history, handouts and tables. Export and import
include them; older export files still import. A character removed from a campaign keeps what they were sent. The practice copy
works without sending anything.

## Tests

- Node tests for `session-rules.js`.
- Rules tests: a player can't read the log, handouts or tables, or change mail; can't send a malformed or oversized reply; nobody
  can write to a character that isn't shared.
- Browser tests with real GM and player pages on the pretend database: send to one of three and check the other two pages never
  load it; take back; write back; rolls with and without advantage; no DC anywhere in a player's page or reads; offline reply;
  arriving while typing; a campaign that never uses it; export and import.
- All existing suites, a look at phone and desktop sizes, and a check in Firefox with no endless animation.

## Order of work

1. Storage, rules, sending, the player's page. 2. History, jots, Keep in mind, Journal. 3. Roll requests. 4. Tables.
Released together once the lock is live and Kiana says yes.

## Later

Paste in a run sheet: its handout sections become "Ready to send" and its read-aloud boxes sit in a side list. Handouts are
separate records so this can be added without changing anything stored here.
