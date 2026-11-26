/**
 * Demonstration content for the Calm Studios workspace.
 * All imagery under /public/demo is AI-generated placeholder art, labelled as
 * demonstration material throughout the UI until authentic brand assets are uploaded.
 */

export const CALMLINGS_BIBLE = {
  vision:
    'Calmlings is a world where feelings are weather and every small creature has a practice for meeting them. Each Calmling is named for an untranslatable word from a world language, and embodies that idea. Stories are never about winning; they are about noticing, slowing down and caring for one another. The franchise should leave every viewer, player or listener calmer than they arrived.',
  audience:
    'Primary: children aged 3–8 and the adults who share stories with them at bedtime. Secondary: teens and adults who use Calm for sleep and focus, for whom Calmlings are a gentle comfort brand. Parents trust Calm; nothing may undermine that trust.',
  tone:
    'Warm, unhurried, curious and quietly funny. Short sentences. Sensory language (light, breath, texture, sound). Never sarcastic, never frightening, no peril beyond a gentle worry that is soothed. Characters speak kindly, ask questions and leave space. Narration may address the listener directly with an invitation to breathe or notice.',
  world:
    'Calm Island is a small, warm island ringed by a soft sea. Regions: The Meadow (rolling grass, wildflowers, the great tree), The Falls (a misty waterfall where Misogi practises), The Moonlit Shore (where Mångata walks the road of light at dusk), and The Treehouse Canopy (a thatched treehouse with glowing windows, the gathering place at night). Weather follows the mood of the island and is always gentle.',
  lore:
    'Every Calmling hatched from a word that the world was in danger of forgetting. When a Calmling practises its word (warmth, cleansing, mending, imperfection, moonlight), the island remembers it too. Blue is the newest Calmling, still discovering which word is theirs; the others each teach Blue one small practice.',
  narrative:
    'Every story has a practice at its heart (a breath, a moment of stillness, a gathering of small things). Conflicts are internal and gentle and are resolved through kindness, never through force or cleverness at someone else’s expense. No villains. Endings settle: a slower pace, softer light, a sense of rest. Sleep Stories must wind down steadily and never introduce new excitement in the final third.',
  visual:
    'Premium painterly 3D animation: soft volumetric light, hand-painted textures, fur with a felted plush quality, warm golden-hour and moonlit palettes, gentle depth of field. Characters are round, plush-like, with big soft eyes, short stubby limbs and rounded ears. Compositions are calm and uncluttered with generous negative space.',
  restrictions:
    'Calmlings never have tails. No weapons, no peril, no sharp teeth or claws. No brand logos or text baked into artwork. No human characters on screen. Character proportions, colours and markings must match approved turnarounds exactly. No harsh neon colours, no glitch or horror aesthetics.',
  productions:
    'Calm Island (interactive 3D web prototype, 2026). Calmlings Sleep Stories pilot audio series (in development). “A Brighter Day” 2D/3D animated short (production). Calmlings Plush Wave 1 (development with licensing partner).',
  commercial:
    'Franchise strategy: lead with audio and short-form video inside the Calm app to build affinity, then extend to a casual mobile game and premium plush. Licensing priorities 2027: plush and soft goods, sleep accessories, picture books. Seasonal tent-poles: Winter holidays, Mental Health Awareness Week, Back to School. Avoid fast-fashion and confectionery licences.',
  rights:
    'Calmlings characters, names, likenesses and the Calm Island world are owned by Calm Studios (demonstration record; replace with legal registry details). AI-generated outputs require human creative review before commercial use. Third-party voice talent requires signed consent for any synthetic voice use.',
};

export const CALMLINGS_PALETTE = [
  { name: 'Sky Blue', hex: '#8EC3F2' },
  { name: 'Tangerine', hex: '#F47A1C' },
  { name: 'Ice', hex: '#9FD0F6' },
  { name: 'Pearl', hex: '#EEEDF2' },
  { name: 'Charcoal', hex: '#2A2C36' },
  { name: 'Kintsugi Gold', hex: '#F5C62A' },
  { name: 'Moss', hex: '#6F9C48' },
  { name: 'Golden Hour', hex: '#F6C27A' },
];

