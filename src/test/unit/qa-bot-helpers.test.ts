import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  getXpRequiredForNextLevel as getGameXpRequiredForNextLevel,
  getTotalXpForLevel as getGameTotalXpForLevel,
} from '../../utils/xpUtils'
import { GAME_RULES } from '../../config/gameRules'
import {
  COMBAT_SPEED_STORAGE_KEY,
  COMBAT_SPEED_OPTIONS,
  isCombatSpeed,
  parseCombatSpeed,
  parseCombatSpeedText,
  getCombatSpeedFromStorageRaw,
  nextCombatSpeed,
  COMBAT_SPEED_TOGGLE_SELECTOR,
  COMBAT_SPEED_SETTINGS_SELECTOR,
  SITE_DOWN_ERROR_PREFIX,
  isSiteDownStatus,
  looksLikeErrorPage,
  hasGameContent,
  buildSiteDownMessage,
  buildSiteDownBodyMessage,
  throwIfSiteDownResponse,
  throwIfErrorPageBody,
  classifyRunError,
  QA_CHARACTER_TYPE_FRESH,
  QA_CHARACTER_TYPE_PERSISTENT,
  resolveReusableDailyCharacter,
  shouldReplaceExhaustedCharacter,
  isQaRunFailed,
  classifyQaRunErrors,
  isRunDataComplete,
  getXpRequiredForNextLevel,
  getTotalXpForLevel,
  parseProgressionCurve,
  parseAscensionLevel,
  parseResultXpPopup,
  selectFleetMember,
  FLEET_REHAB_STALE_MS,
  resolvePersistentCharacter,
  QA_FLEET_RESEED_GRACE_HOURS,
  shouldForcePersistentReset,
  resolveShopCohort,
  isPurchaseWithinBudget,
  isFleetMemberInBand,
  resolveFleetBandViolation,
  resolveFleetRunBandViolation,
  resolveRunCohort,
  resolveRunCohortName,
  QA_COHORT_CONTRACT_VERSION,
  QA_COHORT_CONTRACT_DATE,
  OVERLAY_DISMISS_NONE,
  OVERLAY_DISMISS_RETURN_RITUAL,
  OVERLAY_DISMISS_INVENTORY,
  OVERLAY_DISMISS_COMBAT,
  RETRO_MODAL_DISMISS_NONE,
  RETRO_MODAL_DISMISS_PRIMARY_BUTTON,
  RETRO_MODAL_DISMISS_BACKDROP,
  resolveOverlayDismissTarget,
  resolveRetroModalDismissAction,
  TRAINING_OPPONENT_NAME,
  isTrainingOpponentName,
  pickShopAttemptIndex,
  MAX_DAILY_FIGHTS,
  resolveFightBudget,
} from '../../utils/qa-bot-helpers'

describe('qa-bot-helpers combat speed', () => {
  describe('constants', () => {
    it('exports correct storage key', () => {
      expect(COMBAT_SPEED_STORAGE_KEY).toBe('bitbrawler_combat_speed')
    })
    it('exports options [1,2,4]', () => {
      expect(COMBAT_SPEED_OPTIONS).toEqual([1, 2, 4])
    })
    it('exports toggle selectors', () => {
      expect(COMBAT_SPEED_TOGGLE_SELECTOR).toBe('.combat-speed-toggle')
      expect(COMBAT_SPEED_SETTINGS_SELECTOR).toBe('[role="radiogroup"][aria-label="Combat speed"]')
    })
  })

  describe('isCombatSpeed', () => {
    it('returns true for 1, 2 and 4', () => {
      expect(isCombatSpeed(1)).toBe(true)
      expect(isCombatSpeed(2)).toBe(true)
      expect(isCombatSpeed(4)).toBe(true)
    })
    it('returns false for other numbers', () => {
      expect(isCombatSpeed(0)).toBe(false)
      expect(isCombatSpeed(3)).toBe(false)
      expect(isCombatSpeed(null)).toBe(false)
      expect(isCombatSpeed('2')).toBe(false)
      expect(isCombatSpeed(undefined)).toBe(false)
    })
  })

  describe('parseCombatSpeed', () => {
    it('returns 1, 2 or 4 when valid', () => {
      expect(parseCombatSpeed(1)).toBe(1)
      expect(parseCombatSpeed(2)).toBe(2)
      expect(parseCombatSpeed(4)).toBe(4)
    })
    it('returns null for invalid', () => {
      expect(parseCombatSpeed(0)).toBeNull()
      expect(parseCombatSpeed(3)).toBeNull()
      expect(parseCombatSpeed(null)).toBeNull()
      expect(parseCombatSpeed('1')).toBeNull()
    })
  })

  describe('parseCombatSpeedText', () => {
    it('parses x1, x2 and x4 variants', () => {
      expect(parseCombatSpeedText('x1')).toBe(1)
      expect(parseCombatSpeedText('x2')).toBe(2)
      expect(parseCombatSpeedText('x4')).toBe(4)
      expect(parseCombatSpeedText('⏩ x1')).toBe(1)
      expect(parseCombatSpeedText('⏩ x2')).toBe(2)
      expect(parseCombatSpeedText('»» x4 »»')).toBe(4)
      expect(parseCombatSpeedText('COMBAT SPEED x2')).toBe(2)
    })
    it('is case-insensitive and tolerant of spaces', () => {
      expect(parseCombatSpeedText('X1')).toBe(1)
      expect(parseCombatSpeedText('x 2')).toBe(2)
    })
    it('returns null for no match', () => {
      expect(parseCombatSpeedText('no speed')).toBeNull()
      expect(parseCombatSpeedText('')).toBeNull()
      expect(parseCombatSpeedText('x3')).toBeNull()
      expect(parseCombatSpeedText('x5')).toBeNull()
    })
  })

  describe('getCombatSpeedFromStorageRaw', () => {
    it('parses valid JSON stored values', () => {
      expect(getCombatSpeedFromStorageRaw('1')).toBe(1)
      expect(getCombatSpeedFromStorageRaw('2')).toBe(2)
      expect(getCombatSpeedFromStorageRaw('4')).toBe(4)
      expect(getCombatSpeedFromStorageRaw(JSON.stringify(1))).toBe(1)
      expect(getCombatSpeedFromStorageRaw(JSON.stringify(2))).toBe(2)
      expect(getCombatSpeedFromStorageRaw(JSON.stringify(4))).toBe(4)
    })
    it('falls back to 1 for null/invalid', () => {
      expect(getCombatSpeedFromStorageRaw(null)).toBe(1)
      expect(getCombatSpeedFromStorageRaw('')).toBe(1)
      expect(getCombatSpeedFromStorageRaw('3')).toBe(1)
      expect(getCombatSpeedFromStorageRaw('invalid')).toBe(1)
      expect(getCombatSpeedFromStorageRaw(JSON.stringify(3))).toBe(1)
    })
  })

  describe('nextCombatSpeed', () => {
    it('cycles 1 -> 2 -> 4 -> 1', () => {
      expect(nextCombatSpeed(1)).toBe(2)
      expect(nextCombatSpeed(2)).toBe(4)
      expect(nextCombatSpeed(4)).toBe(1)
    })
    it('falls back to 1 for invalid input', () => {
      expect(nextCombatSpeed(3 as unknown as number)).toBe(1)
      expect(nextCombatSpeed(null as unknown as number)).toBe(1)
    })
  })

  describe('SITE_DOWN fail-fast (#1121)', () => {
    it('exposes SITE_DOWN prefix constant', () => {
      expect(SITE_DOWN_ERROR_PREFIX).toBe('SITE_DOWN')
    })
    it('isSiteDownStatus flags 4xx/5xx only', () => {
      expect(isSiteDownStatus(402)).toBe(true)
      expect(isSiteDownStatus(500)).toBe(true)
      expect(isSiteDownStatus(200)).toBe(false)
      expect(isSiteDownStatus(302)).toBe(false)
      expect(isSiteDownStatus(null)).toBe(false)
      expect(isSiteDownStatus(undefined)).toBe(false)
    })
    it('buildSiteDownMessage formats HTTP status and url', () => {
      expect(buildSiteDownMessage(402, 'https://bitbrawler.pages.dev/login')).toBe(
        'SITE_DOWN: HTTP 402 on https://bitbrawler.pages.dev/login'
      )
    })
    it('buildSiteDownBodyMessage mentions error page and url', () => {
      const msg = buildSiteDownBodyMessage('https://bitbrawler.pages.dev/login')
      expect(msg).toContain('SITE_DOWN')
      expect(msg).toContain('https://bitbrawler.pages.dev/login')
    })
    it('throwIfSiteDownResponse throws SITE_DOWN on 402 without touching locators', () => {
      const response = { status: () => 402 }
      expect(() => throwIfSiteDownResponse(response, 'https://bitbrawler.pages.dev/login')).toThrow(
        /SITE_DOWN: HTTP 402/
      )
    })
    it('throwIfSiteDownResponse passes through on 200 and null response', () => {
      expect(() => throwIfSiteDownResponse({ status: () => 200 }, 'https://x/login')).not.toThrow()
      expect(() => throwIfSiteDownResponse(null, 'https://x/login')).not.toThrow()
      expect(() => throwIfSiteDownResponse(undefined, 'https://x/login')).not.toThrow()
    })
    it('looksLikeErrorPage detects billing and hosting-error markers', () => {
      expect(looksLikeErrorPage('402 Payment Required')).toBe(true)
      expect(looksLikeErrorPage('Deployment Protection active')).toBe(true)
      // Cloudflare Pages : la Function idle peut mourir avec un "error code:
      // 1101" que rien d'autre dans la page ne signale.
      expect(looksLikeErrorPage('error code: 1101')).toBe(true)
      expect(looksLikeErrorPage('DEPLOYMENT_DISABLED')).toBe(true)
      expect(looksLikeErrorPage('ENTER ARENA LOGIN')).toBe(false)
      expect(looksLikeErrorPage('')).toBe(false)
    })
    it('hasGameContent detects game markers', () => {
      expect(hasGameContent('BATTLE ENERGY AUTO MODE')).toBe(true)
      expect(hasGameContent('ENTER ARENA')).toBe(true)
      expect(hasGameContent('402 Payment Required')).toBe(false)
    })
    it('throwIfErrorPageBody throws only on error page without game content', () => {
      expect(() =>
        throwIfErrorPageBody('402 Payment Required', 'https://x/login', false)
      ).toThrow(/SITE_DOWN/)
      expect(() =>
        throwIfErrorPageBody('402 Payment Required ENTER ARENA', 'https://x/login', true)
      ).not.toThrow()
      expect(() => throwIfErrorPageBody('BATTLE ENERGY', 'https://x/login', true)).not.toThrow()
    })
    it('classifyRunError distinguishes site_down from flaky_locator', () => {
      expect(classifyRunError('SITE_DOWN: HTTP 402 on https://x')).toBe('site_down')
      expect(classifyRunError('locator.waitFor: Timeout 10000ms exceeded input[type="text"]')).toBe(
        'flaky_locator'
      )
      expect(classifyRunError('Fight 1: timeout waiting for result')).toBe('other')
    })
  })

  describe('runRecord combat_speed field', () => {
    it('captures combat_speed in record shape', () => {
      const runRecord: { combat_speed: number } = { combat_speed: 2 }
      expect(runRecord.combat_speed).toBe(2)
      expect([1, 2]).toContain(runRecord.combat_speed)
    })
    it('defaults to 1 when toggle absent (fallback)', () => {
      const fallback = getCombatSpeedFromStorageRaw(null)
      expect(fallback).toBe(1)
    })
  })
})

