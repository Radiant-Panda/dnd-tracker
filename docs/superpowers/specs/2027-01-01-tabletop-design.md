# The 3D tabletop: design

Status: approved by Kiana on 2027-01-01. Step 0 is being built in another session (branch `player-safe-copy`). Step 1 plan: `../plans/2027-01-01-tabletop-step1.md`.
Fourth version, after Kiana's feedback the same day ("looks a lot better! Wow"). Mockup to picture it by: `tabletop-mockups/tabletop-v4.html` (throwaway; none of its code has to survive).

"Kiana" marks what they said or picked. "My call" marks a choice made for them, which they can overrule.

## What it is and why

Kiana wants the tabletop (their unfinished Roll20 replacement) inside Tiny Tome, in 3D. The fight already lives in
Tiny Tome: turns, HP, conditions, attacks, pictures. The map shows that same fight, so nothing is entered twice.

Kiana runs the game as GM. Players each look at the map on their own laptop (Kiana: "I think").

**It works if:** in a real session, a player drags their own piece, everyone sees it land a moment later, and nobody
opens another tabletop site.

## Goals

- **Players can never get a monster's full stats** (Kiana). Fixed first, because it is a problem on the live site today.
- A Map view of the current fight.
- **Show pictures to set a scene** (Kiana): a full-screen picture with a title on every player's laptop.
- **Show characters while they speak** (Kiana), over the map or a scene picture.
- **Build maps in the app** (Kiana), as well as using their own map pictures.
- **Real art on the pieces** (Kiana): from the 5etools database for monsters that have it, or uploaded.
- Players move their own pieces, live, and see only what their characters can see.
- Spell areas that pick the targets for the damage step that already exists.
- **A lighting system**, eventually (Kiana).
- **An advanced tool that can replace Roll20** (Kiana). See the comparison below.

### Against Roll20

| Roll20 has | Here |
|---|---|
| Maps, tokens, layers | 3D maps, real art, GM-only pieces (steps 1, 3) |
| Drawing tools | A builder with real walls, doors and furniture, and random dungeons (step 2) |
| Dynamic lighting (paid) | Sight, walls, doors, darkness, firelight (step 4) |
| Turn tracker, sheets, rules lookup | Already in Tiny Tome, and the map is joined to them |
| Measuring, spell shapes, pings | Step 5, and the shape fills in the damage targets |
| Handouts, music, dice, rollable tables | Scenes in step 1, the rest in step 7 |
| Text, voice and video chat | Not planned. Assumes the group already talks some other way |
| Shop, public game finder | Not planned |

**What Roll20 does not do: ready-made moments (my proposal).** The GM prepares a *moment*: a scene picture, a map, the monsters
already placed, and later music. One press puts it all on the table: the picture first, then the map when the GM is ready.

## Not in this project

- A shared 3D world map, and voice, video or text chat.
- Carrying over code from `~/.claude/vtt`. It is mostly unfinished.

## It has failed if

- It makes anyone's computer lag. An earlier design locked up Kiana's whole PC in Firefox.
- It breaks or slows the existing combat list, which must still work with no map at all.
- A secret monster, a monster's stats or the GM's notes can be found by a player who pokes around in their browser.
- It forces on-screen dice on a table that rolls real ones.

## Approaches

1. **A live map inside Tiny Tome. Picked by Kiana.** Players move their own piece directly. Needs new database rules.
2. Moves sent as requests that the GM's browser applies. Simpler rules, but moves lag and stop when the GM's app is closed.
3. A separate tabletop site. No risk to the app, but creatures and HP would be entered twice.

## What people see

The tabletop is **its own section** next to Combat (Kiana, 2027-01-02, after trying it: it is also for setting scenes, without a
fight). Combat stays today's list. This replaces the List / Map switch first planned here.

    +--------------------------------------------------------------+
    | [List|Map]     (portraits in turn order)  Next turn          |
    | Move                                          +------------+ |
    | Area                                          | opens only | |
    | Build              the map,                   | when a tool| |
    | Sight            edge to edge                 | needs it   | |
    | Picture                                       +------------+ |
    | Undo ...        [ picture | Fern | HP - 31 + ]               |
    +--------------------------------------------------------------+

