// Elapsed campaign hours. Menus, orders and remote contracts never bill time.
// Advance only after a commitment, using the live Sim (including its day listeners).
export const HOURS = Object.freeze({
  barber:1, bath:2, bench:1, heal:3, book:6, feast:3, penance:1,
  refine:.5, melt:.5, forge:2, armour:3, drill:2, explore:2, shrine:.5,
  battle:1, raid:4, song:3, room:12, rest:24, recovery:240,
  prayer:.5, offering:.5, council:2, audience:5, net:2, favour:1,
  dice:.25, highTable:.5, wall:.5, round:1, banquet:4, house:4,
  field:8, rustle:3, night:2, company:4, beg:6, kin:6
});
export const now = g => g.day * 24 + g.hour;
export const wounded = p => p.troops.reduce((a,t)=>a+(t.wounded||0),0);

// The player's position stays fixed without pretending the party is camping.
// Keep the caller's route and existing protection. The temporary guard must
// never become a new period of immunity on the open road.
export function spendTime({g,sim}, requested, {heal=false, safe=true, stop=null}={}) {
  if (!Number.isFinite(requested) || requested < 0) throw RangeError('Invalid duration');
  if (g._staying || g._sailing) throw Error('Overlapping time advances');
  const pl=g.player, party=g.parties[pl.partyId], hero=g.heroes[pl.heroId];
  const start=now(g), guard=pl.safeUntil, waiting=pl.waiting;
  const gold=pl.gold, hurt=wounded(party);
  const camp=pl.campSince, pitched=pl.campPitched;
  let interrupt=null;
  g._staying=true;
  pl.waiting=false;
  if (safe) pl.safeUntil=Math.max(guard||0,start+requested+1);
  try {
    let remaining=requested;
    while (remaining>1e-9 && hero?.alive!==false && !stop?.()) {
      if (heal && (!wounded(party) || pl.familyMoments?.length)) break;
      // Treatment happens at midnight. Reassess at that instant, even if
      // the player checked in a few minutes before the day changed.
      const step=Math.min(remaining,24-g.hour,stop ? 1 : Infinity);
      interrupt=sim.advance(step);
      if (interrupt) break;
      remaining-=step;
    }
  } finally {
    pl.waiting=waiting;
    if (waiting) { pl.campSince=camp; pl.campPitched=pitched; }
    if (safe) pl.safeUntil=guard;
    delete g._staying;
  }
  return {start,hours:now(g)-start,interrupt,gold:pl.gold-gold,healed:hurt-wounded(party)};
}