describe('qa-bot-helpers fresh day character reuse (#1241)', () => {
  describe('character type constants', () => {
    it('exposes fresh and persistent character types', () => {
      expect(QA_CHARACTER_TYPE_FRESH).toBe('fresh')
      expect(QA_CHARACTER_TYPE_PERSISTENT).toBe('persistent')
    })
  })

  describe('resolveReusableDailyCharacter', () => {
    it('reuses the same-day fresh fighter even when its energy is exhausted', () => {
      expect(resolveReusableDailyCharacter({
        run: '2026-10-19',
        character: 'QA-FRESH-4821',
        character_type: 'fresh',
        exhausted: true,
      }, '2026-10-19')).toBe('QA-FRESH-4821')
    })

    it('does not reuse a fresh fighter from a previous day', () => {
      expect(resolveReusableDailyCharacter({
        run: '2026-10-18',
        character: 'QA-FRESH-4821',
        character_type: 'fresh',
        exhausted: false,
      }, '2026-10-19')).toBeNull()
    })

    it('never reuses a persistent fighter on a fresh day', () => {
      expect(resolveReusableDailyCharacter({
        run: '2026-10-19',
        character: 'QA-PERSIST',
        character_type: 'persistent',
        exhausted: false,
      }, '2026-10-19')).toBeNull()
    })

    it('does not reuse legacy state without character_type', () => {
      expect(resolveReusableDailyCharacter({
        run: '2026-10-19',
        character: 'LEGACY-FIGHTER',
        exhausted: false,
      }, '2026-10-19')).toBeNull()
    })

    it('returns null for missing or invalid state', () => {
      expect(resolveReusableDailyCharacter(null, '2026-10-19')).toBeNull()
      expect(resolveReusableDailyCharacter(undefined, '2026-10-19')).toBeNull()
      expect(resolveReusableDailyCharacter({}, '2026-10-19')).toBeNull()
      expect(resolveReusableDailyCharacter({ run: '2026-10-19', character: '', character_type: 'fresh' }, '2026-10-19')).toBeNull()
    })
  })

  describe('shouldReplaceExhaustedCharacter', () => {
    it('keeps the fresh fighter across runs (idle/lootbox observation only)', () => {
      expect(shouldReplaceExhaustedCharacter('fresh')).toBe(false)
    })

    it('keeps the persistent fighter across runs', () => {
      expect(shouldReplaceExhaustedCharacter('persistent')).toBe(false)
    })

    it('replaces legacy daily fighters without a long-lived character type', () => {
      expect(shouldReplaceExhaustedCharacter(null)).toBe(true)
      expect(shouldReplaceExhaustedCharacter(undefined)).toBe(true)
      expect(shouldReplaceExhaustedCharacter('other')).toBe(true)
    })
  })
})

describe('qa-bot-helpers progression curve (#1283)', () => {
  it('mirrors the game XP curve constants', () => {
    expect(getXpRequiredForNextLevel(1)).toBe(120)
    expect(getXpRequiredForNextLevel(2)).toBe(376)
    expect(getXpRequiredForNextLevel(5)).toBe(1707)
    expect(getTotalXpForLevel(1)).toBe(0)
    expect(getTotalXpForLevel(5)).toBe(2412)
  })

  it('parses the ExperienceBar text into level, total XP, next threshold and percent', () => {
    expect(parseProgressionCurve('42 / 189 XP', 3)).toEqual({
      level: 3,
      total_xp: 496 + 42,
      xp_for_next: 189,
      percent: 22.2,
    })
  })

  it('rounds the percentage to one decimal', () => {
    expect(parseProgressionCurve('21 / 189 XP', 3)?.percent).toBe(11.1)
  })

  it('returns null when the level is unknown', () => {
    expect(parseProgressionCurve('42 / 189 XP', null)).toBeNull()
  })

  it('returns null for the MAX LEVEL display', () => {
    expect(parseProgressionCurve('MAX LEVEL', 99)).toBeNull()
  })

  it('parses the ascension level exposed by the arena character display', () => {
    expect(parseAscensionLevel('0')).toBe(0)
    expect(parseAscensionLevel('7')).toBe(7)
    expect(parseAscensionLevel(10)).toBe(10)
  })

  it('returns null for a missing or invalid ascension level', () => {
    expect(parseAscensionLevel(null)).toBeNull()
    expect(parseAscensionLevel(undefined)).toBeNull()
    expect(parseAscensionLevel('')).toBeNull()
    expect(parseAscensionLevel('max')).toBeNull()
    expect(parseAscensionLevel('-2')).toBeNull()
    expect(parseAscensionLevel('3.5')).toBe(3)
  })

  it('returns null when the text has no XP bar pattern', () => {
    expect(parseProgressionCurve('', 3)).toBeNull()
    expect(parseProgressionCurve('BATTLE ENERGY 5/5 AVAILABLE', 3)).toBeNull()
  })

  it('returns null when the next-level threshold is zero', () => {
    expect(parseProgressionCurve('0 / 0 XP', 3)).toBeNull()
  })

  it('clamps the percentage to 100', () => {
    expect(parseProgressionCurve('250 / 189 XP', 3)?.percent).toBe(100)
  })
})