export const CHARACTERS = [
  {
    slug: 'blue', name: 'Blue', world: 'The Meadow', cover: '/demo/char-blue.jpg',
    tagline: 'The newest Calmling, still finding their word.',
    meaning: 'A colour, for now. Blue’s true word is yet to be discovered.',
    biography: 'Blue arrived on Calm Island on the softest morning anyone can remember. Unlike the others, Blue did not hatch from a word, or if they did, nobody knows which one yet. Blue spends each day learning a small practice from a different Calmling, hoping one of them will feel like home.',
    personality: 'Curious, earnest, a little shy at first, quick to laugh. Asks lots of questions. Notices small things others miss.',
    psychology: 'Blue’s gentle worry is belonging. Blue fears not having a word of their own. Arc: discovering that being open to every practice is itself a gift. Blue is the audience surrogate and should always react with wonder.',
    visual: 'small round fluffy sky-blue Calmling (#8EC3F2), pale cream belly, round ears with soft blue inner, big bright blue eyes, short stubby arms and legs, no tail, felted plush fur',
    palette: [{ name: 'Sky Blue', hex: '#8EC3F2' }, { name: 'Cream', hex: '#F4F1EA' }, { name: 'Iris', hex: '#2F7FE6' }],
    voice: { description: 'Young, bright and soft, with an upward lilt of curiosity. Never shrill.', ttsVoice: 'sage', direction: 'Speak as a gentle, curious small creature. Soft, bright, unhurried, with warmth and wonder.' },
    relationships: [{ name: 'Apricus', kind: 'mentor', note: 'Teaches Blue to rest in warmth.' }, { name: 'Wabi Sabi', kind: 'best friend', note: 'Helps Blue feel that not knowing is fine.' }],
    profile: { expressions: ['Wonder', 'Gentle smile', 'Sleepy', 'Worried (soft)', 'Laughing'], poses: ['Sitting, paws on belly', 'Waving', 'Peeking around tree', 'Curled asleep'], animation: 'Bouncy, light hop when walking; ears perk on curiosity. Breathing idle: slow belly rise.', model3d: 'blue_v3.glb (placeholder: upload approved rig)' },
  },
  {
    slug: 'apricus', name: 'Apricus', world: 'The Meadow', cover: '/demo/char-apricus.jpg',
    tagline: 'Finds the warmest patch of sand each morning, and stays.',
    meaning: 'Latin: warmed by the sun.',
    biography: 'Apricus rises with the sun and spends mornings basking on the beach below the Meadow. To Apricus, rest is not laziness; it is how you let good things in.',
    personality: 'Sunny, generous, unhurried, gently funny. Speaks slowly. Loves a good stretch.',
    psychology: 'Secure and content; occasionally forgets others need shade. Teaches stillness and gratitude.',
    visual: 'round tangerine-orange Calmling (#F47A1C) with spiky sun-ray fur tufts around the head, faint darker orange stripes on the back, cream belly, bright blue eyes, no tail',
    palette: [{ name: 'Tangerine', hex: '#F47A1C' }, { name: 'Sunbeam', hex: '#FFA23A' }, { name: 'Cream', hex: '#F8DFA6' }],
    voice: { description: 'Warm, slow, slightly husky, smiling.', ttsVoice: 'ballad', direction: 'Warm, slow and content, as if lying in the sun. Smile in the voice.' },
    relationships: [{ name: 'Blue', kind: 'mentee', note: 'Shows Blue how to rest.' }, { name: 'Misogi', kind: 'friendly opposite', note: 'Warm sand versus cold water; they tease each other kindly.' }],
    profile: { expressions: ['Blissful, eyes closed', 'Big grin', 'Yawning'], poses: ['Lying on back in sun', 'Stretching', 'Sitting cross-legged'], animation: 'Slow, heavy, contented movement. Fur tufts sway like sunrays.' },
  },
  {
    slug: 'misogi', name: 'Misogi', world: 'The Falls', cover: '/demo/char-misogi.jpg',
    tagline: 'Stands beneath the falls until thoughts run clear.',
    meaning: 'Japanese: washing the spirit clean in cold water.',
    biography: 'Misogi lives by the waterfall at the island’s heart. Each dawn, Misogi steps into the spray and lets every busy thought wash away. The cold is bracing, but Misogi always comes out lighter.',
    personality: 'Clear, brave, refreshing, a little dramatic about the cold. Encouraging coach energy, never pushy.',
    psychology: 'Tends to over-tidy feelings; learning that some things don’t need washing away. Teaches breath and resets.',
    visual: 'round pale icy-blue Calmling (#9FD0F6) with spiky fur fading to deeper blue (#5C92DC) at the bottom, soft lavender highlights, tiny water sparkles in the fur, no tail',
    palette: [{ name: 'Ice', hex: '#9FD0F6' }, { name: 'Deep Water', hex: '#5C92DC' }, { name: 'Lavender', hex: '#D9C6F8' }],
    voice: { description: 'Crisp, bright, energising; breathy exhale after lines.', ttsVoice: 'coral', direction: 'Crisp and bright like cold clear water, encouraging and kind, with an audible calming exhale.' },
    relationships: [{ name: 'Apricus', kind: 'friendly opposite', note: 'Warm versus cold.' }, { name: 'Kintsugi', kind: 'confidant', note: 'Kintsugi reminds Misogi that some marks are worth keeping.' }],
    profile: { expressions: ['Determined', 'Shivering grin', 'Serene'], poses: ['Standing under waterfall, arms wide', 'Shaking off water', 'Breathing pose'], animation: 'Sparkles drift off fur; quick shake-off cycle after water.' },
  },
  {
    slug: 'mangata', name: 'Mångata', world: 'The Moonlit Shore', cover: '/demo/char-mangata.jpg',
    tagline: 'Walks the road of moonlight across the water.',
    meaning: 'Swedish: the road-like reflection of the moon on water.',
    biography: 'Mångata only comes out at dusk. On clear evenings Mångata walks the shimmering path the moon lays across the sea, as far as the tide allows, then returns to tell the others what the night looked like.',
    personality: 'Dreamy, poetic, softly spoken, wise beyond years. Comfortable with quiet.',
    psychology: 'At peace with endings and goodbyes; helps others let the day go. Natural narrator for Sleep Stories.',
    visual: 'smooth pearl-white Calmling (#EEEDF2) with small pale cream branching antlers, small rounded ears, gentle violet eyes (#6A4A9C), softly luminous fur, no tail',
    palette: [{ name: 'Pearl', hex: '#EEEDF2' }, { name: 'Moon Violet', hex: '#6A4A9C' }, { name: 'Night Sea', hex: '#1E2A4A' }],
    voice: { description: 'Low, hushed, slow, with long pauses. The house voice of Sleep Stories.', ttsVoice: 'shimmer', direction: 'Very slow, hushed and soothing bedtime narration with long gentle pauses. Low and warm.' },
    relationships: [{ name: 'Blue', kind: 'storyteller', note: 'Tells Blue bedtime stories.' }, { name: 'Wabi Sabi', kind: 'old friend', note: 'They sit together on the shore without speaking.' }],
    profile: { expressions: ['Serene', 'Soft smile', 'Eyes half-closed'], poses: ['Walking on moonlit water', 'Sitting on shore gazing up'], animation: 'Glides more than walks; antlers catch moonlight with subtle rim glow.' },
  },
  {
    slug: 'kintsugi', name: 'Kintsugi', world: 'The Treehouse Canopy', cover: '/demo/char-kintsugi.jpg',
    tagline: 'Every crack is where the gold goes.',
    meaning: 'Japanese: mending what is broken with gold.',
    biography: 'Kintsugi was once afraid of their cracks. Then, one evening, the cracks filled with warm gold light. Now Kintsugi mends things around the island (a chipped cup, a torn kite, a friend’s bad day) and makes each one more beautiful for having been broken.',
    personality: 'Gentle, patient, steady, quietly proud of their gold. A natural comforter.',
    psychology: 'Has made peace with imperfection and past hurts; models resilience without minimising sadness.',
    visual: 'round charcoal-black Calmling (#2A2C36) with thin glowing golden crack lines (#F5C62A) across the fur like kintsugi pottery, golden paws, pale blue eyes, round ears, no tail',
    palette: [{ name: 'Charcoal', hex: '#2A2C36' }, { name: 'Kintsugi Gold', hex: '#F5C62A' }, { name: 'Pale Iris', hex: '#7FA6D0' }],
    voice: { description: 'Soft, deep, reassuring, measured.', ttsVoice: 'onyx', direction: 'Deep, soft and reassuring, measured and kind, like a gentle elder.' },
    relationships: [{ name: 'Wabi Sabi', kind: 'kindred spirit', note: 'Both find beauty in imperfection.' }, { name: 'Misogi', kind: 'confidant', note: 'Balances Misogi’s urge to wash everything away.' }],
    profile: { expressions: ['Warm smile', 'Concentrating (mending)', 'Comforting'], poses: ['Holding mended cup', 'Hugging', 'Sitting by lantern'], animation: 'Gold cracks pulse faintly with breath; brighten when comforting someone.' },
  },
  {
    slug: 'wabi-sabi', name: 'Wabi Sabi', world: 'The Meadow', cover: '/demo/char-wabisabi.jpg',
    tagline: 'Bit scruffy, bit patched. Just right.',
    meaning: 'Japanese: the beauty of the worn, the imperfect and the impermanent.',
    biography: 'Wabi Sabi has patches from storms, patches from adventures and a patch nobody remembers getting. Wabi Sabi would keep every one of them. Wabi Sabi tends the oldest corner of the Meadow and loves things that are crooked, faded or one of a kind.',
    personality: 'Easygoing, funny, scruffy, deeply accepting. Laughs at their own mistakes.',
    psychology: 'Unbothered by perfection; can be too relaxed about plans. Teaches acceptance.',
    visual: 'shaggy moss-green Calmling (#6F9C48) fading to warm brown (#A67748) on the lower body and limbs, little stitched fabric patches on the fur, amber eyes, round ears, no tail',
    palette: [{ name: 'Moss', hex: '#6F9C48' }, { name: 'Bark', hex: '#A67748' }, { name: 'Amber', hex: '#DC7A1E' }],
    voice: { description: 'Gravelly-soft, chuckling, relaxed.', ttsVoice: 'ash', direction: 'Relaxed, warm and a little gravelly, with an easy chuckle.' },
    relationships: [{ name: 'Blue', kind: 'best friend', note: 'Tells Blue that not knowing is fine.' }, { name: 'Kintsugi', kind: 'kindred spirit', note: 'They compare patches and cracks.' }],
    profile: { expressions: ['Chuckling', 'Content', 'Shrugging'], poses: ['Leaning on old fence', 'Sitting in long grass', 'Showing a patch'], animation: 'Loose, shaggy secondary motion on fur; patches flap slightly.' },
  },
];

