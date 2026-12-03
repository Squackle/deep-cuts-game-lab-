// Feats: achievements earned across runs. Each one unlocks a reward for later runs: a new relic in campaign
// shops and packs (pool.mjs entries with `feat`), or later an Omen. Saved in the profile as profile.feats (ids).
// run = {mode, won, gauntlet (a 25-wave Gauntlet, not a mission or daily), frontier, wave, leaks, casts, fallen,
//        relics (held in this battle), dailyDays (days with a finished daily)}. Missing fields never count.
export const FEATS = [
 { id: "devotee", name: "Daily Devotee", text: "Finish Daily Challenges on 3 different days.", relic: "cryptolith", test: r => (r.dailyDays || 0) >= 3 },
 { id: "spellslinger", name: "Spellslinger", text: "Cast 40 spells in one battle.", relic: "guttersnipe", test: r => (r.casts || 0) >= 40 },
 { id: "graveyard", name: "Graveyard Shift", text: "Lose 100 troops in one battle and still clear wave 15.", relic: "bloodartist", test: r => (r.fallen || 0) >= 100 && (r.wave || 0) >= 15 },
 { id: "untouched", name: "Untouched", text: "Win a 25-wave Gauntlet without a single enemy reaching the keep.", relic: "procession", test: r => !!(r.won && r.gauntlet && r.leaks === 0) },
 { id: "arsenal", name: "Full Arsenal", text: "Win a 25-wave Gauntlet holding 5 relics.", relic: "feastfamine", test: r => !!(r.won && r.gauntlet && (r.relics || 0) >= 5) },
 { id: "frontier", name: "Frontier Warden", text: "Reach wave 30 in Endless Frontier.", relic: "purphoros", test: r => !!(r.frontier && (r.wave || 0) >= 30) }
];
export const BY_FEAT = Object.fromEntries(FEATS.map(f => [f.id, f]));
export const sanitize = raw => Array.isArray(raw) ? [...new Set(raw.filter(k => typeof k === "string" && Object.hasOwn(BY_FEAT, k)))] : [];
// Adds newly earned feats to the profile; returns them. The Proving Grounds never counts.
export function earn(p, run) {
 if (!run || run.mode === "sandbox") return [];
 const have = new Set(p.feats || []), fresh = FEATS.filter(f => !have.has(f.id) && f.test(run));
 if (fresh.length) p.feats = [...have, ...fresh.map(f => f.id)];
 return fresh;
}
// Relic ids the profile's feats have unlocked.
export const relicsFor = p => (p.feats || []).map(k => BY_FEAT[k]?.relic).filter(Boolean);