describe('qa-bot-helpers XP curve sync with xpUtils (#1290)', () => {
  const levels = Array.from({ length: 99 }, (_, index) => index + 1)

  it('mirrors getXpRequiredForNextLevel for levels 1 to 99', () => {
    const mismatches = levels
      .filter((level) => getXpRequiredForNextLevel(level) !== getGameXpRequiredForNextLevel(level))
      .map((level) => ({
        level,
        qa: getXpRequiredForNextLevel(level),
        game: getGameXpRequiredForNextLevel(level),
      }))

    expect(mismatches).toEqual([])
  })

  it('mirrors getTotalXpForLevel for levels 1 to 99', () => {
    const mismatches = levels
      .filter((level) => getTotalXpForLevel(level) !== getGameTotalXpForLevel(level))
      .map((level) => ({
        level,
        qa: getTotalXpForLevel(level),
        game: getGameTotalXpForLevel(level),
      }))

    expect(mismatches).toEqual([])
  })

  it('locks Infinity for the next-level requirement at max level', () => {
    expect(getXpRequiredForNextLevel(99)).toBe(Infinity)
    expect(getGameXpRequiredForNextLevel(99)).toBe(Infinity)
  })
})

describe('qa-bot-helpers result XP popup (#1312, #1716)', () => {
  it('returns null when a boss defeat popup says BOSS REMAINS', () => {
    expect(parseResultXpPopup('BOSS REMAINS')).toBeNull()
    expect(parseResultXpPopup('  Boss remains  ')).toBeNull()
  })

  it('reads the result popup XP instead of a stale arena popup', () => {
    const staleArenaPopup = '+574 XP'
    const resultPopup = '+160 XP'
    expect(staleArenaPopup).toContain('+574 XP')
    expect(parseResultXpPopup(resultPopup)).toBe(160)
  })

  it('parses +N XP with the fallback regex inside surrounding text', () => {
    expect(parseResultXpPopup('+246 XP')).toBe(246)
    expect(parseResultXpPopup('+0 XP')).toBe(0)
    expect(parseResultXpPopup('X +120 XP')).toBe(120)
    expect(parseResultXpPopup('+120 XP BONUS')).toBe(120)
    expect(parseResultXpPopup('+120')).toBeNull()
    expect(parseResultXpPopup('BATTLE ENERGY 5/5')).toBeNull()
  })

  it('returns null when the popup text is missing', () => {
    expect(parseResultXpPopup('')).toBeNull()
    expect(parseResultXpPopup('   ')).toBeNull()
    expect(parseResultXpPopup(null)).toBeNull()
    expect(parseResultXpPopup(undefined)).toBeNull()
  })
})

describe('qa-bot-helpers training opponent (#2028)', () => {
  it('reconnaît le nom du training bot, casse et espaces tolérés', () => {
    expect(TRAINING_OPPONENT_NAME).toBe('TRAINING BOT')
    expect(isTrainingOpponentName('TRAINING BOT')).toBe(true)
    expect(isTrainingOpponentName('  training   bot ')).toBe(true)
  })

  it('ne confond pas un joueur dont le nom contient training', () => {
    expect(isTrainingOpponentName('TrainingBot99')).toBe(false)
    expect(isTrainingOpponentName('TRAINING BOT X')).toBe(false)
    expect(isTrainingOpponentName('TRAINING')).toBe(false)
  })

  it('refuse les valeurs absentes ou vides', () => {
    expect(isTrainingOpponentName(null)).toBe(false)
    expect(isTrainingOpponentName(undefined)).toBe(false)
    expect(isTrainingOpponentName('')).toBe(false)
  })
})

describe('qa-bot-helpers isRunDataComplete (#1387 Phase 2.3)', () => {
  const complete = {
    character: 'QA-FRESH',
    initial_level: 2,
    final_stats: { level: 3, xp: 150, wins: 3, losses: 0 },
    fights: [{ result: 'victory' as const, xp: 50 }],
  }

  it('returns true for a run with fights + initial_level + final_stats.level', () => {
    expect(isRunDataComplete(complete)).toBe(true)
  })

  it('returns false when there are no fights', () => {
    expect(isRunDataComplete({ ...complete, fights: [] })).toBe(false)
    expect(isRunDataComplete({ ...complete, fights: null })).toBe(false)
  })

  it('returns false when the character name is missing', () => {
    expect(isRunDataComplete({ ...complete, character: '' })).toBe(false)
    expect(isRunDataComplete({ ...complete, character: null })).toBe(false)
  })

  it('returns false when initial_level is missing or not a finite number', () => {
    expect(isRunDataComplete({ ...complete, initial_level: null })).toBe(false)
    expect(isRunDataComplete({ ...complete, initial_level: undefined })).toBe(false)
  })

  it('returns false when final_stats or final_stats.level is missing', () => {
    expect(isRunDataComplete({ ...complete, final_stats: null })).toBe(false)
    expect(isRunDataComplete({ ...complete, final_stats: { level: null } })).toBe(false)
  })

  it('returns false for null/undefined records', () => {
    expect(isRunDataComplete(null)).toBe(false)
    expect(isRunDataComplete(undefined)).toBe(false)
  })
})

describe('qa-bot-helpers isQaRunFailed (#1387 Phase 2.2)', () => {
  it('returns true when the run recorded errors', () => {
    expect(isQaRunFailed({ errors: ['some error'] })).toBe(true)
  })

  it('returns true when the run produced no fights', () => {
    expect(isQaRunFailed({ errors: [], fights: [] })).toBe(true)
    expect(isQaRunFailed({})).toBe(true)
  })

  it('returns false when the run has fights and no errors', () => {
    expect(isQaRunFailed({ errors: [], fights: [{ result: 'victory', xp: 10 }] })).toBe(false)
  })

  it('returns false for null/undefined records', () => {
    expect(isQaRunFailed(null)).toBe(false)
  })
})

describe('qa-bot-helpers classifyQaRunErrors (#1387 Phase 2.1)', () => {
  it('returns [] when the record has no errors or is nullish', () => {
    expect(classifyQaRunErrors({ errors: [] })).toEqual([])
    expect(classifyQaRunErrors(null)).toEqual([])
    expect(classifyQaRunErrors({})).toEqual([])
  })

  it('classifies timeout, connection, login, site-down and browser patterns', () => {
    const patterns = classifyQaRunErrors({
      errors: [
        'waiting for locator("button").first() timed out',
        'fetch failed',
        'Login required — please log in again',
        'SITE_DOWN: HTTP 502 on https://bitbrawler.pages.dev',
        'waitFor locator selector timeout',
      ],
    })
    expect(patterns).toEqual(['browser_error', 'connection_error', 'login_failure', 'site_down', 'timeout'])
  })

  it('falls back to ["other"] for unmatched errors', () => {
    expect(classifyQaRunErrors({ errors: ['something unexpected'] })).toEqual(['other'])
    expect(classifyQaRunErrors({ errors: [''] })).toEqual(['other'])
  })
})

