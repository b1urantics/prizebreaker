// Words: deck names, prompts for each choice, and turning what happened into plain lines.
// A third entry is the first bot version that knows the deck.
const DECKS = {
  alakazam_dusknoir: ['Alakazam Dusknoir', '1st in Frankfurt, 12th in Las Vegas', '1.1'], greninja_ex: ['Greninja ex', 'With Mega Froslass ex', '1.1'], lucario_dudunsparce: ['Mega Lucario ex (list 2)', 'With Dudunsparce, no Hariyama', '1.1'], rocket_mewtwo: ['Team Rocket’s Mewtwo ex', 'With Spidops and Wobbuffet', '1.1'],
  alakazam: ['Alakazam', 'Alakazam and Dudunsparce, Worlds 2026'], alakazam_g: ['Alakazam (list 2)', 'With Lillie’s Clefairy ex'], basic_box: ['Basic Box', '1st in Las Vegas, December 2026'],
  beedrill: ['Beedrill ex', 'With Dudunsparce'], crustle: ['Crustle', 'Las Vegas, December 2026'], dhelmise: ['Dhelmise', 'With Banette and Sinistcha'], dragapult: ['Dragapult ex', '14th in Las Vegas, December 2026'],
  dragapult_g: ['Dragapult ex (list 2)', 'With Dudunsparce ex'], dragapult_blaziken: ['Dragapult Blaziken', 'With Blaziken ex'], dragapult_dusknoir: ['Dragapult Dusknoir', 'With Dusknoir'], dudunsparce: ['Dragapult Dudunsparce', '43rd in Las Vegas, December 2026'],
  excadrill: ['Mega Excadrill ex', '5th in Las Vegas, December 2026'], festival: ['Festival Lead', 'Las Vegas, December 2026'], festival_a: ['Festival Lead (list 2)', 'With Rabsca'], festival_b: ['Festival Lead (list 3)', 'With Rabsca'],
  garchomp: ['Cynthia’s Garchomp ex', 'With Roserade and Spiritomb'], greninja: ['Mega Greninja ex', 'With Mega Starmie ex'], honchkrow: ['Team Rocket’s Honchkrow', 'With Porygon2 and Articuno'], hydrapple: ['Hydrapple ex', '16th in Las Vegas, December 2026'],
  lopunny: ['Mega Lopunny ex', 'With Dusknoir'], lopunny_dudunsparce: ['Mega Lopunny ex (list 2)', 'With Dudunsparce, no Dusknoir', '1.5'], lucario: ['Mega Lucario ex', 'With Hariyama and Solrock'], rayquaza: ['Mega Rayquaza ex', 'With Mega Kangaskhan ex'], sharpedo: ['Mega Sharpedo ex', 'With Toxtricity and Pecharunt ex'],
  slowking: ['Slowking', 'Las Vegas, December 2026'], talonflame: ['Talonflame ex', 'With Dusknoir and Mega Kangaskhan ex'], typhlosion: ['Ethan’s Typhlosion', 'With Victini'], venusaur: ['Mega Venusaur ex', 'With Teal Mask Ogerpon ex'], zoroark: ['N’s Zoroark ex', 'With N’s Zekrom'],
};
const deckName = (k) => (DECKS[k] ? DECKS[k][0] : String(k).replace(/_/g, ' '));

const decksFor = (v) => { const at = (x) => index.versions.findIndex((y) => y.v === x); return Object.keys(DECKS).filter((k) => !DECKS[k][2] || (at(DECKS[k][2]) >= 0 && at(DECKS[k][2]) <= at(v.v))); };
const TYPES = { Grass: ['G', '#2f7d3b'], Fire: ['R', '#c4431c'], Water: ['W', '#1f6fb0'], Lightning: ['L', '#a87a00'], Psychic: ['P', '#8c3f98'], Fighting: ['F', '#96532a'], Darkness: ['D', '#2f3a4a'], Metal: ['M', '#5d6d78'], Dragon: ['N', '#7b6a1c'], Colorless: ['C', '#77706a'], Any: ['✱', '#37474f'], PsyDark: ['P/D', '#5a2a66'] };

