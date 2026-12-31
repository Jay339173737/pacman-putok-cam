// Paputok Definitions & Audio-Synced Meme Timelines

// Synced directly to assets/memes/pacman.mp3 (22.0s trimmed from 7.5s -> 29.5s)
// Peak timestamps measured directly from Manny Pacquiao's real firework pops & shouts.
// Includes pre-launched rising mortar shells (~450ms ahead) so shells ascend and break ON beat!
export const PACMAN_TIMELINE = {
  slotId: 'pacman',
  durationMs: 22000,
  events: [
    // Opening BIG backyard fountain pops framing both shoulders
    { ms: 350, type: 'fountain', x: 0.80, y: 0.86, color: '#ffe066', power: 1.48 },
    { ms: 800, type: 'fountain', x: 0.20, y: 0.86, color: '#fff3c4', power: 1.42 },
    { ms: 900, type: 'shell', fromX: 0.82, fromY: 0.88, x: 0.78, y: 0.24, flightSec: 0.45, archetype: 'chrysanthemum', colors: ['#ffd43b', '#fff6e5', '#ff922b'], power: 1.38 },
    { ms: 1200, type: 'shell', fromX: 0.18, fromY: 0.88, x: 0.22, y: 0.26, flightSec: 0.45, archetype: 'chrysanthemum', colors: ['#fff3c4', '#ffd43b'], power: 1.35 },
    // First big "Happy New Year!" double burst at 2200ms
    { ms: 1700, type: 'shell', fromX: 0.50, fromY: 0.88, x: 0.50, y: 0.19, flightSec: 0.5, archetype: 'willow', colors: ['#ffd43b', '#fff6e5', '#ff922b'], power: 1.65, flash: 0.36, caption: 'HAPPY NEW YEAR!' },
    { ms: 2200, type: 'burst', x: 0.22, y: 0.26, archetype: 'peony_ring', colors: ['#ffd43b', '#ff6b35', '#fff6e5'], power: 1.35 },
    { ms: 2200, type: 'burst', x: 0.78, y: 0.26, archetype: 'peony_ring', colors: ['#ffd43b', '#ff6b35', '#fff6e5'], power: 1.35 },
    { ms: 2650, type: 'fountain', x: 0.82, y: 0.86, color: '#ffd43b', power: 1.48 },
    { ms: 2950, type: 'burst', x: 0.24, y: 0.22, archetype: 'chrysanthemum', colors: ['#fff6e5', '#ffd43b'], power: 1.32 },
    { ms: 3450, type: 'burst', x: 0.76, y: 0.22, archetype: 'peony_ring', colors: ['#ffbe0b', '#fb5607', '#fff6e5'], power: 1.38 },
    // Escalating twin fountains leading into the iconic shout
    { ms: 4850, type: 'fountain', x: 0.17, y: 0.86, color: '#ffe066', power: 1.56 },
    { ms: 5480, type: 'shell', fromX: 0.50, fromY: 0.88, x: 0.50, y: 0.17, flightSec: 0.52, archetype: 'salute', colors: ['#ffd43b', '#fff6e5', '#ff3b30', '#34d399'], power: 1.82 },
    { ms: 5550, type: 'fountain', x: 0.83, y: 0.86, color: '#ffe066', power: 1.6 },
    // PEAK 1.0 — "HAPPY NEW YEAR EVERYONE!" TRIPLE MEGA BURST
    { ms: 6000, type: 'mega', x: 0.50, y: 0.17, archetype: 'salute', colors: ['#ffd43b', '#fff6e5', '#ff3b30'], power: 1.82, flash: 0.56, stickerPop: true, confetti: true, caption: 'HAPPY NEW YEAR EVERYONE!' },
    { ms: 6000, type: 'burst', x: 0.18, y: 0.24, archetype: 'willow', colors: ['#ffd43b', '#ff9d1a', '#fff6e5'], power: 1.52 },
    { ms: 6000, type: 'burst', x: 0.82, y: 0.24, archetype: 'willow', colors: ['#ffd43b', '#ff3b30', '#fff6e5'], power: 1.52 },
    { ms: 6500, type: 'burst', x: 0.20, y: 0.24, archetype: 'peony_ring', colors: ['#ffd43b', '#fff6e5'], power: 1.42 },
    { ms: 6500, type: 'burst', x: 0.80, y: 0.24, archetype: 'peony_ring', colors: ['#ff9d1a', '#fff6e5'], power: 1.42 },
    // Continuous grand golden fountain & sky barrage (center stays open for your face)
    { ms: 9050, type: 'fountain', x: 0.82, y: 0.86, color: '#ffd43b', power: 1.62, flash: 0.22 },
    { ms: 9550, type: 'burst', x: 0.78, y: 0.22, archetype: 'willow', colors: ['#ffd43b', '#ffae00'], power: 1.45 },
    { ms: 10050, type: 'fountain', x: 0.18, y: 0.86, color: '#ffe066', power: 1.58 },
    { ms: 10400, type: 'burst', x: 0.22, y: 0.24, archetype: 'willow', colors: ['#ffd43b', '#fff6e5'], power: 1.44 },
    { ms: 10700, type: 'burst', x: 0.80, y: 0.28, archetype: 'chrysanthemum', colors: ['#ffbe0b', '#fff6e5'], power: 1.38 },
    { ms: 11400, type: 'fountain', x: 0.83, y: 0.86, color: '#ffae00', power: 1.52 },
    { ms: 11950, type: 'burst', x: 0.18, y: 0.20, archetype: 'peony_ring', colors: ['#ffd43b', '#ff9d1a', '#fff6e5'], power: 1.48 },
    { ms: 12450, type: 'burst', x: 0.82, y: 0.20, archetype: 'peony_ring', colors: ['#ffd43b', '#ff9d1a', '#fff6e5'], power: 1.48 },
    { ms: 13000, type: 'shell', fromX: 0.50, fromY: 0.88, x: 0.50, y: 0.16, flightSec: 0.45, archetype: 'willow', colors: ['#ffe066', '#fff6e5'], power: 1.62, caption: 'HAPPY 2027!' },
    // Dramatic crimson & white sky-flower chrysanthemum sequence
    { ms: 16200, type: 'shell', fromX: 0.22, fromY: 0.88, x: 0.24, y: 0.21, flightSec: 0.45, archetype: 'chrysanthemum', colors: ['#ff3b30', '#fff6e5', '#ffd43b'], power: 1.58, flash: 0.4 },
    { ms: 16650, type: 'mega', x: 0.24, y: 0.21, archetype: 'peony_ring', colors: ['#ff3b30', '#fff6e5', '#ffd43b'], power: 1.65, flash: 0.36 },
    { ms: 16650, type: 'burst', x: 0.76, y: 0.21, archetype: 'chrysanthemum', colors: ['#ff3b30', '#ffd43b', '#fff6e5'], power: 1.48 },
    { ms: 16950, type: 'burst', x: 0.76, y: 0.20, archetype: 'chrysanthemum', colors: ['#ff3b30', '#ff9d94', '#fff6e5'], power: 1.46 },
    { ms: 17350, type: 'burst', x: 0.50, y: 0.16, archetype: 'peony_ring', colors: ['#fff6e5', '#ff3b30'], power: 1.54 },
    { ms: 17750, type: 'burst', x: 0.18, y: 0.29, archetype: 'chrysanthemum', colors: ['#ffd43b', '#ff3b30'], power: 1.42 },
    { ms: 18200, type: 'burst', x: 0.82, y: 0.29, archetype: 'chrysanthemum', colors: ['#ff3b30', '#fff6e5'], power: 1.46 },
    { ms: 18700, type: 'fountain', x: 0.18, y: 0.86, color: '#ff4d4d', power: 1.58 },
    { ms: 19050, type: 'fountain', x: 0.82, y: 0.86, color: '#ff4d4d', power: 1.58 },
    { ms: 19400, type: 'burst', x: 0.50, y: 0.20, archetype: 'salute', colors: ['#fff6e5', '#ff3b30', '#ffd43b'], power: 1.58 },
    // Finale — Manny's "WOOO!" GRAND TRIPLE EMERALD & GOLD CROWN
    { ms: 20120, type: 'shell', fromX: 0.50, fromY: 0.88, x: 0.50, y: 0.19, flightSec: 0.48, archetype: 'salute', colors: ['#34d399', '#ffd43b', '#fff6e5'], power: 1.85 },
    { ms: 20600, type: 'mega', x: 0.50, y: 0.19, archetype: 'willow', colors: ['#34d399', '#ffd43b', '#fff6e5'], power: 1.85, flash: 0.56, stickerPop: true, confetti: true, caption: 'WOOO! HAPPY NEW YEAR!' },
    { ms: 20600, type: 'burst', x: 0.20, y: 0.24, archetype: 'peony_ring', colors: ['#34d399', '#ffd43b', '#fff6e5'], power: 1.54 },
    { ms: 20600, type: 'burst', x: 0.80, y: 0.24, archetype: 'peony_ring', colors: ['#34d399', '#ffd43b', '#fff6e5'], power: 1.54 },
    { ms: 21100, type: 'burst', x: 0.22, y: 0.24, archetype: 'chrysanthemum', colors: ['#34d399', '#ffd43b'], power: 1.48 },
    { ms: 21350, type: 'burst', x: 0.78, y: 0.24, archetype: 'chrysanthemum', colors: ['#34d399', '#fff6e5'], power: 1.48 },
  ],
};