describe('qa-bot-helpers resolvePersistentCharacter (#1407)', () => {
  const now = new Date('2026-11-23T12:00:00.000Z')

  it('reads persistent_generation and persistent_created_at first', () => {
    const result = resolvePersistentCharacter(
      {
        persistent_generation: 2,
        generation: 1,
        persistent_created_at: '2026-11-01T00:00:00.000Z',
        created_at: '2026-10-01T00:00:00.000Z',
      },
      now,
      'QA-PERSIST',
    )
    expect(result).toEqual({
      name: 'QA-PERSI-3',
      generation: 2,
      createdAt: '2026-11-01T00:00:00.000Z',
      reset: false,
      bootstrapLevel: null,
    })
  })

  it('falls back to generation and created_at for fleet members', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 1,
        created_at: '2026-11-10T00:00:00.000Z',
      },
      now,
      'QA-END',
    )
    expect(result).toEqual({
      name: 'QA-END-2',
      generation: 1,
      createdAt: '2026-11-10T00:00:00.000Z',
      reset: false,
      bootstrapLevel: null,
    })
  })

  it('does not reset a member below its minLevel even when reset_ready is true', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: '2026-11-10T00:00:00.000Z',
        persistent_reset_ready: true,
        level: 2,
      },
      now,
      'QA-END',
      30,
    )
    expect(result.reset).toBe(false)
    expect(result.generation).toBe(0)
    expect(result.name).toBe('QA-END')
  })

  it('does not reset a member below its minLevel even when age is exceeded', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 1,
        created_at: '2020-01-01T00:00:00.000Z',
        level: 5,
      },
      now,
      'QA-END',
      30,
    )
    expect(result.reset).toBe(false)
    expect(result.generation).toBe(1)
    expect(result.name).toBe('QA-END-2')
  })

  it('resets when reset_ready is true and level is at or above minLevel', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 1,
        created_at: '2026-11-10T00:00:00.000Z',
        persistent_reset_ready: true,
        level: 35,
      },
      now,
      'QA-END',
      30,
    )
    expect(result.reset).toBe(true)
    expect(result.generation).toBe(2)
    expect(result.name).toBe('QA-END-3')
    expect(result.createdAt).toBeNull()
  })

  it('resets when age is exceeded and minLevel is not violated', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: '2020-01-01T00:00:00.000Z',
        level: 30,
      },
      now,
      'QA-END',
      30,
    )
    expect(result.reset).toBe(true)
    expect(result.generation).toBe(1)
  })

  it('amorce une génération neuve au plancher de sa bande (#2044)', () => {
    const result = resolvePersistentCharacter({}, now, 'QA-MID', 15, 25)
    expect(result.bootstrapLevel).toBeGreaterThanOrEqual(15)
    expect(result.bootstrapLevel).toBeLessThanOrEqual(25)
  })

  it('ne touche pas au bootstrap d un membre déjà dans sa bande (#2044)', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: '2026-11-10T00:00:00.000Z',
        level: 20,
      },
      now,
      'QA-MID',
      15,
      25,
    )
    expect(result.reset).toBe(false)
    expect(result.bootstrapLevel).toBeNull()
  })

  it('garde le reset au-dessus de maxLevel et amorce la nouvelle génération (#2044)', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 2,
        created_at: '2026-11-20T12:00:00.000Z',
        level: 20,
      },
      now,
      'QA-FRESH',
      1,
      5,
    )
    expect(result.reset).toBe(true)
    expect(result.name).toBe('QA-FRESH-4')
    expect(result.bootstrapLevel).toBeNull()
  })

  it('garde le reset needs_reseed et amorce la nouvelle génération (#2044)', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: '2026-12-11T09:00:00.000Z',
        level: 3,
        needs_reseed: true,
      },
      now,
      'QA-MID',
      15,
      25,
    )
    expect(result.reset).toBe(true)
    expect(result.generation).toBe(1)
    expect(result.bootstrapLevel).toBe(15)
  })

  it('amorce un membre sous sa bande sans le resetter pour stopper les violations (#2088)', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: '2026-11-23T10:00:00.000Z',
        level: 6,
      },
      now,
      'QA-MID',
      15,
      25,
    )
    expect(result.reset).toBe(false)
    expect(result.bootstrapLevel).toBe(15)
  })
})

describe('qa-bot-helpers reseed des membres hors bande (#1864)', () => {
  const now = new Date('2026-12-11T12:00:00.000Z')

  it('expose une grâce de 6h avant de reseeder un membre au-dessus de sa bande', () => {
    expect(QA_FLEET_RESEED_GRACE_HOURS).toBe(6)
  })

  it('ne reset plus un membre sous sa bande depuis plus de 6h (QA-END 18/30) (#2036)', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 1,
        created_at: '2026-11-23T12:00:00.000Z',
        level: 18,
      },
      now,
      'QA-END',
      30,
      99,
    )
    expect(result.reset).toBe(false)
    expect(result.generation).toBe(1)
    expect(result.name).toBe('QA-END-2')
  })

  it('ne reset plus un membre retombé sous sa bande (QA-MID 1/15) (#2036)', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: '2026-12-01T12:00:00.000Z',
        level: 1,
        band_violation: { member: 'QA-MID', level: 1, minLevel: 15, maxLevel: 25 },
      },
      now,
      'QA-MID',
      15,
      25,
    )
    expect(result.reset).toBe(false)
    expect(result.generation).toBe(0)
    expect(result.name).toBe('QA-MID')
  })

  it('reset un membre au-dessus de maxLevel (QA-FRESH 20/5)', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 2,
        created_at: '2026-11-23T12:00:00.000Z',
        level: 20,
      },
      now,
      'QA-FRESH',
      1,
      5,
    )
    expect(result.reset).toBe(true)
    expect(result.name).toBe('QA-FRESH-4')
  })

  it('ne reset pas un membre créé il y a moins de 6h sous minLevel', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: '2026-12-11T09:00:00.000Z',
        level: 3,
      },
      now,
      'QA-MID',
      15,
      25,
    )
    expect(result.reset).toBe(false)
    expect(result.generation).toBe(0)
  })

  it('reset dès que needs_reseed est posé, même sans bande ni ancienneté', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: '2026-12-11T09:00:00.000Z',
        level: 3,
        needs_reseed: true,
      },
      now,
      'QA-FRESH',
      1,
      5,
    )
    expect(result.reset).toBe(true)
    expect(result.generation).toBe(1)
    expect(result.createdAt).toBeNull()
  })

  it('garde le comportement #1323 du persistant legacy sans maxLevel, même juste avant le boss lvl 30', () => {
    const result = resolvePersistentCharacter(
      {
        persistent_generation: 2,
        persistent_created_at: '2026-11-01T00:00:00.000Z',
        persistent_reset_ready: true,
        level: 29,
      },
      now,
      'QA-PERSIST',
      30,
    )
    expect(result.reset).toBe(false)
    expect(result.name).toBe('QA-PERSI-3')
    expect(shouldForcePersistentReset(29, 36, 2)).toBe(false)
    expect(shouldForcePersistentReset(34, 36, 2)).toBe(true)
  })
})