Kiana found the first interface not modern enough, so (mockup 3): the map fills the screen; tools are a slim rail of icons with
names; the turn order is a row of portraits, the current one larger; builder choices are pictures of the real things. Gold is
kept for whose turn it is, the tool in use and the main button. Surfaces are plain dark green without outlines. The app's
fonts stay, with Almendra only for names and titles. The selected creature's card opens the full combat panel for attacks.

Players get the same screen without the building, sight and picture tools, monsters' numbers or the GM's buttons. Their panel shows their own
character's attacks and the existing "Send to GM" step. "See what players see" works on the map too.

### Maps (GM)

- **Maps** opens a list of saved maps for this campaign, so they can be prepared before the session.
- A new map starts from Kiana's own picture, plain ground, a ready-made map (forest, tavern) or a random dungeon.
- With a picture, the GM sets how many squares wide it is and nudges the grid until it lines up.
- Up to 40 by 40 squares, 5 ft each (my call).
- One map at a time is on the table. Players see "The GM hasn't put out a map yet" until then.

### Building maps (GM)

- Pick something and drag to paint it: ground (grass, path, water, sand, stone, wood), walls, doors, trees, rocks, furniture, fires.
- Walls come as thick blocks, as in the mockup, and as thin lines along the squares. Thin ones can be drawn over the GM's own
  map picture, so that picture gets working walls and doors too (my call).
- Random dungeon: rooms joined by corridors and doors, every room reachable. It can be edited afterwards.
- Building has its own Undo. Players do not see a map until it is put on the table.

### Scene pictures (GM)

- **Show a picture** fills every player's screen with a picture and an optional title, until the GM stops showing it or puts a map out.
- **The whole picture always shows**, whatever its shape, as large as it can be (Kiana: the first version cut pictures off). The space
  around it is a soft wash of the picture's own colours. The title sits below, or beside a tall picture, never on top of it.
  The GM can choose Fill screen instead, which does crop.
- Pictures are uploaded and kept in a list for the campaign, so they can be prepared beforehand. The GM can switch between them while showing.
- Players who join late see whatever is showing now. A player can shrink the picture to get back to their sheet (my call).

### Characters speaking

- **Speak** brings up to four people on stage, large, over the map or a scene picture. The speaker is bright, the others dimmed.
  Press someone to make them the speaker; press the speaker to send them off.
- The GM can use anyone: the party, NPCs, monsters in the fight, or an uploaded picture.
- What they say is optional. Without words only the name shows, for when the GM is talking out loud.
- **Name shown** can differ from the real one ("A hooded stranger"). Only the shown name and the picture reach players.
- A player can bring on only their own character and companions, with their own words (my call). This comes with
  the other player actions in step 3. The GM can clear the stage.

### Pieces

- Everyone in the fight gets a standing picture on a base: a cut-out if the picture has a see-through background, otherwise a card
  in the picture's own shape. Pictures on pieces are never cropped. Anyone not placed yet waits in a tray beside the map.
- **Art, in this order:** the picture the character, companion or NPC already has; a picture the GM uploaded for that kind
  of monster (kept for next time, so every Dire Wolf gets it); the 5etools picture; the app's existing creature drawing.
- **5etools art:** the database names a token picture for all 4,454 of its monsters and a full illustration for 2,687. All 1,067 monsters in Tiny Tome match one, and 795 of them have a full illustration. The files are not in
  Kiana's local copy, so the GM's browser fetches one from the 5etools picture collection the first time it is needed, shrinks it, and
  keeps it with the campaign. After that the game no longer depends on that site. Illustration first, then token.
