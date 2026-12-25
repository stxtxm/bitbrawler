import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ModalShell } from '../ui/ModalShell';
import { ParticleSystem } from '../../utils/particleSystem';
import type { ReturnRitualSummary } from '../../utils/returnRitualUtils';
import type { ReturnRiteDefinition, ReturnRiteId } from '../../utils/returnRites';
import { ReturnRiteChoice } from './ReturnRiteChoice';

export interface ReturnRitualModalProps {
  summary: ReturnRitualSummary;
  onClaim: () => void;
  riteOffers?: ReturnRiteDefinition[];
  selectedRiteId?: ReturnRiteId | null;
  onSelectRite?: (id: ReturnRiteId) => void;
}

const COUNT_UP_MS = 1_100;

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)')?.matches === true;

const formatWindow = (hours: number): string => {
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  const wholeHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (wholeHours === 0) return `${minutes} min`;
  if (minutes === 0) return `${wholeHours} h`;
  return `${wholeHours} h ${minutes} min`;
};

const formatAmount = (value: number): string => {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '');
};

function useCountUp(target: number): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!Number.isFinite(target) || target <= 0 || prefersReducedMotion()) {
      setValue(target);
      return;
    }

    let frame = 0;
    let startedAt: number | null = null;

    const step = (now: number) => {
      if (startedAt === null) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / COUNT_UP_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return value;
}

// Géométrie (hauteur, scroll, safe-areas) déléguée à `.return-ritual-*`
// dans _mobile-shell.scss : le viewport mobile est piloté par --app-h
// (visualViewport) et un `height: 100%` inline dépassait sous la barre d'URL.
// Le panneau n'est plus un conteneur flex centré : sur petit écran, un enfant
// plus haut que le parent centré débordait par le haut et devenait
// inaccessible au scroll. L'overlay porte le scroll, le panneau `margin:auto`.
const modalStyle: CSSProperties = {
  position: 'relative',
  width: '100%',
  textAlign: 'center',
  border: '2px solid rgba(255, 204, 64, 0.5)',
  background:
    'radial-gradient(120% 80% at 50% 0%, rgba(255, 196, 64, 0.18) 0%, transparent 55%), radial-gradient(90% 60% at 50% 110%, rgba(120, 60, 200, 0.22) 0%, transparent 60%), linear-gradient(180deg, #1a1020 0%, #08040a 100%)',
};

const glowStyle: CSSProperties = {
  position: 'absolute',
  inset: '-20%',
  pointerEvents: 'none',
  background: 'radial-gradient(circle at 50% 32%, rgba(255, 210, 90, 0.22) 0%, transparent 55%)',
  animation: 'breathe 3.2s ease-in-out infinite',
};

const fxStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  overflow: 'hidden',
  zIndex: 1,
};

const contentStyle: CSSProperties = {
  position: 'relative',
  zIndex: 2,
  width: '100%',
  maxWidth: '360px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '12px',
};

const kickerStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.46rem',
  letterSpacing: '2px',
  color: '#ffcc66',
  textShadow: '0 0 12px rgba(255, 190, 60, 0.65)',
};

const titleStyle: CSSProperties = {
  margin: 0,
  fontSize: 'clamp(0.95rem, 5vw, 1.25rem)',
  lineHeight: 1.5,
  color: '#ffe9a8',
  textShadow: '0 2px 0 #000, 0 0 18px rgba(255, 190, 60, 0.55)',
};

const windowStyle: CSSProperties = {
  margin: 0,
  padding: '4px 8px',
  border: '1px solid rgba(255, 204, 64, 0.28)',
  borderRadius: '6px',
  background: 'rgba(255, 204, 64, 0.07)',
  fontSize: '0.52rem',
  lineHeight: 1.6,
  color: '#f3e6c8',
};

const capStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.44rem',
  letterSpacing: '1px',
  color: '#ffb86b',
};

const statsStyle: CSSProperties = {
  width: '100%',
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '8px',
};

const statCardStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '4px',
  padding: '10px 6px',
  border: '1px solid rgba(255, 204, 64, 0.22)',
  borderRadius: '10px',
  background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.015))',
  boxShadow: 'inset 0 1px 0 rgba(255, 235, 160, 0.08)',
};

const statIconStyle: CSSProperties = {
  fontSize: '1rem',
  lineHeight: 1,
};

const statValueStyle: CSSProperties = {
  fontSize: '0.82rem',
  lineHeight: 1.3,
  minHeight: '1.3em',
};

const statLabelStyle: CSSProperties = {
  fontSize: '0.42rem',
  letterSpacing: '1px',
  textTransform: 'uppercase',
  color: 'rgba(255, 255, 255, 0.55)',
};

const flavorStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.5rem',
  lineHeight: 1.7,
  color: 'rgba(255, 255, 255, 0.62)',
};