// Synced directly to assets/memes/meme1.mp3 (17.8s TikTok @snapppp.gg Bossing Unli Rice)
export const MEME1_TIMELINE = {
  slotId: 'meme1',
  durationMs: 17800,
  events: [
    { ms: 300, type: 'mega', x: 0.50, y: 0.34, archetype: 'peony_ring', colors: ['#ff3b30', '#22c55e', '#ffd43b'], power: 1.12, flash: 0.32, stickerPop: true, props: 'rice', caption: 'HOY! MERRY CHRISTMAS BOSSING!' },
    { ms: 1250, type: 'burst', x: 0.26, y: 0.28, archetype: 'chrysanthemum', colors: ['#ef4444', '#ffd43b'], power: 0.85 },
    { ms: 1750, type: 'burst', x: 0.74, y: 0.26, archetype: 'chrysanthemum', colors: ['#22c55e', '#fff6e5'], power: 0.88 },
    { ms: 2350, type: 'burst', x: 0.50, y: 0.20, archetype: 'willow', colors: ['#ffd43b', '#ef4444'], power: 0.94 },
    { ms: 3400, type: 'burst', x: 0.30, y: 0.32, archetype: 'peony_ring', colors: ['#ff6b35', '#ffd43b'], power: 0.88, props: 'rice' },
    { ms: 4100, type: 'burst', x: 0.72, y: 0.32, archetype: 'peony_ring', colors: ['#22c55e', '#ffd43b'], power: 0.92 },
    { ms: 4950, type: 'mega', x: 0.50, y: 0.30, archetype: 'salute', colors: ['#ffd43b', '#fff6e5', '#22c55e'], power: 1.18, flash: 0.38, stickerPop: true, props: 'rice', caption: 'LIBRENG UNLI RICE BOSSING!' },
    { ms: 5900, type: 'burst', x: 0.22, y: 0.26, archetype: 'chrysanthemum', colors: ['#ef4444', '#fff6e5'], power: 0.86 },
    { ms: 6950, type: 'burst', x: 0.78, y: 0.26, archetype: 'chrysanthemum', colors: ['#22c55e', '#ffd43b'], power: 0.86 },
    { ms: 8400, type: 'burst', x: 0.50, y: 0.20, archetype: 'willow', colors: ['#ff3b30', '#ffd43b', '#22c55e'], power: 1.0, caption: 'SANA MASAYA ANG PASKO!' },
    { ms: 9550, type: 'burst', x: 0.28, y: 0.28, archetype: 'peony_ring', colors: ['#ffd43b', '#ff6b35'], power: 0.88 },
    { ms: 11700, type: 'burst', x: 0.72, y: 0.26, archetype: 'chrysanthemum', colors: ['#22c55e', '#fff6e5'], power: 0.9, props: 'rice' },
    { ms: 13150, type: 'mega', x: 0.50, y: 0.28, archetype: 'willow', colors: ['#ffd43b', '#ef4444', '#fff6e5'], power: 1.12, stickerPop: true, props: 'rice', caption: 'LIBRENG UNLI RICE ULET!' },
    { ms: 15300, type: 'burst', x: 0.24, y: 0.22, archetype: 'chrysanthemum', colors: ['#ef4444', '#ffd43b'], power: 0.98 },
    { ms: 16450, type: 'burst', x: 0.76, y: 0.22, archetype: 'chrysanthemum', colors: ['#22c55e', '#ffd43b'], power: 0.98 },
    { ms: 16950, type: 'mega', x: 0.50, y: 0.22, archetype: 'salute', colors: ['#ffd43b', '#ff3b30', '#22c55e', '#fff6e5'], power: 1.32, flash: 0.44, confetti: true, stickerPop: true, caption: "'YUN LANG MGA BOSSING! MERRY CHRISTMAS!" },
  ],
};

