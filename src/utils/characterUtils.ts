import { GAME_RULES } from '../config/gameRules';
import { Character, CharacterAppearance } from '../types/Character';
import { getHpForVitality, STAT_KEYS, StatKey } from './statUtils';
import { PIXEL_HEADS, PIXEL_BODIES, PIXEL_PALETTES } from '../components/PixelAssets';
import { mulberry32, getSeedFromText } from './randomUtils';
import { OUTFIT_SCHEMES } from '../components/sprite/spritePalettes';
import { pickBodyType, pickHeadType } from '../components/sprite/headSelection';

const MAX_NAME_LENGTH = 10;
const MIN_SUFFIX_LENGTH = 2;
const MAX_SUFFIX_LENGTH = 3;
const VOWELS = 'AEIOUY';
const CONSONANTS = 'BCDFGHJKLMNPRSTVWXZ';
const usedGeneratedNames = new Set<string>();

type NameGeneratorOptions = {
    rng?: () => number;
    now?: () => number;
    registry?: Set<string>;
};

const NEUTRAL_ADJECTIVES = [
    'Bold', 'Brave', 'Calm', 'Fierce', 'Grim', 'Keen', 'Lone', 'Mighty', 'Noble', 'Silent',
    'Swift', 'True', 'Vast', 'Wild', 'Prime', 'Steel', 'Stone', 'Iron', 'Silver', 'Gold',
    'Amber', 'Azure', 'Bright', 'Brisk', 'Cobalt', 'Crimson', 'Dawn', 'Dusk', 'Ebon', 'Feral',
    'Gilded', 'Glory', 'Hardy', 'Ivory', 'Jade', 'Nimble', 'Proud', 'Rogue', 'Sable', 'Stark',
    'Stern', 'Storm', 'Frost', 'Flint', 'Grit', 'Valor', 'Vivid', 'Vigil', 'Arcane', 'Mystic',
    'Ancient', 'Sacred', 'Savage', 'Shadow', 'Solar', 'Lunar', 'Glint', 'Riven'
];

const NEUTRAL_NOUNS = [
    'Adept', 'Agent', 'Archer', 'Bard', 'Blade', 'Brawler', 'Chaser', 'Cleric', 'Drifter',
    'Fencer', 'Guard', 'Hunter', 'Knight', 'Lancer', 'Mage', 'Monk', 'Oracle', 'Pilot',
    'Ranger', 'Rider', 'Rogue', 'Sage', 'Scout', 'Seer', 'Squire', 'Striker', 'Tamer', 'Warden',
    'Avatar', 'Bishop', 'Breaker', 'Crusader', 'Duelist', 'Enigma', 'Exile', 'Jester', 'Nomad',
    'Outlaw', 'Paladin', 'Raptor', 'Reaver', 'Sentinel', 'Shaman', 'Stalker', 'Vanguard',
    'Wanderer', 'Warrior', 'Vigil', 'Herald'
];

