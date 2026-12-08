import { useState } from 'react';
import { ModalShell } from '../ui/ModalShell';
import { PixelItemIcon } from '../PixelItemIcon';
import type { PixelItemAsset } from '../../types/Item';
import {
  formatComebackAbsence,
  getComebackChestState,
  isComebackChestClaimable,
  loadClaimedComebackAbsence,
  saveClaimedComebackAbsence,
  type ComebackBonus,
} from '../../utils/lootboxUtils';

export interface ComebackChestProps {
  characterId?: string;
  lastActive: unknown;
  now?: number;
  reward?: PixelItemAsset | null;
  onClaim: (bonus: ComebackBonus) => void;
  onClose?: () => void;
}

export function ComebackChest({
  characterId = '',
  lastActive,
  now,
  reward = null,
  onClaim,
  onClose,
}: ComebackChestProps) {
  const resolvedNow = now ?? Date.now();
  const [claimedAbsence, setClaimedAbsence] = useState(() => loadClaimedComebackAbsence(characterId));
  const [dismissed, setDismissed] = useState(false);
  const state = getComebackChestState(lastActive, resolvedNow);

  if (dismissed) return null;

  if (reward) {
    return (
      <ModalShell labelledBy="comeback-chest-title" modalClassName="comeback-chest-modal">
        <h2 id="comeback-chest-title">Coffret de retour</h2>
        <div className="comeback-chest-reward">
          <PixelItemIcon pixels={reward.pixels} size={48} />
          <div>
            <div className="comeback-chest-reward-name">{reward.name}</div>
            <div className="comeback-chest-reward-rarity">{reward.rarity.toUpperCase()}</div>
          </div>
        </div>
        <div className="comeback-chest-actions">
          <button type="button" onClick={() => onClose?.()}>Continuer</button>
        </div>
      </ModalShell>
    );
  }

  if (!isComebackChestClaimable(claimedAbsence, lastActive, resolvedNow)) return null;

  const handleClaim = () => {
    const absenceStartedAt = resolvedNow - state.absenceMs;
    saveClaimedComebackAbsence(characterId, absenceStartedAt);
    setClaimedAbsence(absenceStartedAt);
    onClaim(state.bonus);
  };

  const handleDismiss = () => {
    setDismissed(true);
    onClose?.();
  };

  return (
    <ModalShell labelledBy="comeback-chest-title" modalClassName="comeback-chest-modal">
      <h2 id="comeback-chest-title">Pendant ton absence</h2>
      <p className="comeback-chest-duration">Absent pendant {formatComebackAbsence(state.absenceHours)}</p>
      <p className="comeback-chest-bonus">Bonus de retour · {state.bonus.label}</p>
      <p className="comeback-chest-guarantee">Rareté garantie : {state.bonus.minRarity ?? 'aucune'}</p>
      <div className="comeback-chest-actions">
        <button type="button" onClick={handleClaim}>Ouvrir le coffret</button>
        <button type="button" onClick={handleDismiss}>Plus tard</button>
      </div>
    </ModalShell>
  );
}
