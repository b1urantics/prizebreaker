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