// Synced directly to assets/memes/daplin.mp3 (16.5s viral FB Reel: angry guy vs truck blocking fireworks!)
// - 0.0s -> 2.0s: Huge white/gold/green fireworks behind green truck cab ("Ayaw kol! Kol! Daplin kol!")
// - 0.2s -> 11.2s: Giant cargo truck rolls LEFT->RIGHT blocking the entire view ("DAPLIN YAWA! DAPLIN!!")
// - 11.2s -> 16.5s: Truck exits -> ALL fireworks already stopped, only sad lingering smoke ("Aw human na...")
export const DAPLIN_TIMELINE = {
  slotId: 'daplin',
  durationMs: 16500,
  truckStartMs: 200,
  truckEndMs: 11200,
  snapchatBar: true,
  snapchatText: 'daplin kol💔🥀',
  events: [
    // Opening giant fireworks right before/as the green cab enters
    { ms: 120, type: 'burst', x: 0.28, y: 0.22, archetype: 'chrysanthemum', colors: ['#fff6e5', '#ffd43b'], power: 1.55, flash: 0.3 },
    { ms: 260, type: 'burst', x: 0.72, y: 0.24, archetype: 'chrysanthemum', colors: ['#fff6e5', '#34d399', '#ffd43b'], power: 1.52 },
    { ms: 900, type: 'fountain', x: 0.35, y: 0.65, color: '#34d399', power: 1.5 },
    { ms: 1150, type: 'mega', x: 0.50, y: 0.18, archetype: 'willow', colors: ['#fff6e5', '#ffd43b'], power: 1.72, flash: 0.34 },
    { ms: 1850, type: 'burst', x: 0.78, y: 0.22, archetype: 'peony_ring', colors: ['#ffd43b', '#fff6e5'], power: 1.5 },
    // Biggest fireworks wastefully erupt BEHIND the giant stacked truck cargo!
    { ms: 3000, type: 'mega', x: 0.42, y: 0.20, archetype: 'salute', colors: ['#ffd43b', '#fff6e5', '#ff3b30'], power: 1.65, flash: 0.3 },
    { ms: 4400, type: 'burst', x: 0.62, y: 0.19, archetype: 'willow', colors: ['#ffd43b', '#fff6e5'], power: 1.55 },
    { ms: 5800, type: 'burst', x: 0.32, y: 0.22, archetype: 'chrysanthemum', colors: ['#34d399', '#fff6e5', '#ffd43b'], power: 1.5 },
    { ms: 7200, type: 'burst', x: 0.68, y: 0.24, archetype: 'peony_ring', colors: ['#ff3b30', '#ffd43b', '#fff6e5'], power: 1.48 },
    { ms: 8600, type: 'burst', x: 0.50, y: 0.22, archetype: 'willow', colors: ['#fff6e5', '#ffd43b'], power: 1.38 },
    // Zero events after 11200ms -> awkward silent lingering smoke when the truck clears!
  ],
};