describe('qa-bot-helpers needs_reseed (#1881, #2036)', () => {
  const now = new Date('2026-12-11T12:00:00.000Z')

  it('reseed quand needs_reseed est posé, même avec un personnage existant (#2036)', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: '2026-12-11T09:00:00.000Z',
        level: 3,
        character: 'QA-MID',
        needs_reseed: true,
      },
      now,
      'QA-MID',
      15,
      25,
    )
    expect(result.reset).toBe(true)
    expect(result.generation).toBe(1)
    expect(result.name).toBe('QA-MID-2')
    expect(result.createdAt).toBeNull()
  })

  it('reseed immédiatement un abandon de bootstrap sans personnage', () => {
    const result = resolvePersistentCharacter(
      {
        generation: 0,
        created_at: null,
        level: 3,
        character: null,
        needs_reseed: true,
      },
      now,
      'QA-MID',
      15,
      25,
    )
    expect(result.reset).toBe(true)
    expect(result.generation).toBe(1)
    expect(result.name).toBe('QA-MID-2')
  })
})

describe('qa-bot-helpers flotte sous bande (#2036)', () => {
  const dayMs = 24 * 60 * 60 * 1000
  const start = new Date('2026-12-01T00:00:00.000Z')

  it('simule 7 jours de runs sous bande : au plus un incrément de génération, pas un par run', () => {
    interface FleetSimState {
      generation: number
      created_at: string
      level: number
      character: string
      needs_reseed: boolean
      band_violation: { member: string; level: number; minLevel: number; maxLevel: number } | null
    }
    let state: FleetSimState = {
      generation: 0,
      created_at: start.toISOString(),
      level: 1,
      character: 'QA-END',
      needs_reseed: false,
      band_violation: null,
    }
    for (let run = 0; run < 14; run += 1) {
      const runNow = new Date(start.getTime() + (run / 2) * dayMs)
      const result = resolvePersistentCharacter(state, runNow, 'QA-END', 30, 99)
      if (result.reset) {
        state = {
          ...state,
          generation: result.generation,
          created_at: runNow.toISOString(),
          level: 1,
          character: result.name,
        }
      } else {
        const nextLevel = state.level + 0.79
        state = {
          ...state,
          level: nextLevel,
          band_violation: { member: 'QA-END', level: nextLevel, minLevel: 30, maxLevel: 99 },
        }
      }
    }
    expect(state.generation).toBeLessThanOrEqual(1)
    expect(state.character).toBe('QA-END')
  })
})

describe('qa-bot-helpers quota de combat sous bande (#2044)', () => {
  it('mirroir du quota quotidien de combat du jeu', () => {
    expect(MAX_DAILY_FIGHTS).toBe(GAME_RULES.COMBAT.MAX_DAILY_FIGHTS)
  })

  it('garde le budget normal quand le membre est dans sa bande', () => {
    expect(resolveFightBudget(1, false)).toBe(1)
    expect(resolveFightBudget(2, false)).toBe(2)
  })

  it('consomme le quota quotidien complet quand le membre est sous sa bande', () => {
    expect(resolveFightBudget(1, true)).toBe(GAME_RULES.COMBAT.MAX_DAILY_FIGHTS)
    expect(resolveFightBudget(1, true, 3)).toBe(3)
  })

  it('ne réduit jamais un budget déjà supérieur au quota', () => {
    expect(resolveFightBudget(8, true)).toBe(8)
  })

  it('retombe sur 1 pour un budget invalide', () => {
    expect(resolveFightBudget(0, false)).toBe(1)
    expect(resolveFightBudget(null, false)).toBe(1)
    expect(resolveFightBudget(undefined, false)).toBe(1)
  })
})

describe('qa-bot.mjs reseed de la flotte (#1864)', () => {
  const source = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  it('passe maxLevel au résolveur de personnage de flotte', () => {
    const call = source.match(/resolvePersistentCharacter\(state\?\.fleet[^\n]*\)/)?.[0] ?? ''
    expect(call).toContain('fleetMember.name')
    expect(call).toContain('fleetMember.minLevel')
    expect(call).toContain('fleetMember.maxLevel')
  })

  it('amorce le niveau de bootstrap et étend le budget de combat sous bande (#2044)', () => {
    expect(source).toContain('bootstrapLevel')
    expect(source).toContain('resolveFightBudget(config.fightsPerRun')
  })

  it('abandonne le run quand le bootstrap du nouveau personnage de flotte échoue', () => {
    expect(source).toContain('allowFreshFallback = true')
    expect(source).toContain('createCharacterWithName(page, persistentInfo.name, { allowFreshFallback: !useFleet })')
    const strictCalls = source.match(/allowFreshFallback: !useFleet/g) ?? []
    expect(strictCalls).toHaveLength(2)
  })

  it('ne dérive plus needs_reseed d’une violation de bande et garde le bootstrap (#1881)', () => {
    expect(source).not.toContain('needs_reseed: bandViolation !== null')
    expect(source).toContain('needs_reseed: false')
    expect(source).toContain('needs_reseed: true')
  })
})

