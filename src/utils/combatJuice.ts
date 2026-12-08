export type JuiceIntensity = 'off' | 'default' | 'strong';

export const JUICE_INTENSITIES: readonly JuiceIntensity[] = ['off', 'default', 'strong'];

export const DEFAULT_JUICE_INTENSITY: JuiceIntensity = 'default';

const JUICE_INTENSITY_STORAGE_KEY = 'bitbrawler_juice_intensity';

export const isJuiceIntensity = (value: unknown): value is JuiceIntensity =>
  value === 'off' || value === 'default' || value === 'strong';

export const readJuiceIntensity = (): JuiceIntensity => {
  try {
    const raw = localStorage.getItem(JUICE_INTENSITY_STORAGE_KEY);
    if (!raw) return DEFAULT_JUICE_INTENSITY;
    const parsed: unknown = JSON.parse(raw);
    if (isJuiceIntensity(parsed)) return parsed;
  } catch {
    return DEFAULT_JUICE_INTENSITY;
  }
  return DEFAULT_JUICE_INTENSITY;
};

export const setJuiceIntensity = (intensity: JuiceIntensity): JuiceIntensity => {
  if (!isJuiceIntensity(intensity)) return readJuiceIntensity();
  try {
    localStorage.setItem(JUICE_INTENSITY_STORAGE_KEY, JSON.stringify(intensity));
  } catch {
    return readJuiceIntensity();
  }
  return intensity;
};