// Prompts by the engine's name for the choice. Each gets (picks so far, the ask) and returns [title, what to do]; null title = the card's own name.
const ORD = ['first', 'second', 'third', 'fourth', 'fifth'];
const ASK = {
  'setup active': () => ['Your Active Pokémon', 'Choose a Basic Pokémon to start in the Active Spot.'],
  'setup bench': () => ['Your Bench', 'Put any other Basic Pokémon on your Bench, or finish.'],
  promote: () => ['New Active Pokémon', 'Choose a Benched Pokémon to move up.'], 'choose new Active': () => ['New Active Pokémon', 'Choose a Benched Pokémon to move up.'],
  'retreat: discard energy': () => ['Retreat', 'Choose Energy to discard.'], 'discard down to bench limit': () => ['Bench is over the limit', 'Choose a Pokémon to discard with everything on it.'],
  'Ultra Ball': (n) => [null, n < 2 ? `Choose the ${ORD[n]} card to discard.` : 'Take a Pokémon from your deck.'],
  'Secret Box': (n) => [null, n < 3 ? `Choose the ${ORD[n]} card to discard.` : `Take ${['an Item', 'a Pokémon Tool', 'a Supporter', 'a Stadium'][n - 3]} from your deck.`],
  "Ciphermaniac's Codebreaking": (n) => [null, n < 2 ? `Choose the ${ORD[n]} card to put on top of your deck.` : 'Which one goes on the very top?'],
  Crispin: (n, a) => [null, n === 3 ? `Attach ${nm((a.picked.slice(0, 2).find((x) => x.c !== a.picked[2].c) || a.picked[1]).c)} to which Pokémon?` : ['Take a Basic Energy from your deck.', 'Take a Basic Energy of another type.', 'Keep which one? You attach the other.'][n]],
  Dawn: (n) => [null, `Take ${['a Basic', 'a Stage 1', 'a Stage 2'][n]} Pokémon.`], Hilda: (n) => [null, n ? 'Take an Energy card.' : 'Take an Evolution Pokémon.'],
  "Brock's Scouting": (n) => [null, n ? 'Take another Basic Pokémon, or finish.' : 'Take 1 Evolution Pokémon, or up to 2 Basic Pokémon.'], 'Adventure Lantern': (n) => [null, n ? 'Take a Lightning Energy.' : 'Take a Fire Energy.'],
  'Rare Candy': (n) => [null, n ? 'Choose the Basic Pokémon to evolve.' : 'Choose a Stage 2 Pokémon from your hand.'], 'Energy Switch': (n) => [null, n ? 'Move it to which Pokémon?' : 'Choose a Basic Energy to move.'],
  'Solar Transfer': (n) => [null, n ? 'Move it to which Pokémon?' : 'Choose a Grass Energy to move.'], 'Phantom Dive': (n) => [null, `Place damage counter ${n + 1} of 6 on their Bench.`],
  'Adrena-Brain': (n) => [null, ['Move damage from which of your Pokémon?', 'How many damage counters?', 'Put them on which of their Pokémon?'][n]], 'Recon Directive': () => [null, 'Keep which card? The other goes under your deck.'],
  "Boss's Orders": () => [null, 'Choose a Benched Pokémon to pull into the Active Spot.'], 'Prime Catcher': (n) => [null, n ? 'Choose your new Active Pokémon.' : 'Choose a Benched Pokémon to pull into the Active Spot.'],
  "Team Rocket's Giovanni": (n) => [null, n ? 'Choose a Benched Pokémon to pull into the Active Spot.' : 'Choose your new Active Pokémon.'], 'Heave-Ho Catcher': () => [null, 'Pull a Benched Pokémon into the Active Spot, or skip.'],
  'Academy at Night': () => [null, 'Choose a card from your hand to put on top of your deck.'], 'Prism Tower': (n) => [null, `Choose the ${ORD[n]} card to discard.`], Trade: () => [null, 'Choose a card to discard. Then you draw 2.'],
  "Iris's Fighting Spirit": () => [null, 'Choose a card to discard. Then you draw up to 6.'], 'Hacking: discard': () => ['Hacking', 'Choose a card from your hand to discard.'], 'Xerosic: discard': () => ['Xerosic’s Machinations', 'Discard a card, until you have 3 left.'], Eri: () => [null, 'Choose an Item from the bot’s hand to discard.'],
  'Mirage Barrage': (n) => [null, n < 2 ? 'Choose an Energy to discard from Greninja ex.' : 'Choose a Pokémon to take 120 damage.'], 'Erasure Ball': () => [null, 'Discard Energy from your Bench: 60 more damage each.'], 'Shinobi Blade': () => [null, 'Take any card from your deck, or none.'],
  "AZ's Tranquility": () => [null, 'Switch with which Benched Pokémon?'], "Colress's Tenacity": (n) => [null, n ? 'Take an Energy card, or none.' : 'Take a Stadium card, or none.'], 'Grand Tree': (n) => [null, ['Choose a Stage 1 Pokémon from your deck, or none.', 'Evolve which of your Pokémon?', 'Now choose a Stage 2 Pokémon, or finish.'][n]],
  'Crushing Hammer: energy': () => [null, 'Choose an Energy to discard from the bot’s side.'], 'Whirlpool: energy': () => [null, 'Choose an Energy to discard from the bot’s side.'],
  'Strange Timepiece': () => [null, 'Devolve which of your Pokémon?'], 'Rocket Mirror': () => [null, 'Move all damage from which Benched Pokémon to their Active Pokémon?'], 'Gemstone Mimicry': () => [null, 'Choose an attack to copy.'], 'Charging Up': () => [null, 'Choose a Basic Energy from your discard pile to attach.'],
  'Seek Inspiration: choose attack': () => ['Seek Inspiration', 'Choose the attack to use.'], 'Night Joker': () => [null, 'Choose an attack to copy.'], 'Metal Maker': (n) => [null, 'Attach a Metal Energy to which Pokémon?'],
  'Aura Jab': () => [null, 'Attach a Fighting Energy from the discard pile to which Benched Pokémon?'], 'Sinister Surge': () => [null, 'Attach a Darkness Energy from your deck to which Pokémon?'], "Janine's Secret Art": () => [null, 'Attach a Darkness Energy from your deck to which Pokémon?'],
  Surfer: () => [null, 'Switch with which Benched Pokémon?'], Salvatore: (n) => [null, n ? 'Evolve which Pokémon?' : 'Choose the Evolution card.'], 'Teleportation Burst': () => [null, 'Switch with a Benched Pokémon, or stay.'],
};
// Choosing several cards at once: what to do, by the engine's name for the choice. (how many)
const MANY = {
  Crispin: 'Take up to 2 Basic Energy of different types. One goes to your hand, the other you attach.', "Ciphermaniac's Codebreaking": 'Choose 2 cards to put on top of your deck.', "Brock's Scouting": 'Take 1 Evolution Pokémon, or up to 2 Basic Pokémon.',
  'Ultra Ball': (n) => `Choose ${plural(n, 'card')} to discard. Then you search your deck.`, 'Secret Box': (n) => `Choose ${plural(n, 'card')} to discard. Then you search your deck.`, 'Prism Tower': (n) => `Choose ${plural(n, 'card')} to discard. Then you draw 1.`,
  'Xerosic: discard': (n) => `Choose ${plural(n, 'card')} to discard. You keep 3.`, 'Hacking: discard': (n) => `Choose ${plural(n, 'card')} from your hand to discard.`, 'Mirage Barrage': (n) => `Choose ${n} Energy to discard from Greninja ex. Then you choose who takes the damage.`, 'Erasure Ball': (n) => `Discard up to ${n} Energy from your Bench: 60 more damage each.`,
  'Bellowing Thunder': 'Discard any Basic Energy from your Pokémon: 70 damage each.', 'Rocket Feathers': 'Discard Team Rocket Supporters from your hand: 60 damage each.', 'retreat: discard energy': 'Choose the Energy to discard.', 'Tool Scrapper': 'Choose up to 2 Pokémon Tools to discard.', "Rosa's Encouragement": (n) => `Attach up to ${n} Basic Energy from your discard pile.`,
  'Buddy-Buddy Poffin': (n) => `Put up to ${n} Basic Pokémon with 70 HP or less on your Bench.`, 'Precious Trolley': 'Put any number of Basic Pokémon on your Bench.',
  'Energy Recycler': (n) => `Shuffle up to ${n} Basic Energy into your deck.`, 'Sacred Ash': (n) => `Shuffle up to ${n} Pokémon into your deck.`, Gwynn: 'Discard up to 2 Pokémon without a Rule Box. You draw 3 cards for each.', "Explorer's Guidance": 'Choose 2 cards to keep. The others are discarded.', Eri: (n) => `Discard up to ${plural(n, 'Item')} from the bot’s hand.`,
};
// How many picks in all, where trying one path can't tell.
const TOTAL = { "Brock's Scouting": 2, 'Prism Tower': 2, 'Ultra Ball': 2, 'Secret Box': 3, "Ciphermaniac's Codebreaking": 2 };
// Two picks with different jobs: which is which. The person can swap them.
const PAIR = { Crispin: ['To hand', 'Attach'], "Ciphermaniac's Codebreaking": ['On top', 'Second'] };
// Choices that are a number: button words.
const YES = (a, b) => (n) => (n ? a : b);
const NUM = {
  Kieran: ['Choose one.', (n) => (n ? '30 more damage to ex and V this turn' : 'Switch your Active Pokémon')], 'Last-Ditch Catch': ['Search your deck for a Supporter?', YES('Search', 'No')], 'Rapid Vernier': ['Switch this Pokémon into the Active Spot?', YES('Switch', 'No')],
  'Snow Sink': ['Discard the Stadium in play?', YES('Discard it', 'Leave it')], 'Psychic Draw': ['Draw the cards?', YES('Draw', 'No')], 'Metallic Hammer': ['Discard Metal Energy for 150 more damage?', YES('Discard for 150 more', 'No')],
  'Corkscrew Dive': ['Draw until you have 6 cards?', YES('Draw', 'No')], 'Ninja Spinner': ['Put a Water Energy back in your hand for 80 more damage?', YES('Yes, 80 more', 'No')], "Ruler's Roar": ['Use this Ability?', YES('Use it', 'No')],
  'Torrential Pump': ['Put the Energy back to also hit a Benched Pokémon?', YES('Yes, hit the Bench too', 'No')], 'Festival Lead: attack again': ['Attack a second time?', YES('Attack again', 'End the turn')], 'Golden Flame': ['How many Fire Energy?', (n) => `${n} Energy`],
  'Adrena-Brain': ['How many damage counters?', (n) => `${n} (${n * 10} damage)`], 'Strange Timepiece': ['How many Evolution cards come off?', (n) => String(n)], 'Strange Hacking': ['How many damage counters?', (n) => `${n} (${n * 10} damage)`],
};
const DONEWORD = { 'setup bench': 'Done', 'Heave-Ho Catcher': 'Skip', Powerglass: 'Skip', 'Phantom Dive': 'Done' };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const listed = (a) => { const m = new Map(); a.forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return [...m].map(([k, n]) => (n > 1 ? `${n} ${k}` : k)).join(', '); };

