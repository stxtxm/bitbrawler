// Type declarations for importing `qa-bot.mjs` (ESM, no types) in TypeScript tests.
// Keep names aligned with exports in `qa/qa-bot.mjs`.
export declare function waitForCombatOverlayHidden(page: unknown): Promise<boolean>

export interface OfflineGainsResult {
  notification_shown: boolean
  modal: 'return-ritual' | 'offline-notification' | null
  offline_time: string | null
  fights: number | null
  xp_gained: number | null
  essence_gained: number | null
  levels_gained: number | null
  claimed: boolean
}

export declare function checkOfflineGains(
  page: unknown,
  runKey: string,
): Promise<OfflineGainsResult>