- The art belongs to its publishers. It is fetched per monster for Kiana's own table and never bundled into the public site.
- The ring shows HP for the party. For monsters, players see only Healthy, Bloodied or Defeated, as in the list today.
- Size comes from the stat block: Large covers 2 by 2 squares, Huge 3 by 3, Gargantuan 4 by 4. The GM can change it.
- 3D figures can replace cards in step 5 without changing anything else.

### Moving

- Lit squares show how far the piece can still go this turn. Diagonals cost 5 ft, the standard rule in both editions.
- Players can move their own character and companions, on that piece's turn. A companion can have several people running it.
- **Dash** doubles the distance. The GM has a **Free movement** switch for outside fights, and can always move anything anywhere.
- Undo takes back your own last move until the turn ends.
- The app does not handle difficult ground, climbing or opportunity attacks. The GM decides those (my call).

### Mist, sight and secrets

The GM picks one of two ways for each map:

- **By sight** (the default for built maps): players see what their characters can see. Walls and closed doors block the view. Places
  seen earlier stay on the map, dimmed, without any creatures. The party shares what it sees (my call).
- **By hand:** the GM paints mist on and off. It never clears by itself.

Also:

- **Fog looks like rolling cloud** (Kiana asked for better fog). It melts away as a place comes into view and is still otherwise, so the
  "draws only when something changes" rule holds. Creatures players can see are always drawn clear of it.
- **Day or night.** At night a character sees as far as its darkvision, which Tiny Tome already works out, plus anything lit by a fire or torch.
- Opening a door changes the view straight away. Players can open unlocked doors next to them; the GM can lock one (my call).
- Any creature can be marked **Hidden**. Players then see no piece, no row in the turn order and no log line about it. A creature
  nobody can see is hidden automatically.
- On a hidden creature's turn, players see "Waiting for the GM" (my call).

### Lighting

- Time of day for each map: dawn, day, dusk, night. It changes the colour and angle of the light, the shadows and the fog.
- Lights that are placed (fires, torches) or carried (torch, magic light), each with its own colour and reach. At night they decide what can be seen.
- Later, in the lighting step: bright and dim light as the rules use them, light from spells, and shadows cast by torches if the
  Firefox check shows they are cheap enough.

### Spell areas and pointing

- Measure a distance, or ping a spot so everyone looks there.
- Circle, cone, cube and line, in any size. The panel lists who is inside.
- **Use these targets** ticks them in the existing "Who did it hit?" step, or in a player's "Send to GM" form. The numbers,
  saves and Undo stay exactly where they are now.

## How it works underneath

### A problem that exists today: fixed first

Players' browsers already download the whole campaign record: every monster's stat block, exact HP, the GM's private notes, and
the GM's journal. The screen hides them, the data does not. Kiana has said players must not see full stats, so:

- The GM's app writes a separate **players' copy** holding only what players may see: campaign name, the party, and the turn order with
  names, conditions, and Healthy / Bloodied / Defeated. No stat blocks, monster HP, AC or notes.
- The player view and the character setup link read only that copy. Then the database rules stop anyone but the GM reading the
  campaign record. The setup link must still be able to add a new character.
- Order of release: first the app that writes and reads the copy, then, once old pages have expired (at least an hour), the
  rules that lock the original. Doing it the other way round would break players' pages mid-game.
- Hidden creatures are simply not in the copy. The GM's own record stays whole, so the GM's list does not change.
- Damage that players send is already worked out on the GM's side, so resistances keep working.

### Where things are kept

Everything hangs off `users/{gm}/campaigns/{campaign}/`. Separate small records mean a player's move can never overwrite
the GM's fight, because the campaign record is always saved whole.

| Record | Holds | Players |
|---|---|---|
| `shared/campaign` | the players' copy described above | read |
| `table/board` | size, whose turn (piece id), free movement, the scene picture showing, and the ground, walls and things **players have seen** | read |
| `table/stage` | who is on stage: shown name, picture, words, who is speaking | read; own character through a request |
| `table/picture` | the map picture **with unseen areas painted over** | read |
| `tokens/{pieceId}` | square, size, name, small picture, mood, who may move it, distance used | read; move own |
| `seats/{uid}` | this player's character and share token | write own, read own |
| `tableGm/{...}` | saved maps and moments, original pictures, unseen pieces, monster art | none |