describe('qa-bot-helpers selectFleetMember (#1405)', () => {
  const fleet = [
    { name: 'QA-FRESH', minLevel: 1, maxLevel: 5 },
    { name: 'QA-MID', minLevel: 15, maxLevel: 25 },
    { name: 'QA-END', minLevel: 30, maxLevel: 99 },
  ]

  it('rotates every member of a 3-member fleet over 9 runs', () => {
    const state: { fleet: Record<string, { last_run?: string; level?: number }> } = { fleet: {} }
    const counts: Record<string, number> = { 'QA-FRESH': 0, 'QA-MID': 0, 'QA-END': 0 }
    for (let i = 0; i < 9; i += 1) {
      const { member } = selectFleetMember(state, fleet)
      expect(member).not.toBeNull()
      counts[member!.name] += 1
      state.fleet[member!.name] = {
        ...(state.fleet[member!.name] ?? {}),
        last_run: new Date(Date.UTC(2026, 10, 23, 10, 0, i)).toISOString(),
      }
    }
    expect(counts).toEqual({ 'QA-FRESH': 3, 'QA-MID': 3, 'QA-END': 3 })
  })

  it('never picks a member whose last_run is newer than another member', () => {
    const state = {
      fleet: {
        'QA-FRESH': { last_run: '2026-11-23T10:00:00.000Z' },
        'QA-MID': { last_run: '2026-11-23T10:05:00.000Z' },
        'QA-END': { last_run: '2026-11-23T10:10:00.000Z' },
      },
    }
    expect(selectFleetMember(state, fleet).member?.name).toBe('QA-FRESH')
  })

  it('never selects the same member twice in a row when another member is older', () => {
    const state: { fleet: Record<string, { last_run?: string; level?: number }> } = {
      fleet: {
        'QA-FRESH': { last_run: '2026-11-23T10:00:00.000Z', level: 3 },
        'QA-MID': { last_run: '2026-11-23T10:05:00.000Z', level: 20 },
        'QA-END': { last_run: '2026-11-23T10:10:00.000Z', level: 35 },
      },
    }
    let previous: string | null = null
    for (let i = 0; i < 9; i += 1) {
      const { member } = selectFleetMember(state, fleet)
      expect(member).not.toBeNull()
      if (previous !== null) expect(member!.name).not.toBe(previous)
      state.fleet[member!.name] = {
        ...(state.fleet[member!.name] ?? {}),
        last_run: new Date(Date.UTC(2026, 10, 23, 11, 0, i)).toISOString(),
      }
      previous = member!.name
    }
  })

  it('treats a missing last_run as the oldest member', () => {
    const state = {
      fleet: {
        'QA-FRESH': { last_run: '2026-11-23T10:00:00.000Z' },
        'QA-MID': { last_run: '2026-11-23T10:05:00.000Z' },
      },
    }
    expect(selectFleetMember(state, fleet).member?.name).toBe('QA-END')
  })

  it('prefers an in-band member when last_run ties', () => {
    const state = {
      fleet: {
        'QA-FRESH': { last_run: '2026-11-23T10:00:00.000Z', level: 3 },
        'QA-MID': { last_run: '2026-11-23T10:00:00.000Z', level: 4 },
        'QA-END': { last_run: '2026-11-23T10:00:00.000Z', level: 2 },
      },
    }
    expect(selectFleetMember(state, fleet).member?.name).toBe('QA-FRESH')
  })

  it('breaks remaining ties by older created_at', () => {
    const tieFleet = [
      { name: 'QA-FRESH', minLevel: 1, maxLevel: 5 },
      { name: 'QA-END', minLevel: 30, maxLevel: 99 },
    ]
    const state = {
      fleet: {
        'QA-FRESH': { last_run: '2026-11-23T10:00:00.000Z', level: 6, created_at: '2026-02-01T00:00:00.000Z' },
        'QA-END': { last_run: '2026-11-23T10:00:00.000Z', level: 2, created_at: '2026-01-01T00:00:00.000Z' },
      },
    }
    expect(selectFleetMember(state, tieFleet).member?.name).toBe('QA-END')
  })

  it('breaks full ties by config index, never alphabetically', () => {
    const tieFleet = [
      { name: 'QA-MID', minLevel: 15, maxLevel: 25 },
      { name: 'QA-FRESH', minLevel: 1, maxLevel: 5 },
      { name: 'QA-END', minLevel: 30, maxLevel: 99 },
    ]
    const state = {
      fleet: {
        'QA-MID': { last_run: '2026-11-23T10:00:00.000Z' },
        'QA-FRESH': { last_run: '2026-11-23T10:00:00.000Z' },
        'QA-END': { last_run: '2026-11-23T10:00:00.000Z' },
      },
    }
    expect(selectFleetMember(state, tieFleet).member?.name).toBe('QA-MID')
  })

  it('selects an in-band member before an older out-of-band member younger than 24h', () => {
    const now = new Date('2026-11-23T10:06:00.000Z')
    const state = {
      fleet: {
        'QA-FRESH': { last_run: '2026-11-23T10:05:00.000Z', level: 3 },
        'QA-MID': { last_run: '2026-11-23T10:05:00.000Z', level: 4 },
        'QA-END': { last_run: '2026-11-23T10:00:00.000Z', level: 2 },
      },
    }
    const result = selectFleetMember(state, fleet, now)
    expect(result.member?.name).toBe('QA-FRESH')
    expect(result.bandViolation).toBeNull()
  })

  it('rehabilitates an out-of-band member whose last_run is older than 24h', () => {
    expect(FLEET_REHAB_STALE_MS).toBe(24 * 60 * 60 * 1000)
    const now = new Date('2026-11-24T10:06:00.000Z')
    const state = {
      fleet: {
        'QA-FRESH': { last_run: '2026-11-23T10:05:00.000Z', level: 3 },
        'QA-MID': { last_run: '2026-11-23T10:05:00.000Z', level: 4 },
        'QA-END': { last_run: '2026-11-23T10:00:00.000Z', level: 2 },
      },
    }
    const result = selectFleetMember(state, fleet, now)
    expect(result.member?.name).toBe('QA-END')
    expect(result.bandViolation).toEqual({
      member: 'QA-END',
      level: 2,
      minLevel: 30,
      maxLevel: 99,
    })
  })

  it('does not starve a stale over-level FRESH member while QA-MID stays in band (#1757)', () => {
    const now = new Date('2026-12-07T12:00:00.000Z')
    const state = {
      fleet: {
        'QA-FRESH': { last_run: '2026-12-06T06:00:00.000Z', level: 17 },
        'QA-MID': { last_run: '2026-12-07T10:00:00.000Z', level: 22 },
        'QA-END': { last_run: '2026-12-07T11:00:00.000Z', level: 16 },
      },
    }
    const result = selectFleetMember(state, fleet, now)
    expect(result.member?.name).toBe('QA-FRESH')
    expect(result.bandViolation).toEqual({
      member: 'QA-FRESH',
      level: 17,
      minLevel: 1,
      maxLevel: 5,
    })
  })

  it('keeps rotating all three members when out-of-band runs are stale (#1757)', () => {
    const start = new Date('2026-12-07T12:00:00.000Z')
    let now = start
    const state: { fleet: Record<string, { last_run: string; level: number }> } = {
      fleet: {
        'QA-FRESH': { last_run: '2026-12-06T06:00:00.000Z', level: 17 },
        'QA-MID': { last_run: '2026-12-07T10:00:00.000Z', level: 22 },
        'QA-END': { last_run: '2026-12-07T11:00:00.000Z', level: 16 },
      },
    }
    const counts: Record<string, number> = { 'QA-FRESH': 0, 'QA-MID': 0, 'QA-END': 0 }
    for (let i = 0; i < 9; i += 1) {
      const { member } = selectFleetMember(state, fleet, now)
      expect(member).not.toBeNull()
      counts[member!.name] += 1
      state.fleet[member!.name] = {
        ...state.fleet[member!.name],
        last_run: now.toISOString(),
      }
      now = new Date(now.getTime() + FLEET_REHAB_STALE_MS + 60 * 60 * 1000)
    }
    expect(counts).toEqual({ 'QA-FRESH': 3, 'QA-MID': 3, 'QA-END': 3 })
  })

  it('reports a band violation when no member is in band', () => {
    const state = {
      fleet: {
        'QA-FRESH': { last_run: '2026-11-23T10:05:00.000Z', level: 6 },
        'QA-MID': { last_run: '2026-11-23T10:05:00.000Z', level: 4 },
        'QA-END': { last_run: '2026-11-23T10:00:00.000Z', level: 2 },
      },
    }
    const result = selectFleetMember(state, fleet)
    expect(result.member?.name).toBe('QA-END')
    expect(result.bandViolation).toEqual({
      member: 'QA-END',
      level: 2,
      minLevel: 30,
      maxLevel: 99,
    })
  })

  it('returns a null band violation when the level is inside the band', () => {
    const state = {
      fleet: {
        'QA-FRESH': { last_run: '2026-11-23T10:00:00.000Z', level: 3 },
      },
    }
    const result = selectFleetMember(state, [fleet[0]])
    expect(result.member?.name).toBe('QA-FRESH')
    expect(result.bandViolation).toBeNull()
  })

  it('returns null member and null violation for a disabled fleet', () => {
    expect(selectFleetMember({ fleet: {} }, [])).toEqual({ member: null, bandViolation: null })
    expect(selectFleetMember({ fleet: {} }, null)).toEqual({ member: null, bandViolation: null })
  })
})

describe('qa-bot-helpers shouldForcePersistentReset fleet band cap (#1448)', () => {
  it('resets a FRESH member at its band max level', () => {
    expect(shouldForcePersistentReset(5, 5, 0)).toBe(true)
  })

  it('does not reset a FRESH member below its band max level', () => {
    expect(shouldForcePersistentReset(4, 5, 0)).toBe(false)
  })

  it('does not reset an END member far below its band max level', () => {
    expect(shouldForcePersistentReset(14, 99, 0)).toBe(false)
  })
})

