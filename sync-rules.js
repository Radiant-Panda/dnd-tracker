// ── Joining two people's changes ─────────────────────────────────────────────
// Pure logic (no DOM). before: a record as it was last saved. mine: with this device's unsaved edits. theirs: as it just
// arrived from the database. What only one side changed is kept from that side; where both changed the same thing, mine
// wins because it is newer. Lists count as one thing.
function mergeChanges(before, mine, theirs) {
  const plain = v => !!v && typeof v === 'object' && !Array.isArray(v), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const out = {};
  new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach(k => {
    const b = before?.[k], m = mine[k], t = theirs[k];
    const v = same(m, b) ? t : same(t, b) ? m : plain(m) && plain(t) ? mergeChanges(plain(b) ? b : {}, m, t) : m;
    if (v !== undefined) out[k] = v;
  });
  return out;
}
if (typeof module !== 'undefined') module.exports = { mergeChanges };