const THEME_POOLS: readonly {
    name: string;
    adjectives: readonly string[];
    nouns: readonly string[];
}[] = [
    {
        name: 'nature',
        adjectives: [
            'Ash', 'Ashen', 'Bark', 'Bloom', 'Briar', 'Bramble', 'Brook', 'Cedar', 'Cliff', 'Coral',
            'Crest', 'Dune', 'Dust', 'Fern', 'Field', 'Flint', 'Flora', 'Forest', 'Glen', 'Grove',
            'Heath', 'Hollow', 'Lake', 'Leaf', 'Meadow', 'Mire', 'Moss', 'Oasis', 'Oak', 'Pine',
            'Reef', 'Reed', 'Ridge', 'River', 'Root', 'Sage', 'Sand', 'Silt', 'Sky', 'Sprig',
            'Thorn', 'Timber', 'Vale', 'Vine', 'Wave', 'Willow', 'Wilds', 'Yew'
        ],
        nouns: [
            'Bear', 'Bison', 'Boar', 'Bull', 'Crane', 'Crow', 'Deer', 'Drake', 'Eagle', 'Elk',
            'Fox', 'Hawk', 'Heron', 'Hound', 'Lion', 'Lynx', 'Mantis', 'Otter', 'Panther', 'Puma',
            'Ram', 'Raven', 'Serpent', 'Shark', 'Stag', 'Swan', 'Tiger', 'Toad', 'Viper', 'Whale',
            'Wolf', 'Wyrm', 'Reef', 'Ridge', 'Grove', 'Vale', 'River', 'Dune'
        ]
    },
    {
        name: 'elemental',
        adjectives: [
            'Arc', 'Apex', 'Aether', 'Aqua', 'Blaze', 'Blitz', 'Bolt', 'Cinder', 'Comet', 'Cryo',
            'Ember', 'Flare', 'Flux', 'Frost', 'Gale', 'Glint', 'Glow', 'Glace', 'Halo', 'Inferno',
            'Ion', 'Lava', 'Lunar', 'Meteor', 'Mist', 'Nova', 'Orb', 'Plasma', 'Pyre', 'Quake',
            'Quasar', 'Rift', 'Rime', 'Shard', 'Spark', 'Solar', 'Star', 'Storm', 'Surge',
            'Tempest', 'Tide', 'Void', 'Zephyr'
        ],
        nouns: [
            'Flame', 'Flint', 'Golem', 'Hydra', 'Nova', 'Orb', 'Rune', 'Shard', 'Sigil', 'Spark',
            'Storm', 'Titan', 'Wyrm', 'Wyvern', 'Bolt', 'Burst', 'Core', 'Flare', 'Flux', 'Gale',
            'Gust', 'Ion', 'Magma', 'Quasar', 'Rime', 'Surge', 'Tide', 'Wave'
        ]
    },
    {
        name: 'shadow',
        adjectives: [
            'Abyss', 'Black', 'Bleak', 'Blight', 'Crypt', 'Dark', 'Dread', 'Ebon', 'Gloom', 'Grave',
            'Hex', 'Hollow', 'Myth', 'Night', 'Noir', 'Nyx', 'Omen', 'Rune', 'Ruin', 'Sable',
            'Shade', 'Umber', 'Veil', 'Wisp', 'Wyrd'
        ],
        nouns: [
            'Bane', 'Cipher', 'Crow', 'Crypt', 'Fang', 'Ghost', 'Ghoul', 'Grim', 'Mask', 'Phantom',
            'Razor', 'Shade', 'Shadow', 'Skull', 'Specter', 'Wraith', 'Rune', 'Sigil'
        ]
    },
    {
        name: 'tech',
        adjectives: [
            'Bit', 'Brass', 'Chrome', 'Circuit', 'Cipher', 'Cyber', 'Data', 'Digital', 'Gear',
            'Glitch', 'Ion', 'Matrix', 'Mech', 'Nano', 'Neon', 'Pixel', 'Pulse', 'Retro',
            'Signal', 'Steam', 'Synth', 'Turbo', 'Vector', 'Volt'
        ],
        nouns: [
            'Array', 'Byte', 'Bit', 'Chip', 'Code', 'Core', 'Drone', 'Drive', 'Frame', 'Grid',
            'Link', 'Logic', 'Module', 'Node', 'Packet', 'Signal', 'Stack', 'Switch', 'Vector'
        ]
    },
    {
        name: 'mythic',
        adjectives: [
            'Ancient', 'Arcane', 'Divine', 'Elder', 'Eternal', 'Fabled', 'Hallowed', 'Ivory',
            'Jade', 'Myth', 'Mythic', 'Onyx', 'Prime', 'Runic', 'Sacred', 'Sable', 'Umber',
            'Vivid', 'Zeal', 'Zen'
        ],
        nouns: [
            'Aegis', 'Chimera', 'Dragon', 'Griffin', 'Golem', 'Hydra', 'Oracle', 'Phoenix',
            'Relic', 'Rune', 'Sigil', 'Sphinx', 'Titan', 'Ward', 'Wyrm', 'Wyvern'
        ]
    },
    {
        name: 'celestial',
        adjectives: [
            'Astral', 'Aurora', 'Comet', 'Cosmic', 'Eclipse', 'Lunar', 'Nebula', 'Nova', 'Orbit',
            'Solar', 'Star', 'Stellar', 'Void', 'Zenith'
        ],
        nouns: [
            'Aurora', 'Comet', 'Cosmos', 'Eclipse', 'Meteor', 'Moon', 'Nebula', 'Nova', 'Orbit',
            'Quasar', 'Star', 'Zenith'
        ]
    }
];

/**
 * Generates a logical, coherent, single-word name without numbers or special characters.
 * Keeps a wide variety by combining themed words and only adds a short suffix when needed
 * to avoid collisions within a session.
 */
