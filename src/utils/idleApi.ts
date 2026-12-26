import { fetchWithTimeout } from './asyncResilience';

export const IDLE_REQUEST_TIMEOUT_MS = 5000;

export function postIdleProcessor(
  characterId: string,
  timeoutMs: number = IDLE_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  return fetchWithTimeout(
    '/api/idle-processor',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ character_id: characterId }),
    },
    timeoutMs,
  );
}