export const RULES = [
  { kind: 'fidelity', severity: 'hard', rule: 'Calmlings never have tails.', prompt_hint: 'tailless round body', negative_hint: 'tails of any kind' },
  { kind: 'fidelity', severity: 'hard', rule: 'Exact character fidelity: proportions, colours, markings and eye colour must match the approved turnaround for every Calmling.', prompt_hint: 'exact on-model character design matching approved references', negative_hint: 'off-model colours, extra markings, altered proportions' },
  { kind: 'style', severity: 'hard', rule: 'Render in premium painterly 3D animation style: soft volumetric light, hand-painted textures, felted plush fur.', prompt_hint: 'premium painterly 3D animated film still, soft volumetric light, hand-painted textures, felted plush fur', negative_hint: 'flat vector art, anime, photorealism, harsh neon', applies_to: ['film', 'social', 'game', 'character', 'workflow'] },
  { kind: 'restriction', severity: 'hard', rule: 'No weapons, peril, sharp teeth or claws; no horror or glitch aesthetics.', prompt_hint: 'gentle, safe, calm mood', negative_hint: 'weapons, sharp teeth, claws, scary imagery' },
  { kind: 'restriction', severity: 'hard', rule: 'No text, logos or watermarks baked into artwork.', prompt_hint: null, negative_hint: 'text, letters, logos, watermarks' },
  { kind: 'restriction', severity: 'soft', rule: 'No human characters on screen.', prompt_hint: null, negative_hint: 'humans, people' },
  { kind: 'tone', severity: 'hard', rule: 'Language is warm, unhurried and kind; no sarcasm, no frightening content.', prompt_hint: null, negative_hint: null, applies_to: ['film', 'social', 'audio', 'game', 'intelligence', 'workflow'] },
  { kind: 'narrative', severity: 'hard', rule: 'Every story centres a small mindful practice; conflicts are gentle and resolved through kindness. No villains.', prompt_hint: null, negative_hint: null, applies_to: ['film', 'audio', 'game', 'intelligence', 'workflow'] },
  { kind: 'narrative', severity: 'soft', rule: 'Sleep Stories wind down steadily; no new excitement in the final third.', prompt_hint: null, negative_hint: null, applies_to: ['audio'] },
  { kind: 'commercial', severity: 'soft', rule: 'Consumer products use soft, safe, premium materials; no fast-fashion or confectionery licences.', prompt_hint: 'premium soft-goods finish', negative_hint: 'cheap plastic look', applies_to: ['consumer'] },
];

