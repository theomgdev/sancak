# Sancak — Campaign Systems Research (genre reference: Mount & Blade II: Bannerlord)

Purpose: understand the *functional depth* of the genre's campaign layer and turn it into our own
original formulas and constants. Nothing here is a name, asset, text or UI to copy. The
reference game's names appear only to explain what we studied. Sancak uses its own world, cultures,
troop lines, item names and look (see `docs/STYLE.md`).

## How to read the numbers

- **[S]** the cited source states this value.
- **[≈]** an approximate value from community readings of the reference game's default
  balance models (version 1.1–1.2 era). These are widely repeated in mod discussions, but the open
  web rarely states them reliably, and they shift between patches. Treat them as ballpark only.
- **[D]** our own design value for Sancak (see the last section).

The public wikis (Fandom, Fextralife) are thin on formulas. Most numbers in the game live in
tooltips ("explained numbers") and in the decompiled default models. The most useful single
lesson is in fact the **tooltip breakdown pattern**: every derived stat (speed, morale, party size,
income, wages, food) is shown as `base + each named modifier = total`. Players praise this a lot,
and we should build our whole sim around an `ExplainedValue` object (see Adaptation §A.1).

---

## 1. Campaign map

### 1.1 Party speed
What the developers' own blog and the guides say [S]:
- "Four legs good, two legs bad": cavalry pull the party forward and infantry slow it. Spare horses
  in inventory let footmen ride as *mounted footmen*, roughly halfway between cavalry and infantry
  in speed.
- Larger parties are slower ("traffic jams, stragglers"), so a small party can outrun a strong one.
- Cargo below carrying capacity has only a marginal effect. **Over capacity, the party is severely
  slowed.** Pack animals and more men raise capacity. Livestock (cows, sheep) are not cargo.
- **Herding penalty**: too many animals relative to men slows the party.
- Armies move as one party. Spare horses and capacity are pooled.
- Terrain types on the map change movement speed, and also choose battle scenes and limit where
  bandit types roam.
- The UI shows speed on the info bar, with a tooltip of contributing factors.

Player measurements [S, gameplay.tips]:
- Base 5.00. The cavalry bonus is at most **+2.99** with zero infantry, ≈ `3 × cav/(inf+cav)`
  (times a diminishing factor).
- Cargo within capacity costs −0.01 to −0.09. Over capacity: about −0.20 at 15–20 % over, rising further.
- Each footman-and-spare-horse pair adds about +0.02.
- Herd: penalty above ≈ 1.05 animals per man. 143 excess animals → −0.10, 373 excess → −0.41.

Community-known model constants [≈] (expressed as additive % factors on the base):
| Factor | Value |
|---|---|
| Base speed | 5.0, minimum speed 1.0 |
| Cavalry ratio | up to +40 % × cav share |
| Mounted footmen | up to +20 % × share |
| Forest | −30 % |
| Fording water | −30 % |
| Night | −25 % (some scouting perks reduce it) |
| Snow / bad weather (later patches) | ≈ −10 % |
| Herd | up to −40 % |
| Overburdened | up to −40 % |
| Cargo within capacity | ≈ −2 % |
| Wounded share | ≈ −5 % per (wounded/total) |
| Morale > 70 | +5 % |
| Morale < 30 | −10 % |
| Disorganized (just after battle/raid) | −40 % for a few hours |
| Party-size penalty | sub-linear (≈ power/log curve) |
| Scouting perks | a few % each; forest and steppe-specific perks |
| Riding/athletics perks | +x % for all-mounted or all-foot parties |

Typical observed outcomes: a lone mounted hero is ≈ 7–8, a 100-man mixed lord party ≈ 4.5–5.5,
and a large infantry army ≈ 3.5–4.5.

### 1.2 View range / spotting
- The Scout role (Scouting skill) raises sight range [S, Fandom Clan]. Scouting XP comes from
  moving with the scout role, rough terrain, and spotting hideouts [S, Fandom Skills].
- [≈] Base sight is a few map units plus a Scouting multiplier. Night and forest reduce it. Hideouts are
  only revealed within a short radius, and only some perks reveal them at range. Enemy party strength
  is shown as an estimate unless you are close or have high scouting.

### 1.3 Encounter menus and ambush
- Contact opens a menu: **Attack / Send troops (simulate) / Talk / Leave**. Variants:
  "Surrender", "Sacrifice troops to escape" (leave some men behind), "Pay to pass" (bandits),
  "Demand surrender / tribute" (when much stronger), "Join battle on side X" when two parties are
  already fighting.
- If you are much slower and faster parties catch you, there is no escape option except sacrifice.
- [≈] *Ambush* is mostly emergent. Parties hidden in forest or at night are spotted late. Hideout raids
  are a special small-team fight at a limited troop count. Bandits "ambushing" caravans is pure AI targeting.

Sources: https://gamebanshee.com/k4ckd (dev blog, party speed) ·
https://gameplay.tips/guides/7375-mount-and-blade-ii-bannerlord.html ·
https://www.pcgamer.com/au/getting-around-in-mount-and-blade-2-bannerlord-requires-a-bit-of-maths ·
https://mountandblade.fandom.com/wiki/Party_Speed · https://taleworlds.com/en/Games/Bannerlord/Blog/65

---

## 2. Party

### 2.1 Party size limit
- Clan tier adds about **+15 per tier** [S, Fandom Clan table].
- The Quartermaster's **Steward** skill sets most of the cap [S, Fandom Clan: "Quartermaster (troop cap based on Steward)"]. [≈] +1 per 4 Steward points.
  Leadership capstone perks add more [S, Steam thread, anecdotal].
- Kingdom policies [S, Fextralife]: *Royal Guard* gives the ruler +80 (some sources say +60). *Noble Retinues*
  gives tier 4+ clan leaders +40, at −1 influence/day.
- [≈] Base ≈ 20 for heroes. Over the limit, the party cannot recruit, and morale and desertion pressure apply.
- [≈] Prisoner limit: base ≈ 10 plus perks (Roguery, Leadership) plus a fraction of the party size. Prisoners
  slow the party slightly and eat half rations.

### 2.2 Wages
- Low troops cost ≈ 5, mid-tier ≈ 12 and elite ≈ 17 [S, gamerguides]. That guide calls these weekly figures,
  but in-game wages are paid **daily** and are of that order per day for mid and elite troops.
- [≈] Wages grow per tier (≈ 1, 2, 3, 5, 8, 12, 17+). Mounted troops cost more, mercenaries much more.
  Garrison troops are cheaper with governor perks.
- Steward perks [S, gamerguides perks]: Frugal −5 % wages, Efficient Campaigner −25 % wages in an army,
  Paid in Promise −25 % on companion wages and recruit fees, Contractors −25 % on mercenary wages and
  upgrades, Aid Corps means wounded troops take no wages.
- Unpaid wages → morale crash → desertion [S].

### 2.3 Food
- [≈] **1 food unit feeds ≈ 20 men per day.** Prisoners eat ≈ half.
  (For contrast, the older series fed 3 troops per food every 14 h [S, Fandom Food].)
- Each distinct food type adds morale. A single food type gives a penalty. Starvation is a fast morale loss,
  and in the reference game also wounds or kills troops over time.
- Perks: Spartan −10 % consumption or no single-food penalty, Gourmet doubles the variety bonus,
  siege-camp food reductions [S, gamerguides perks].
- Food can be looted from villages, and towns sell it. Food has weight.

