import { ModalShell } from '../ui/ModalShell';
import { useModalExitTransition } from '../../hooks/useModalExitTransition';
import type { SessionWrapSummary } from '../../utils/sessionWrapUtils';

export interface SessionWrapPanelProps {
  open: boolean;
  summary: SessionWrapSummary;
  resetCountdown: string;
  energyLeft: number;
  energyMax: number;
  sessionWrapReminder: boolean;
  onToggleSessionWrapReminder: () => void;
  onClose: () => void;
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)')?.matches === true;

const formatCount = (value: number): string =>
  Number.isFinite(value) ? String(Math.round(value)) : '0';

const formatSigned = (value: number): string => {
  if (!Number.isFinite(value) || value === 0) return '0';
  const rounded = Math.round(value * 100) / 100;
  return `${rounded > 0 ? '+' : ''}${rounded}`;
};

export function SessionWrapPanel({
  open,
  summary,
  resetCountdown,
  energyLeft,
  energyMax,
  sessionWrapReminder,
  onToggleSessionWrapReminder,
  onClose,
}: SessionWrapPanelProps) {
  const { mounted, closing } = useModalExitTransition(open);
  const reducedMotion = prefersReducedMotion();

  if (!mounted || (!open && reducedMotion)) return null;

  return (
    <ModalShell
      dismissible
      closing={closing && !reducedMotion}
      onClose={onClose}
      labelledBy="session-wrap-title"
      overlayClassName="session-wrap-overlay"
      modalClassName="session-wrap-modal"
    >
      <header className="session-wrap-header">
        <h2 id="session-wrap-title" className="session-wrap-title">
          SESSION COMPLETE
        </h2>
        <button
          type="button"
          className="session-wrap-close"
          aria-label="Close session wrap"
          onClick={onClose}
        >
          ✕
        </button>
      </header>

      <dl className="session-wrap-recap">
        <div className="session-wrap-stat">
          <dt>Fights</dt>
          <dd data-testid="session-wrap-fights">{formatCount(summary.fightsPlayed)}</dd>
        </div>
        <div className="session-wrap-stat">
          <dt>XP</dt>
          <dd data-testid="session-wrap-xp">{formatCount(summary.xpGained)}</dd>
        </div>
        <div className="session-wrap-stat">
          <dt>Levels</dt>
          <dd data-testid="session-wrap-levels">{formatSigned(summary.levelsGained)}</dd>
        </div>
        <div className="session-wrap-stat">
          <dt>Loot</dt>
          <dd data-testid="session-wrap-loot">{formatCount(summary.lootCount)}</dd>
        </div>
        <div className="session-wrap-stat">
          <dt>Essence</dt>
          <dd data-testid="session-wrap-essence">{formatSigned(summary.essenceDelta)}</dd>
        </div>
      </dl>

      <p className="session-wrap-energy" data-testid="session-wrap-energy">
        Battle energy {energyLeft}/{energyMax} — refill in {resetCountdown}
      </p>

      <div className="session-wrap-objective" data-testid="session-wrap-objective">
        <span className="session-wrap-objective-label">{summary.nextObjective.label}</span>
        <span className="session-wrap-objective-value">{summary.nextObjective.value}</span>
      </div>

      <label className="session-wrap-reminder">
        <input
          type="checkbox"
          role="switch"
          checked={sessionWrapReminder}
          onChange={onToggleSessionWrapReminder}
        />
        <span>Remind me when energy is full</span>
      </label>

      <button
        type="button"
        className="button primary-btn session-wrap-dismiss"
        onClick={onClose}
      >
        CONTINUER
      </button>
    </ModalShell>
  );
}