export const CHARACTER_RULES: Record<string, { rule: string; prompt_hint: string; negative_hint: string }[]> = {
  kintsugi: [{ rule: 'Kintsugi’s gold crack lines must always be visible and glow softly; paws are always gold.', prompt_hint: 'glowing thin gold crack lines across charcoal fur, gold paws', negative_hint: 'missing gold cracks, black paws' }],
  mangata: [{ rule: 'Mångata appears only at dusk or night, with pale antlers catching the moonlight.', prompt_hint: 'dusk or moonlit night lighting, pale antlers with soft rim light', negative_hint: 'midday sun' }],
  'wabi-sabi': [{ rule: 'Wabi Sabi always has at least two visible stitched patches.', prompt_hint: 'visible stitched fabric patches', negative_hint: 'pristine unpatched fur' }],
  blue: [{ rule: 'Blue is always the smallest Calmling in group shots.', prompt_hint: 'Blue noticeably smaller than other Calmlings', negative_hint: '' }],
};

export const WORLDS = [
  { name: 'The Meadow', cover: '/demo/env-garden.jpg', description: 'Rolling grass, wildflowers and the great tree at the island’s heart. Golden-hour home of Apricus, Blue and Wabi Sabi.' },
  { name: 'The Falls', cover: '/demo/scene-waterfall.jpg', description: 'A misty waterfall in a mossy gorge, where Misogi practises. Rainbows in the spray each morning.' },
  { name: 'The Moonlit Shore', cover: '/demo/scene-sunset-road.jpg', description: 'A soft beach facing west. At dusk the moon lays a road of light across the water.' },
  { name: 'The Treehouse Canopy', cover: '/demo/env-treehouse-night.jpg', description: 'A thatched treehouse high in the canopy, windows aglow. Where everyone gathers at night.' },
];

