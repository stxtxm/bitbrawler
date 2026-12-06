import { memo, useCallback, useEffect, useState } from 'react';
import { useGame } from '../../context/GameContext';
import { useNotification } from '../../hooks/useNotification';
import { useSound } from '../../hooks/useSound';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import {
  COSMETIC_FAMILIES,
  COSMETIC_SLOTS,
  getCosmeticsByFamily,
  isCosmeticSlot,
} from '../../data/cosmeticCatalog';
import type {
  CosmeticFamily,
  CosmeticItem,
  CosmeticSlot,
  CosmeticTier,
} from '../../data/cosmeticCatalog';
import {
  equipCosmetic,
  getEquippedCosmetic,
  getOwnedCosmetics,
  grantCosmetic,
} from '../../utils/cosmeticStorage';
import '../../styles/components/_forge.scss';

interface CosmeticShopPanelProps {
  onClose: () => void;
}

const FAMILY_LABELS: Record<CosmeticFamily, string> = {
  avatar: 'AVATARS',
  trail: 'TRAÎNÉES',
  frame: 'CADRES',
  seasonal: 'PACKS SAISONNIERS',
};

const FAMILY_ICONS: Record<CosmeticFamily, string> = {
  avatar: '🎨',
  trail: '✨',
  frame: '🖼️',
  seasonal: '🎁',
};

const TIER_LABELS: Record<CosmeticTier, string> = {
  common: 'COMMON',
  rare: 'RARE',
  epic: 'EPIC',
  legendary: 'LEGENDARY',
};