export const generateCharacterName = (options: NameGeneratorOptions = {}): string => {
    const rng = options.rng ?? Math.random;
    const now = options.now ?? Date.now;
    const registry = options.registry ?? usedGeneratedNames;

    const pick = <T,>(list: readonly T[]) => list[Math.floor(rng() * list.length)];

    const pickWithMax = (list: readonly string[], maxLen: number) => {
        const candidates = list.filter((word) => word.length <= maxLen);
        if (candidates.length) {
            return pick(candidates);
        }
        const shortest = list.reduce((best, word) => (word.length < best.length ? word : best), list[0]);
        return shortest.substring(0, maxLen);
    };

    const minLength = (list: readonly string[]) =>
        list.reduce((min, word) => (word.length < min ? word.length : min), Infinity);

    const pickPair = (listA: readonly string[], listB: readonly string[], maxLen: number) => {
        const minB = minLength(listB);
        const candidatesA = listA.filter((word) => word.length <= maxLen - minB);
        const first = pick(candidatesA.length ? candidatesA : listA);
        const remaining = maxLen - first.length;
        const candidatesB = listB.filter((word) => word.length <= remaining && word !== first);
        if (candidatesB.length) {
            return `${first}${pick(candidatesB)}`;
        }

        for (let i = 0; i < 40; i++) {
            const altFirst = pick(listA);
            const altSecond = pick(listB);
            if (altFirst === altSecond) continue;
            if (altFirst.length + altSecond.length <= maxLen) {
                return `${altFirst}${altSecond}`;
            }
        }

        let best = '';
        let bestLen = 0;
        for (const altFirst of listA) {
            for (const altSecond of listB) {
                if (altFirst === altSecond) continue;
                const len = altFirst.length + altSecond.length;
                if (len <= maxLen && len > bestLen) {
                    best = `${altFirst}${altSecond}`;
                    bestLen = len;
                }
            }
        }

        if (best) return best;
        return pickWithMax([...listA, ...listB], maxLen);
    };

    const buildNameBase = (maxLen: number) => {
        const theme = pick(THEME_POOLS);
        const adjectives = [...theme.adjectives, ...NEUTRAL_ADJECTIVES];
        const nouns = [...theme.nouns, ...NEUTRAL_NOUNS];

        const roll = rng();
        if (roll < 0.7) return pickPair(adjectives, nouns, maxLen);
        if (roll < 0.88) return pickPair(nouns, nouns, maxLen);
        if (roll < 0.95) return pickPair(adjectives, adjectives, maxLen);
        return pickWithMax(rng() < 0.5 ? nouns : adjectives, maxLen);
    };

    const isVowel = (char: string) => VOWELS.includes(char.toUpperCase());

    const buildSuffix = (seed: number, length: number, base: string) => {
        let value = Math.abs(seed);
        let suffix = '';
        const last = base[base.length - 1];
        let useVowel = last ? !isVowel(last) : false;
        for (let i = 0; i < length; i++) {
            const alphabet = useVowel ? VOWELS : CONSONANTS;
            suffix += alphabet[value % alphabet.length];
            value = Math.floor(value / alphabet.length);
            useVowel = !useVowel;
        }
        return suffix;
    };

    const base = buildNameBase(MAX_NAME_LENGTH);
    if (!registry.has(base)) {
        registry.add(base);
        return base;
    }

    let attempts = 0;
    while (attempts < 80) {
        const baseMax = MAX_NAME_LENGTH - MIN_SUFFIX_LENGTH;
        const trimmedBase = base.length > baseMax ? base.substring(0, baseMax) : base;
        const remaining = MAX_NAME_LENGTH - trimmedBase.length;
        const suffixLength = Math.min(MAX_SUFFIX_LENGTH, Math.max(MIN_SUFFIX_LENGTH, remaining));
        const seed = now() + registry.size * 131 + attempts * 17;
        const suffix = buildSuffix(seed, suffixLength, trimmedBase);
        const name = `${trimmedBase}${suffix}`;
        if (!registry.has(name)) {
            registry.add(name);
            return name;
        }
        attempts++;
    }

    const fallback = buildNameBase(MAX_NAME_LENGTH);
    registry.add(fallback);
    return fallback;
};

// ─── Appearance helpers (8-bit variants) ─────────────────────────────────────

export const getHeadTypesForGender = (gender: 'male' | 'female'): string[] =>
    Object.keys(PIXEL_HEADS).filter(k => gender === 'male' ? k.startsWith('male') : k.startsWith('female'));

export const getBodyTypes = (): string[] => Object.keys(PIXEL_BODIES);

export const generateAppearance = (
    gender: 'male' | 'female',
    seed?: string,
    rngOverride?: () => number
): CharacterAppearance => {
    const rng = rngOverride ?? (seed ? mulberry32(getSeedFromText(seed)) : Math.random);
    const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rng() * arr.length)];
    const headPool = getHeadTypesForGender(gender);
    const bodyPool = getBodyTypes();
    const builds: Array<'slim' | 'standard' | 'broad'> = ['slim', 'standard', 'broad'];
    const outfit = pick(OUTFIT_SCHEMES);
    return {
        headType: pickHeadType(headPool, rng),
        bodyType: pickBodyType(bodyPool, rng),
        build: pick(builds),
        skinColor: pick(PIXEL_PALETTES.skins as unknown as string[]),
        hairColor: pick(PIXEL_PALETTES.hair as unknown as string[]),
        shirtColor: outfit.shirt,
        pantsColor: outfit.pants,
        eyeColor: pick(PIXEL_PALETTES.eyes as unknown as string[]),
    };
};