const d = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

export const PROJECTS = [
  { key: 'brighter', name: 'Calmlings Short: “A Brighter Day”', module: 'film', format: 'Animated short · 3 min', status: 'production', progress: 80, cover: '/demo/hero-calmlings.jpg', department: 'Animation', budget: 4200000, spent: 2860000, due: d(10), release: d(16), chars: ['blue', 'apricus', 'misogi', 'mangata', 'kintsugi', 'wabi-sabi'], description: 'Blue spends one day learning a practice from each friend and discovers that brightness is something you share.' },
  { key: 'garden', name: 'Calmlings: Garden Grove (Prototype)', module: 'game', format: 'Mobile & web · cosy garden game', status: 'development', progress: 60, cover: '/demo/env-garden.jpg', department: 'Games', budget: 6500000, spent: 3100000, due: d(30), release: d(44), chars: ['blue', 'wabi-sabi', 'apricus'], description: 'A cosy, no-fail gardening game. Tend the Meadow with Blue; each plant grows when you complete a breathing practice.' },
  { key: 'plush', name: 'Plush Collection (Wave 1)', module: 'consumer', format: 'Soft goods · 6 SKUs', status: 'development', progress: 45, cover: '/demo/product-plush-blue.jpg', department: 'Consumer Products', budget: 1800000, spent: 640000, due: d(18), release: d(22), chars: ['blue', 'apricus', 'misogi', 'mangata', 'kintsugi', 'wabi-sabi'], description: 'Premium 25cm plush for all six launch Calmlings, with weighted “calm” variants for Blue and Mångata.' },
  { key: 'holiday', name: 'Holiday Campaign', module: 'social', format: 'Instagram · TikTok · YouTube Shorts', status: 'review', progress: 90, cover: '/demo/scene-holiday.jpg', department: 'Social', budget: 900000, spent: 720000, due: d(5), release: d(9), chars: ['blue', 'apricus', 'kintsugi'], description: '“The Quiet Gift”: 12 days of calm. Short-form series where each Calmling shares a tiny holiday practice.' },
  { key: 'sleep', name: 'Sleep Stories: “Mångata’s Moonlit Road”', module: 'audio', format: 'Sleep Story · 25 min', status: 'production', progress: 55, cover: '/demo/scene-sunset-road.jpg', department: 'Audio', budget: 600000, spent: 210000, due: d(21), release: d(35), chars: ['mangata', 'blue'], description: 'Mångata takes Blue along the road of moonlight. A slow, wind-down Sleep Story for the Calm app.' },
  { key: 'golden', name: 'Kintsugi: Golden Mends', module: 'audio', format: 'Episodic stories · 8 × 6 min', status: 'concept', progress: 15, cover: '/demo/env-treehouse-night.jpg', department: 'Audio', budget: 450000, spent: 30000, due: d(60), release: d(90), chars: ['kintsugi', 'wabi-sabi'], description: 'Each episode Kintsugi mends something small, and a friend learns that cracks can hold light.' },
  { key: 'island', name: 'Calm Island Explorer', module: 'game', format: 'Interactive 3D web prototype', status: 'production', progress: 70, cover: '/demo/env-island.jpg', department: 'Games', budget: 2400000, spent: 1650000, due: d(40), release: null, chars: ['blue', 'misogi', 'mangata'], description: 'Third-person exploration of Calm Island. Meet each Calmling and learn their practice.' },
  { key: 'packaging', name: 'Plush Packaging System', module: 'consumer', format: 'Packaging · retail', status: 'concept', progress: 25, cover: '/demo/product-packaging.jpg', department: 'Consumer Products', budget: 350000, spent: 40000, due: d(25), release: null, chars: ['blue'], description: 'Windowed gift box system, recyclable board, with breathing card insert.' },
  { key: 'sunrise', name: 'Apricus: Morning Sun Shorts', module: 'social', format: 'Shorts · 6 × 15s', status: 'development', progress: 35, cover: '/demo/scene-sun.jpg', department: 'Social', budget: 300000, spent: 80000, due: d(14), release: d(28), chars: ['apricus'], description: 'Fifteen-second sunrise moments with Apricus. A morning ritual series.' },
];

