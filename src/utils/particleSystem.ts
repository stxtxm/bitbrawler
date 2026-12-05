export type ParticleType = 'dust' | 'spark' | 'xp_star' | 'damage' | 'hit_ring' | 'crit' | 'miss' | 'heal' | 'hit' | 'magic' | 'rare_reveal' | 'confetti' | 'combo' | 'xp_burst' | 'spark_burst' | 'blood_pixel' | 'blocked' | 'counter_text' | 'dodge';

interface ParticleDef {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** downward acceleration applied each frame (0 = weightless). */
  gravity: number;
  /** per-frame velocity damping in [0,1] (1 = no drag). */
  drag: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  text?: string;
  el: HTMLElement | null;
}

type ParticleSeed =
  Omit<ParticleDef, 'el' | 'gravity' | 'drag'> &
  Partial<Pick<ParticleDef, 'gravity' | 'drag'>>;

/** Sensible per-type gravity. Text feedback floats; sparks fall. */
const TYPE_GRAVITY: Partial<Record<ParticleType, number>> = {
  spark: 0.05,
  spark_burst: 0.06,
  blood_pixel: 0.12,
  confetti: 0.045,
  hit: 0.03,
  dust: 0.02,
  hit_ring: 0,
};

const DEFAULT_GRAVITY = 0;
const DEFAULT_DRAG = 0.985;
const BASE_PARTICLE_CSS = 'position:absolute;pointer-events:none;left:0;top:0;';

/**
 * Échelle z des particules quand elles sont enfants directs de la scène idle.
 * Doit rester SOUS l'UI de la scène : bannière de streak 10, texte de level-up
 * 20, dialog « retour en jeu » 40 (voir _idle-runner.scss).
 */
export const PARTICLE_Z_SPARK = 9;
export const PARTICLE_Z_TEXT = 12;

/** Ease-out fade + slight shrink for a polished disappearance. */
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

const PARTICLE_COLORS: Record<ParticleType, string[]> = {
  dust: ['#8B7355', '#A0896C', '#6B5840'],
  spark: ['#FFD700', '#FFFFFF', '#FFA500'],
  xp_star: ['#FFD700', '#FFC107'],
  damage: ['#FF3333', '#FF5555'],
  hit_ring: ['#FFFFFF', '#FFD700', '#FF6B6B'],
  hit: ['#FFFFFF', '#FFE9A0', '#FFD700'],
  magic: ['#A0E9FF', '#00D4FF', '#7DF9FF'],
  crit: ['#FFEC8B', '#FFD700', '#FFEC8B'],
  miss: ['#CCCCCC', '#EEEEEE', '#FFFFFF'],
  heal: ['#AFFFAC', '#90EE90', '#7FFF7F'],
  rare_reveal: ['#FFD700', '#FFEC8B', '#FFFFFF', '#FFA500'],
  confetti: ['#FFD700', '#FFC107', '#FF8C00', '#FFA500', '#FF6B35'],
  combo: ['#FFD700', '#FF6B6B', '#FF69B4', '#00D4FF'],
  xp_burst: ['#FFD700', '#FFC107', '#FFA500', '#FF6B6B'],
  spark_burst: ['#FFD700', '#FFFFFF', '#FFA500', '#FF6B6B'],
  blood_pixel: ['#CC0000', '#FF0000', '#8B0000', '#DC143C'],
  blocked: ['#9AA0A6', '#B0B0B0', '#808080'],
  counter_text: ['#FF8C00', '#FFA500', '#FF6B00'],
  dodge: ['#4FC3F7', '#29B6F6', '#03A9F4'],
};

const pickColor = (type: ParticleType): string => {
  const colors = PARTICLE_COLORS[type];
  return colors[Math.floor(Math.random() * colors.length)];
};

export class ParticleSystem {
  private particles: ParticleDef[] = [];
  /** Reusable pool of dead particle objects (and their detached DOM elements).
   * Bounded by maxParticles: every acquired particle is either alive in
   * `particles` or parked here, so the pool never grows past the cap. */
  private freeList: ParticleDef[] = [];
  private animFrameId: number | null = null;
  private lastTime = 0;
  private running = false;
  private container: HTMLElement | null = null;
  private maxParticles: number;

  constructor(maxParticles = 60) {
    this.maxParticles = maxParticles;
  }

  mount(container: HTMLElement) {
    this.container = container;
  }

  unmount() {
    this.stop();
    this.clear();
    this.container = null;
  }