export const randomizeAppearanceColors = (appearance: CharacterAppearance): CharacterAppearance => {
    const outfit = OUTFIT_SCHEMES[Math.floor(Math.random() * OUTFIT_SCHEMES.length)]!;
    return {
        ...appearance,
        skinColor: PIXEL_PALETTES.skins[Math.floor(Math.random() * PIXEL_PALETTES.skins.length)] as string,
        hairColor: PIXEL_PALETTES.hair[Math.floor(Math.random() * PIXEL_PALETTES.hair.length)] as string,
        shirtColor: outfit.shirt,
        pantsColor: outfit.pants,
        eyeColor: PIXEL_PALETTES.eyes[Math.floor(Math.random() * PIXEL_PALETTES.eyes.length)] as string,
    };
};

/**
 * Generates initial stats for a new character using GAME_RULES
 * - Creates natural archetypes via weighted random allocation
 * - 15x weight → 1 primary stat (chosen randomly per character)
 * - 5x weight → 1-2 secondary stats
 * - 1x weight → remaining stats
 * - No hard caps on any stat — primary naturally stands out via weight bias
 * - Total points remain constant across all characters
 */
export const generateInitialStats = (name: string, gender: 'male' | 'female'): Character => {
    const { TOTAL_POINTS } = GAME_RULES.STATS;
    const NUM_STATS = STAT_KEYS.length;
    const START_BASE = 5;

    // Start all stats at a base value for minimum viability
    const stats: Record<StatKey, number> = {
        strength: START_BASE,
        vitality: START_BASE,
        dexterity: START_BASE,
        luck: START_BASE,
        intelligence: START_BASE,
        focus: START_BASE
    };

    // Choose a primary stat (archetype focus) and 1-2 secondary stats
    const primary = STAT_KEYS[Math.floor(Math.random() * NUM_STATS)];
    const otherStats = STAT_KEYS.filter(s => s !== primary);
    const secondaryCount = Math.random() < 0.5 ? 1 : 2;
    for (let i = otherStats.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [otherStats[i], otherStats[j]] = [otherStats[j], otherStats[i]];
    }
    const secondaries = otherStats.slice(0, secondaryCount);

    // Distribute remaining points using weighted random allocation
    // with dynamic weights that prevent dump stats and extreme outliers:
    //   - Stats below 7 get 2x weight (pulls them up from floor)
    //   - Stats above 12 get diminishing weight (naturally limits tops)
    //   - Base weights: primary=15x, secondary=5x, other=1x
    let pointsToDistribute = TOTAL_POINTS - START_BASE * NUM_STATS;
    while (pointsToDistribute > 0) {
        let totalWeight = 0;
        const weights: Partial<Record<StatKey, number>> = {};
        for (const statKey of STAT_KEYS) {
            const baseWeight = statKey === primary ? 15
                : secondaries.includes(statKey) ? 5
                : 1;
            const currentValue = stats[statKey];
            // Boost low stats to prevent dump stats
            const lowBoost = currentValue < 7 ? 2.0 : 1.0;
            // Diminishing returns above 13 (relaxed threshold for more distinct archetypes)
            const diminishing = currentValue > 13
                ? Math.max(0.50, 1 - (currentValue - 13) * 0.10)
                : 1.0;
            weights[statKey] = baseWeight * lowBoost * diminishing;
            totalWeight += weights[statKey]!;
        }

        let roll = Math.random() * totalWeight;
        let selected: StatKey = STAT_KEYS[0];
        for (const statKey of STAT_KEYS) {
            roll -= weights[statKey] ?? 0;
            if (roll <= 0) {
                selected = statKey;
                break;
            }
        }

        stats[selected]++;
        pointsToDistribute--;
    }

    // Calculate HP based on vitality (more consistent)
    const hp = getHpForVitality(stats.vitality);
    // Create consistent seed for visuals
    const characterSeed = Math.random().toString(36).substring(2, 10);
    const appearance = generateAppearance(gender, characterSeed + name);

    return {
        name: name || 'HERO',
        gender,
        seed: characterSeed,
        appearance,
        level: 1,
        hp: hp,
        maxHp: hp,
        strength: stats.strength,
        vitality: stats.vitality,
        dexterity: stats.dexterity,
        luck: stats.luck,
        intelligence: stats.intelligence,
        focus: stats.focus,
        experience: 0,
        wins: 0,
        losses: 0,
        fightsLeft: GAME_RULES.COMBAT.MAX_DAILY_FIGHTS,
        lastFightReset: Date.now(),
        statPoints: 0,
        inventory: [],
        essence: GAME_RULES.ECONOMY.WELCOME_ESSENCE,
        lastLootRoll: 0,
        lootboxStreak: 0,
        ascensionLevel: 0
    };
};