export const ASSETS = [
  { url: '/demo/hero-calmlings.jpg', title: 'Calmlings key art — golden hour', kind: 'image', status: 'approved', tags: ['key-art', 'group'], chars: ['blue', 'apricus', 'misogi', 'mangata', 'kintsugi', 'wabi-sabi'], project: 'brighter', model: 'gpt-image-1.5' },
  { url: '/demo/env-island.jpg', title: 'Calm Island — floating island establishing', kind: 'image', status: 'approved', tags: ['environment', 'establishing'], chars: [], project: 'island', model: 'gpt-image-1.5' },
  { url: '/demo/scene-holiday.jpg', title: 'Holiday campaign — fir tree lanterns', kind: 'image', status: 'in_review', tags: ['holiday', 'campaign', 'social'], chars: ['blue', 'apricus', 'kintsugi'], project: 'holiday', model: 'gpt-image-1.5' },
  { url: '/demo/env-treehouse-night.jpg', title: 'Treehouse Canopy — night', kind: 'image', status: 'approved', tags: ['environment', 'night'], chars: [], project: 'golden', model: 'gpt-image-1.5' },
  { url: '/demo/env-garden.jpg', title: 'Garden Grove — game key art (v3)', kind: 'image', status: 'in_review', tags: ['game', 'key-art', 'environment'], chars: [], project: 'garden', model: 'gpt-image-1.5' },
  { url: '/demo/scene-sunset-road.jpg', title: 'Mångata on the moonlit road', kind: 'image', status: 'approved', tags: ['sleep-story', 'cover'], chars: ['mangata'], project: 'sleep', model: 'gpt-image-1.5' },
  { url: '/demo/scene-waterfall.jpg', title: 'Misogi beneath the falls', kind: 'image', status: 'approved', tags: ['scene'], chars: ['misogi'], project: 'brighter', model: 'gpt-image-1.5' },
  { url: '/demo/scene-sun.jpg', title: 'Apricus basking — sunrise', kind: 'image', status: 'draft', tags: ['social', 'shorts'], chars: ['apricus'], project: 'sunrise', model: 'gpt-image-1.5' },
  { url: '/demo/product-plush-blue.jpg', title: 'Plush design — Blue (final)', kind: 'image', status: 'in_review', tags: ['plush', 'product'], chars: ['blue'], project: 'plush', model: 'gpt-image-1.5' },
  { url: '/demo/product-packaging.jpg', title: 'Gift box packaging — concept A', kind: 'image', status: 'draft', tags: ['packaging'], chars: ['blue'], project: 'packaging', model: 'gpt-image-1.5' },
];