  emit(type: ParticleType, x: number, y: number, count = 1, value?: number) {
    if (!this.container) return;

    const actualCount = Math.min(count, this.maxParticles - this.particles.length);
    if (actualCount <= 0) return;

    const text = (type === 'damage' || type === 'heal') && value !== undefined ? String(value) : undefined;

    for (let i = 0; i < actualCount; i++) {
      const seed = this.createParticle(type, x, y, i, actualCount, text);
      if (!seed) continue;

      // Reuse a dead particle object (and its detached element) instead of
      // allocating a new one on every emission.
      const particle = this.acquire();
      Object.assign(particle, seed);
      particle.text = seed.text;
      particle.gravity = seed.gravity ?? TYPE_GRAVITY[type] ?? DEFAULT_GRAVITY;
      particle.drag = seed.drag ?? DEFAULT_DRAG;

      const el = particle.el ?? document.createElement('span');
      el.className = `particle particle-${type}`;
      // Reset ALL inline styles so a recycled element never inherits stale
      // width/height/background/font from a previous particle kind.
      el.style.cssText = BASE_PARTICLE_CSS;
      el.textContent = '';

      // Échelle z du calque de jeu : les FX restent SOUS l'UI de la scène
      // (bannière 10, texte de level-up 20, dialog retour en jeu 40). Sinon les
      // chiffres de dégâts passaient devant le dialog offline (z-index 20 égal
      // + particules ajoutées après lui dans le DOM).
      if (particle.text) {
        el.textContent = particle.text;
        el.style.fontSize = `${particle.size * 3}px`;
        el.style.color = particle.color;
        el.style.fontFamily = "'Press Start 2P',monospace";
        el.style.whiteSpace = 'nowrap';
        el.style.zIndex = String(PARTICLE_Z_TEXT);
      } else {
        el.style.width = `${particle.size}px`;
        el.style.height = `${particle.size}px`;
        el.style.background = particle.color;
        el.style.borderRadius = particle.size > 2 ? '1px' : '0';
        el.style.zIndex = String(PARTICLE_Z_SPARK);
      }

      this.container.appendChild(el);
      particle.el = el;
      this.particles.push(particle);
    }

    if (!this.running) {
      this.running = true;
      this.lastTime = performance.now();
      this.animFrameId = requestAnimationFrame(this.tick);
    }
  }

