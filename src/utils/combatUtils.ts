import { Character } from '../types/Character'
import { applyEquipmentToCharacter, getEquippedItems } from './equipmentUtils'
import { COMBAT_BALANCE } from '../config/combatBalance'
import { GAME_RULES } from '../config/gameRules'
import { getBotArchetype, getAffinityMultiplier } from './affinityUtils'
import { mulberry32 } from './randomUtils'
import { getBossHpPhase } from '../components/arena/bossCombat'
import {
  createBossPatternState,
  getBossAttackDamageMultiplier,
  resolveBossRegeneration,
  rollBossAttack,
} from '../components/arena/bossPatterns'

export interface CombatStats {
  totalPower: number;
  offense: number;
  defense: number;
  speed: number;
  critChance: number;
  magicPower: number;
  focus: number;
}

export interface CombatSnapshot {
  attackerHp: number;
  defenderHp: number;
}

/** Random source returning a float in [0, 1). Defaults to `Math.random`. */
export type CombatRng = () => number;

export interface SimulateCombatOptions {
  /** Custom RNG. Takes precedence over `seed`. */
  rng?: CombatRng;
  /**
   * Deterministic seed (number or string). Builds a `mulberry32` stream so the
   * exact same fight replays identically — reproducible tests, replays, QA.
   * When a seed (or `rng`) is supplied, the wall-clock safety break is
   * disabled: only `roundLimit` bounds the fight, so results are stable.
   */
  seed?: number | string;
  bossPatterns?: boolean;
  /** Hit-chance points removed from the attacker's strikes (idle difficulty knob). */
  attackerHitPenalty?: number;
  guaranteedAttackerWin?: boolean;
}

/** Structured combat event — richer machine-readable mirror of `details`. */
export type CombatEventKind =
  | 'opening'
  | 'hit'
  | 'crit'
  | 'magic'
  | 'miss'
  | 'ko'
  | 'draw'
  | 'timeout'
  | 'heal'
  | 'windup';

export type CombatActorSide = 'attacker' | 'defender' | 'system';

export interface CombatEvent {
  round: number;
  side: CombatActorSide;
  kind: CombatEventKind;
  /** damage dealt by this strike (0 for miss / opening / summary). */
  damage: number;
  /** true when the hit was a critical strike. */
  crit: boolean;
  /** true when the hit triggered a magic surge. */
  magic: boolean;
  /** true when the hit benefited from elemental affinity. */
  superEffective: boolean;
  /** true when this strike was a counter. */
  counter: boolean;
  /** affinity multiplier applied to damage. */
  affinityMultiplier: number;
  /** remaining HP after this event, clamped at 0. */
  attackerHp: number;
  defenderHp: number;
  /** human-readable message (mirrors the matching `details` entry). */
  message: string;
}

export interface CombatResult {
  winner: 'attacker' | 'defender' | 'draw';
  rounds: number;
  /** human-readable log (stable format, parsed by combatLogUtils). */
  details: string[];
  /** per-step HP snapshots. */
  timeline: CombatSnapshot[];
  /** structured events, parallel to `details`. Present on engine output; optional for hand-built results. */
  events?: CombatEvent[];
}