- Piece ids are the existing combat row ids (`cb.id`). HP never lives on the map: the GM's app copies the ring or mood from the fight.
- **The GM's browser works out what the party can see** and sends players only that. Players' browsers are never told about an unseen
  wall, room or creature. The cost: a newly opened room appears about a second later, and sight needs the GM's Tiny Tome open.
- The players' map picture is rebuilt the same way, about a second after the view changes.
- A player opening a door sends a request that the GM's app applies, like combat requests.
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

- `table-rules.js`: sizes, reach, distance, sight, random dungeons, who is in an area, what players may be told, cleaning incoming data. Pure, with node tests.
- `table-view.js`: the 3D scene. `table-store.js`: reading and writing, with a stand-in for tests and practice mode.
- `app.js` gets only small hooks: the switch, piece syncing, and writing the players' copy.

### Also covered

- Export and import include saved maps, scene pictures and monster art. A backup without them would mislead.
- Deleting a campaign deletes these records as well.
- Removing a creature from the fight removes its piece. Ending combat clears the monsters and keeps the map and the party.

## Build order

This is several projects. Each step gets its own plan, is tried by Kiana before the next one starts, and can go live by itself.

0. **Keep monsters' stats away from players.** Small, no new screens, fixes the live site.
1. **The map, pieces and scene pictures, for the GM.** Switch, own map pictures, 5etools and uploaded art, moving, sizes, scene
   pictures, characters speaking. Usable in practice mode. Pictures and speakers reach players' screens from this step.
2. **The map builder.** Ground, walls, doors, furniture, ready-made maps, random dungeons. Built 2027-01-02 (branch `table-build`).
3. **Players live.** Moving your own piece. Practice mode has no database, so this needs a short try with a second browser or a friend. Built 2027-01-02 (branch `table-players`), with these changes to the plan above (my calls):
   - A player's move is a request the GM's app checks and carries out, like damage, instead of players writing `tokens`. So there are no `tokens` or `seats` records, and distance and walls really are checked. The cost: the GM's Tiny Tome must be open.
   - The GM picks which map players see ("Show players"). They keep it while the GM prepares another.
   - Free movement for players still stops at walls and closed doors. In a fight, doors can be opened only on your turn.
   - A companion outside the turn order moves on its owner's turn. One set to "view only" can't be moved by players.
4. **Sight, fog, day and night, and hidden creatures.** Until this is live, the GM should not put secret monsters on a map.
5. **Spell areas, measuring and pings**, feeding the damage step.
6. **The full lighting system.** Coloured and carried lights, bright and dim, light from spells.
7. **Session extras**, each its own yes or no: moments, handouts players keep, music, rollable tables, optional 3D dice, 3D figures.

Rules go live before the app in steps 1, 3 and 4. Step 0 is the other way round, as explained above. Every release needs Kiana's yes.

## Checks

- Node tests for `table-rules.js`; database rule tests for every "a player can't" above; browser tests for the switch, moving,
  canvas reuse and no drawing while idle; the existing inventory test, so no feature is lost.
- Secrets: a test reads everything a player can read and looks for hidden creatures' names, stat blocks, exact HP, notes and journal text.
- Random dungeons: every room is reachable, over many seeds.
- Firefox, with a large picture and 25 pieces, before each release.

## To settle first in step 1

- Some portraits are kept in Firebase Storage. Browsers may refuse to draw those in 3D until the storage is set to allow
  Tiny Tome's address. Check early. If so, it is a one-time setting to ask Kiana about; the creature drawing is the fallback.
- The NPC-or-companion work is happening in another session and lets several people run one companion. Use its final shape for
  "who may move it", and bring in its changes before touching companions.

## Left to the builder

Card and base styling within the app's look, camera feel, the tray's layout, brush sizes, and the exact wording of buttons.