### 2.4 Morale
Components [S qualitative + ≈ numbers]:
| Component | Typical effect [≈] |
|---|---|
| Base | 50 |
| Food variety | ≈ −2 at 1 type, up to ≈ +10–15 with many types |
| Recent victories / defeats | ± several points, decaying over days |
| Unpaid wages | large and growing negative |
| Starving | large negative (≈ −30) |
| Leadership skill and perks | + |
| Party size over limit / huge size | − |
| Sacrificing troops to flee, heavy casualties | − |
| Logistician perk (mounts outnumber foot) | +4 [S] |
- Effects: >70 gives +5 % map speed, <30 gives −10 % speed. Battle starting morale is the party morale.
  Low morale (≈ <10–20) gives a daily chance of desertion, which grows as morale drops [S qualitative].

### 2.5 Healing
- The Surgeon role uses Medicine for healing rate [S, Fandom Clan]. Medicine XP comes from serving as surgeon
  with wounded aboard [S, Fandom Skills].
- [≈] Regular wounded recover a few % per day in the field and faster in a settlement (≈ ×2). Hero HP regen
  is ≈ 10 HP/day base, faster in towns. Medicine perks add "x % chance to survive a lethal blow"
  (wounded instead of killed), which in practice is the biggest troop-preservation lever.

Sources: https://mountandblade.fandom.com/wiki/Clan ·
https://steamcommunity.com/app/261550/discussions/0/3762229314880383027 ·
https://www.gamerguides.com/mount-and-blade-ii-bannerlord/guide/perks/intelligence ·
https://gamerguides.com/mount-and-blade-ii-bannerlord/guide/introduction/useful-gameplay-tips/how-parties-clans-and-kingdoms-work ·
https://mountandblade.fandom.com/wiki/Food · https://www.yekbot.com/mount-blade-ii-bannerlord-morale-guide/ ·
https://sevenswords.uk/keeping-your-troops-loyal-in-bannerlord/

---

## 3. Troops

- **Trees**: each culture has a "basic" line (recruit, then branching infantry, archer or cavalry, about 6 tiers) and a
  "noble" line (higher-quality start, tops out at elite heavy cavalry or archers). Minor factions and bandits have
  short lines. There is also a neutral mercenary "watchman" line [S, Fextralife Troops].
- **Upgrades** need XP plus gold, and **mounted upgrades need a horse item** (higher tiers need better
  horses, such as war horses or noble mounts) [S]. [≈] Gold rises steeply by tier (≈ 10 → 20 → 50 → 100 → 200 → 400).
- **XP sources**: battle hits and kills (field), simulated battles (shared XP), daily training perks
  (Drill Sergeant +2 XP/day for all, Seven Veterans +4 XP/day for tier 4+ [S]), and donating weapons or armor
  (perks) [S].
- **Recruitment from notables** [S, dev blog]: troops come from *notables* (village headmen, town
  artisans, merchants, gang leaders), not from the settlement. **Higher relation with a notable unlocks
  more and higher slots** in their volunteer list. Notables lean toward troop types. AI lords recruit from the same
  pools, so there are no "magically regenerating doom stacks".
  [≈] Each notable has 6 volunteer slots. Accessible slots depend on relation, same-faction membership and notable
  power. Empty slots refill daily with a probability scaling with notable power and settlement prosperity. Unclaimed
  recruits slowly upgrade in place (a tier-1 slot can become tier 2 over time).
- **Prisoners** can be recruited after a "conformity" timer (faster with Leadership or Roguery perks). Bandits can be
  forced to join when you vastly outnumber them [S].
- **Garrisons**: a castle or town troop pool with its own wage multiplier and food draw. A daily *militia*
  stat (separate from the garrison) is free local defense that scales with prosperity, buildings and policies.

Sources: https://www.gamebanshee.com/k486k · https://taleworlds.com/en/Games/Bannerlord/Blog/62 ·
https://mountandblade2bannerlord.wiki.fextralife.com/Troops ·
https://www.gamerguides.com/mount-and-blade-ii-bannerlord/guide/perks/intelligence

---

## 4. Economy

### 4.1 Villages
- Each village has a primary product (grain, wool, clay, iron ore, hardwood, olives, grapes, flax, cotton,
  silver, horses, cattle, sheep, fish, dates, salt, etc.). The map shows its resource production [S, dev blog 65].
- Village size is **hearth**. Production scales with hearth, and hearth grows slowly in peace (Aid Corps governor perk
  +20 % hearth growth [S]). *Grazing Rights* gives −0.25 hearth/day [S].
- Villagers carry goods to their bound town on foot. Those parties can be attacked, which starves the town.
- **Raiding**: a party "raids" for hours, takes loot, burns hearth and marks the village *looted* for days. Roguery XP
  comes from this [S]. The owner loses tax and relation.

### 4.2 Towns
- Stats: **Prosperity** (wealth and size, which drives tax and workshop output), **Loyalty** (toward the owner;
  low loyalty means less tax and, in later patches, **rebellion**), **Security** (bandits, notable relations),
  **Food stock** (daily ± from villages, markets and population), **Militia**, **Garrison**, **Wall level**.
- Policies give many explicit daily deltas [S, Fextralife]: Magistrates +1 security/day and −5 % tax,
  Debasement +100 denars/day per town to the ruler and −1 loyalty/day, Imperial Towns +1 loyalty and +1 prosperity/day
  in the ruler's towns, War Tax 5 % of all settlements and −1 prosperity/day, Serfdom +1 security, −1 militia
  and −1 prosperity/day, Road Tolls +3 % trade tax and −0.2 prosperity/day, Hunting Rights +2 food and
  −0.2 loyalty/day, Citizenship ±0.5 loyalty/day by culture match, Forgiveness of Debts +2 loyalty/day and −5 % production,
  Tribunes +1 loyalty/day, Cantons +1 militia/day and recruits refill 30 % faster at −10 % tax.
- Loyalty specifics [S, magicgameworld]: governor culture mismatch −2, a fairground building +1 to +4, and
  **unresolved notable issues reduce loyalty**, so solving one gives about +1.
- Prosperity > 5 000 marks a top-tier town and > 4 000 a good one [S, gamerguides workshops].
- Buildings ("projects") are queued with construction points per day. There are also "daily default" projects that turn
  construction into a stat (prosperity, militia or loyalty boost).

### 4.3 Trade price dynamics
- Every town has per-category **supply** and **demand**. Price ≈ base × f(demand / supply). It rises when stock is low and
  recovers toward equilibrium daily as villages and caravans resupply [≈].
- The **buy/sell spread** shrinks with the Trade skill. Trade XP comes from *profitable* sales [S, Fandom Skills].
- The UI shows the best known buy and sell price per item from recently visited towns ("trade rumors"), which
  players praise [S, gamerguides workshops: "hover over a resource ... see which settlements sell it and at what price"].
- Big dumps crash a town's price and take days to recover, which limits single-route exploits.

### 4.4 Workshops
- 10 types: Brewery (grain → beer), Velvet Weavery (cotton → velvet), Linen Weavery (flax → linen), Wine Press
  (grapes → wine), Pottery (clay → pottery), Olive Press (olives → oil), Wool Weavery (wool → cloth), Wood Workshop
  (hardwood → bows, arrows, shields), Smithy (iron → tools, weapons, armor), Silversmith (silver → jewelry) [S].
- Cost **13 000–18 000** denars. You can change the type at any time. Losing the town means losing the workshop [S].
- Profit drivers: town prosperity, **bound villages producing the input**, no duplicate type in the town, and the
  output price in that town. Production stops during a siege [S]. Clan tier caps the number of workshops (tier 1 gives 2,
  up to 7 at tier 6) [S, Fandom Clan].
- [≈] Typical profit is 100–600 denars/day. The workshop pays wages to workers. Sweatshops perk +20 % production [S].
- Criticized: profit math is opaque and the only choices are "sell" or "change type" [S, PC Gamer review].

