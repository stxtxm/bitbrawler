import { memo, type CSSProperties } from 'react';
import type { SessionWrapSummary } from '../../utils/sessionWrapUtils';
import { ModalShell } from '../ui/ModalShell';

export interface SessionWrapPanelProps {
  summary: SessionWrapSummary;
  countdown: string;
  open: boolean;
  onClose: () => void;
  sessionWrapReminder: boolean;
  onToggleSessionWrapReminder: () => void;
  closing?: boolean;
}

const modalStyle: CSSProperties = {
  width: '100%',
  maxWidth: '440px',
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  padding: '22px 18px 18px',
  border: '1px solid rgba(255, 204, 64, 0.42)',
  background: 'linear-gradient(180deg, #1b1119 0%, #090509 100%)',
  textAlign: 'center',
};

const titleStyle: CSSProperties = {
  margin: 0,
  fontFamily: 'monospace',
  fontSize: '0.8rem',
  letterSpacing: '1px',
  color: '#ffe27a',
};

const recapStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
  gap: '6px',
};

const cellStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,
  padding: '6px 2px',
  border: '1px solid rgba(255, 255, 255, 0.08)',
  borderRadius: '8px',
  background: 'rgba(255, 255, 255, 0.035)',
};

const cellLabelStyle: CSSProperties = {
  fontSize: '0.4rem',
  letterSpacing: '0.5px',
  color: 'rgba(255, 255, 255, 0.5)',
};

const cellValueStyle: CSSProperties = {
  fontSize: '0.55rem',
  color: '#f6e4c0',
  whiteSpace: 'nowrap',
};

const energyStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.5rem',
  color: '#ffb1a1',
};

const objectiveStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
  padding: '10px',
  border: '1px solid rgba(160, 110, 240, 0.4)',
  borderRadius: '10px',
  background: 'rgba(120, 70, 200, 0.12)',
};

const objectiveLabelStyle: CSSProperties = {
  fontSize: '0.4rem',
  letterSpacing: '1px',
  color: 'rgba(215, 190, 255, 0.8)',
};

const objectiveValueStyle: CSSProperties = {
  fontSize: '0.58rem',
  color: '#eadcff',
};

const reminderStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
  fontSize: '0.5rem',
  color: '#ddd0e6',
};

const dismissStyle: CSSProperties = {
  minHeight: '38px',
  width: '100%',
};

export const SessionWrapPanel = memo(function SessionWrapPanel({
  summary,
  countdown,
  open,
  onClose,
  sessionWrapReminder,
  onToggleSessionWrapReminder,
  closing = false,
}: SessionWrapPanelProps) {
  if (!open && !closing) return null;

  return (
    <ModalShell
      dismissible
      closing={closing}
      onClose={onClose}
      label="SESSION COMPLETE"
      overlayClassName="session-wrap-overlay"
      modalClassName="session-wrap-modal"
      modalStyle={modalStyle}
    >
      <h2 className="session-wrap-title" style={titleStyle}>SESSION COMPLETE</h2>

      <div className="session-wrap-recap" style={recapStyle}>
        <div style={cellStyle}>
          <span style={cellLabelStyle}>FIGHTS</span>
          <span style={cellValueStyle}>{summary.fightsPlayed}</span>
        </div>
        <div style={cellStyle}>
          <span style={cellLabelStyle}>XP</span>
          <span style={cellValueStyle}>+{summary.xpGained} XP</span>
        </div>
        <div style={cellStyle}>
          <span style={cellLabelStyle}>LEVELS</span>
          <span style={cellValueStyle}>{summary.levelsGained}</span>
        </div>
        <div style={cellStyle}>
          <span style={cellLabelStyle}>LOOT</span>
          <span style={cellValueStyle}>{summary.lootCount}</span>
        </div>
        <div style={cellStyle}>
          <span style={cellLabelStyle}>ESSENCE</span>
          <span style={cellValueStyle}>+{summary.essenceDelta} 💎</span>
        </div>
      </div>

      <p className="session-wrap-energy" style={energyStyle}>
        Battle energy 0/5 — refill in {countdown}
      </p>

      <div className="session-wrap-objective" style={objectiveStyle}>
        <span style={objectiveLabelStyle}>OBJECTIF · {summary.nextObjective.label}</span>
        <span style={objectiveValueStyle}>{summary.nextObjective.value}</span>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={sessionWrapReminder}
        aria-label="Remind me when energy is full"
        className="session-wrap-reminder"
        style={reminderStyle}
        onClick={onToggleSessionWrapReminder}
      >
        <span aria-hidden="true">{sessionWrapReminder ? '☑' : '☐'}</span>
        Remind me when energy is full
      </button>

      <button type="button" className="button primary-btn session-wrap-dismiss" style={dismissStyle} onClick={onClose}>
        DISMISS
      </button>
    </ModalShell>
  );
});