const claimStyle: CSSProperties = {
  width: '100%',
  minHeight: '52px',
  marginTop: '2px',
  fontSize: '0.68rem',
  letterSpacing: '1px',
};

interface RitualStatProps {
  kind: 'fights' | 'xp' | 'essence' | 'levels';
  icon: string;
  value: string;
  label: string;
  accent: string;
}

function RitualStat({ kind, icon, value, label, accent }: RitualStatProps) {
  return (
    <div className="return-ritual-stat" style={statCardStyle}>
      <span className="return-ritual-stat-icon" style={{ ...statIconStyle, color: accent }} aria-hidden="true">
        {icon}
      </span>
      <span
        className="return-ritual-stat-value"
        data-testid={`return-ritual-${kind}`}
        style={{ ...statValueStyle, color: accent }}
      >
        {value}
      </span>
      <span className="return-ritual-stat-label" style={statLabelStyle}>
        {label}
      </span>
    </div>
  );
}

export function ReturnRitualModal({
  summary,
  onClaim,
  riteOffers = [],
  selectedRiteId = null,
  onSelectRite,
}: ReturnRitualModalProps) {
  const animatedXp = useCountUp(summary.xp);
  const animatedEssence = useCountUp(summary.essence);
  const fxHostRef = useRef<HTMLDivElement | null>(null);
  const hasGains =
    summary.fights > 0 || summary.xp > 0 || summary.essence > 0 || summary.levels > 0;

  useEffect(() => {
    const host = fxHostRef.current;
    if (!host || prefersReducedMotion()) return;

    const system = new ParticleSystem(48);
    system.mount(host);
    const { width, height } = host.getBoundingClientRect();
    const centerX = width > 0 ? width / 2 : 160;
    const centerY = height > 0 ? height * 0.3 : 120;

    system.emit('confetti', centerX, centerY, 18);
    system.emit('spark_burst', centerX, centerY + 24, 14);
    const burstTimer = window.setTimeout(() => {
      system.emit('spark_burst', centerX, centerY + 90, 10);
    }, 280);

    return () => {
      window.clearTimeout(burstTimer);
      system.destroy();
    };
  }, []);

  const modal = (
    <ModalShell
      dismissible={false}
      labelledBy="return-ritual-title"
      overlayClassName="return-ritual-overlay"
      modalClassName="return-ritual-modal"
      modalStyle={modalStyle}
    >
      <div className="return-ritual-glow" style={glowStyle} aria-hidden="true" />
      <div ref={fxHostRef} className="return-ritual-fx" style={fxStyle} aria-hidden="true" />

      <div className="return-ritual-content" style={contentStyle}>
        <p className="return-ritual-kicker" style={kickerStyle}>
          ✦ RETOUR DU BRAWLER ✦
        </p>

        <h2 id="return-ritual-title" className="return-ritual-title" style={titleStyle}>
          Pendant ton absence
        </h2>

        <p className="return-ritual-window" style={windowStyle}>
          Tu étais absent {formatWindow(summary.cappedHours)}
        </p>

        {summary.wasCapped && (
          <p className="return-ritual-cap" style={capStyle}>
            8h max prises en compte
          </p>
        )}

        <div className="return-ritual-stats" style={statsStyle}>
          <RitualStat kind="fights" icon="⚔" value={String(summary.fights)} label="Combats" accent="#ff9a6b" />
          <RitualStat kind="xp" icon="✨" value={formatAmount(animatedXp)} label="XP" accent="#ffe27a" />
          <RitualStat kind="essence" icon="💎" value={formatAmount(animatedEssence)} label="Essence" accent="#c084fc" />
          <RitualStat
            kind="levels"
            icon="⬆"
            value={summary.levels > 0 ? `+${summary.levels}` : '0'}
            label="Niveaux"
            accent="#7ce38b"
          />
        </div>

        <p className="return-ritual-flavor" style={flavorStyle}>
          {hasGains
            ? 'Ton brawler a continué de forger sa légende.'
            : 'Même le repos forge un brawler. Ton prochain run t attend.'}
        </p>

        {onSelectRite && (
          <ReturnRiteChoice
            offers={riteOffers}
            selectedId={selectedRiteId}
            onSelect={onSelectRite}
          />
        )}

        <button
          type="button"
          className="button primary-btn return-ritual-claim"
          style={claimStyle}
          onClick={onClaim}
        >
          RÉCLAMER
        </button>
      </div>
    </ModalShell>
  );

  // Portal sur body : le panneau est monté dans `.idle-runner-box`
  // (`container-type`) puis `.scene-box` (`overflow: hidden`). Un ancêtre qui
  // crée un containing block pour `position: fixed` rogne l'overlay à la
  // hauteur de la scène — même correctif que le popup WELCOME BACK.
  // Hors DOM (SSR), rendu direct : pas de portail possible.
  return typeof document === 'undefined' ? modal : createPortal(modal, document.body);
}
