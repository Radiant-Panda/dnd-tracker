# The 3D tabletop: design

Status: waiting for Kiana's approval. Nothing is built yet.
Mockup to picture it by: `tabletop-mockups/tabletop-v1.html` (throwaway; none of its code has to survive).

"Kiana" marks what they said or picked. "My call" marks a choice made for them, which they can overrule.

## What it is and why

Kiana wants the tabletop (their unfinished Roll20 replacement) inside Tiny Tome, in 3D. The fight already lives in
Tiny Tome: turns, HP, conditions, attacks, pictures. The map shows that same fight, so nothing is entered twice.

Kiana runs the game as GM. Players each look at the map on their own laptop (Kiana: "I think").

**It works if:** in a real session, a player drags their own piece, everyone sees it land a moment later, and nobody
opens another tabletop site.

## Goals

- A Map view of the current fight, with Kiana's own map pictures as the board.
- Real art on the pieces. Kiana finds the mockup's shapes "a bit rudimentary" and wants real art in there eventually.
- Players move their own pieces, live.
- Mist over unexplored ground, and monsters that stay secret until the GM shows them.
- Spell areas that pick the targets for the damage step that already exists.

## Not in this project

- A shared 3D world map, voice or video, walls that block sight by themselves, or an editor for building scenery.
- Carrying over code from `~/.claude/vtt`. It is mostly unfinished.

## It has failed if

- It makes anyone's computer lag. An earlier design locked up Kiana's whole PC in Firefox.
- It breaks or slows the existing combat list, which must still work with no map at all.
- A secret monster can be found by a player who pokes around in their browser.
- It forces on-screen dice on a table that rolls real ones.

## Approaches

1. **A live map inside Tiny Tome. Picked by Kiana.** Players move their own piece directly. Needs new database rules.
2. Moves sent as requests that the GM's browser applies. Simpler rules, but moves lag and stop when the GM's app is closed.
3. A separate tabletop site. No risk to the app, but creatures and HP would be entered twice.

## What people see

The Combat tab gets a **List / Map** switch. List is today's screen, unchanged. Each browser remembers its own choice.

    +--------------------------------------------------------------+
    | Round 2  (Fern) (Dire Wolf) (Kit) (Bo)     [List | Map] Next |
    +-------------------------------------------+------------------+
    |                                           | Fern             |
    |              the map                      | today's combat   |
    |                                           | panel: HP,       |
    |                                           | attacks, targets |
    +-------------------------------------------+------------------+
    |  Move   Spell area   Mist   Undo   From above   Maps          |
    +--------------------------------------------------------------+

Players get the same screen without Mist, Maps, other people's numbers or the GM's buttons. Their panel shows their own
character's attacks and the existing "Send to GM" step. "See what players see" works on the map too.

### Maps (GM)

- **Maps** opens a list of saved maps for this campaign, so they can be prepared before the session.
- A new map starts from Kiana's own picture or plain ground (grass, stone, sand, snow). The mockup's forest clearing is
  included as a ready-made one (my call).
- With a picture, the GM sets how many squares wide it is and nudges the grid until it lines up.
- Up to 40 by 40 squares, 5 ft each (my call).
- One map at a time is on the table. Players see "The GM hasn't put out a map yet" until then.

### Pieces

- Everyone in the fight gets a standing card on a base, as in the mockup. Anyone not placed yet waits in a tray beside the map.
- **Art, in this order:** the picture the character, companion or NPC already has; a picture the GM uploaded for that kind
  of monster (kept for next time, so every Dire Wolf gets it); the app's existing creature drawing.
- The ring shows HP for the party. For monsters, players see only Healthy, Bloodied or Defeated, as in the list today.
- Size comes from the stat block: Large covers 2 by 2 squares, Huge 3 by 3, Gargantuan 4 by 4. The GM can change it.
- 3D figures can replace cards in step 5 without changing anything else.

### Moving

- Lit squares show how far the piece can still go this turn. Diagonals cost 5 ft, the standard rule in both editions.
- Players can move their own character and companions, on that piece's turn. A companion can have several people running it.
- **Dash** doubles the distance. The GM has a **Free movement** switch for outside fights, and can always move anything anywhere.
- Undo takes back your own last move until the turn ends.
- The app does not handle difficult ground, climbing or opportunity attacks. The GM decides those (my call).

### Mist and secrets

- The GM paints mist on and off with a brush. Mist never clears by itself (my call; it could follow the party later).
- Any creature can be marked **Hidden**. Players then see no piece, no row in the turn order and no log line about it.
- On a hidden creature's turn, players see "Waiting for the GM" (my call).
- A creature standing wholly in mist is hidden automatically. It shows once any of its squares is clear.

### Spell areas

