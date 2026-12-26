# Pick the target after a roll

Date: 2026-12-25
Status: approved by Kiana in conversation
Branch: `redesign`

## Why

After rolling a monster's damage, the GM has to find the target and type the number again. Players
who roll in the app have to retype their number into "Send damage / heal".

## Goals

- GM: rolling damage in the combat panel shows "Who did it hit?" under that roll. Tick one or more
  targets, press Apply. Works for creature actions and for player characters' attacks in the panel.
- Each GM target shows its AC. The app never decides hit or miss; on a miss the list is ignored.
- Damage with a save gives each target a Saved tick: half or no damage, as the action says.
- Resistances, immunities and vulnerabilities from a target's stat block are worked out; conditional
  ones are flagged, not applied. The GM can change any target's number before applying.
- One Apply is one log line and one Undo, however many targets.
- Players: after rolling damage during a fight, "Send to GM" opens the existing form with damage,
  type, attack name and any save filled in. They choose targets and send. The GM approves as today.

## Non-goals and anti-goals

- No automatic hit check, no rolling saves for targets, no stored defenses for player characters.
- No change to saved data shapes, the request record or `firestore.rules`.
- Players must not see enemy AC or HP numbers. Typing in real dice results must keep working.

## Approaches

1. **Under the roll (picked by Kiana):** stays on the monster, fewest clicks.
2. Pop-up window: more room, but covers the fight and adds a click to every attack.

## How

- The choice (ticks, saves, typed numbers) lives in memory with the roll, never in campaign data.
  A new damage roll starts a fresh choice; applying clears it so it can't be applied twice by accident.
- Targets are addressed by `cb.id`, not row number. Defeated monsters and NPCs are left out;
  characters at 0 HP stay. The attacker is listed too, unticked (area effects can include it).
- Reuse `resolveTargetDamage`, `_damageCombatant`, `_snapshotRow` and `_addUndo`.
- A typed number wins over the calculated one until that target is unticked.
- Companion sheets outside the combat panel keep plain rolls, with no target list.

## Testing

Unit tests for reading "half" and "no damage" saves; browser tests for one target, several targets,
saves, resistance, typed numbers, one Undo, vanishing summons, the player's prefilled form, and no
enemy AC on player screens. The full suite, including inventory and look tests, must pass.