  private createParticle(type: ParticleType, x: number, y: number, index: number, total: number, text?: string): ParticleSeed | null {
    switch (type) {
      case 'dust':
        return {
          x: x + (Math.random() - 0.5) * 8,
          y,
          vx: (Math.random() - 0.5) * 1,
          vy: Math.random() * 0.5 + 0.3,
          life: 600, maxLife: 600, size: 2,
          color: pickColor('dust'),
        };
      case 'spark':
        return {
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 6,
          vy: (Math.random() - 0.5) * 6 - 1,
          life: 400, maxLife: 400, size: 2,
          color: pickColor('spark'),
        };
      case 'xp_star':
        return {
          x, y,
          vx: 0,
          vy: -1.5,
          life: 2000, maxLife: 2000, size: 3,
          color: PARTICLE_COLORS.xp_star[0],
          text: '+XP',
        };
      case 'damage':
        return {
          x, y,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -1,
          life: 1500, maxLife: 1500, size: 4,
          color: PARTICLE_COLORS.damage[0],
          text: text ?? '',
        };
      case 'hit_ring': {
        const angle = (index / total) * Math.PI * 2;
        return {
          x, y,
          vx: Math.cos(angle) * 3,
          vy: Math.sin(angle) * 3,
          life: 300, maxLife: 300, size: 2,
          color: pickColor('hit_ring'),
        };
      }
      case 'crit':
        return {
          x: x + (Math.random() - 0.5) * 6,
          y: y + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 2,
          vy: -2,
          life: 800, maxLife: 800, size: 4,
          color: pickColor('crit'),
          text: 'CRIT!',
        };
      case 'hit':
        return {
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 2,
          vy: -1.2,
          life: 700, maxLife: 700, size: 3,
          color: pickColor('hit'),
        };
      case 'magic':
        return {
          x,
          y,
          vx: (Math.random() - 0.5) * 3,
          vy: -2.2,
          life: 900, maxLife: 900, size: 4,
          color: pickColor('magic'),
          text: 'MAGIC!',
        };
      case 'miss':
        return {
          x: x + (Math.random() - 0.5) * 10,
          y: y - 10 + (Math.random() - 0.5) * 5,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -1.2,
          life: 1200, maxLife: 1200, size: 3,
          color: pickColor('miss'),
          text: 'MISS',
        };
      case 'heal':
        return {
          x, y,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -1.5,
          life: 1200, maxLife: 1200, size: 4,
          color: PARTICLE_COLORS.heal[0],
          text: text ?? '',
        };
      case 'rare_reveal': {
        const angle = (index / total) * Math.PI * 2 + Math.random() * 0.5;
        const speed = 1 + Math.random() * 2;
        return {
          x: x + (Math.random() - 0.5) * 6,
          y: y + (Math.random() - 0.5) * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.5,
          life: 800 + Math.random() * 400,
          maxLife: 1200,
          size: 2 + Math.random() * 2,
          color: pickColor('rare_reveal'),
        };
      }
      case 'confetti': {
        return {
          x: x + (Math.random() - 0.5) * 30,
          y: y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 3,
          vy: -1.5 - Math.random() * 2,
          life: 1500 + Math.random() * 1000,
          maxLife: 2500,
          size: 2 + Math.random() * 2,
          color: pickColor('confetti'),
        };
      }
      case 'combo': {
        const angle = (index / total) * Math.PI * 2;
        const speed = 2 + (index % 3) * 0.5;
        return {
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 800, maxLife: 800, size: 3,
          color: pickColor('combo'),
        };
      }
      case 'xp_burst': {
        const burstAngle = (index / total) * Math.PI * 2;
        const burstSpeed = 1.5 + Math.random() * 2;
        return {
          x: x + (Math.random() - 0.5) * 4,
          y: y + (Math.random() - 0.5) * 4,
          vx: Math.cos(burstAngle) * burstSpeed,
          vy: Math.sin(burstAngle) * burstSpeed - 0.5,
          life: 1200, maxLife: 1200, size: 2,
          color: pickColor('xp_burst'),
        };
      }
      case 'spark_burst': {
        const burstAngle = (index / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
        const burstSpeed = 3 + Math.random() * 4;
        return {
          x, y,
          vx: Math.cos(burstAngle) * burstSpeed,
          vy: Math.sin(burstAngle) * burstSpeed - 1,
          life: 350, maxLife: 350, size: 2 + Math.random() * 2,
          color: pickColor('spark_burst'),
        };
      }
      case 'blood_pixel': {
        const bloodAngle = (index / total) * Math.PI + Math.random() * 0.5;
        const bloodSpeed = 1.5 + Math.random() * 2;
        return {
          x, y,
          vx: Math.cos(bloodAngle) * bloodSpeed,
          vy: Math.sin(bloodAngle) * bloodSpeed - 2,
          life: 600, maxLife: 600, size: 2 + Math.random() * 2,
          color: pickColor('blood_pixel'),
        };
      }
      case 'blocked':
        return {
          x, y,
          vx: (Math.random() - 0.5) * 0.3,
          vy: -0.8,
          life: 1200, maxLife: 1200, size: 3,
          color: PARTICLE_COLORS.blocked[0],
          text: 'BLOCKED!',
        };
      case 'counter_text':
        return {
          x, y,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -1.5,
          life: 1000, maxLife: 1000, size: 3,
          color: PARTICLE_COLORS.counter_text[0],
          text: 'COUNTER!',
        };
      case 'dodge':
        return {
          x, y,
          vx: (Math.random() - 0.5) * 1.5,
          vy: -1.8,
          life: 1100, maxLife: 1100, size: 3,
          color: PARTICLE_COLORS.dodge[0],
          text: 'DODGE!',
        };
    }
    return null;
  }

  clear() {
    for (const particle of this.particles) {
      if (particle.el?.parentNode) particle.el.parentNode.removeChild(particle.el);
      this.release(particle);
    }
    this.particles.length = 0;
  }

  private acquire(): ParticleDef {
    return this.freeList.pop() ?? {
      x: 0, y: 0, vx: 0, vy: 0, gravity: 0, drag: DEFAULT_DRAG,
      life: 0, maxLife: 0, size: 0, color: '', el: null,
    };
  }

  private release(particle: ParticleDef) {
    this.freeList.push(particle);
  }

  stop() {
    this.running = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  destroy() {
    this.stop();
    this.clear();
    this.container = null;
  }

  private tick = (now: number) => {
    if (!this.running) return;

    const delta = Math.min(now - this.lastTime, 50);
    this.lastTime = now;
    let writeIndex = 0;

    for (let readIndex = 0; readIndex < this.particles.length; readIndex++) {
      const particle = this.particles[readIndex];
      particle.life -= delta;
      if (particle.life <= 0) {
        if (particle.el?.parentNode) particle.el.parentNode.removeChild(particle.el);
        this.release(particle);
        continue;
      }

      // Integrate motion: velocity → position, then gravity + air drag.
      const step = delta / 16;
      particle.x += particle.vx * step;
      particle.y += particle.vy * step;
      particle.vy += particle.gravity * step;
      const drag = Math.pow(particle.drag, step);
      particle.vx *= drag;
      particle.vy *= drag;

      const progress = particle.maxLife > 0 ? particle.life / particle.maxLife : 0;
      const fade = easeOut(Math.max(0, Math.min(1, progress)));

      if (particle.el) {
        // Text feedback keeps full size; pixels shrink as they fade.
        const scale = particle.text ? 1 : 0.55 + 0.45 * fade;
        particle.el.style.transform = `translate(${particle.x}px,${particle.y}px) scale(${scale})`;
        particle.el.style.opacity = String(Math.max(0, fade));
      }

      this.particles[writeIndex] = particle;
      writeIndex += 1;
    }

    this.particles.length = writeIndex;

    if (writeIndex > 0) {
      this.animFrameId = requestAnimationFrame(this.tick);
    } else {
      this.running = false;
      this.animFrameId = null;
    }
  };
}