- Circle, cone, cube and line, in any size. The panel lists who is inside.
- **Use these targets** ticks them in the existing "Who did it hit?" step, or in a player's "Send to GM" form. The numbers,
  saves and Undo stay exactly where they are now.

## How it works underneath

### A problem that exists today

Players' browsers already download the whole campaign record: every monster's stat block, exact HP and the GM's private
notes. The screen hides them, the data does not. So secrets need more than a hidden piece on the map:

- Hidden creatures' rows, log lines and undo entries are **left out of the campaign record** and kept in a GM-only one. The
  GM's app joins them together when it loads, so the GM's list looks normal.
- Creatures that players can see keep today's behaviour. Their stat blocks and notes are still in the download. Moving those
  out as well is a separate job, worth offering to Kiana.

### Where things are kept

Everything hangs off `users/{gm}/campaigns/{campaign}/`. Separate small records mean a player's move can never overwrite
the GM's fight, because the campaign record is always saved whole.

| Record | Holds | Players |
|---|---|---|
| `table/board` | map on the table, size, ground, cleared squares, whose turn (piece id), free movement | read |
| `table/picture` | the map picture **with misted areas painted over** | read |
| `tokens/{pieceId}` | square, size, name, small picture, mood, who may move it, distance used | read; move own |
| `seats/{uid}` | this player's character and share token | write own, read own |
| `tableGm/{...}` | saved maps, original pictures, hidden pieces and rows, monster art | none |

- Piece ids are the existing combat row ids (`cb.id`). HP never lives on the map: the GM's app copies the ring or mood from the fight.
- The player's map picture is rebuilt about a second after the GM stops painting mist. Otherwise the picture would give the map away.
- Scenery in mist is left out of `table/board` for the same reason.
- Pictures are shrunk to fit a database record (under 900 KB; long side 2048 px, less if needed). Piece art is about 256 px.

### Rules for players

- A player's browser proves who it is once, by writing `seats/{uid}` with its share token. The rule checks that against the
  character, as combat requests already do. Tokens never go in a record other players can read.
- A piece can be moved only if the seat's character is listed on it, the seat's token is still current, and it is that piece's
  turn or free movement is on. Only position and distance used may change, and the position must be on the board.
- The rules cannot check distance along a path. The player's app does, and the GM sees the distance used.

### Drawing

- The same 3D library as the solo campaign map (three.js, one file, no build step), copied into the app at a fixed version
  and loaded only when someone opens a map.
- **It draws only when something changes.** Nothing moves while idle. No endless animation, matching the app's existing rule.
- `renderApp()` rebuilds the page's HTML, so the map keeps one canvas and puts it back after each redraw. It must never make a new one each time.
- If 3D is unavailable, the Map view says so and List still works.

### Files

- `table-rules.js`: sizes, reach, distance, mist, who is in an area, cleaning incoming data. Pure, with node tests.
- `table-view.js`: the 3D scene. `table-store.js`: reading and writing, with a stand-in for tests and practice mode.
- `app.js` gets only small hooks: the switch, piece syncing, and keeping hidden rows apart.

### Also covered

- Export and import include saved maps and monster art. A backup without them would mislead.
- Deleting a campaign deletes these records as well.
- Removing a creature from the fight removes its piece. Ending combat clears the monsters and keeps the map and the party.

## Build order

Each step is tried by Kiana before the next one starts, and can go live by itself.

1. **The map and pieces, GM only.** Switch, maps, own pictures, real art, moving, sizes. Fully usable in practice mode.
2. **Players live.** Seats, rules, moving your own piece. Practice mode has no database, so this needs a short try with a
   second browser or a friend.
3. **Mist and hidden creatures.** Until this is live, the GM should not put secret monsters on a map.
4. **Spell areas** feeding the damage step.
5. **Extras**, each its own yes or no: optional 3D dice, 3D figures, more ready-made scenes.

Rules go live before the app in steps 2 and 3. Every release still needs Kiana's yes.

## Checks

- Node tests for `table-rules.js`; database rule tests for every "a player can't" above; browser tests for the switch, moving,
  canvas reuse and no drawing while idle; the existing inventory test, so no feature is lost.
- Hidden creatures: a test reads everything a player can read and looks for the creature's name.
- Firefox, with a large picture and 25 pieces, before each release.

## To settle first in step 1

- Some portraits are kept in Firebase Storage. Browsers may refuse to draw those in 3D until the storage is set to allow
  Tiny Tome's address. Check early. If so, it is a one-time setting to ask Kiana about; the creature drawing is the fallback.
- The NPC-or-companion work is happening in another session and lets several people run one companion. Use its final shape for
  "who may move it", and bring in its changes before touching companions.

## Left to the builder

Card and base styling within the app's look, camera feel, the tray's layout, brush sizes, and the exact wording of buttons.