describe('qa-bot-helpers QA-COHORT-V2 (#1450)', () => {
  const cohorts = [
    { name: 'QA-FRESH', minLevel: 1, maxLevel: 5, essenceBudget: 50 },
    { name: 'QA-MID', minLevel: 15, maxLevel: 25, essenceBudget: 40 },
    { name: 'QA-END', minLevel: 30, essenceBudget: 60 },
  ]

  it('expose le contrat versionné', () => {
    expect(QA_COHORT_CONTRACT_VERSION).toBe('QA-COHORT-V2')
    expect(QA_COHORT_CONTRACT_DATE).toBe('2026-12-03')
  })

  it('dérive la cohorte depuis fleet_member en priorité quand il est dans sa bande', () => {
    expect(resolveShopCohort(cohorts, 22, null, 'QA-MID')?.name).toBe('QA-MID')
    expect(resolveShopCohort(cohorts, 20, null, 'QA-MID')?.name).toBe('QA-MID')
  })

  it('utilise le fallback level-based pour les runs historiques sans fleet_member', () => {
    expect(resolveShopCohort(cohorts, 3)?.name).toBe('QA-FRESH')
    expect(resolveShopCohort(cohorts, 20)?.name).toBe('QA-MID')
    expect(resolveShopCohort(cohorts, 35)?.name).toBe('QA-END')
  })

  it('laisse les gaps hors bande unsegmented en fallback level-based', () => {
    expect(resolveShopCohort(cohorts, 10)).toBeNull()
    expect(resolveShopCohort(cohorts, 28)).toBeNull()
  })

  it('QA_COHORT explicite prime sur fleet_member et niveau', () => {
    expect(resolveShopCohort(cohorts, 35, 'QA-FRESH', 'QA-END')?.name).toBe('QA-FRESH')
  })

  it('un fleet_member inconnu retombe sur le fallback niveau', () => {
    expect(resolveShopCohort(cohorts, 20, null, 'QA-UNKNOWN')?.name).toBe('QA-MID')
    expect(resolveShopCohort(cohorts, 10, null, 'QA-UNKNOWN')).toBeNull()
  })

  it('un fleet_member hors bande ne bascule plus sur une autre cohorte', () => {
    expect(resolveShopCohort(cohorts, 17, null, 'QA-FRESH')).toBeNull()
    expect(resolveShopCohort(cohorts, 4, null, 'QA-MID')).toBeNull()
    expect(resolveShopCohort(cohorts, 15, null, 'QA-END')).toBeNull()
    expect(resolveShopCohort(cohorts, 28, null, 'QA-END')).toBeNull()
  })

  it('accepte un fleet_member dans sa bande', () => {
    expect(resolveShopCohort(cohorts, 20, null, 'QA-MID')?.name).toBe('QA-MID')
  })

  it('QA_COHORT explicite prime même hors bande du fleet_member', () => {
    expect(resolveShopCohort(cohorts, 35, 'QA-FRESH', 'QA-END')?.name).toBe('QA-FRESH')
  })

  it('isPurchaseWithinBudget reste inchangé', () => {
    expect(isPurchaseWithinBudget(40, 40)).toBe(true)
    expect(isPurchaseWithinBudget(41, 40)).toBe(false)
  })
})

describe('qa-bot-helpers fleet band guards (#1675)', () => {
  const fleet = [
    { name: 'QA-FRESH', minLevel: 1, maxLevel: 5 },
    { name: 'QA-MID', minLevel: 15, maxLevel: 25 },
    { name: 'QA-END', minLevel: 30, maxLevel: 99 },
  ]

  it('isFleetMemberInBand traite le sous-min et le sur-max comme hors bande', () => {
    expect(isFleetMemberInBand(3, fleet[0])).toBe(true)
    expect(isFleetMemberInBand(9, fleet[0])).toBe(false)
    expect(isFleetMemberInBand(2, fleet[1])).toBe(false)
    expect(isFleetMemberInBand(20, fleet[1])).toBe(true)
    expect(isFleetMemberInBand(15, fleet[2])).toBe(false)
    expect(isFleetMemberInBand(35, fleet[2])).toBe(true)
    expect(isFleetMemberInBand(null, fleet[1])).toBeNull()
  })

  it('resolveFleetBandViolation ne signale que les niveaux hors bande', () => {
    expect(resolveFleetBandViolation(fleet[1], 2)).toEqual({
      member: 'QA-MID',
      level: 2,
      minLevel: 15,
      maxLevel: 25,
    })
    expect(resolveFleetBandViolation(fleet[1], 26)).toEqual({
      member: 'QA-MID',
      level: 26,
      minLevel: 15,
      maxLevel: 25,
    })
    expect(resolveFleetBandViolation(fleet[1], 20)).toBeNull()
    expect(resolveFleetBandViolation(fleet[1], null)).toBeNull()
    expect(resolveFleetBandViolation(null, 2)).toBeNull()
  })

  it('resolveFleetRunBandViolation dérive la violation du niveau initial, pas de l\'état persisté', () => {
    expect(resolveFleetRunBandViolation({
      fleet_member: 'QA-END',
      initial_level: 14,
      fleet_band_violation: null,
    }, fleet)).toEqual({ member: 'QA-END', level: 14, minLevel: 30, maxLevel: 99 })

    expect(resolveFleetRunBandViolation({
      fleet_member: 'QA-MID',
      initial_level: 16,
      fleet_band_violation: { member: 'QA-MID', level: 2, minLevel: 15, maxLevel: 25 },
    }, fleet)).toBeNull()
  })

  it('resolveFleetRunBandViolation retombe sur la violation enregistrée sans niveau', () => {
    expect(resolveFleetRunBandViolation({
      fleet_member: 'QA-END',
      initial_level: null,
      fleet_band_violation: { member: 'QA-END', level: 2, minLevel: 30, maxLevel: 99 },
    }, fleet)).toEqual({ member: 'QA-END', level: 2, minLevel: 30, maxLevel: 99 })

    expect(resolveFleetRunBandViolation({ fleet_member: null }, fleet)).toBeNull()
    expect(resolveFleetRunBandViolation({ fleet_member: 'QA-UNKNOWN' }, fleet)).toBeNull()
  })

  it('resolveRunCohortName neutralise la cohorte d\'un membre hors bande', () => {
    expect(resolveRunCohortName({
      fleet_member: 'QA-MID',
      initial_level: 2,
      cohort: { name: 'QA-FRESH', essence_budget: 30 },
    }, fleet)).toBe('unsegmented')

    expect(resolveRunCohortName({
      fleet_member: 'QA-FRESH',
      initial_level: 9,
      cohort: { name: 'QA-FRESH', essence_budget: 30 },
    }, fleet)).toBe('unsegmented')

    expect(resolveRunCohortName({
      fleet_member: 'QA-MID',
      initial_level: 20,
      cohort: { name: 'QA-MID', essence_budget: 58 },
    }, fleet)).toBe('QA-MID')

    expect(resolveRunCohortName({
      initial_level: 3,
      cohort: { name: 'QA-FRESH', essence_budget: 30 },
    }, fleet)).toBe('QA-FRESH')

    expect(resolveRunCohortName({}, fleet)).toBe('unsegmented')
  })

  it('resolveRunCohort expose le budget seulement pour une cohorte valide', () => {
    expect(resolveRunCohort({
      fleet_member: 'QA-MID',
      initial_level: 2,
      cohort: { name: 'QA-FRESH', essence_budget: 30 },
    }, fleet)).toBeNull()

    expect(resolveRunCohort({
      fleet_member: 'QA-MID',
      initial_level: 20,
      cohort: { name: 'QA-MID', essence_budget: 58 },
    }, fleet)).toEqual({ name: 'QA-MID', essence_budget: 58 })
  })
})