// All 8 selectable virtual paputok (each with a distinct pyrotechnic personality)
export const PAPUTOK_LIST = [
  {
    id: 'daplin',
    name: 'DAPLIN KOL TRUCK',
    subtitle: 'Truck Blocks Fireworks',
    color: '#2e9e4f',
    accent: '#f59e0b',
    fuseMs: 120,
    type: 'synced',
    timeline: DAPLIN_TIMELINE,
    voiceLine: 'Daplin kol! Daplin yawa! Aw human na!',
  },
  {
    id: 'meme1',
    name: 'BOSSING UNLI RICE',
    subtitle: 'Synced Meme Show',
    color: '#ef4444',
    accent: '#22c55e',
    fuseMs: 350,
    type: 'synced',
    timeline: MEME1_TIMELINE,
    voiceLine: 'Hoy! Merry Christmas Bossing! Libreng unli rice!',
  },
  {
    id: 'buwaya',
    name: 'BUWAYA BUSTER 5000',
    subtitle: 'Crossette Bomb',
    color: '#16a34a',
    accent: '#f5c542',
    fuseMs: 920,
    type: 'buwaya',
    stampText: 'CONFIDENTIAL',
    hypeText: '₱125M IN 11 DAYS',
    blastText: 'CONFIDENTIAL \'YAN!',
    voiceLine: '125 million pesos in 11 days! Confidential yan!',
    colors: ['#ffd43b', '#34d399', '#fff6e5', '#60a5fa'],
  },
  {
    id: 'pork',
    name: 'PORK BARREL PLAP-LA',
    subtitle: 'Roman Candle',
    color: '#db2777',
    accent: '#f5c542',
    fuseMs: 620,
    type: 'pork',
    bursts: ['+₱1B INSERTION', '+₱5B', 'ROAD REBLOCKING', 'AYUDA?', 'APPROVED'],
    voiceLine: 'May insertion na naman! Approved!',
    colors: ['#f472b6', '#ffd43b', '#fff6e5'],
  },
  {
    id: 'dynasty',
    name: 'JUDAS BELT: DYNASTY',
    subtitle: 'Crackle Chain',
    color: '#dc2626',
    accent: '#f59e0b',
    fuseMs: 520,
    type: 'dynasty',
    chainLabels: ['SR.', 'JR.', 'III', 'TITA', 'PINSAN', 'BAYAW'],
    voiceLine: 'Buong pamilya tatakbo sa 2027!',
    colors: ['#ff3b30', '#ff9d1a', '#ffd43b', '#fff6e5'],
  },
  {
    id: 'flood',
    name: 'SUPER LOLO: FLOOD',
    subtitle: 'Dud → Salute Crown',
    color: '#0284c7',
    accent: '#f5c542',
    fuseMs: 820,
    type: 'flood',
    hypeText: '₱500B FLOOD CONTROL',
    dudText: 'GHOST PROJECT DETECTED',
    blastText: 'ETO TOTOONG PUTOK',
    voiceLine: 'Ghost project pala! Pero eto totoong putok!',
    colors: ['#38bdf8', '#ffd43b', '#fff6e5', '#0ea5e9'],
  },
  {
    id: 'kwitis',
    name: 'KWITIS NG BAYAN',
    subtitle: 'Bottle Rocket',
    color: '#9333ea',
    accent: '#fb7185',
    fuseMs: 400,
    type: 'kwitis',
    launchText: 'BIGAS ₱20? SIBUYAS ₱700',
    voiceLine: 'Lipad presyo! Happy New Year!',
    colors: ['#e879f9', '#fb7185', '#ffd43b', '#fff6e5'],
  },
  {
    id: 'manoy',
    name: 'SUPER MANOY.JS',
    subtitle: 'Triangulo Special',
    color: '#0891b2',
    accent: '#a855f7',
    fuseMs: 780,
    type: 'manoy',
    hypeText: 'rm -rf 2026',
    blastText: '404: FINGERS FOUND',
    voiceLine: 'Deploy na sa prod! Kumpleto pa ang sampung daliri!',
    colors: ['#22d3ee', '#c084fc', '#34d399', '#ffd43b', '#ff4d4d'],
  },
];

export function getPaputokById(id) {
  return PAPUTOK_LIST.find((p) => p.id === id) || PAPUTOK_LIST[0];
}
