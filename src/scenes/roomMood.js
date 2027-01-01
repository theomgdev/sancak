import { hash01, hashStr, clamp } from '../core/rng.js';
import { plagued } from '../sim/plague.js';

// Sample the same local conditions when the doors open and after a conversation
// or rest. A recovering village gradually loses the shadow of a raid.
export function roomConditions(s, day = 0) {
  const raw = s.kind === 'village' ? s.hearth / 700 : s.prosperity / 7000;
  const wealth = Number.isFinite(raw) ? clamp(raw,0,1) : .5;
  const loyalty = Number.isFinite(s.loyalty) ? clamp(s.loyalty,0,100) : 50;
  const recovering = clamp(((s.raidedUntil || 0) - day) / 7,0,1);
  const hardship = s.siege || plagued(s) ? 1 : recovering;
  const spirit = (wealth - .5) * .42 + (loyalty - 50) * .0036 - hardship * .7;
  return { wealth, spirit: clamp(spirit,-1,1) };
}

// Keep the cast's temperament stable across rooms and redraws. This is a
// painter hint only. Never turn a local hardship into a named mood in the UI,
// or move the hand that was about to strike the anvil.
export function roomExpression(p, action, mood, spirit) {
  if (action === 'slump') return 'weary';
  if (typeof mood === 'number' && Number.isFinite(mood))
    return mood < -.5 ? 'stern' : mood < -.2 ? 'weary' : mood > .5 ? 'warm' : 'calm';
  switch (mood) {
    case 'happy': case 'neşeli': case 'keyifli': case 'drunk': case 'sarhoş': case 'content': return 'warm';
    case 'angry': case 'öfkeli': case 'suspicious': return 'stern';
    case 'sad': case 'kederli': case 'tired': case 'afraid': case 'scared': case 'korkmuş': return 'weary';
    case 'neutral': case 'calm': case 'proud': return 'calm';
  }
  if (action === 'hammer' || action === 'pump') return 'intent';
  const face = ambientExpression(p, spirit);
  return face === 'warm' && action === 'guard' ? 'calm' : face;
}

export function ambientExpression(p, spirit = 0) {
  const id = hashStr(p.identity ?? p.id);
  const warmth = hash01(id, 76) - .5 + spirit + clamp((p.relation || 0) / 32, -.86, .86);
  if (warmth < -.22) return p.relation < -10 || hash01(id, 77) < .38 ? 'stern' : 'weary';
  return warmth > .29 ? 'warm' : 'calm';
}
