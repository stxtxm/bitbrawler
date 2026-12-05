// Type for remote rule keys
export type RemoteRuleKey = 
  | 'COMBAT.XP_WIN'
  | 'COMBAT.XP_LOSS'
  | 'PVE.STAT_MULTIPLIER'
  | 'PVE.XP_MODIFIER'
  | 'SHOP.PRICE_MULTIPLIER'
  | 'LOOTBOX.EPIC_WEIGHT'
  | 'IDLE.ESSENCE_RATE'

// Whitelist of valid keys
const VALID_KEYS: RemoteRuleKey[] = [
  'COMBAT.XP_WIN',
  'COMBAT.XP_LOSS',
  'PVE.STAT_MULTIPLIER',
  'PVE.XP_MODIFIER',
  'SHOP.PRICE_MULTIPLIER',
  'LOOTBOX.EPIC_WEIGHT',
  'IDLE.ESSENCE_RATE'
]

// Cache entry structure
interface CacheEntry {
  data: Record<RemoteRuleKey, number>
  timestamp: number
}

// Cache state
let cache: CacheEntry | null = null

// Validate a number value
function isValidNumber(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    !isNaN(value) &&
    isFinite(value) &&
    value >= 0
  )
}

// Load remote rules from Supabase
async function loadRemoteRules(): Promise<Record<RemoteRuleKey, number>> {
  try {
    const { supabase } = await import('./supabase')
    const { data, error } = await supabase
      .from('game_config')
      .select('key,value')
      .in('key', VALID_KEYS)

    if (error || !data) {
      return Object.fromEntries(VALID_KEYS.map(key => [key, 0])) as Record<RemoteRuleKey, number>
    }

    const result: Record<RemoteRuleKey, number> = Object.fromEntries(
      VALID_KEYS.map(key => {
        const config = data.find(item => item.key === key)
        if (config && isValidNumber(config.value)) {
          return [key, config.value]
        }
        return [key, 0]
      })
    ) as Record<RemoteRuleKey, number>

    return result
  } catch {
    return Object.fromEntries(VALID_KEYS.map(key => [key, 0])) as Record<RemoteRuleKey, number>
  }
}



// Initialize cache in background (call this once on app startup)
export function initializeRemoteConfig(): void {
  if (!cache) {
    loadRemoteRules().then(data => {
      cache = {
        data,
        timestamp: Date.now()
      }
    }).catch(() => {
      // Silently ignore initialization errors
    })
  }
}

// Main function to get a remote rule (synchronous)
export function getRule(path: RemoteRuleKey, fallback: number): number {
  // Return fallback immediately for unknown keys
  if (!VALID_KEYS.includes(path)) {
    return fallback
  }

  // Return cached value if available
  if (cache) {
    const value = cache.data[path]
    // Validate cached value
    if (isValidNumber(value)) {
      return value
    }
    return fallback
  }

  // Otherwise return fallback
  return fallback
}

// Function to refresh cache (for testing or manual refresh)
export function refreshRemoteConfig(): Promise<void> {
  return new Promise((resolve) => {
    loadRemoteRules().then(data => {
      cache = {
        data,
        timestamp: Date.now()
      }
      resolve()
    }).catch(() => {
      resolve()
    })
  })
}

// Function to manually set cache for testing
export function setCacheForTesting(data: Record<RemoteRuleKey, number>): void {
  cache = {
    data,
    timestamp: Date.now()
  }
}

// Function to clear cache for testing
export function clearCacheForTesting(): void {
  cache = null
}