export const CosmeticShopPanel = memo(function CosmeticShopPanel({
  onClose,
}: CosmeticShopPanelProps) {
  const { activeCharacter, essence, spendEssence } = useGame();
  const { notify } = useNotification();
  const { play } = useSound();

  const characterId = activeCharacter?.id ?? activeCharacter?.seed ?? null;

  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [equipped, setEquipped] = useState<Partial<Record<CosmeticSlot, string>>>({});
  const [confirmItem, setConfirmItem] = useState<CosmeticItem | null>(null);
  const [buying, setBuying] = useState(false);

  const refresh = useCallback(() => {
    if (!characterId) {
      setOwnedIds([]);
      setEquipped({});
      return;
    }
    setOwnedIds(getOwnedCosmetics(characterId).map((item) => item.id));
    const nextEquipped: Partial<Record<CosmeticSlot, string>> = {};
    for (const slot of COSMETIC_SLOTS) {
      const item = getEquippedCosmetic(characterId, slot);
      if (item) nextEquipped[slot] = item.id;
    }
    setEquipped(nextEquipped);
  }, [characterId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleCancel = useCallback(() => {
    if (buying) return;
    setConfirmItem(null);
  }, [buying]);

  useEscapeKey(confirmItem !== null, handleCancel);

  const handleConfirm = useCallback(async () => {
    if (!confirmItem || buying || !characterId) return;
    const item = confirmItem;
    if (ownedIds.includes(item.id)) {
      notify(`${item.label} est déjà possédé.`, 'error', 3000);
      setConfirmItem(null);
      return;
    }
    setBuying(true);
    try {
      const updated = await spendEssence(item.price);
      if (!updated) {
        play('error');
        notify(`Pas assez d'essence pour acheter ${item.label}.`, 'error', 3000);
        return;
      }
      grantCosmetic(characterId, item.id);
      refresh();
      play('purchase');
      notify(`${item.label} acheté !`, 'success', 3000);
    } catch {
      play('error');
      notify('Achat impossible. Réessaie.', 'error', 3000);
    } finally {
      setBuying(false);
      setConfirmItem(null);
    }
  }, [confirmItem, buying, characterId, ownedIds, notify, play, spendEssence, refresh]);

  const handleEquip = useCallback(
    (item: CosmeticItem) => {
      if (!characterId || !isCosmeticSlot(item.family)) return;
      if (equipCosmetic(characterId, item.id)) {
        refresh();
        play('equip');
        notify(`${item.label} équipé !`, 'success', 3000);
      }
    },
    [characterId, refresh, play, notify],
  );

  if (!activeCharacter) return null;

  return (
    <div className="forge-panel shop-panel cosmetic-shop-panel">
      <div className="cosmetic-shop-head">
        <div className="forge-panel-title">🎨 PIXEL BOUTIQUE</div>
        <button className="forge-close-btn" onClick={onClose} aria-label="Fermer la boutique">
          ×
        </button>
      </div>

      <div className="forge-essence-bar">
        <span className="forge-essence-label">ESSENCE</span>
        <span className="forge-essence-value">{essence.toFixed(2)}</span>
      </div>

      <div className="cosmetic-p2w-badge" role="note">
        <span aria-hidden="true">🛡️</span>
        <span>COSMÉTIQUE UNIQUEMENT · ZÉRO IMPACT COMBAT</span>
      </div>

      <div className="shop-canopy">
        {Array.from({ length: 16 }, (_, i) => (
          <div key={i} className="shop-canopy-stripe" />
        ))}
      </div>

      <div className="shop-sign">
        <span className="shop-sign-text">~ PIXEL BOUTIQUE ~</span>
        <span className="shop-sign-sub">Prix fixes · Achat ciblé</span>
      </div>

      {COSMETIC_FAMILIES.map((family) => (
        <section key={family} className="cosmetic-family" aria-label={FAMILY_LABELS[family]}>
          <div className="cosmetic-family-label">
            <span aria-hidden="true">{FAMILY_ICONS[family]}</span>
            <span>{FAMILY_LABELS[family]}</span>
          </div>
          <div className="cosmetic-grid">
            {getCosmeticsByFamily(family).map((item) => {
              const owned = ownedIds.includes(item.id);
              const isEquipped = isCosmeticSlot(item.family) && equipped[item.family] === item.id;
              return (
                <div
                  key={item.id}
                  className={`shop-offer-card cosmetic-card cosmetic-tier-${item.tier} ${owned ? 'cosmetic-owned' : ''}`}
                  data-cosmetic={item.id}
                >
                  <div className={`shop-offer-preview shop-rarity-bg-${item.tier}`}>
                    {item.palette ? (
                      <div className="cosmetic-palette" aria-hidden="true">
                        {item.palette.hairColor && (
                          <span style={{ backgroundColor: item.palette.hairColor }} />
                        )}
                        {item.palette.shirtColor && (
                          <span style={{ backgroundColor: item.palette.shirtColor }} />
                        )}
                        {item.palette.pantsColor && (
                          <span style={{ backgroundColor: item.palette.pantsColor }} />
                        )}
                      </div>
                    ) : (
                      <span className="cosmetic-family-glyph" aria-hidden="true">
                        {FAMILY_ICONS[item.family]}
                      </span>
                    )}
                  </div>

                  <div className="shop-offer-name">{item.label}</div>
                  <div className={`shop-offer-rarity shop-rarity-${item.tier}`}>
                    {TIER_LABELS[item.tier]}
                  </div>
                  <div className="shop-price">{item.price} 💎</div>

                  {owned ? (
                    <>
                      <span
                        className={`cosmetic-state ${isEquipped ? 'cosmetic-state-equipped' : ''}`}
                      >
                        {isEquipped ? 'ÉQUIPÉ' : 'POSSÉDÉ'}
                      </span>
                      {!isEquipped && isCosmeticSlot(item.family) && (
                        <button
                          className="shop-buy-btn"
                          onClick={() => handleEquip(item)}
                          aria-label={`Équiper ${item.label}`}
                        >
                          ÉQUIPER
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      className="shop-buy-btn"
                      onClick={() => setConfirmItem(item)}
                      aria-label={`Acheter ${item.label}`}
                    >
                      ACHETER
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {confirmItem && (
        <div
          className="forge-confirm-overlay"
          role="alertdialog"
          aria-modal="true"
          aria-label={`Confirmer l'achat de ${confirmItem.label}`}
        >
          <div className="forge-confirm-dialog">
            <div className="forge-confirm-title">CONFIRMER L'ACHAT</div>
            <div className="forge-confirm-item">
              <span className="forge-confirm-item-name">{confirmItem.label}</span>
              <span className="forge-confirm-item-rarity">{TIER_LABELS[confirmItem.tier]}</span>
              <span className="forge-confirm-yield">{confirmItem.price} 💎</span>
            </div>
            <div className="forge-confirm-warning">
              Achat cosmétique définitif · aucun bonus de combat
            </div>
            <div className="forge-confirm-actions">
              <button className="forge-confirm-cancel" onClick={handleCancel}>
                ANNULER
              </button>
              <button
                className="forge-confirm-ok"
                onClick={handleConfirm}
                disabled={buying}
                aria-label="Confirmer l'achat"
                data-click-sound="none"
              >
                {buying ? 'ACHAT...' : 'CONFIRMER'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