describe('qa-bot-helpers overlay dismiss priority (#1852)', () => {
  it('expose les cibles et les actions de fermeture', () => {
    expect(OVERLAY_DISMISS_NONE).toBe('none')
    expect(OVERLAY_DISMISS_RETURN_RITUAL).toBe('return-ritual')
    expect(OVERLAY_DISMISS_INVENTORY).toBe('inventory')
    expect(OVERLAY_DISMISS_COMBAT).toBe('combat')
    expect(RETRO_MODAL_DISMISS_NONE).toBe('none')
    expect(RETRO_MODAL_DISMISS_PRIMARY_BUTTON).toBe('primary-button')
    expect(RETRO_MODAL_DISMISS_BACKDROP).toBe('backdrop')
  })

  it('ferme le Return Ritual en priorité, quel que soit l ordre des clés', () => {
    expect(resolveOverlayDismissTarget({
      combat: true,
      inventory: true,
      returnRitual: true,
    })).toBe(OVERLAY_DISMISS_RETURN_RITUAL)
    expect(resolveOverlayDismissTarget({
      returnRitual: true,
      inventory: false,
      combat: false,
    })).toBe(OVERLAY_DISMISS_RETURN_RITUAL)
  })

  it('ferme l inventaire avant le combat quand le ritual est absent', () => {
    expect(resolveOverlayDismissTarget({
      inventory: true,
      combat: true,
    })).toBe(OVERLAY_DISMISS_INVENTORY)
  })

  it('ferme le combat quand il est le seul overlay visible', () => {
    expect(resolveOverlayDismissTarget({ combat: true })).toBe(OVERLAY_DISMISS_COMBAT)
  })

  it('ne fait rien quand aucun overlay connu n est visible', () => {
    expect(resolveOverlayDismissTarget({})).toBe(OVERLAY_DISMISS_NONE)
    expect(resolveOverlayDismissTarget({
      returnRitual: false,
      inventory: false,
      combat: false,
    })).toBe(OVERLAY_DISMISS_NONE)
    expect(resolveOverlayDismissTarget(null)).toBe(OVERLAY_DISMISS_NONE)
    expect(resolveOverlayDismissTarget(undefined)).toBe(OVERLAY_DISMISS_NONE)
  })

  it('ignore les valeurs non booléennes vraies', () => {
    expect(resolveOverlayDismissTarget({ returnRitual: 'yes' as unknown as boolean })).toBe(OVERLAY_DISMISS_NONE)
    expect(resolveOverlayDismissTarget({ inventory: 1 as unknown as boolean })).toBe(OVERLAY_DISMISS_NONE)
  })

  it('préfère un bouton primaire visible au clic sur le backdrop', () => {
    expect(resolveRetroModalDismissAction({
      overlayVisible: true,
      primaryButtonVisible: true,
    })).toBe(RETRO_MODAL_DISMISS_PRIMARY_BUTTON)
  })

  it('retombe sur le backdrop quand aucun bouton primaire n est visible', () => {
    expect(resolveRetroModalDismissAction({
      overlayVisible: true,
      primaryButtonVisible: false,
    })).toBe(RETRO_MODAL_DISMISS_BACKDROP)
    expect(resolveRetroModalDismissAction({ overlayVisible: true })).toBe(RETRO_MODAL_DISMISS_BACKDROP)
  })

  it('ne fait rien quand la modale n est plus visible', () => {
    expect(resolveRetroModalDismissAction({
      overlayVisible: false,
      primaryButtonVisible: true,
    })).toBe(RETRO_MODAL_DISMISS_NONE)
    expect(resolveRetroModalDismissAction({})).toBe(RETRO_MODAL_DISMISS_NONE)
    expect(resolveRetroModalDismissAction(null)).toBe(RETRO_MODAL_DISMISS_NONE)
  })
})

describe('qa-bot-helpers pickShopAttemptIndex (#2032)', () => {
  it('rotates between two affordable offers over 2 days', () => {
    const offers = [
      { price: 30, affordable: true },
      { price: 50, affordable: true },
    ]
    const budget = 60
    
    // Day 0: should pick offer 0 (30💎)
    expect(pickShopAttemptIndex(offers, budget, 0, 0)).toBe(0)
    
    // Day 1: should pick offer 1 (50💎) 
    expect(pickShopAttemptIndex(offers, budget, 1, 0)).toBe(1)
    
    // Day 2: cycle back to offer 0
    expect(pickShopAttemptIndex(offers, budget, 2, 0)).toBe(0)
    
    // Day 3: offer 1 again
    expect(pickShopAttemptIndex(offers, budget, 3, 0)).toBe(1)
  })

  it('always picks the cheapest offer when budget is too low for expensive one', () => {
    const offers = [
      { price: 30, affordable: true },
      { price: 50, affordable: true },
    ]
    const budget = 40
    
    // Even with multiple days, only 30💎 is affordable
    expect(pickShopAttemptIndex(offers, budget, 0, 0)).toBe(0)
    expect(pickShopAttemptIndex(offers, budget, 1, 0)).toBe(0)
    expect(pickShopAttemptIndex(offers, budget, 2, 0)).toBe(0)
  })

  it('picks the only affordable offer when there is just one', () => {
    const offers = [
      { price: 30, affordable: true },
      { price: 50, affordable: false },
      { price: 88, affordable: false },
    ]
    const budget = 60
    
    // Always picks the only affordable offer
    expect(pickShopAttemptIndex(offers, budget, 0, 0)).toBe(0)
    expect(pickShopAttemptIndex(offers, budget, 1, 0)).toBe(0)
    expect(pickShopAttemptIndex(offers, budget, 2, 0)).toBe(0)
  })

  it('returns null when no offers are affordable', () => {
    const offers = [
      { price: 30, affordable: false },
      { price: 50, affordable: false },
      { price: 88, affordable: false },
    ]
    const budget = 20
    
    expect(pickShopAttemptIndex(offers, budget, 0, 0)).toBeNull()
    expect(pickShopAttemptIndex(offers, budget, 1, 0)).toBeNull()
  })

  it('uses cohortIndex to break ties between affordable offers', () => {
    const offers = [
      { price: 30, affordable: true },
      { price: 50, affordable: true },
      { price: 88, affordable: true },
    ]
    const budget = 100
    
    // Day 0, cohort 0: offer 0
    expect(pickShopAttemptIndex(offers, budget, 0, 0)).toBe(0)
    
    // Day 0, cohort 1: offer 1  
    expect(pickShopAttemptIndex(offers, budget, 0, 1)).toBe(1)
    
    // Day 0, cohort 2: offer 2
    expect(pickShopAttemptIndex(offers, budget, 0, 2)).toBe(2)
    
    // Day 1, cohort 0: offer 1 (cycle + cohort offset)
    expect(pickShopAttemptIndex(offers, budget, 1, 0)).toBe(1)
  })

  it('cycles through all three affordable offers over 3 days', () => {
    const offers = [
      { price: 30, affordable: true },
      { price: 50, affordable: true },
      { price: 88, affordable: true },
    ]
    const budget = 100
    
    // Day 0: offer 0
    expect(pickShopAttemptIndex(offers, budget, 0, 0)).toBe(0)
    
    // Day 1: offer 1
    expect(pickShopAttemptIndex(offers, budget, 1, 0)).toBe(1)
    
    // Day 2: offer 2
    expect(pickShopAttemptIndex(offers, budget, 2, 0)).toBe(2)
    
    // Day 3: cycle back to offer 0
    expect(pickShopAttemptIndex(offers, budget, 3, 0)).toBe(0)
  })

  it('handles mixed affordable/non-affordable offers correctly', () => {
    const offers = [
      { price: 30, affordable: true },
      { price: 50, affordable: false },
      { price: 58, affordable: true },
      { price: 88, affordable: false },
    ]
    const budget = 60
    
    // Should rotate between the two affordable offers (30 and 58)
    expect(pickShopAttemptIndex(offers, budget, 0, 0)).toBe(0) // 30
    expect(pickShopAttemptIndex(offers, budget, 1, 0)).toBe(2) // 58
    expect(pickShopAttemptIndex(offers, budget, 2, 0)).toBe(0) // 30
  })

  it('wraps around correctly when day + cohortIndex exceeds offer count', () => {
    const offers = [
      { price: 30, affordable: true },
      { price: 50, affordable: true },
    ]
    const budget = 100
    
    // Day 3, cohort 1: (3 + 1) % 2 = 0
    expect(pickShopAttemptIndex(offers, budget, 3, 1)).toBe(0)
    
    // Day 4, cohort 2: (4 + 2) % 2 = 0
    expect(pickShopAttemptIndex(offers, budget, 4, 2)).toBe(0)
    
    // Day 5, cohort 1: (5 + 1) % 2 = 0
    expect(pickShopAttemptIndex(offers, budget, 5, 1)).toBe(0)
  })
})