// ------------------------------------------------------------------------------------------ badges for attached cards
// Our own small pictures, one for every special Energy and Tool, so none has to be tapped to be told apart. Basic Energy stays a round letter; a special Energy is a square badge
// (in the colour of the type it gives, or light when it gives Colorless), a Tool a dark one with a gold edge. [badge colour, picture colour, picture on a 24 by 24 grid]
const ICONS = {
  'mist-energy': ['#e4e9ff', '#4257a6', '<path d="M7 15.5h10.2a4 4 0 0 0 .7-7.94A6 6 0 0 0 6.6 7.3 4.15 4.15 0 0 0 7 15.5z"/><path d="M3.5 19.3h10M16.5 19.3h4" class="l"/>'],
  'telepathic-psychic-energy': ['#8c3f98', '#fff', '<circle cx="12" cy="12" r="3.3"/><path d="M7.2 6.6a7.6 7.6 0 0 0 0 10.8M16.8 6.6a7.6 7.6 0 0 1 0 10.8M4.3 4a11.3 11.3 0 0 0 0 16M19.7 4a11.3 11.3 0 0 1 0 16" class="l"/>'],
  'rocky-fighting-energy': ['#96532a', '#fff', '<path d="M2.5 19.5 6 10.2l4-1.2 3.4 10.5z"/><path d="M11.8 8.2 15.5 4l4 3.6 2 11.9h-6z"/>'],
  'growing-grass-energy': ['#2f7d3b', '#fff', '<path d="M12 21v-9" class="l"/><path d="M11.4 13.4C4.8 13.6 2.6 9.8 2.6 5c5.6 0 8.8 2.6 8.8 8.400z"/><path d="M12.8 11.200c0-5 2.8-7.6 8.6-7.6 0 5-2.8 7.6-8.6 7.600z"/>'],
  'bubbly-water-energy': ['#1f6fb0', '#fff', '<circle cx="9.3" cy="14.3" r="5.7" class="l"/><circle cx="18" cy="7.6" r="3.3" class="l"/><circle cx="8.4" cy="4.3" r="1.9"/><circle cx="18.6" cy="17.6" r="1.7"/>'],
  'spiky-energy': ['#ffe6bd', '#a8320f', '<path d="m12 1 2.2 6.1 5.6-3.1-3 5.700L23 12l-6.2 2.3 3 5.7-5.6-3.100L12 23l-2.2-6.100L4.2 20l3-5.700L1 12l6.2-2.3-3-5.7 5.6 3.100z"/>'],
  'boomerang-energy': ['#d9f5e4', '#0f6a50', '<path d="M4.6 19.400C5 10 10 5 19.4 4.6" class="l" style="stroke-width:6"/>'],
  'enriching-energy': ['#fff2b0', '#7a4b00', '<path d="M3 5.500h9.500V20H3z"/><path d="M15 3.5 21.5 5 18.8 19 15 18.200z"/><path d="M7.75 9.300v6.800M4.6 12.700h6.3" class="l" style="stroke:#fff2b0;stroke-width:2"/>'],
  'ignition-energy': ['#ffdccb', '#c93a0a', '<path d="M12.6 1.500c.8 4.3 6.9 6.7 6.9 13a7.5 7.5 0 0 1-15 0c0-3.3 1.9-5.2 3.2-7.2.5 1.6 1.2 2.5 2.3 3 .1-3.3.8-6.4 2.6-8.800z"/><path d="M12.1 13c1.6 1.7 2.7 2.8 2.7 4.600a2.8 2.8 0 0 1-5.6 0c0-1.8 1.3-2.9 2.9-4.600z" style="fill:#ffdccb"/>'],
  'legacy-energy': ['conic-gradient(#d8432b,#c08a00,#2f8f3f,#1f7fc0,#8c3f98,#d8432b)', '#fff', '<path d="M7 4h10l4.5 6L12 21.5 2.5 10z"/><path d="M2.5 10h19M9 10l3 11 3-11-3-6z" class="l" style="stroke:#333;stroke-width:1.3"/>'],
  'neo-upper-energy': ['linear-gradient(150deg,#e0498f,#5b3fc4 60%,#1f8fd0)', '#fff', '<path d="m4.5 12.5 7.5-8 7.5 8M4.5 20l7.5-8 7.5 8" class="l" style="stroke-width:3.4"/>'],
  'team-rockets-energy': ['linear-gradient(115deg,#8c3f98 50%,#1b2230 50%)', '#fff', '<path d="M12 1.500c3.6 2.8 4.9 6.4 4.5 10.500l-1 4.500h-7l-1-4.500C7.1 7.9 8.4 4.3 12 1.500z"/><path d="M7 12.5 3.5 17v3.500L8 18zM17 12.500l3.5 4.500v3.500L16 18zM10 18h4l-2 5z"/><circle cx="12" cy="8.7" r="1.9" style="fill:#4b2a5c"/>'],
  'air-balloon': ['', '#ff9c86', '<path d="M12 1.500a7.7 7.7 0 0 1 7.7 7.700c0 4-3.6 6.3-5.2 8.300h-5C7.9 15.5 4.3 13.2 4.3 9.200A7.7 7.7 0 0 1 12 1.500z"/><path d="M9.3 19h5.400v3.500H9.300z"/>'],
  'binding-mochi': ['', '#dcaeff', '<path d="M12 5c6 0 10 4.5 10 9.5 0 3.5-3 5.5-10 5.500S2 18 2 14.500C2 9.5 6 5 12 5z"/><path d="M8 5.800c-1 4.5-1 9.2 0 14M16 5.800c1 4.5 1 9.2 0 14" class="l" style="stroke:#3a1d52;stroke-width:1.9"/>'],
  'brave-bangle': ['', '#ffb347', '<circle cx="12" cy="13.8" r="7.2" class="l" style="stroke-width:3.6"/><path d="m12 1.5 3.7 4.3-3.7 4.3-3.7-4.300z" style="fill:#fff"/>'],
  'counter-gain': ['', '#86eaa6', '<path d="M7.5 1.8 13 8.500H9.700V21H5.300V8.500H2z"/><path d="M16.5 22.2 11 15.500h3.300V3h4.400v12.500H22z" style="fill:#fff"/>'],
  'cynthias-power-weight': ['', '#d3dde4', '<path d="M8.3 9.500a4.6 4.6 0 1 1 7.4 0" class="l" style="stroke-width:2.8"/><path d="M6 9.500h12l3.5 12.500h-19z"/>'],
  'handheld-fan': ['', '#93d6ff', '<path d="M12 21 1.8 9.800a14.5 14.5 0 0 1 20.4 0z"/><path d="M12 21 6.8 7.200M12 21l5.2-13.800M12 21V5.8" class="l" style="stroke:#1c3f57;stroke-width:1.5"/>'],
  'heros-cape': ['', '#ff7d72', '<path d="M7.5 2.500h9l1.5 4 3.5 15-4.7-2L12 22l-4.8-2.5-4.7 2L6 6.500z"/><path d="M8 6.300h8" class="l" style="stroke:#ffe08a;stroke-width:2.6"/>'],
  'lillies-pearl': ['', '#ffd3ee', '<path d="M1.5 12.500h21C21.5 18.5 17.5 22 12 22S2.5 18.5 1.5 12.500z" style="fill:#e58fc4"/><circle cx="12" cy="9.3" r="7.3"/><circle cx="9.4" cy="6.8" r="2.1" style="fill:#fff"/>'],
  'lucky-helmet': ['', '#a5e887', '<path d="M12 3a9 9 0 0 1 9 9v3H3v-3a9 9 0 0 1 9-9z"/><path d="M1.5 16.500h21V20h-21z"/><path d="M12 3v12" class="l" style="stroke:#2b5a1c;stroke-width:2.4"/>'],
  powerglass: ['', '#8df0e4', '<circle cx="10" cy="10" r="7.2" class="l" style="stroke-width:2.8"/><path d="m15.5 15.5 6 6" class="l" style="stroke-width:3.8"/><path d="M11.3 4.8 6.8 11h2.700l-1 4.3 4.7-6.200h-2.800z" style="fill:#ffe26a"/>'],
};
const isSpecial = (c) => c.supertype === 'Energy' && !(c.subtypes || []).includes('Basic');
/** The picture for a card. One we have none for yet shows its first letters, so it still can't pass for a basic Energy. */
const picture = (c) => (ICONS[c.id] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[c.id][2]}</svg>` : `<span class="ini">${esc(c.name.replace(/[^A-Za-z ]/g, '').split(' ').map((w) => w[0]).join('').slice(0, 2))}</span>`);
/** A special Energy; `n` is how much Energy the one card gives when that is more than 1. */
const badge = (c, n = 1) => { const [t, k] = ICONS[c.id] || ['#e9e4d6', '#33302a']; return `<i class="pip sp${n > 1 ? ' more' : ''}" style="--t:${t};--k:${k}" title="${esc(c.name)}">${picture(c)}${n > 1 ? `<span class="u">${n}</span>` : ''}</i>`; };
const toolBadge = (c) => `<span class="tl" style="--k:${ICONS[c.id]?.[1] || '#fff'}" title="${esc(c.name)}">${picture(c)}</span>`;