/** FNV-1a string hash → 32-bit seed for `mulberry32`. */
function stringToSeed(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Resolve the RNG for a simulation. */
function resolveRng(options?: SimulateCombatOptions): { rng: CombatRng; deterministic: boolean } {
  if (options?.rng) return { rng: options.rng, deterministic: true };
  if (options?.seed !== undefined) {
    const seed = typeof options.seed === 'string' ? stringToSeed(options.seed) : options.seed >>> 0;
    return { rng: mulberry32(seed), deterministic: true };
  }
  return { rng: Math.random, deterministic: false };
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function getLevelMultiplier(level: number): number {
  const levelDelta = Math.max(0, level - 1);
  const bonus = Math.min(
    COMBAT_BALANCE.levelScaling.maxBonus,
    levelDelta * COMBAT_BALANCE.levelScaling.perLevel
  );
  return 1 + bonus;
}

function scaleStat(value: number): number {
  if (value <= COMBAT_BALANCE.statBaseline) return value;
  const delta = value - COMBAT_BALANCE.statBaseline;
  return COMBAT_BALANCE.statBaseline + Math.pow(delta, COMBAT_BALANCE.diminishingExponent);
}

function buildCombatStats(effectiveCharacter: Character): CombatStats {
  const levelMultiplier = getLevelMultiplier(effectiveCharacter.level);

  const effectiveStrength = scaleStat(effectiveCharacter.strength);
  const effectiveVitality = scaleStat(effectiveCharacter.vitality);
  const effectiveDexterity = scaleStat(effectiveCharacter.dexterity);
  const effectiveLuck = scaleStat(effectiveCharacter.luck);
  const effectiveIntelligence = scaleStat(effectiveCharacter.intelligence);
  const effectiveFocus = scaleStat(effectiveCharacter.focus);

  const offense = effectiveStrength * COMBAT_BALANCE.statWeights.offense * levelMultiplier;
  const defense = effectiveVitality * COMBAT_BALANCE.statWeights.defense * levelMultiplier;
  const speed = effectiveDexterity * COMBAT_BALANCE.statWeights.speed * levelMultiplier;
  const critChance = Math.min(
    COMBAT_BALANCE.statWeights.critCap,
    effectiveLuck * COMBAT_BALANCE.statWeights.critChance
  );
  const magicPower = effectiveIntelligence * COMBAT_BALANCE.statWeights.magicPower * levelMultiplier;
  const focus = effectiveFocus * COMBAT_BALANCE.statWeights.focus * levelMultiplier;

  const totalPower = (
    offense +
    defense +
    speed +
    magicPower +
    critChance +
    (focus * COMBAT_BALANCE.statWeights.totalPowerFocusWeight)
  );

  return {
    totalPower,
    offense,
    defense,
    speed,
    critChance,
    magicPower,
    focus
  };
}

export function calculateCombatStats(character: Character): CombatStats {
  const effectiveCharacter = applyEquipmentToCharacter(character);
  return buildCombatStats(effectiveCharacter);
}

export function getCombatBalance(stats: CombatStats): string {
  const { offense, defense, speed, magicPower, focus } = stats

  const spread = Math.max(offense, defense, speed, magicPower, focus) - Math.min(offense, defense, speed, magicPower, focus);
  if (spread <= 1.5) return "⚖️ Balanced";

  const max = Math.max(offense, defense, speed, magicPower, focus);

  if (max === offense) return "⚔️ Berserker";
  if (max === defense) return "🛡️ Tank";
  if (max === speed) return "⚡ Speedster";
  if (max === magicPower) return "🔮 Mage";
  if (max === focus) return "🎯 Sharpshooter";
  return "⚖️ Balanced";
}

export function simulateCombat(
  attacker: Character,
  defender: Character,
  options?: SimulateCombatOptions
): CombatResult {
  const { rng, deterministic } = resolveRng(options)

  const effectiveAttacker = applyEquipmentToCharacter(attacker)
  const effectiveDefender = applyEquipmentToCharacter(defender)
  const intruder = buildCombatStats(effectiveAttacker)
  const target = buildCombatStats(effectiveDefender)

  const attackerArchetype = getBotArchetype(effectiveAttacker)
  const defenderArchetype = getBotArchetype(effectiveDefender)

  const attackerWeapon = getEquippedItems(effectiveAttacker).find(i => i.slot === 'weapon')
  const defenderWeapon = getEquippedItems(effectiveDefender).find(i => i.slot === 'weapon')

  const getAffinity = (actorWeapon: typeof attackerWeapon, targetArchetype: typeof defenderArchetype): number => {
    return getAffinityMultiplier(actorWeapon?.element, targetArchetype)
  }

  const details: string[] = []
  const timeline: CombatSnapshot[] = []
  const events: CombatEvent[] = []
  let attackerHp = effectiveAttacker.hp
  let defenderHp = effectiveDefender.hp
  let rounds = 0
  const startTime = Date.now()
  const bossPatternsEnabled = options?.bossPatterns === true
  const attackerHitPenalty = Math.max(0, options?.attackerHitPenalty ?? 0)
  const guaranteedAttackerWin = options?.guaranteedAttackerWin === true
  const bossMaxHp = effectiveDefender.maxHp || effectiveDefender.hp
  let bossPatternState = createBossPatternState()

  const clampHp = (hp: number) => Math.max(0, Math.round(hp))

  const pushEvent = (event: Omit<CombatEvent, 'attackerHp' | 'defenderHp'>) => {
    events.push({
      ...event,
      attackerHp: clampHp(attackerHp),
      defenderHp: clampHp(defenderHp),
    })
  }

  const record = (detail: string, event?: Omit<CombatEvent, 'attackerHp' | 'defenderHp'>) => {
    details.push(detail)
    timeline.push({
      attackerHp: clampHp(attackerHp),
      defenderHp: clampHp(defenderHp)
    })
    if (event) pushEvent(event)
  }

  const openingMessage = `${attacker.name} vs ${defender.name}`
  record(openingMessage, {
    round: 0,
    side: 'system',
    kind: 'opening',
    damage: 0,
    crit: false,
    magic: false,
    superEffective: false,
    counter: false,
    affinityMultiplier: 1,
    message: openingMessage,
  })

  const resolveAttack = (
    actor: Character,
    actorStats: CombatStats,
    targetStats: CombatStats,
    actorHp: number,
    targetHp: number,
    round: number,
    isCounter: boolean,
    affinityMultiplier: number,
    side: CombatActorSide,
    patternMultiplier = 1
  ) => {
    const actorComeback = actorHp < (actor.maxHp * COMBAT_BALANCE.comeback.hpThresholdRatio)
      ? COMBAT_BALANCE.comeback.damageMultiplier
      : 1.0

    const speedDelta = actorStats.speed - targetStats.speed
    const focusDelta = actorStats.focus - targetStats.focus
    const baseHitChance = COMBAT_BALANCE.hitChance.base +
      (speedDelta * COMBAT_BALANCE.hitChance.speedWeight) +
      (focusDelta * COMBAT_BALANCE.hitChance.focusWeight)
    const finalHitChance = clamp(
      baseHitChance + (actorComeback > 1 ? COMBAT_BALANCE.comeback.hitBonus : 0),
      COMBAT_BALANCE.hitChance.min,
      COMBAT_BALANCE.hitChance.max
    )
    const effectiveHitChance = side === 'attacker'
      ? Math.max(0, finalHitChance - attackerHitPenalty)
      : finalHitChance

    if (rng() * 100 < effectiveHitChance) {
      let damageMultiplier = 1
      let msg = ""

      const crit = rng() * 100 < actorStats.critChance
      if (crit) {
        damageMultiplier = COMBAT_BALANCE.damage.critMultiplier
        msg = " CRIT!"
      }

      const magicChance = Math.min(
        COMBAT_BALANCE.magic.maxChance,
        COMBAT_BALANCE.magic.baseChance +
        (actorStats.magicPower * COMBAT_BALANCE.magic.powerWeight) +
        (actorStats.focus * COMBAT_BALANCE.magic.focusWeight)
      )
      const isMagic = rng() * 100 < magicChance
      const magicSurge = isMagic ? Math.round(actorStats.magicPower * COMBAT_BALANCE.magic.damageWeight) : 0
      const focusStability = Math.min(
        COMBAT_BALANCE.focusVariance.maxStability,
        actorStats.focus * COMBAT_BALANCE.focusVariance.stabilityWeight
      )
      const varianceRange = COMBAT_BALANCE.focusVariance.baseRange - focusStability
      const varianceFactor = (1 - (varianceRange / 2)) + (rng() * varianceRange)
      const focusSurge = rng() * 100 < Math.min(
        COMBAT_BALANCE.focusSurge.maxChance,
        actorStats.focus * COMBAT_BALANCE.focusSurge.chanceWeight
      ) ? COMBAT_BALANCE.focusSurge.damageMultiplier : 1
      const baseDamage = (
        actorStats.offense * COMBAT_BALANCE.damage.offenseWeight * damageMultiplier
      ) - (
        targetStats.defense * COMBAT_BALANCE.damage.defenseWeight
      )
      const damage = Math.max(
        COMBAT_BALANCE.damage.min,
        Math.round((baseDamage + magicSurge) * varianceFactor * actorComeback * focusSurge * affinityMultiplier * patternMultiplier)
      )
      targetHp -= damage

      const superEffective = affinityMultiplier > 1
      const affinityMsg = superEffective ? ` (super effective!)` : ""
      const heavyMsg = patternMultiplier > 1 ? " HEAVY!" : ""

      if (isMagic) {
        const magicVerb = isCounter ? "counters with MAGIC SURGE!" : "uses MAGIC SURGE!"
        const detail = `Round ${round}: ${actor.name} ${magicVerb}${heavyMsg} ${damage} DMG${affinityMsg}`
        return {
          actorHp,
          targetHp,
          detail,
          event: {
            round,
            side,
            kind: 'magic' as CombatEventKind,
            damage,
            crit,
            magic: true,
            superEffective,
            counter: isCounter,
            affinityMultiplier,
            message: detail,
          },
        }
      }

      const actionVerb = isCounter ? "counter" : "hit"
      const detail = `Round ${round}: ${actor.name} ${actionVerb}${msg}${heavyMsg} ${damage} DMG${affinityMsg}`
      return {
        actorHp,
        targetHp,
        detail,
        event: {
          round,
          side,
          kind: (crit ? 'crit' : 'hit') as CombatEventKind,
          damage,
          crit,
          magic: false,
          superEffective,
          counter: isCounter,
          affinityMultiplier,
          message: detail,
        },
      }
    }

    const missVerb = isCounter ? "missed counter!" : "missed!"
    const detail = `Round ${round}: ${actor.name} ${missVerb}`
    return {
      actorHp,
      targetHp,
      detail,
      event: {
        round,
        side,
        kind: 'miss' as CombatEventKind,
        damage: 0,
        crit: false,
        magic: false,
        superEffective: false,
        counter: isCounter,
        affinityMultiplier,
        message: detail,
      },
    }
  }

  const applyBossRegeneration = (round: number) => {
    if (!bossPatternsEnabled || defenderHp <= 0) return
    const phase = getBossHpPhase(defenderHp, bossMaxHp)
    const resolution = resolveBossRegeneration(bossPatternState, phase, defenderHp, bossMaxHp)
    bossPatternState = resolution.state
    if (resolution.regenerated <= 0) return
    defenderHp = resolution.hp
    const message = `Round ${round}: ${defender.name} REGENERATES ${resolution.regenerated} HP!`
    record(message, {
      round,
      side: 'defender',
      kind: 'heal',
      damage: 0,
      crit: false,
      magic: false,
      superEffective: false,
      counter: false,
      affinityMultiplier: 1,
      message,
    })
  }

  const resolveDefenderStrike = (round: number, isCounter: boolean) => {
    if (!bossPatternsEnabled) {
      const strike = resolveAttack(defender, target, intruder, defenderHp, attackerHp, round, isCounter, getAffinity(defenderWeapon, attackerArchetype), 'defender')
      defenderHp = strike.actorHp
      attackerHp = strike.targetHp
      record(strike.detail, strike.event)
      return
    }

    const phase = getBossHpPhase(defenderHp, bossMaxHp)
    const attack = rollBossAttack(phase, rng())
    if (attack.windUp) {
      const message = `Round ${round}: ${defender.name} winds up a heavier blow...`
      record(message, {
        round,
        side: 'defender',
        kind: 'windup',
        damage: 0,
        crit: false,
        magic: false,
        superEffective: false,
        counter: isCounter,
        affinityMultiplier: 1,
        message,
      })
      return
    }

    const patternMultiplier = getBossAttackDamageMultiplier(phase, attack.kind)
    const strike = resolveAttack(defender, target, intruder, defenderHp, attackerHp, round, isCounter, getAffinity(defenderWeapon, attackerArchetype), 'defender', patternMultiplier)
    defenderHp = strike.actorHp
    attackerHp = strike.targetHp
    record(strike.detail, strike.event)
  }

  const rescueAttacker = () => {
    if (!guaranteedAttackerWin || attackerHp > 0) return
    attackerHp = 1
    const lastEvent = events[events.length - 1]
    if (lastEvent) lastEvent.attackerHp = 1
    const lastSnapshot = timeline[timeline.length - 1]
    if (lastSnapshot) lastSnapshot.attackerHp = 1
  }

  while (attackerHp > 0 && defenderHp > 0 && rounds < COMBAT_BALANCE.roundLimit) {
    rounds++

    const initiativeChance = COMBAT_BALANCE.initiative.baseChance +
      ((intruder.speed - target.speed) * COMBAT_BALANCE.initiative.speedWeight)
    const attackerFirst = rng() < clamp(
      initiativeChance,
      COMBAT_BALANCE.initiative.minChance,
      COMBAT_BALANCE.initiative.maxChance
    )

    if (attackerFirst) {
      const attackerStrike = resolveAttack(attacker, intruder, target, attackerHp, defenderHp, rounds, false, getAffinity(attackerWeapon, defenderArchetype), 'attacker')
      attackerHp = attackerStrike.actorHp
      defenderHp = attackerStrike.targetHp
      record(attackerStrike.detail, attackerStrike.event)
      applyBossRegeneration(rounds)

      if (defenderHp <= 0) break

      resolveDefenderStrike(rounds, true)
      rescueAttacker()
    } else {
      resolveDefenderStrike(rounds, false)
      rescueAttacker()

      if (attackerHp <= 0) break

      const attackerStrike = resolveAttack(attacker, intruder, target, attackerHp, defenderHp, rounds, true, getAffinity(attackerWeapon, attackerArchetype), 'attacker')
      attackerHp = attackerStrike.actorHp
      defenderHp = attackerStrike.targetHp
      record(attackerStrike.detail, attackerStrike.event)
      applyBossRegeneration(rounds)
    }

    // Wall-clock safety break only for non-deterministic runs. Seeded /
    // injected-RNG fights are bounded by `roundLimit` alone so they replay
    // bit-for-bit identically.
    if (!deterministic) {
      const elapsed = Date.now() - startTime
      if (elapsed >= GAME_RULES.COMBAT.MAX_DURATION_MS) {
        break
      }
    }
  }

  let winner: CombatResult['winner']
  if (attackerHp <= 0 && defenderHp <= 0) {
    winner = 'attacker'
    const message = `${attacker.name} gagne (KO simultané) !`
    record(message, summaryEvent(rounds, 'ko', message))
  } else if (attackerHp <= 0) {
    winner = 'defender'
    const message = `${defender.name} gagne !`
    record(message, summaryEvent(rounds, 'ko', message))
  } else if (defenderHp <= 0) {
    winner = 'attacker'
    const message = `${attacker.name} gagne !`
    record(message, summaryEvent(rounds, 'ko', message))
  } else if (rounds >= COMBAT_BALANCE.roundLimit) {
    winner = 'draw'
    const message = "Limite de rounds atteinte !"
    record(message, summaryEvent(rounds, 'timeout', message))
  } else {
    if (attackerHp > defenderHp) {
      winner = 'attacker'
      const message = `${attacker.name} gagne (timeout, reason: timeout_cap) !`
      record(message, summaryEvent(rounds, 'timeout', message))
    } else if (defenderHp > attackerHp) {
      winner = 'defender'
      const message = `${defender.name} gagne (timeout, reason: timeout_cap) !`
      record(message, summaryEvent(rounds, 'timeout', message))
    } else {
      winner = 'draw'
      const message = "Timeout - Match nul ! (reason: timeout_cap)"
      record(message, summaryEvent(rounds, 'draw', message))
    }
  }

  if (guaranteedAttackerWin && winner !== 'attacker') {
    winner = 'attacker'
    defenderHp = 0
    const message = `${attacker.name} gagne (entraînement) !`
    record(message, summaryEvent(rounds, 'ko', message))
  }

  return {
    winner,
    rounds,
    details,
    timeline,
    events
  }
}

function summaryEvent(
  round: number,
  kind: CombatEventKind,
  message: string
): Omit<CombatEvent, 'attackerHp' | 'defenderHp'> {
  return {
    round,
    side: 'system',
    kind,
    damage: 0,
    crit: false,
    magic: false,
    superEffective: false,
    counter: false,
    affinityMultiplier: 1,
    message,
  }
}
