import { memo, useState } from 'react';
import { ModalShell } from '../ui/ModalShell';
import { ModalHeader } from '../ui/ModalHeader';
import { useModalExitTransition } from '../../hooks/useModalExitTransition';
import type { UseCrewResult } from '../../hooks/useCrew';
import type { CrewEmote } from '../../config/crewConfig';
import { getContributionPercent, isValidInviteCode } from '../../utils/crewUtils';

export interface CrewPanelProps {
  open: boolean;
  crew: UseCrewResult;
  onClose: () => void;
}

const CREW_EMOTE_LABELS: Record<CrewEmote, string> = {
  gg: 'GG',
  ready: 'READY',
  fire: 'FIRE',
  focus: 'FOCUS',
  thanks: 'THANKS',
  wait: 'WAIT',
};

const sectionStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
  padding: '8px',
} as const;

const rowStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '8px',
} as const;

const formStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  padding: '8px',
} as const;

const listStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  margin: 0,
  padding: 0,
  listStyle: 'none',
} as const;

const memberStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '8px',
  padding: '4px 6px',
  background: 'rgba(0, 0, 0, 0.25)',
} as const;

const emotesStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '4px',
} as const;

const errorStyle = { color: '#ff7777', fontSize: '0.45rem' } as const;
const noticeStyle = { color: '#ffcc66', fontSize: '0.45rem' } as const;

const formatPercent = (value: number): string =>
  `${Math.round(Number.isFinite(value) ? value : 0)} %`;