### 4.5 Caravans
- Cost **≈ 15 000–18 000** and need a companion leader. The leader's Trade drives profit, Steward adds guards, Tactics
  helps autoresolve and Scouting helps it flee [S]. Profits ramp after a few weeks [S].
- Risks: bandits and enemy lords capture the caravan, so you lose the companion (prisoner) and the investment.
- Criticized: no control over routes or cargo, and you only notice it when it is captured [S, PC Gamer review].

### 4.6 Taxes, clan finances, tribute
- Clan income is fief taxes (town and castle), village tax, tariffs, workshops, caravans, mercenary pay and tribute.
  Expenses are party wages, garrisons, companion wages and construction. The Clan screen has a "Finance" tab with
  per-line breakdown [S].
- Land Tax policy: the ruler takes 5 % of village income from other clans [S]. Crown duty, state monopolies and
  similar policies work like this too.
- **Tribute**: a peace offer can demand daily tribute for a period. The weaker side pays the stronger.
- Criticized: castles and villages earn little, and mid-game troop upkeep turns into a grind [S, Tom's Guide].

Sources: https://mountandblade2bannerlord.wiki.fextralife.com/kingdom+management ·
https://gamerguides.com/mount-and-blade-ii-bannerlord/guide/economy/how-to-make-money/investing-in-a-workshop ·
https://james.gamerguides.com/mount-and-blade-ii-bannerlord/guide/economy/how-to-make-money/investing-in-a-caravan ·
https://www.magicgameworld.com/mount-blade-2-bannerlord-loyalty-security/ ·
https://www.pcgamer.com/mount-and-blade-2-bannerlord-review ·
https://www.tomsguide.com/opinion/i-hate-to-say-it-but-bannerlord-hasnt-fulfilled-its-potential-not-even-close

---

## 5. Clans

### 5.1 Tiers [S, Fandom Clan]
| Tier | Renown | Parties | Companions | Workshops | Unlocks |
|---|---|---|---|---|---|
| 0 | 0 | 1 | 3 | 1 | — |
| 1 | 50 | — | — | 2 | mercenary contracts |
| 2 | 150 | 2 | 4 | 3 | vassalage |
| 3 | 350 | 3 | 5 | 4 | — |
| 4 | 900 | 4 | 7 | 5 | found a kingdom (needs a town) |
| 5 | 2 350 | — | 8 | 6 | — |
| 6 | 6 150 | — | 9 | 7 | — |
Each tier also adds about +15 party size. The thresholds roughly grow ×2.6 per tier.

Renown sources [≈]: battles weighted by enemy strength, tournaments, quests and conquering. Renown never decays.

### 5.2 Influence
- Sources [S/≈]: battles (as a vassal), mercenary service (converted to gold under contract), donating prisoners or troops to
  garrisons, policies (Sacred Majesty +3/day to the ruler, Senate +0.5/day to tier 3+, Council of Commons +1/day per notable,
  Serfdom +0.2/day per village, Bailiffs, Lawspeakers ±1/day by Charm), and the Charm skill.
- Costs: forming an army (per party, scaled by size and tier; Royal Commissions −30 %), army **cohesion** upkeep, proposing
  or supporting kingdom decisions, overriding votes (ruler), annexation or revocation proposals, and buying a lord's support
  during barter.

### 5.3 Fiefs, clan parties, companions, roles
- Clan members and companions can lead separate parties (limited by tier), become **governors** (each governor perk branch
  affects the town), lead caravans, or be sent to solve issues ("alternative solutions").
- **Party roles** [S]: Quartermaster (Steward: cap, wages, food), Scout (Scouting: speed perks, sight, terrain),
  Surgeon (Medicine: healing, survival), Engineer (Engineering: siege engine build speed and HP). A companion holds one role,
  and the player holds every role nobody else has.
- Companions are generated with backgrounds and skill packages. Players find them "tools rather than fleshed-out RPG pals"
  [S, PC Gamer].

Sources: https://mountandblade.fandom.com/wiki/Clan ·
https://mountandblade2bannerlord.wiki.fextralife.com/kingdom+management ·
https://www.gamerguides.com/mount-and-blade-ii-bannerlord/guide/introduction/useful-gameplay-tips/how-to-gain-influence

---

## 6. Nobles and family

- **Relations** range from −100 to +100 per hero pair. Changes come from battles together, releasing prisoners (+Charm XP),
  quests, gifts, barter, executions (huge negatives for kin and honorable lords) and raiding their villages.
- **Traits** (−2 to +2): Mercy, Valor, Honor, Generosity, Calculating. They shape AI decisions (voting, war, defecting,
  executing), dialogue options and persuasion odds. The player earns traits from actions (sparing or executing, breaking
  agreements, raiding, generosity in loot sharing) [S: suitors prefer honorable or roguish partners].
- **Persuasion** [S, PC Gamer]: odds are computed when a sensitive topic comes up and dropped if too low. Otherwise several
  "points" are argued, each with an approach (charm, logic, threat, appeal to a trait), and each success fills a bar.
  Too many failures kill the deal, and pushing hard hurts relations. Success lowers the later **barter** cost.
- **Courtship** [S, magicgameworld]: raise the topic, then 2 persuasion stages with the candidate, then the clan head's
  approval, then barter (dowry or bride price). You cannot marry another clan's head. Renown and family relations matter.
  The spouse joins your clan. AI heroes marry each other too.
- [≈] **Pregnancy** lasts about a season (≈ 36 days). The calendar is 4 seasons × 21 days = 84 days per year.
  Children grow up in the clan. Later patches added childhood **education stages** (age-gated choices shaping attributes
  and focus), and heroes become adults at 18.
- [≈] **Aging and death**: the chance of death by old age rises sharply after the mid-60s. Battle death is a small chance,
  per hero, when knocked down (it can be disabled in options).
- **Heirs**: when the player dies, they pick a clan member to continue as. This is the dynasty loop.

Sources: https://www.magicgameworld.com/courtship-and-marriage-mount-blade-ii-bannerlord/ ·
https://www.pcgamer.com/mount-and-blade-2-bannerlord-will-let-you-talk-your-way-out-of-and-into-trouble ·
https://www.pcgamer.com/mount-and-blade-2-bannerlord-marriage-children-romance ·
https://gamerguides.com/mount-and-blade-ii-bannerlord/guide/character-creation/character-development/marriage

---

## 7. Kingdoms

- **Policies** are a set of about 30 laws with explicit trade-offs (listed in 4.2 and 5.2) [S, Fextralife].
- **Decisions and voting**: any clan can propose (war, peace, policy, fief allocation, annexation or expulsion) for influence.
  Each clan votes, can spend influence to support it more strongly, and its weight scales with clan strength.
  The ruler can override for a large influence cost (Royal Privilege −20 %, Peerage ×2 to override and tier 4+ votes count double) [S].
- **Fief allocation**: after a capture, a vote picks the recipient. Clans weigh their own need (fiefless clans want it), relation
  and the capturer's claim.
- **War declaration logic** [≈]: AI weighs the target's relative strength, border proximity, existing wars, ruler relations,
  tribute and a calculating/valor personality. **Peace** comes when a war costs too much (casualties, lost fiefs, raids)
  or tribute is offered. Common complaint: constant war-and-peace flip-flopping and snowballing kingdoms [community].
- **Mercenary contracts**: clan tier 1+. Daily gold per influence earned, no fiefs, and you can leave easily.
  King's Mercenaries doubles the ruler's mercenary influence [S].
- **Vassalage**: tier 2+. An oath to the ruler, eligible for fiefs and votes. Leaving with fiefs is treason and gets war.
- **Rebellion / loyalty**: low town loyalty → the town rebels and becomes an independent clan or faction.
  Lords defect when relation with the ruler is low and their clan is unhappy (fiefless, wrong policies).
- **Player kingdom** [S]: clan tier ≥ 4, out of any kingdom, own at least one town. You name the kingdom and pick culture and
  starting laws. The "banner" storyline is optional in sandbox.

Sources: https://mountandblade2bannerlord.wiki.fextralife.com/kingdom+management ·
https://mountandblade.fandom.com/wiki/Kingdom_Laws ·
https://primagames.com/gaming/mount-blade-ii-bannerlord-form-kingdom-influence-vassal ·
https://gamerguides.com/mount-and-blade-ii-bannerlord/guide/introduction/useful-gameplay-tips/how-parties-clans-and-kingdoms-work

---

## 8. Sieges (campaign side)

Phases [S, sevenswords]: **preparation** (build the siege camp), **bombardment** (engines fire, walls and towers take damage) and
**assault**. If the attackers are interrupted before the camp is complete, the siege ends.
- **Engines** — attacker: ram (gate), siege tower (wall assault, more men at once), ladders (always available,
  slow and deadly), ballista (anti-personnel), catapult or onager (structures and troops, also fire variant), trebuchet (best at
  walls and enemy artillery). Defender: ballista, catapult or fire catapult on wall slots. Engines take build progress per hour,
  scaled by Engineering (Engineer role) and army size. The Sweatshops perk gives +20 % [S].
- **Walls** have hit points per section. A breach creates an opening, which reduces ladder casualties. Siege towers lose value
  once two sections are breached [S]. Wall level (1–3) is a town building.
- **Starvation**: the settlement draws food daily. At zero food, the garrison and militia shrink every day. Castles starve
  much faster than big towns [S]. Waiting is the patient option, assault the costly one.
- **Sally out**: the defender attacks the camp and engines. A relief army arriving fights the besiegers with the defenders able to join.
- After capture: loot, loyalty and prosperity drop, and lords' fates are decided (release, imprison, execute).
- **Raiding villages** is the lever before a siege: it cuts food and income and provokes response armies.
- Tip [S]: intact walls let ≈ 300 defenders beat several times their number.

Sources: https://sevenswords.uk/how-sieges-work-bannerlord/ ·
https://primagames.com/gaming/mount-blade-ii-bannerlord-siege-warfare-and-your-engineering-skill ·
https://gamebanshee.com/k4u4h · https://www.taleworlds.com/en/Games/Bannerlord/Blog/53

---

## 9. Quests and the issues system

- Notables and lords carry **issues**: persistent problems that **debuff their settlement while unresolved** (loyalty, security,
  prosperity or food) [S]. You get them as quests by talking to the giver.
- Typical issue archetypes (described generically): bandit or poacher group near the village, needs N units of a good
  (grain, tools, horses), wants recruits trained to tier X, escort a caravan or herd, rival gang conflict in town,
  missing relative or kidnapping, debt collection, smuggling, spy or traitor in the garrison, deliver a message, lord wants
  prisoners or troops, a lord wants an enemy village raided, a lady wants a champion.
- Each has a **time limit**. Rewards are gold, relation (sometimes with several notables), renown, influence and trait shifts.
  Failure or timeout costs relation and sometimes leaves the issue's debuff.
- **Alternative solution**: send a companion with K troops for D days. It succeeds with a skill check and gives XP to the companion.
- Criticized [S]: quests are repetitive and "boring", and town problems are basic and solved by simple fetch quests.
- Later patches added "War Sails" and naval play. Not relevant to us.

Sources: https://www.magicgameworld.com/mount-blade-2-bannerlord-loyalty-security/ ·
https://www.tomsguide.com/opinion/i-hate-to-say-it-but-bannerlord-hasnt-fulfilled-its-potential-not-even-close ·
https://www.pcgamer.com/mount-and-blade-2-bannerlord-review

---

## 10. Tournaments, arena and betting

- Towns periodically host tournaments (16 participants, elimination rounds in 1v1, 2v2 or team formats). The prize is a
  valuable item plus renown and relation with present lords [S, magicgameworld].
- Betting is only on yourself advancing. The maximum bet is limited, and the Deep Pockets perk doubles it [S].
  [≈] The base maximum is 150 per round. Odds depend on your strength vs. the field.
- Companions gain combat skills only if you watch their bouts [S].
- Arena practice: free, no-stakes melee with blunt weapons, small denars per kill. It is good weapon-skill XP early.

Sources: https://www.magicgameworld.com/mount-blade-ii-bannerlord-how-tournament-betting-works/ ·
https://gamerguides.com/mount-and-blade-ii-bannerlord/guide/economy/how-to-make-money/participating-in-a-tournament

---

## 11. Skills, perks, levels

- 6 attributes × 3 skills [S, gamerguides]: Vigor (One-handed, Two-handed, Polearm), Control (Bow, Crossbow, Throwing),
  Endurance (Riding, Athletics, Smithing), Cunning (Scouting, Tactics, Roguery), Social (Charm, Leadership, Trade),
  Intelligence (Steward, Medicine, Engineering).
- A perk pair (pick one of two) every **25 skill levels**. Most perks have a "personal" side plus a "party", "governor" or
  "quartermaster" side [S].
- Focus: up to 5 per skill [S]. Each focus raises the learning limit by 30, each attribute point beyond the first by 10.
  The soft cap is ≈ 330 at 10 attribute and 5 focus, and the hard cap is 1023 [S, Fandom Skills]. This implies
  `limit ≈ 90 + 10×(attr−1) + 30×focus`.
- [≈] **Learning rate** ≈ `1.25 × (1 + 0.4×attr + 1.0×focus)`, multiplied down steeply once skill > learning limit
  (≈ −10 % per point over, floored at 0). Skill XP → character XP 1:1. 1 focus point per level, and 1 attribute point every
  few levels (sources disagree, 3 vs 4).
- Skill XP sources are use-based [S, Fandom Skills]: combat damage for weapons, map travel for Riding and Athletics,
  role duty for Steward, Medicine and Scouting, profitable trades, raiding and prisoner selling for Roguery, armies and
  morale for Leadership, simulated or outnumbered wins for Tactics.

Sources: https://mountandblade.fandom.com/wiki/Skills_(Bannerlord) ·
https://www.gamerguides.com/mount-and-blade-ii-bannerlord/guide/character-creation/character-development/skills

---

## 12. Smithing

- **Stamina**: each action costs stamina and regenerates only while **resting in a settlement** [S, gamepressure].
  [≈] Each companion has their own stamina pool, so players smith with every hero in rotation.
- **Refining**: 2 hardwood → 1 charcoal. Charcoal is needed for every forge. Ore and iron grade up through refining:
  crude → wrought → iron → steel → fine steel → top-grade [S/≈].
- **Smelting**: destroy a weapon → recover materials (and in some versions unlock its parts).
- **Forging**: assemble a weapon from parts (blade, guard, handle, pommel). Longer or bigger is harder. Difficulty above skill
  produces worse modifiers [S].
- **Part unlocks**: forging a weapon of a class unlocks random new parts of that class [S]. This was later
  rebalanced, because the old version encouraged spamming cheap forges.
- **Crafting orders**: town notables order a weapon with stat requirements. Rewards are gold, relation and big XP [S, Fandom Skills].
- Exploit history: crafted weapons sold for huge sums early on and were nerfed later. **Lesson: price crafted goods from
  materials plus a modest premium, not purely from stats.**

Sources: https://www.gamepressure.com/mount-blade-ii-bannerlord/smithing/zed3cd ·
https://primagames.com/gaming/mount-blade-ii-bannerlord-guide-crafting-and-increasing-the-smithing-skill ·
https://gamerempire.net/mount-blade-2-bannerlord-how-to-unlock-smithing-parts/

---

## 13. Bandits, hideouts, minor factions

- Bandit types are tied to terrain (looters everywhere, sea raiders on coasts, forest, mountain, desert and steppe types) [S, dev blog 65].
  Terrain limits where each roams.
- **Hideouts** are hidden camps that spawn bandit parties. You find them by scouting nearby, attack with a limited band
  (often at night), and can finish with a boss duel or full assault. Clearing one gives renown, loot and relation with nearby notables.
- **Deserters** spawn from beaten armies or low-morale parties and roam as bandit-like groups.
- **Minor factions**: small clans with their own elite troop line. You can hire them as mercenaries, they can become
  vassals, and some are outlaw or religious groups. They add flavor and late-game recruit options.
- Bandits can be forced to surrender and joined when vastly outnumbered [S]. Prisoners sold at taverns give Roguery XP [S].

Sources: https://taleworlds.com/en/Games/Bannerlord/Blog/65 · https://mountandblade2bannerlord.wiki.fextralife.com/Troops ·
https://mountandblade.fandom.com/wiki/Skills_(Bannerlord)

---

## 14. UI/UX: praised details, criticisms, fixes

### Praised / "they thought of this!"
- **Tooltip breakdowns** for every number (speed, morale, wages, income, food days, party limit).
- **Encyclopedia**: every hero, clan, settlement, kingdom and troop has a page (family tree, relations, traits, fiefs, skills).
  It can be pinned or bookmarked, and every name in text is a hyperlink.
- **Trade rumors / price memory**: the best known prices per good, shown in the trade screen.
- **Track** a party or hero on the map. **Days of food left** shown next to the food count.
- **Map icons that look like their place** (village resource icons, wall level) [S, dev blog 65].
- **Dynamic history**: towns change hands many times over years. "Living through a fictional history" [S, PC Gamer].
- **Family and dynasty**: marriage, kids, heirs make the run a saga.
- Small touches: troops visibly ride spare horses, wounded counts shown separately, "sacrifice troops" escape, villagers
  walking produce to market, settlement notifications for siege and raid, a calendar with seasons and snow.

### Criticized
1. **Repetitive loop / empty late game**: after kingdom-building, it becomes "paint the map". Siege → vote → war again [S, Tom's Guide].
2. **Shallow settlement management**: hands-off, few decisions [S, PC Gamer].
3. **Opaque workshops, uncontrollable caravans** [S].
4. **Companions are tools** without personality arcs [S].
5. **Diplomacy is thin**: no alliances, NAPs or trade deals in vanilla for most of its life. Peace and war flip-flop, and wars
   restart days after peace [community].
6. **Notification and vote spam**, and an army-cohesion grind.
7. **Snowballing kingdoms** or, conversely, stalemates.
8. **Quests are repetitive** [S].
9. Economy thin mid-game: castles and villages earn little [S].

### Fixes for Sancak (design)
- **Ambitions system**: each clan, *including the player's*, has goals (avenge, claim, wealth, faith, dynasty, trade
  monopoly). AI ambitions create story events, and player ambitions give mid and late-game targets beyond conquest.
- **Internal politics late game**: the bigger the realm, the higher the *strain*. Vassal factions form, claimants appear,
  succession crises happen at the ruler's death, and a realm can split. This prevents snowballing and creates late-game drama.
- **Diplomacy verbs**: truce (mandatory 30-day minimum after peace), non-aggression pact, alliance, trade pact, marriage alliance,
  tribute, vassal realm. Use **war exhaustion** (casualties, lost fiefs, raided hearths, time) to drive peace.
- **Caravan orders**: player picks a route policy (safe / profitable / specific goods / avoid realm X) and sees a ledger.
- **Workshop ledger**: input cost, output price, wages and margin per day shown. Upgrade levels and a "hire foreman" companion.
- **Settlement decisions**: periodic town events with 2–3 choices (famine, guild demands, plague, festival, heresy).
- **Companion arcs**: each companion has a personal quest chain, likes and dislikes (traits), and can leave or betray.
- **Issue variety**: generate quests from *simulation state* (a real bandit party that really raided, a real shortage in the price
  table), not from a random table. Chain them.
- **Notification triage**: priority tiers, digest per day, and pins for "my fiefs / my family / my wars".
- **Procedural frontier** (our unique selling point): unexplored realms, ruins, wandering peoples and migrations keep the late game
  fresh in an infinite world.

---

# Sancak adaptation (recommended formulas and constants)

All values are **[D]** starting points for balancing. They are expressed so they can live in
`src/data/balance.js` (suggested) as plain constants. Every derived value should be computed as an
`ExplainedValue` (`{base, mods:[{label, add|mul, value}], total}`) so that the UI can render Turkish tooltips.

## A. Time, space, world

### A.1 Time scale
- `HOUR_REAL_SEC = 0.5` at 1×. Speeds: 0 (pause), 1×, 2×, 4×, 8×. At 8×, 1 game hour = 0.0625 s, so 16 game hours pass per real second.
- `HOURS_PER_DAY = 24` → **1 day = 12 s** at 1×. `DAYS_PER_WEEK = 7` (wage and report cadence) → 84 s.
- `DAYS_PER_SEASON = 21`, `SEASONS = 4` → **year = 84 days = 16.8 min** at 1×. This gives aging at about one year per 17 min,
  so a child reaches adulthood in ~5 h of 1× play (faster at 2–4×). That fits a dynasty game. Make it configurable.
- Night = 20:00–05:00 (cosmetic dusk/dawn ramp of 1 h each side).
- Sim tick: run the sim on a **fixed hourly step** (economy and AI on the hour, daily jobs at 00:00, weekly on day 7).
  Map movement is interpolated every frame with `dt_hours = dt_real / HOUR_REAL_SEC × speedMultiplier`.

### A.2 Space
- Typical party speed is **5–7 units/hour**, so 1 day of marching ≈ 120–170 units (≈ 18 h effective, because night is slower).
- Settlement spacing: village to its town 25–60 units (≈ 5–10 h), town to town 150–300 units (1–2 days). That gives the
  reference game's feel, where neighbor towns are about a day apart.
- **Realm (procedural region)** footprint ≈ 1 200–2 500 units across (≈ 8–16 days to cross), holding 3–8 towns, 5–12
  castles and 3–4 villages per fief.
- Chunks: 256×256 units. **Simulation LOD**:
  - *Hot* (player's chunk ± 2): full hourly sim, every party moved and pathed.
  - *Warm* (realms already discovered): daily aggregate sim. Parties are reduced to "presence" tokens with abstract movement
    between settlements, battles are autoresolved statistically, and economy uses daily deltas.
  - *Cold* (generated but far away): frozen. On re-entry, **catch up** with a closed-form update of N days
    (prosperity and hearth drift toward equilibrium, wars advance via a coarse Markov step).
  - *Ungenerated*: create a realm when the player comes within ~1.5 realm radii of the frontier. Seed it from
    `hash(worldSeed, regionX, regionY)` so it is deterministic. Each new realm starts with a history pass
    (simulate ~20 years coarse) so it arrives with grudges, marriages and border disputes.

## B. Map movement

### B.1 Speed
```
speed = clamp( (B + cavBonus + footHorseBonus)
               × sizeF × terrainF × nightF × cargoF × herdF × moraleF × woundF × (1 + skillF),
               SPEED_MIN, SPEED_MAX )

B              = 6.0
cavShare       = mountedMen / totalMen        (heroes on horses count)
cavBonus       = 1.6 × cavShare
footHorseBonus = 0.8 × min(footMen, spareRidingHorses) / totalMen
sizeF          = 1 − 0.10 × log10(max(1, totalMen + 0.5×prisoners))   // 1→1.00, 10→.90, 100→.80, 1000→.70
terrainF       = road 1.15 | plains 1.00 | steppe 1.05 | desert .85 | hills .80 | forest .70
                 | marsh .60 | ford .60 | snow .75 (season winter in north biomes ×0.9 extra)
nightF         = 0.75   (Scouting perk "Gece Yolcusu" → 0.85)
cargoF         = W ≤ C : 1 − 0.04 × W/C
                 W > C : 0.96 − 0.6 × min(1, (W−C)/C)        // 100 % over → 0.36
herdF          = 1 − 0.4 × min(1, max(0, herdAnimals − totalMen) / max(1, totalMen))
moraleF        = morale > 70 ? 1.05 : morale < 30 ? 0.90 : 1
woundF         = 1 − 0.10 × woundedShare
skillF         = 0.0005 × scoutSkill (cap +0.15 at 300)
disorganized   = ×0.6 for 6 h after a battle, raid or siege break
SPEED_MIN = 1.0, SPEED_MAX = 12
```
Sanity checks (plains, day): lone rider 7.6 · 40-man party at 30 % cavalry ≈ 5.4 · 100 foot 4.8 · 100 horse ≈ 6.1 ·
army of 800 mixed ≈ 4.4. On a road, add 15 %.

- Carry capacity `C = 10 × footMen + 15 × riders + 40 × packAnimal (mule) + 25 × spareHorse`.
  Livestock (cattle, sheep) do not count as cargo but do count to `herdAnimals`.
- Armies = one party for speed, with pooled horses and capacity, then multiplied by `cohesionF` (cohesion <30 → ×0.9).

### B.2 Sight
```
sight = (8 + 0.02 × scoutSkill) × (night ? 0.6 : 1) × (forest ? 0.7 : 1) × (hillsOrHighground ? 1.25 : 1)   // units
```
≈ 8–14 units by day, which is 1.5–2.5 hours of warning. Enemy strength is shown as an exact count within `0.5 × sight`, and as a
band ("~40–60") beyond that. Hideouts are revealed within `3 + 0.01 × scoutSkill`.

### B.3 Encounters
Menu: Saldır / Askerleri gönder (simülasyon) / Konuş / Ayrıl, plus contextual options:
- *Escape*: allowed if our speed ≥ theirs × 0.95 or we are not yet caught. Otherwise "Arka muhafız bırak": sacrifice
  `ceil(0.1 × N)` of the weakest troops, −5 morale.
- *Pay passage* (bandits): price = `0.2 × ourWealthCarried` capped at 300 + 2 × theirMen.
- *Demand surrender* (if our power ≥ 3 × theirs): AI accepts with p = `clamp((ratio − 3)/4 + mercyMod, 0, 0.9)`.
- **Ambush**: if a hostile party detected us before we saw it (the asymmetry from forest or night sight), the battle starts with
  an *ambush phase*: our side gets −1 deployment phase and they get a free ranged volley. This ties the sight system to
  our phase-based tactics.

## C. Party

### C.1 Size and prisoners
```
partyLimit    = 20 + 15 × clanTier + floor(0.25 × quartermasterSteward) + floor(0.10 × leaderLeadership)
                + perks + policy (ruler +60, tier-4+ retinue +30)
prisonerLimit = 10 + floor(0.25 × partyLimit) + floor(0.1 × leaderRoguery)
```
Over the limit: no recruiting, −1 morale/day per 5 % over.

### C.2 Wages (daily, paid at 00:00, shown weekly)
| Tier | 1 | 2 | 3 | 4 | 5 | 6 | 7 (noble top) |
|---|---|---|---|---|---|---|---|
| Wage/day | 1 | 2 | 4 | 7 | 11 | 16 | 22 |
| Upgrade XP to next | 60 | 150 | 330 | 650 | 1 100 | 1 800 | — |
| Upgrade gold | 10 | 25 | 60 | 130 | 260 | 500 | — |
Modifiers: mounted line ×1.4, mercenary line ×1.6, garrison ×0.75, companions 30 + 5×level.
Unpaid: −8 morale on the first day, compounding by +4/day after that. At 5 unpaid days, desertion doubles.

### C.3 Food
```
food/day     = (men + 0.5 × prisoners) / 20     → per hour: /480
food items: grain, bread, meat, fish, cheese, butter, olives, dates, wine*, beer* (*count as variety, 0.5 food)
varietyMorale (distinct types): 1:−3, 2:0, 3:+2, 4:+4, 5:+6, 6:+8, 7:+10, 8+:+12
starving:     morale −15 immediately, −5/day further; each day 2 % of regulars become wounded,
              and once all are wounded 1 % die; heroes lose 5 HP/day
```
The UI always shows "≈ N gün yiyecek".

### C.4 Morale (0–100, recomputed hourly, shown as an ExplainedValue)
```
morale = 50
       + varietyMorale
       + 0.08 × leaderLeadership (cap +20)
       + recentEvents (each victory +[3..12] by enemy strength ratio, defeat −10, decaying 1/day toward 0, cap ±25)
       − unpaidPenalty − starvingPenalty
       − 5 × max(0, (men − partyLimit) / partyLimit × 20)
       − 0.02 × max(0, men − 100)          // large host fatigue
       + perks/traits (Valor+ leader +3 on campaign)
```
Desertion check daily: if morale < 20, `deserters = round(N × (20 − morale) / 400)`, taking the lowest tier first,
**plus any non-culture mercenaries first**. Deserters spawn a deserter band near the party
(if ≥ 6 men), which links back into the bandit ecology.

### C.5 Healing (per day)
```
regularHeal    = woundedCount × (0.06 + 0.0004 × surgeonMedicine) × (inSettlement ? 2 : 1)   // fractional pool
heroHP         = 8 + 0.04 × surgeonMedicine (+8 in settlement)
lethalSurvive  = 0.15 + 0.001 × surgeonMedicine (cap 0.6)  // chance a "killed" troop is wounded instead
```

## D. Troops

- Each Sancak culture (`steppe, north, west, desert, empire, forest, highland`) gets a **common tree**
  (T1 levy → T2 split infantry/ranged/cav → T6) and a **noble tree** (T2 → T7). Plus a neutral hired line,
  and per-minor-faction 3-tier lines. All names are our own (in Turkish UI).
- **Troop power** (for autoresolve and AI reasoning): `p = (2 + tier)^1.5 × (mounted ? 1.3 : 1) × (ranged ? 1.1 : 1) × gearMod`.
  T1 ≈ 5.2, T4 ≈ 14.7, T6 ≈ 22.6.
- **Battle XP**: each surviving participant gets `xp = 4 × Σ(power of enemies defeated) / survivors^0.7`, plus our
  phase-based battle can award bonus XP to units that took actions (fighting, holding the line, routing an enemy) in that phase.
- Training: `+1 xp/day` base, `+2` with the Drill perk, `+4` for T4+ with the veterans perk, and garrison drill grounds
  `+1–3/day`. Upgrading cavalry consumes a horse item of the matching grade.
- **Notable volunteers**: 6 slots per notable.
  ```
  openSlots = clamp(1 + floor(relation / 20) + (sameRealm ? 1 : 0) + (notablePower > 200 ? 1 : 0), 0, 6)
  refill chance per empty slot per day = 0.12 × (0.5 + notablePower / 400) × (prosperityF)
  slot tier-up per day = 0.02  (T1 → T2 → T3 cap; noble line only from landowner-type notables at relation ≥ 40)
  recruit cost = 10 × tier^1.6 (−15 % with Frugal-like perk)
  ```
  AI lords use exactly the same pools. Both sides drain them, so recruitment is contested.
- **Prisoner conversion**: after `days = 4 + 2 × tier − leadership/50`, each prisoner has a 30 %/day chance to become recruitable.

## E. Economy

### E.1 Villages
```
production/day (primary good) = rate[type] × (hearth / 300)^0.85 × seasonF × securityF
  rate: grain 14 · fish 10 · sheep/wool 6 · flax 6 · cotton 5 · clay 8 · hardwood 8 · iron ore 5
        · silver 1.5 · horses 1.2 · cattle 2 · olives 7 · grapes 8 · dates 7 · salt 6
  seasonF (grain/fruit): spring .9, summer 1.2, autumn 1.3, winter .5   (others ~1)
hearth/day = +0.05 × (1 − hearth/hearthCap) × (peace ? 1 : 0.3)  (cap 300–900 by biome)
raid: 6–10 h. Loot = 3 days' production + coin. Hearth −15 % (min −40). "Yağmalanmış" for 14 days (0 production, slow recover).
village tax/day = 0.05 × hearth  (to the fief owner) ; villager parties carry production to the bound town every ~2 days.
```

### E.2 Towns
| Stat | Range | Daily drift |
|---|---|---|
| Prosperity | 500–12 000 | `+ (foodOK ? 1 : −4) + 0.3·(security−50)/10 + buildings − war/siege` |
| Loyalty | 0–100 | `toward 50: + cultureMatch(±1) + governorTraits + policies − issues×0.5 − 0.002·(taxRate·100)` |
| Security | 0–100 | `+ garrison/200 + buildings − nearby bandits ×0.5 − hideouts ×1` |
| Food stock | 0–cap | `+ villages + market − prosperity/180 − garrison/20` (cap = prosperity/8 + granary) |
| Militia | 0–cap | `+ (prosperity/2000 + buildings) / day, cap prosperity/40` |

```
town tax/day   = prosperity × 0.10 × loyaltyF × (1 − policyPenalties)   // 4000 prosperity → ~400/day at loyalty 50
loyaltyF       = 0.5 + loyalty/100
rebellion      : if loyalty < 20 for 7+ days → daily chance 5 % × (20 − loyalty)/20 ; militia turn on the garrison
castle         : flat 40/day + 10 % of bound village tax; garrison ×0.8 wage; castles also give influence +0.5/day to owner
```
Castles earn little in the reference game, and players complain about it. We give castles **influence and recruits**
(a castle grants owner access to +2 volunteer slots per bound village notable) so they matter.

### E.3 Prices
```
price(buy)  = base × clamp( (demand / (stock + 0.4·supply + 4))^0.55 , 0.35, 3.5 ) × (1 + spread)
price(sell) = price(buy without spread) × (1 − spread)
spread      = 0.12 − 0.0003 × tradeSkill (min 0.04)
daily: stock += production + caravans − consumption ; demand recovers toward baseline at 10 %/day ;
       big player sales add a temporary 'glut' that decays 15 %/day
```
Price memory: the player knows each visited town's prices with a "last seen N days ago" age stamp. Companions and caravans
update it too.

### E.4 Workshops (10 original types: brewery, weavery ×3, winery, pottery, oil press, woodwright, smithy, silversmith;
add Sancak-only: tannery (hides → leather), felt-maker (wool → felt, steppe), saltworks)
```
cost = 9000 + 2.5 × prosperity (≈ 14 000–20 000), level 1–3 (upgrade 60 % of base each)
cycle per day: consume level×4 inputs → produce level×3 outputs (Sancak may change ratios per type)
profit/day = outputs × localSellPrice − inputs × localBuyPrice − wages(40 + 20×level)
```
Show the ledger. Profit typically lands at 80–500/day. Duplicate type in the same town: −30 % output for both.
Siege: production halts. Capture: confiscated, unless relation with the new owner ≥ 30 (you then pay a 25 % fee to keep it).

### E.5 Caravans
```
cost: small 6 000 (20 guards) / standard 12 000 (35) / armored 20 000 (50 incl. T3+)
profit/day ≈ capital_in_goods × (0.015 + 0.00005 × leaderTrade) × routeSafetyF  (ramps up over first 10 days)
route policy: safe (×0.7 profit, ×0.4 risk) / balanced / greedy (×1.3, ×1.8 risk) / goods filter / avoid realm list
```
A caravan ledger lists each trade (from, to, good, margin). On capture the leader is a prisoner, and you can ransom them.

### E.6 Clan finance
Daily ledger lines: town tax, village tax, castle income, tariffs, workshops, caravans, mercenary pay, tribute, gifts,
minus party wages, garrisons, companions, construction and debts. Debt below 0 lets you borrow from a town's
*sarraf* (money-lender) at 1 %/day. Failing to pay hurts relation and loyalty.

## F. Clans and influence
- Tiers and renown: 0, 60, 180, 450, 1 100, 2 600, 6 000 (≈ ×2.5). Parties 1, 1, 2, 3, 4, 5, 6. Companions 3, 3, 4, 5, 6, 7, 8.
  Workshops 1, 2, 3, 4, 5, 6, 7.
- Renown from a battle = `0.5 × enemyPowerDefeated^0.6 × (outnumbered ? 1.5 : 1)` (capped at 40 per battle). A tournament win
  gives 8–15. Clearing a hideout gives 5.
- Influence: vassal battle `+0.15 × enemyPowerDefeated^0.5` · per fief daily `town 1, castle 0.5, village 0.1` · donate prisoners
  `tier × 0.5`. Costs: army creation = `Σ(0.5 × partySize^0.5) per party called` · cohesion: 1/day per 3 parties ·
  propose 50 · support slight/strong/full = 15/40/100 · ruler override = 150 + 50 × opposingVotes.
- **Roles**: Levazımcı (quartermaster, Steward), Keşif eri (scout, Scouting), Cerrah (surgeon, Medicine), Mühendis (engineer,
  Engineering). One role per companion. The party leader covers empty roles.

## G. Nobles, traits, family
- Traits: Merhamet (mercy), Yiğitlik (valor), Onur (honor), Cömertlik (generosity), Hesapçılık (calculating), each −2..+2.
  Player trait XP: each relevant act adds ±points. Thresholds ±100, ±300 → level 1, 2.
- Trait effects (AI): Honor ± on breaking deals and defecting; Mercy affects executing and raiding; Valor affects fight-or-flee
  thresholds (`fleeIfRatio < 0.8 − 0.15 × valor`); Generosity affects relation from gifts and loot share; Calculating affects
  war-vote weighting on strength.
- **Persuasion**: 3–5 "points" per topic. Each pick is an approach with `p = clamp(0.45 + skill/600 + traitFit×0.1 +
  relation/400 − difficulty, 0.05, 0.95)`. Critical success 10 % of successes (+2 bar), critical failure on ≤ 0.1 roll
  (−relation 2, −1 bar). Bar fills at 3 (easy) to 5 (hard). Three failures end the attempt. On success, barter cost × (0.9 − 0.1 × crits).
- **Courtship**: relation ≥ 10 → *tanışma*. 2 persuasion stages with a 7-day cooldown each → the head's approval → dowry
  barter (`2000 + 500 × candidateClanTier` ± relation).
- **Pregnancy**: 40 days. Fertility per month p = 0.08 × ageF (ages 18–40). Child stages 0–4 (infant), 5–11
  (education choices at 5, 8, 11), 12–17 (youth, can join tournaments at 16), 18 adult.
- **Death by age**: yearly p = `0.002` until 50, then `0.01 × 1.12^(age − 50)` (≈ 3 % at 60, 10 % at 70, 31 % at 80).
  Battle death: when knocked out, p = 0.03 (−0.01 per 100 surgeon Medicine).
- **Succession**: the player chooses the heir among adult clan members. AI clans use eldest adult child, then spouse, then sibling.
  Inheritance of fiefs follows the realm's law (an extra policy axis: primogeniture / elective / partible).

## H. Kingdoms (realms)
- Decisions: war, peace, policy, fief grant, annex, expel, alliance, marriage pact. Vote weight per clan = `1 + clanTier`
  (tier 4+ ×2 under "peerage"). Support levels as in §F.
- **War score** (AI declares if > 0.6 and no truce):
  `0.35·(ourPower/theirPower − 1) + 0.2·borderFiefs/5 + 0.15·claim + 0.1·(−rulerRelation/100) + 0.1·calculating·… − 0.3·activeWars − 0.4·exhaustion`
- **War exhaustion** (0–100): `+ casualties/ (realmManpower×0.01) + 4 per lost fief + 1 per raided village + 0.3/day`. Peace is
  proposed when exhaustion > 55, and accepted when > 70 or tribute is offered. After peace comes a **30-day truce**.
- **Tribute**: `dailyTribute = 0.01 × payerDailyIncome × 100 × powerRatioDelta`, for 84 days.
- Mercenary: daily pay = `influenceEarned × 4 + 40 × clanTier`. Contract 42 days, renewable.
- Vassalage: clan tier ≥ 2, relation with ruler ≥ 0. Defection check monthly: `p = 0.05 × (fiefless + unhappyPolicies + (−relation/50))`.
- Player kingdom: tier ≥ 4 plus own a town. Choose government (monarchy / council / tribal) → different default policies and vote rules.
- **Realm strain** (anti-snowball): `strain = fiefs / (10 + 2 × rulerLeadership/50)`. Strain > 1 → loyalty −0.5/day in non-core
  fiefs, defection risk ×(strain), and claimant events.

## I. Sieges
```
camp build    = 12 h base; progress/h = 1 + 0.002 × engineering + 0.0015 × armySize^0.8 (need 1.0 → camp ready)
engine build  (hours, at progress/h above): ladders 0 (always) · ram 8 · tower 16 · ballista 10 · catapult 18 · trebuchet 30
engine HP: ram 200 · tower 400 · ballista 120 · catapult 180 · trebuchet 300
wall sections: 3 (castle) / 4 (town) × HP 600 × wallLevel
catapult dmg/h to wall 12, trebuchet 30; vs engines: catapult 10, trebuchet 18, ballista 4
defender engines retarget the most dangerous attacker engine
starvation    : food drain/day = garrison/20 + militia/40 + (town ? prosperity/180 : 0); at 0 → daily 4 % garrison, 6 % militia lost,
                loyalty −2/day
assault       : opens a phase-based siege battle. Breaches remove the "wall" phase penalty for that sector.
sally out     : defender option when defenderPower ≥ 0.6 × besiegerPower or engines are threatening.
relief        : any allied party arriving triggers a field battle; the garrison can join.
raiding       : as §E.1
```

## J. Quests (issues)
- Generate issues from **world state** first, with a table only as fallback. Each issue holds `{giver, kind, debuff, deadline, reward, alt}`.
  - Shortage issue: when a town's price for a good is > 1.8 × base for 3 days.
  - Bandit issue: when a real bandit party has raided villagers within 40 units.
  - Feud issue: two notables with relation < −40.
  - Lord issues: needs recruits of tier X, wants an enemy village raided, wants a prisoner freed, wants an escort, wants a duel.
- While active: the debuff (loyalty −0.5/day, security −1/day, or prosperity −1/day) shows on the settlement tooltip.
- Reward = `gold 150–1500 by difficulty + relation +5..+15 + influence/renown`. Failure: relation −5 to −10.
- Alternative solution: a companion + `k` troops for `d` days, success p = skill check. Gives XP.
- **Quest chains** with remembered NPCs (the bandit leader who escaped returns; the merchant you saved offers a caravan partnership).

## K. Tournaments and arena
- A tournament is held in a town every 15–30 days (more often in high-prosperity or festival-season towns). 16 entrants,
  4 rounds (group, quarter, semi, final), as our phase-based **duel/melee mini-battles**.
- Bet: max `100 + 0.5 × charm` (×2 with perk) per round. Odds = `clamp(1.1 + 1.5 × (fieldStrength/ourStrength − 1), 1.1, 6)`.
- Prize: an item worth `2000–8000` scaled by town prosperity, renown +8..+15, relation +2 with present nobles.
- Arena practice: 3–5 enemies, blunt, weapon XP ×1.5, 5–10 coins per knockdown.

## L. Skills, levels
- 6 attributes × 3 skills as in the genre, but **renamed and re-flavored** for Sancak (e.g. Güç / Denge / Dayanıklılık /
  Kurnazlık / Hitabet / Akıl). Skills cap at 300. Perk pair every 25 (12 tiers).
```
learningLimit = 60 + 15 × attr + 35 × focus             // attr 1..10, focus 0..5 → max 385, soft-cap ~300
learningRate  = 1.2 × (1 + 0.35 × attr + 0.9 × focus) × (skill < limit ? 1 : max(0, 1 − (skill − limit)/40))
skillXpToNext(s) = 30 + 1.7 × s^1.6          // per level
charXpToNext(L)  = 200 + 60 × L^1.9
per level: +1 focus ; every 3 levels: +1 attribute
```

## M. Smithing
- Stamina 100 per hero. Forge −10..−25 (by difficulty), refine −6, smelt −5. Regen +5/h in a settlement, 0 outside.
- Refine: 2 hardwood → 1 charcoal. Iron grades: crude → iron → steel → fine → masterwork (each refine step 2 lower + 1 charcoal → 1 higher).
- Smelting gives back ~60 % of materials, and 15 % chance to unlock one part of that item.
- Forging unlocks a random new part of the same class with p = `0.25 × difficulty/skill` (cap 0.4). Repeated low-tier forging
  gives diminishing XP (`× 0.7^(timesSameDesignToday)`) so spam isn't optimal.
- Crafting orders: 1–3 per town smithy, refresh weekly. Reward `1.3 × materialValue + 300`, relation +3, big XP.
- **Crafted-item sale price = materialValue × (1.4 + quality×0.4)** (no stat-based price) to prevent the money exploit.

## N. Bandits and minor factions
- Bandit ecology: each biome spawns its bandit type. Populations are bounded by `security` of nearby towns:
  `spawnRate/day per realm = 0.2 × (60 − avgSecurity)/60 × hideouts`. Max bands per hideout 4.
- Hideout raid: ≤ `8 + roguery/25` of our troops, at night gets +1 surprise phase. Boss duel option.
- Deserters: from morale desertion (§C.4) and defeated armies (10 % of the routed survivors).
- Minor factions: 1–3 per realm (mercenary companies, frontier rangers, sect, river pirates). Hireable (§H), can be offered
  vassalage, have their own 3-tier elite line, and act as *quest hubs* for exploration of unclaimed frontier.

## O. UI/UX commitments
1. Every number has a Turkish tooltip breakdown (`ExplainedValue`).
2. **Encyclopedia (Ansiklopedi)**: heroes, clans, settlements, realms, troops, items. Hyperlinked names, family tree, relations,
   traits (revealed after interaction), bookmarks.
3. **Price memory** with age stamps, plus "best route" hints from known prices.
4. **Notifications** with priorities (critical: my fief besieged, family event, war on my realm; normal: battles nearby;
   low: far news) and a daily digest. Pin filters.
5. **Party screen** shows days of food, daily wage, morale breakdown, upgrade-ready badges and horse needs.
6. **Ledgers** for clan, workshops and caravans.
7. "They thought of this" touches to implement: troops riding spare horses on the map icon, villagers carrying goods,
   smoke over raided villages for days, snow on the map in winter, a besieged town icon showing engines, prisoners walking roped
   behind the party, lords' banners visible at range, a night lantern on parties, a chronicle log ("Kronik") that records the world's
   history, and an end-of-life dynasty summary.
