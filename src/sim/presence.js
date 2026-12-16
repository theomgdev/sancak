// Some older campaigns omit the party link for companions riding with us.
export function present(g, h) {
  return !!h && h.alive !== false && !h.mission && !h.prisonerOf && !h.governorOf &&
    !h.caravan && (!h.party || h.party === g.player.partyId);
}