export const CrewPanel = memo(function CrewPanel({ open, crew, onClose }: CrewPanelProps) {
  const { mounted, closing } = useModalExitTransition(open);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [createFailed, setCreateFailed] = useState(false);
  const [joinError, setJoinError] = useState<'invalid' | 'failed' | null>(null);

  if (!mounted) return null;

  const activeCrew = crew.crew;
  const maxHp = activeCrew?.pool.bossMaxHp ?? 0;
  const hpLeft = activeCrew?.pool.bossHp ?? 0;
  const damagePercent = maxHp > 0 ? ((maxHp - hpLeft) / maxHp) * 100 : 0;

  const handleCreate = () => {
    const trimmed = name.trim();
    if (!trimmed || crew.loading) return;
    setCreateFailed(false);
    void crew.create(trimmed).then((created) => {
      if (created) setName('');
      else setCreateFailed(true);
    });
  };

  const handleJoin = () => {
    if (!isValidInviteCode(code) || crew.loading) {
      setJoinError('invalid');
      return;
    }
    setJoinError(null);
    void crew.join(code).then((joined) => {
      if (joined) setCode('');
      else setJoinError('failed');
    });
  };

  const handleCopy = () => {
    void crew.shareCode().then((copied) => setCopyStatus(copied ? 'copied' : 'failed'));
  };

  return (
    <ModalShell
      dismissible
      closing={closing}
      onClose={onClose}
      labelledBy="crew-panel-title"
      overlayClassName="inventory-overlay crew-overlay"
      modalClassName="inventory-modal crew-modal"
    >
      <ModalHeader
        title="Crew Raids"
        titleId="crew-panel-title"
        onClose={onClose}
        closeLabel="Close crew raids"
      />

      <div className="crew-panel-body">
        {!crew.available ? (
          <div className="crew-unavailable" data-testid="crew-unavailable" style={sectionStyle}>
            <strong>CREW RAIDS INDISPONIBLES</strong>
            <span style={noticeStyle}>
              La table des crews n’existe pas encore : la migration de base de données est en
              attente. Aucune création ni jointure n’est possible pour l’instant.
            </span>
          </div>
        ) : activeCrew ? (
          <>
            <div className="crew-identity" style={sectionStyle}>
              <strong data-testid="crew-name">{activeCrew.name}</strong>
              <div style={rowStyle}>
                <span data-testid="crew-invite-code">{activeCrew.inviteCode}</span>
                <button
                  type="button"
                  className="button secondary-btn"
                  onClick={handleCopy}
                  disabled={crew.loading || !activeCrew.inviteCode}
                >
                  COPIER LE CODE
                </button>
              </div>
              <span data-testid="crew-copy-status" aria-live="polite" style={noticeStyle}>
                {copyStatus === 'copied'
                  ? 'Code copié'
                  : copyStatus === 'failed'
                    ? 'Copie impossible'
                    : ''}
              </span>
            </div>

            <div className="boss-hp-strip">
              <div
                className="boss-hp-bar"
                data-testid="crew-pool-hp"
                role="progressbar"
                aria-label="HP du pool partagé"
                aria-valuemin={0}
                aria-valuemax={maxHp}
                aria-valuenow={hpLeft}
              >
                <div className="boss-hp-fill" style={{ width: `${damagePercent}%` }} />
              </div>
              <div className="boss-hp-values">
                <span>{activeCrew.pool.bossId} · POOL PARTAGÉ</span>
                <span>
                  {Math.round(hpLeft)} / {Math.round(maxHp)} PV
                </span>
              </div>
              <div className="boss-hp-meta">
                <span>{formatPercent(damagePercent)} DE DÉGÂTS</span>
                <span>VOTRE CONTRIBUTION {formatPercent(crew.contributionPercent)}</span>
              </div>
            </div>

            {crew.isFrozen && (
              <p className="crew-frozen" data-testid="crew-frozen" style={noticeStyle}>
                Pool gelé : crew inactif depuis trop longtemps. Les dégâts ne sont plus comptés tant
                que le crew n’est pas relancé.
              </p>
            )}

            <ul className="crew-members" style={listStyle}>
              {activeCrew.members.map((member) => (
                <li
                  key={member.id}
                  className="crew-member"
                  data-testid={`crew-member-${member.id}`}
                  style={memberStyle}
                >
                  <span>{member.name}</span>
                  <span>{formatPercent(getContributionPercent(member.contribution, activeCrew.members))}</span>
                </li>
              ))}
            </ul>

            <div className="crew-emotes" style={emotesStyle}>
              {Object.values(crew.emotes).map((emote) => (
                <button
                  key={emote}
                  type="button"
                  className="button secondary-btn"
                  onClick={() => crew.sendEmote(emote)}
                  disabled={crew.loading}
                >
                  {CREW_EMOTE_LABELS[emote]}
                </button>
              ))}
            </div>
            <span data-testid="crew-last-emote" aria-live="polite" style={noticeStyle}>
              {crew.lastEmote ? CREW_EMOTE_LABELS[crew.lastEmote] : ''}
            </span>

            <button
              type="button"
              className="button secondary-btn"
              onClick={() => {
                void crew.leave();
              }}
              disabled={crew.loading}
            >
              QUITTER LE CREW
            </button>
          </>
        ) : (
          <>
            <form
              className="crew-create-form"
              style={formStyle}
              onSubmit={(event) => {
                event.preventDefault();
                handleCreate();
              }}
            >
              <label htmlFor="crew-create-name">Nom du crew</label>
              <input
                id="crew-create-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={crew.loading}
              />
              <button type="submit" className="button primary-btn" disabled={crew.loading || !name.trim()}>
                CRÉER UN CREW
              </button>
              {createFailed && (
                <span className="crew-create-error" data-testid="crew-create-error" style={errorStyle}>
                  Création impossible, réessayez.
                </span>
              )}
            </form>

            <form
              className="crew-join-form"
              style={formStyle}
              onSubmit={(event) => {
                event.preventDefault();
                handleJoin();
              }}
            >
              <label htmlFor="crew-join-code">Code d’invitation</label>
              <input
                id="crew-join-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setJoinError(null);
                }}
                disabled={crew.loading}
              />
              <button type="submit" className="button primary-btn" disabled={crew.loading || !code.trim()}>
                REJOINDRE UN CREW
              </button>
              {joinError && (
                <span className="crew-join-error" data-testid="crew-join-error" style={errorStyle}>
                  {joinError === 'invalid'
                    ? 'Code invalide : 6 caractères attendus.'
                    : 'Crew introuvable ou jointure impossible.'}
                </span>
              )}
            </form>
          </>
        )}
      </div>
    </ModalShell>
  );
});