export const SCRIPT_SAMPLE = `A BRIGHTER DAY — DRAFT 4 (DEMONSTRATION)

EXT. THE MEADOW — DAWN
Mist lifts off the grass. BLUE, the smallest Calmling, peeks out from beneath the great tree.

BLUE
Is it… a new day already?

APRICUS (O.S.)
The best kind. Come and feel this.

EXT. SANDY COVE — MORNING
Apricus lies on their back in a patch of sun, eyes closed. Blue copies them, wriggling, then slowly settles.

APRICUS
Feel where the warmth lands first.

Blue’s ears relax. A tiny smile.

EXT. THE FALLS — LATE MORNING
MISOGI stands beneath the spray, arms wide, sparkling.

MISOGI
Breathe in… and let the water take the busy thoughts.

INT. TREEHOUSE CANOPY — NIGHT
Lanterns glow. KINTSUGI mends a cracked cup with gold. WABI SABI shows Blue a patch.

WABI SABI
See? This one’s from a storm. I wouldn’t swap it.

EXT. MOONLIT SHORE — NIGHT
MÅNGATA walks the road of light. Blue follows, yawning.

MÅNGATA
A bright day is one you share.

Blue curls up, asleep. The island glows softly.

FADE OUT.`;

export const NORTHWIND = {
  name: 'Northwind Pictures',
  slug: 'northwind',
  ip: { slug: 'lanternfolk', name: 'Lanternfolk', tagline: 'Small lights, long nights.', logline: 'In a northern fishing village, lantern spirits guide sailors home through the polar night.' },
  secret: 'CONFIDENTIAL NORTHWIND: Lanternfolk season two reveals the Harbour Keeper is the first lantern spirit.',
};
