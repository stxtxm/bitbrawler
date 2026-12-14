import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ItemSlot, PixelItemAsset } from '../../types/Item';
import type { Character } from '../../types/Character';
import { getItemStatEntries } from '../../hooks/useInventory';
import type { InventoryAutopilotApi } from '../../hooks/useInventoryAutopilot';
import { useInventoryPanel, type InventoryTab } from '../../hooks/useInventoryPanel';
import { useRovingTabs } from '../../hooks/useRovingTabs';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { ModalShell } from '../ui/ModalShell';
import { ModalHeader } from '../ui/ModalHeader';
import { useNotification } from '../../hooks/useNotification';
import { useSound } from '../../hooks/useSound';
import { ESSENCE_YIELD, MAX_UPGRADE_LEVEL } from '../../data/forgeConstants';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { FusionPanel } from '../forge/FusionPanel';
import { getUpgradeCost } from '../../utils/forgeUtils';
import { AffinityBadge } from '../AffinityBadge';
import { PixelIcon } from '../PixelIcon';
import { PixelItemIcon } from '../PixelItemIcon';
import StreakIndicator from '../StreakIndicator';
import { DailyContractsPanel } from './DailyContractsPanel';
import { ShopPanel } from '../forge/ShopPanel';
import { CosmeticShopPanel } from '../forge/CosmeticShopPanel';
import { PROGRESSION_GATES } from '../../config/progressionConfig';
import { LOOTBOX_PITY, PITY_THRESHOLD, getEpicBoostBonus, getEpicPityRemaining } from '../../utils/lootboxUtils';
import { EQUIPMENT_SLOTS, getRarityFrameClass } from '../../utils/equipmentPresentation';
import { getSetForItem } from '../../data/equipmentSets';
import { calculateSetBonuses } from '../../utils/setBonusUtils';
import { formatXpCompact, type DualXpSnapshot } from '../../utils/dualXpUtils';
import { ITEM_RARITIES, planAutoSalvage } from '../../utils/inventoryFilter';
import type {
  InventoryStatEntry,
  InventoryStatMetaMap,
} from './arenaTypes';

interface InventoryPanelProps {
  inventory: string[];
  inventoryCapacity: number;
  equippedItems: PixelItemAsset[];
  previewItem: PixelItemAsset | null;
  previewSlotLabel: string;
  previewStats: InventoryStatEntry[];
  totalBonusEntries: InventoryStatEntry[];
  lootboxResult: PixelItemAsset | null;
  lootboxRolling: boolean;
  canRollDailyLoot: boolean;
  inventoryFull: boolean;
  streak: number;
  itemStatMeta: InventoryStatMetaMap;
  isOfflineMode: boolean;
  onClose: () => void;
  onEquip: (itemId: string, slot: ItemSlot) => void;
  onUnequip: (slot: ItemSlot) => void;
  onLootboxRoll: () => void;
  onCloseLootboxResult: () => void;
  onSelectItem: (itemId: string) => void;
  onHoverItem: (id: string | null) => void;
  onDeselect?: () => void;
  previewItemId: string | null;
  pityCount?: number;
  epicPityCount?: number;
  commonStreak?: number;
  pityTriggered?: boolean;
  inventoryFilterElement?: string | null;
  characterId?: string;
  /** Modale en cours de fermeture : joue l'animation de sortie (voir useModalExitTransition). */
  closing?: boolean;
  // Forge integration
  itemUpgradeLevels?: Record<string, number>;
  onSalvage?: (itemId: string) => Promise<Character | null>;
  onUpgrade?: (itemId: string) => Promise<Character | null>;
  essence?: number;
  autopilot?: InventoryAutopilotApi;
  onApplyAutopilot?: (ids: string[]) => Promise<Character | null>;
  characterLevel?: number;
  dualXp?: DualXpSnapshot | null;
}

const SLOT_LABELS: Record<ItemSlot, string> = {
  weapon: '⚔️ WEAPONS',
  armor: '🛡️ ARMOR',
  accessory: '💍 ACCESSORIES',
};

const SLOT_SHORT_LABELS: Record<ItemSlot, string> = {
  weapon: 'WEAPON',
  armor: 'ARMOR',
  accessory: 'ACCESSORY',
};

const SLOT_ICONS: Record<ItemSlot, string> = {
  weapon: '⚔️',
  armor: '🛡️',
  accessory: '💍',
};

const INVENTORY_TABS: InventoryTab[] = ['inventory', 'shop', 'fusion', 'cosmetic'];

export const InventoryPanel = memo(function InventoryPanel({
  inventory,
  inventoryCapacity,
  equippedItems,
  previewItem,
  previewSlotLabel,
  previewStats,
  totalBonusEntries,
  lootboxResult,
  lootboxRolling,
  canRollDailyLoot,
  inventoryFull,
  streak,
  itemStatMeta,
  isOfflineMode,
  onClose,
  onEquip,
  onUnequip,
  onLootboxRoll,
  onCloseLootboxResult,
  onSelectItem,
  onHoverItem,
  onDeselect,
  previewItemId,
  pityCount = 0,
  epicPityCount = 0,
  commonStreak = 0,
  pityTriggered = false,
  itemUpgradeLevels = {},
  onSalvage,
  onUpgrade,
  essence = 0,
  autopilot,
  onApplyAutopilot,
  characterLevel = 0,
  inventoryFilterElement = null,
  characterId,
  closing = false,
  dualXp,
}: InventoryPanelProps) {
  const {
    activeTab,
    handleTabChange,
    shopUnlocked,
    fusionUnlocked,
    groupedItems,
    equippedForPreviewSlot,
    comparison,
  } = useInventoryPanel({ inventory, equippedItems, previewItem });

  const inventoryTabs = useRovingTabs<InventoryTab>({
    tabs: INVENTORY_TABS,
    activeTab,
    onChange: handleTabChange,
    isDisabled: (tab) =>
      (tab === 'shop' && !shopUnlocked) || (tab === 'fusion' && !fusionUnlocked),
    idPrefix: 'inv',
  });

  // Échap ferme d'abord la révélation lootbox, pas toute la modale.
  useEscapeKey(!!lootboxResult, onCloseLootboxResult);

  const lootboxStats = useMemo(() => getItemStatEntries(lootboxResult), [lootboxResult]);
  const isPreviewEquipped = useMemo(
    () => previewItem ? equippedItems.some((item) => item.id === previewItem.id) : false,
    [equippedItems, previewItem],
  );

  // ─── Salvage feedback (detail view) ────────────────────────────────────────
  const { notify } = useNotification();
  const { play } = useSound();
  const [salvaging, setSalvaging] = useState(false);
  const [salvagedGone, setSalvagedGone] = useState(false);
  const [essencePopup, setEssencePopup] = useState<{ id: number; amount: number } | null>(null);
  const essencePopupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset the SALVAGED flag when switching to another item's detail
  useEffect(() => {
    setSalvagedGone(false);
  }, [previewItem?.id]);

  useEffect(() => {
    return () => {
      if (essencePopupTimerRef.current) clearTimeout(essencePopupTimerRef.current);
    };
  }, []);

  const handleSalvage = useCallback(async () => {
    if (!previewItem || salvaging || !onSalvage) return;
    const item = previewItem;
    setSalvaging(true);
    try {
      const result = await onSalvage(item.id);
      if (!result) {
        play('error');
        notify('Unable to salvage this item. Try again.', 'error', 3000);
        return;
      }
      const yieldAmount = ESSENCE_YIELD[item.rarity];
      notify(
        `Salvaged ${item.name} (${item.rarity.toUpperCase()}) → +${yieldAmount} Essence`,
        'success',
        3000,
      );
      // The action returns the POST-salvage character: if the id is gone from
      // the bag (last copy), flag the detail so the button flips to SALVAGED.
      setSalvagedGone(!(result.inventory ?? []).includes(item.id));
      setEssencePopup({ id: Date.now(), amount: yieldAmount });
      play('salvage');
      // Retire the popup once its float animation is over…
      if (essencePopupTimerRef.current) clearTimeout(essencePopupTimerRef.current);
      essencePopupTimerRef.current = setTimeout(() => setEssencePopup(null), 1200);
      // …and drop the selection immediately: the item has been salvaged, the
      // detail view must not keep showing it as the selected one.
      onDeselect?.();
    } catch {
      play('error');
      notify('Failed to salvage item. Try again.', 'error', 3000);
    } finally {
      setSalvaging(false);
    }
  }, [previewItem, salvaging, onSalvage, onDeselect, notify, play]);

  const [autopilotOpen, setAutopilotOpen] = useState(false);
  const [applyingAutopilot, setApplyingAutopilot] = useState(false);
  const autopilotPlan = useMemo(
    () => autopilot
      ? planAutoSalvage(inventory, ITEM_ASSETS, autopilot.rules, {
          protectedIds: autopilot.lockedIds,
          equippedIds: equippedItems.map((item) => item.id),
          characterLevel,
        })
      : { ids: [], essence: 0 },
    [autopilot, inventory, equippedItems, characterLevel],
  );

  const handleApplyAutopilot = useCallback(async () => {
    if (!autopilot || !onApplyAutopilot || applyingAutopilot || isOfflineMode) return;
    if (autopilotPlan.ids.length === 0) return;
    const { ids, essence: gain } = autopilotPlan;
    setApplyingAutopilot(true);
    try {
      const result = await onApplyAutopilot(ids);
      if (!result) throw new Error('salvage failed');
      play('salvage');
      notify(`${ids.length} objet${ids.length > 1 ? 's' : ''} salvagé${ids.length > 1 ? 's' : ''} → +${gain} essence`, 'success', 3000);
      onDeselect?.();
    } catch {
      play('error');
      notify('Échec de l’auto-salvage. Réessayez.', 'error', 3000);
    } finally {
      setApplyingAutopilot(false);
    }
  }, [autopilot, onApplyAutopilot, applyingAutopilot, isOfflineMode, autopilotPlan, play, notify, onDeselect]);

  // ─── Upgrade in the detail view (mutualisé avec la Forge, #1387) ────────────
  const [upgrading, setUpgrading] = useState(false);
  const upgradeLevel = previewItem ? (itemUpgradeLevels[previewItem.id] ?? 0) : 0;
  const upgradeCost = previewItem ? getUpgradeCost(previewItem, upgradeLevel) : 0;
  const isUpgradeMaxLevel = upgradeLevel >= MAX_UPGRADE_LEVEL;
  const insufficientEssence = essence < upgradeCost;

  const handleUpgrade = useCallback(async () => {
    if (!previewItem || !onUpgrade || upgrading || isUpgradeMaxLevel) return;
    setUpgrading(true);
    try {
      const result = await onUpgrade(previewItem.id);
      if (!result) {
        play('error');
        notify('Upgrade failed. Try again.', 'error', 3000);
        return;
      }
      play('upgrade');
      const newLevel = result.itemUpgrades?.[previewItem.id] ?? upgradeLevel + 1;
      notify(`Upgrade success! ${previewItem.name} now +${newLevel}`, 'success', 3000);
    } catch {
      play('error');
      notify('Upgrade failed due to connection error.', 'error', 3000);
    } finally {
      setUpgrading(false);
    }
  }, [previewItem, onUpgrade, upgrading, isUpgradeMaxLevel, upgradeLevel, notify, play]);

  const epicRemaining = getEpicPityRemaining(epicPityCount);
  const epicBoost = getEpicBoostBonus(commonStreak);
  const epicBoostPct = (epicBoost * 100).toFixed(1);
  const activeSetBonus = useMemo(
    () =>
      calculateSetBonuses({
        weapon: equippedItems.find((item) => item.slot === 'weapon')?.id ?? null,
        armor: equippedItems.find((item) => item.slot === 'armor')?.id ?? null,
        accessory: equippedItems.find((item) => item.slot === 'accessory')?.id ?? null,
      }),
    [equippedItems],
  );
  const previewSet = useMemo(() => (previewItem ? getSetForItem(previewItem.id) : undefined), [previewItem]);

  return (
    <ModalShell
      onClose={onClose}
      closing={closing}
      labelledBy="inv-modal-title"
      overlayClassName="inventory-overlay"
      modalClassName={`inventory-modal${lootboxRolling ? ' lootbox-active' : ''}`}
    >
        <ModalHeader
          title="INVENTORY"
          titleId="inv-modal-title"
          onClose={onClose}
          closeLabel="Close inventory"
        />

        <div
          className="inventory-tabs"
          role="tablist"
          aria-label="Inventory sections"
          ref={inventoryTabs.listRef}
          onKeyDown={inventoryTabs.handleKeyDown}
        >
          <button
            type="button"
            {...inventoryTabs.getTabProps('inventory')}
            className={`inventory-tab ${activeTab === 'inventory' ? 'active' : ''}`}
          >
            🎒 INVENTORY
          </button>
          <button
            type="button"
            {...inventoryTabs.getTabProps('shop')}
            className={`inventory-tab ${!shopUnlocked ? 'locked' : ''} ${activeTab === 'shop' ? 'active' : ''}`}
            disabled={!shopUnlocked}
            title={shopUnlocked ? 'Shop' : `Unlocks at LVL ${PROGRESSION_GATES.SHOP_UNLOCK_LEVEL}`}
          >
            {shopUnlocked ? '🏪 SHOP' : `🔒 SHOP LVL ${PROGRESSION_GATES.SHOP_UNLOCK_LEVEL}`}
          </button>
          <button
            type="button"
            {...inventoryTabs.getTabProps('fusion')}
            className={`inventory-tab ${!fusionUnlocked ? 'locked' : ''} ${activeTab === 'fusion' ? 'active' : ''}`}
            disabled={!fusionUnlocked}
            title={fusionUnlocked ? 'Fusion' : `Unlocks at LVL ${PROGRESSION_GATES.FUSION_UNLOCK_LEVEL}`}
          >
            {fusionUnlocked ? '⚔️ FUSION' : `🔒 FUSION LVL ${PROGRESSION_GATES.FUSION_UNLOCK_LEVEL}`}
          </button>
          <button
            type="button"
            {...inventoryTabs.getTabProps('cosmetic')}
            className={`inventory-tab ${activeTab === 'cosmetic' ? 'active' : ''}`}
            title="Pixel Boutique"
          >
            🎨 BOUTIQUE
          </button>
        </div>

        {activeTab === 'inventory' ? (
          <div className="inventory-body" {...inventoryTabs.getPanelProps('inventory')}>
            <div className="inventory-roll">
              <button
                className="button lootbox-btn"
                onClick={onLootboxRoll}
                disabled={lootboxRolling || !canRollDailyLoot || inventoryFull || isOfflineMode}
                aria-label="Daily lootbox roll"
              >
                <PixelIcon type="chest" size={18} />
                <span>
                  {lootboxRolling
                    ? 'OPENING...'
                    : inventoryFull
                      ? 'INVENTORY FULL'
                      : canRollDailyLoot
                        ? 'DAILY LOOTBOX'
                        : 'COME BACK TOMORROW'}
                </span>
              </button>
              <div className="lootbox-status">
                <span>{inventory.length}/{inventoryCapacity} SLOTS</span>
                {pityCount > 0 && canRollDailyLoot && (
                  <span className="lootbox-pity-counter" title="Consecutive lootboxes without a legendary">
                    🎯 {pityCount}/{PITY_THRESHOLD}
                  </span>
                )}
              </div>
              {canRollDailyLoot && (
                <div className="lootbox-pity-info">
                  <span className="lootbox-epic-guarantee" title={`Épique minimum garanti après ${LOOTBOX_PITY.EPIC_WITHIN - 1} tirages sans épique`}>
                    ✨ Épique garanti dans ≤ {epicRemaining} ouvertures
                  </span>
                  {epicBoost > 0 && (
                    <span className="lootbox-epic-boost" title="Chaque common consécutive augmente la chance épique">
                      🍀 Chance épique boostée +{epicBoostPct}% !
                    </span>
                  )}
                </div>
              )}
              <StreakIndicator streak={streak} canRoll={canRollDailyLoot} />
              <DailyContractsPanel characterId={characterId} />
              {autopilot && (
                <button
                  type="button"
                  className={`inv-autopilot-toggle ${autopilot.rules.enabled ? 'on' : ''}`}
                  data-testid="autopilot-toggle"
                  aria-expanded={autopilotOpen}
                  aria-label="Configurer l’auto-salvage"
                  onClick={() => setAutopilotOpen((open) => !open)}
                >
                  🤖 AUTO-SALVAGE {autopilot.rules.enabled ? 'ON' : 'OFF'}
                </button>
              )}
            </div>
            {autopilot && autopilotOpen && (
              <div className="inv-autopilot-panel" data-testid="autopilot-panel">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>AUTO-SALVAGE</span>
                    <span className="settings-sub">Salvage automatique des objets après chaque loot.</span>
                  </div>
                  <button
                    type="button"
                    className={`pixel-switch ${autopilot.rules.enabled ? 'on' : 'off'}`}
                    role="switch"
                    aria-checked={autopilot.rules.enabled}
                    aria-label="Auto-salvage"
                    onClick={() => autopilot.setEnabled(!autopilot.rules.enabled)}
                  >
                    <span className="switch-knob" />
                    <span className="switch-text">{autopilot.rules.enabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
                <div className="inv-autopilot-rarities">
                  {ITEM_RARITIES.map((rarity) => (
                    <div className="inv-autopilot-rarity" key={rarity} role="radiogroup" aria-label={`Auto-salvage ${rarity}`}>
                      <span className="inv-autopilot-rarity-label">{rarity.toUpperCase()}</span>
                      {(['keep', 'salvage'] as const).map((action) => (
                        <button
                          key={action}
                          type="button"
                          role="radio"
                          aria-checked={autopilot.rules.actions[rarity] === action}
                          aria-label={`Autosalvage ${rarity} : ${action === 'keep' ? 'garder' : 'salvager'}`}
                          className={`inv-autopilot-choice ${autopilot.rules.actions[rarity] === action ? 'active' : ''}`}
                          onClick={() => autopilot.setRarityAction(rarity, action)}
                        >
                          {action === 'keep' ? 'GARDER' : 'SALVAGER'}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="settings-row">
                  <div className="settings-label">
                    <span>PROTÉGER LES SETS</span>
                    <span className="settings-sub">Garde les pièces d’ensemble, même en rareté salvager.</span>
                  </div>
                  <button
                    type="button"
                    className={`pixel-switch ${autopilot.rules.protectSets ? 'on' : 'off'}`}
                    role="switch"
                    aria-checked={autopilot.rules.protectSets}
                    aria-label="Protéger les sets"
                    onClick={() => autopilot.setProtectSets(!autopilot.rules.protectSets)}
                  >
                    <span className="switch-knob" />
                    <span className="switch-text">{autopilot.rules.protectSets ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
                <div className="inv-autopilot-apply">
                  <span data-testid="autopilot-preview">
                    {autopilotPlan.ids.length} objet{autopilotPlan.ids.length > 1 ? 's' : ''} · +{autopilotPlan.essence} essence
                  </span>
                  <button
                    type="button"
                    className="forge-action-btn"
                    data-testid="autopilot-apply"
                    aria-label="Appliquer l’autopilot"
                    disabled={autopilotPlan.ids.length === 0 || isOfflineMode || !onApplyAutopilot || applyingAutopilot}
                    onClick={handleApplyAutopilot}
                  >
                    {applyingAutopilot ? 'APPLICATION...' : 'APPLIQUER AUX SLOTS'}
                  </button>
                </div>
                <div className="settings-hint">
                  {autopilot.lockedIds.length} verrou{autopilot.lockedIds.length > 1 ? 's' : ''} · les objets verrouillés sont toujours conservés.
                </div>
              </div>
            )}
            <div className="inv-loadout">
              <div className="inv-loadout-label">EQUIPPED</div>
              {activeSetBonus.activeSet && (
                <div className={`inv-set-banner ${activeSetBonus.activeTier > 0 ? 'active' : 'partial'}`} data-testid="active-set-banner">
                  <span className="inv-set-banner-icon">{activeSetBonus.activeSet.icon}</span>
                  <span className="inv-set-banner-name">{activeSetBonus.activeSet.name}</span>
                  <span className="inv-set-banner-count">{activeSetBonus.pieceCount}/3</span>
                  {activeSetBonus.activeBonus ? (
                    <span className="inv-set-banner-effect">{activeSetBonus.activeBonus.description}</span>
                  ) : (
                    <span className="inv-set-banner-effect">Équipe 2 pièces pour activer le bonus</span>
                  )}
                </div>
              )}
              {dualXp && (dualXp.activeXp > 0 || dualXp.passiveXp > 0) && (
                <div className="inv-dual-xp" data-testid="inventory-dual-xp">
                  <div className="inv-dual-xp-entry active">
                    <span className="inv-dual-xp-label">ACTIVE XP</span>
                    <span className="inv-dual-xp-value">+{formatXpCompact(dualXp.activeXp)}</span>
                  </div>
                  <div className={`inv-dual-xp-entry passive ${dualXp.passiveAllowed ? '' : 'capped'}`}>
                    <span className="inv-dual-xp-label">PASSIVE XP</span>
                    <span className="inv-dual-xp-value">+{formatXpCompact(dualXp.passiveXp)}</span>
                    {!dualXp.passiveAllowed && <span className="inv-dual-xp-cap">CAP x2</span>}
                  </div>
                  <div className="inv-dual-xp-meta">
                    <span className={`inv-dual-xp-tier ${dualXp.tier}`}>
                      SYNERGY x{dualXp.synergyMultiplier.toFixed(2)}
                    </span>
                    {dualXp.activeStreak > 0 && <span className="inv-dual-xp-streak">WIN x{dualXp.activeStreak}</span>}
                  </div>
                </div>
              )}
              <div className="inv-loadout-slots">
                {EQUIPMENT_SLOTS.map((slot) => {
                  const item = equippedItems.find((equipped) => equipped.slot === slot);
                  return (
                    <div
                      key={slot}
                      className={`inv-loadout-slot ${item ? `filled ${getRarityFrameClass(item.rarity)}` : 'empty'}`}
                      data-slot={slot}
                      data-rarity={item ? item.rarity : 'empty'}
                    >
                      <span className="inv-loadout-slot-icon">{SLOT_ICONS[slot]}</span>
                      <span className="inv-loadout-slot-label">{SLOT_SHORT_LABELS[slot]}</span>
                      {item ? (
                        <div className="inv-loadout-item">
                          <button
                            className={`inv-loadout-item-select ${previewItemId === item.id ? 'selected' : ''}`}
                            onClick={() => onSelectItem(item.id)}
                            onMouseEnter={() => onHoverItem(item.id)}
                            onMouseLeave={() => onHoverItem(null)}
                            onFocus={() => onHoverItem(item.id)}
                            onBlur={() => onHoverItem(null)}
                            title={`View ${item.name}`}
                            aria-label={`View equipped ${item.name}`}
                          >
                            <PixelItemIcon pixels={item.pixels} size={32} />
                            {item.element && <AffinityBadge element={item.element} size={10} />}
                            <div className="inv-loadout-item-name">{item.name}</div>
                          </button>
                          <button
                            className="inv-unequip-btn"
                            onClick={() => onUnequip(slot)}
                            title="Unequip"
                            aria-label={`Unequip ${item.name}`}
                          >
                            ×
                          </button>
                        </div>
                      ) : (
                        <div className="inv-loadout-empty">EMPTY</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            {inventoryFilterElement && (
              <div className="inv-filter-banner" data-testid="inventory-filter-banner">
                Filtre: {inventoryFilterElement.toUpperCase()}
              </div>
            )}

            <div className="inv-body-content">
              <div className="inv-groups">
                {EQUIPMENT_SLOTS.map((slot) => {
                  const slotItems = groupedItems[slot];
                  if (slotItems.length === 0) return null;

                  return (
                    <div key={slot} className="inv-group">
                      <div className="inv-group-label">{SLOT_LABELS[slot]}</div>
                      <div className="inv-group-grid">
                        {slotItems.map((item) => {
                          const isSelected = previewItemId === item.id;
                          const isFilterMatch = inventoryFilterElement && item.element === inventoryFilterElement;
                          const itemSet = getSetForItem(item.id);
                          return (
                            <button
                              key={item.id}
                              className={`inv-group-item ${getRarityFrameClass(item.rarity)} ${isSelected ? 'selected' : ''} ${isFilterMatch ? 'filter-match' : ''} ${(itemUpgradeLevels[item.id] ?? 0) > 0 ? `upgraded upgraded-level-${Math.min(itemUpgradeLevels[item.id] ?? 0, 5)}` : ''}`}
                              data-rarity={item.rarity}
                              onClick={() => onSelectItem(item.id)}
                              onMouseEnter={() => onHoverItem(item.id)}
                              onMouseLeave={() => onHoverItem(null)}
                              onFocus={() => onHoverItem(item.id)}
                              onBlur={() => onHoverItem(null)}
                              onTouchStart={() => onSelectItem(item.id)}
                              title={`View ${item.name}${(itemUpgradeLevels[item.id] ?? 0) > 0 ? ` (+${itemUpgradeLevels[item.id]})` : ''}${itemSet ? ` • ${itemSet.name} set` : ''}`}
                              aria-label={`View ${item.name}`}
                            >
                              <PixelItemIcon pixels={item.pixels} size={32} />
                              {item.element && <AffinityBadge element={item.element} size={8} />}
                              {itemSet && <span className="inv-set-pip" title={itemSet.name}>{itemSet.icon}</span>}
                              {(itemUpgradeLevels[item.id] ?? 0) > 0 && (
                                <span className="inv-upgrade-badge">+{itemUpgradeLevels[item.id]}</span>
                              )}
                              {autopilot?.lockedIds.includes(item.id) && (
                                <span className="inv-lock-pip" aria-label="Objet verrouillé">🔒</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {inventory.length === 0 && (
                  <div className="inv-empty">No items in inventory. Open the daily lootbox!</div>
                )}
              </div>

              <div key={previewItem?.id ?? 'empty'} className={`inventory-details ${previewItem ? '' : 'empty'}`}>
                {previewItem ? (
                  <>
                    <div className={`inventory-item-head ${getRarityFrameClass(previewItem.rarity)}`} data-rarity={previewItem.rarity}>
                      <PixelItemIcon pixels={previewItem.pixels} size={30} />
                      <div className="inventory-item-meta">
                        <div className="inventory-item-name">{previewItem.name}</div>
                        <div className="inventory-item-sub">
                          <span className="inventory-item-slot">{previewSlotLabel}</span>
                          <span className="inventory-item-rarity">{previewItem.rarity.toUpperCase()}</span>
                          {(itemUpgradeLevels[previewItem.id] ?? 0) > 0 && (
                            <span className="inventory-item-upgrade">+{itemUpgradeLevels[previewItem.id]}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="inventory-selected-chip">SÉLECTIONNÉ</span>
                    {previewSet && (
                      <div className={`inventory-set-info ${activeSetBonus.activeSet?.id === previewSet.id && activeSetBonus.activeTier > 0 ? 'active' : ''}`} data-testid="preview-set-info">
                        <div className="inventory-set-info-head">
                          <span className="inventory-set-info-icon">{previewSet.icon}</span>
                          <span className="inventory-set-info-name">{previewSet.name}</span>
                          <span className="inventory-set-info-count">
                            {activeSetBonus.activeSet?.id === previewSet.id ? activeSetBonus.pieceCount : 0}/3
                          </span>
                        </div>
                        <div className="inventory-set-pieces">
                          {(Object.keys(previewSet.pieces) as ItemSlot[]).map((slot) => {
                            const pieceId = previewSet.pieces[slot];
                            const owned = equippedItems.some((item) => item.id === pieceId);
                            const pieceLabel = pieceId.replace(/_/g, ' ');
                            return (
                              <span key={slot} className={`inventory-set-piece ${owned ? 'owned' : ''}`}>
                                {owned ? '■' : '□'} {pieceLabel}
                              </span>
                            );
                          })}
                        </div>
                        <div className={`inventory-set-bonus ${(activeSetBonus.activeSet?.id === previewSet.id && activeSetBonus.pieceCount >= 2) ? 'unlocked' : ''}`}>
                          <span className="inventory-set-bonus-tier">2p</span>
                          <span className="inventory-set-bonus-text">{previewSet.bonuses[2].description}</span>
                        </div>
                        <div className={`inventory-set-bonus ${(activeSetBonus.activeSet?.id === previewSet.id && activeSetBonus.pieceCount >= 3) ? 'unlocked' : ''}`}>
                          <span className="inventory-set-bonus-tier">3p</span>
                          <span className="inventory-set-bonus-text">{previewSet.bonuses[3].description}</span>
                        </div>
                      </div>
                    )}
                    <div className="inventory-item-stats">
                      {previewStats.map(({ key, value }) => {
                        const meta = itemStatMeta[key];
                        return (
                          <div key={key} className="inventory-stat-row">
                            <span className="inventory-stat-icon">
                              <PixelIcon type={meta.icon} size={12} />
                            </span>
                            <span className="inventory-stat-label">{meta.label}</span>
                            <span className="inventory-stat-value">+{value}</span>
                          </div>
                        );
                      })}
                    </div>
                    {comparison.length > 0 && !isPreviewEquipped && equippedForPreviewSlot && (
                      <div className="inventory-comparison" data-testid="equipment-comparison">
                        <div className="inventory-comparison-title">
                          <span>VS EQUIPPED</span>
                          <span className="inventory-comparison-equipped-name">{equippedForPreviewSlot.name}</span>
                        </div>
                        <div className="inventory-comparison-rows">
                          {comparison.map(({ key, preview, equipped, delta }) => {
                            const meta = itemStatMeta[key];
                            const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'even';
                            return (
                              <div
                                key={key}
                                className="inventory-comparison-row"
                                data-stat={key}
                                data-direction={direction}
                              >
                                <span className="inventory-comparison-label">{meta.label}</span>
                                <span className="inventory-comparison-equipped">{equipped}</span>
                                <span className="inventory-comparison-arrow">→</span>
                                <span className="inventory-comparison-preview">{preview}</span>
                                <span className={`inventory-comparison-delta ${direction}`}>
                                  {delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : '±0'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div className={`inventory-forge-actions ${onSalvage ? 'with-salvage' : ''}`}>
                      {onSalvage && (
                        <div className="inventory-essence-yield">
                          <span className="essence-yield-label">SALVAGE YIELD</span>
                          <span className="essence-yield-value">+{ESSENCE_YIELD[previewItem.rarity]} Essence</span>
                        </div>
                      )}
                      <div className="inventory-detail-buttons">
                        <button
                          className="forge-action-btn"
                          onClick={() => onEquip(previewItem.id, previewItem.slot)}
                          disabled={isPreviewEquipped}
                          title={isPreviewEquipped ? 'Already equipped' : `Equip ${previewItem.name}`}
                          aria-label={`Equip ${previewItem.name}`}
                        >
                          {isPreviewEquipped ? 'EQUIPPED' : 'EQUIP'}
                        </button>
                        {onSalvage && (
                          <button
                            className="forge-action-btn danger"
                            onClick={handleSalvage}
                            disabled={salvaging || salvagedGone}
                            aria-label={
                              salvagedGone
                                ? `${previewItem.name} salvaged`
                                : `Salvage ${previewItem.name} for ${ESSENCE_YIELD[previewItem.rarity]} essence`
                            }
                          >
                            {salvagedGone ? 'SALVAGED ✓' : 'SALVAGE'}
                          </button>
                        )}
                        {autopilot && (
                          <button
                            type="button"
                            className="forge-action-btn inv-lock-btn"
                            aria-label={`${autopilot.lockedIds.includes(previewItem.id) ? 'Déverrouiller' : 'Verrouiller'} ${previewItem.name}`}
                            aria-pressed={autopilot.lockedIds.includes(previewItem.id)}
                            onClick={() => autopilot.toggleLockedId(previewItem.id)}
                          >
                            {autopilot.lockedIds.includes(previewItem.id) ? '🔓 DÉVERROUILLER' : '🔒 VERROUILLER'}
                          </button>
                        )}
                      </div>
                      {onUpgrade && (
                        <div className="forge-action-bar inventory-upgrade-bar">
                          <div className="forge-action-info">
                            {isUpgradeMaxLevel
                              ? 'Item is already at maximum level'
                              : insufficientEssence
                                ? `Not enough essence! Need ${upgradeCost}, have ${essence.toFixed(2)}.`
                                : `Upgrade cost: ${upgradeCost} Essence`}
                          </div>
                          <button
                            className="forge-action-btn"
                            onClick={handleUpgrade}
                            disabled={upgrading || isUpgradeMaxLevel || insufficientEssence}
                            aria-label={`Upgrade ${previewItem.name}`}
                            data-click-sound="none"
                          >
                            {upgrading ? 'UPGRADING...' : isUpgradeMaxLevel ? 'MAXED' : 'UPGRADE'}
                          </button>
                        </div>
                      )}
                    </div>
                    {essence > 0 && (
                      <div className="inventory-essence-total">
                        <span className="essence-total-label">ESSENCE</span>
                        <span className="essence-total-value">{essence.toFixed(2)}</span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="inventory-empty-details">TAP AN ITEM TO VIEW BONUSES</div>
                )}

                {totalBonusEntries.length > 0 && (
                  <div className="inventory-bonus-summary">
                    <div className="bonus-title">TOTAL BONUS</div>
                    <div className="bonus-list">
                      {totalBonusEntries.map(({ key, value }) => {
                        const meta = itemStatMeta[key];
                        return (
                          <div key={key} className="bonus-chip">
                            <PixelIcon type={meta.icon} size={10} />
                            <span className="bonus-label">{meta.label}</span>
                            <span className="bonus-value">+{value}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : activeTab === 'fusion' ? (
          <div className="inventory-fusion-tab" {...inventoryTabs.getPanelProps('fusion')}>
            <FusionPanel onClose={() => handleTabChange('inventory')} />
          </div>
        ) : activeTab === 'cosmetic' ? (
          <div className="inventory-cosmetic-tab" {...inventoryTabs.getPanelProps('cosmetic')}>
            <CosmeticShopPanel onClose={onClose} />
          </div>
        ) : shopUnlocked ? (
          <div className="inventory-shop-tab" {...inventoryTabs.getPanelProps('shop')}>
            <ShopPanel onClose={onClose} />
          </div>
        ) : (
          <div className="inventory-shop-tab inventory-shop-locked" {...inventoryTabs.getPanelProps('shop')}>
            <div className="shop-locked-message">
              <span className="shop-locked-icon">🔒</span>
              <p className="shop-locked-text">Shop unlocks at LVL {PROGRESSION_GATES.SHOP_UNLOCK_LEVEL}</p>
              <p className="shop-locked-hint">Fight battles and level up to access the 8-Bit Emporium!</p>
            </div>
          </div>
        )}

        {/* Floating "+X Essence" gain popup — anchored to the modal instead of
            the detail view, which unmounts immediately after a successful
            salvage (instant deselect). */}
        {essencePopup && (
          <span
            key={essencePopup.id}
            className="forge-essence-popup forge-essence-popup--modal"
            aria-hidden="true"
          >
            +{essencePopup.amount} Essence
          </span>
        )}

        {lootboxResult && (
          <div
            className={`lootbox-result-overlay ${lootboxResult.rarity === 'legendary' ? 'lootbox-result-overlay-legendary' : ''}`}
            role="dialog"
            aria-label="Lootbox reward"
            onClick={onCloseLootboxResult}
          >
            <div className={`lootbox-result-card rarity-${lootboxResult.rarity} ${lootboxResult.rarity === 'epic' ? 'rare-reveal-epic' : ''} ${lootboxResult.rarity === 'legendary' ? 'rare-reveal-legendary' : ''}`} onClick={onCloseLootboxResult}>
              <div className="lootbox-result-glow" />
              <div className="lootbox-result-title">NEW ITEM</div>
              {pityTriggered && (
                <div className="lootbox-pity-toast" role="status">
                  🍀 Le destin se rééquilibre !
                </div>
              )}
              <div className="lootbox-result-item">
                <div className="lootbox-result-icon">
                  <PixelItemIcon pixels={lootboxResult.pixels} size={64} />
                </div>
                <div className="lootbox-result-meta">
                  <div className="lootbox-result-name">{lootboxResult.name}</div>
                  <div className="lootbox-result-rarity">{lootboxResult.rarity.toUpperCase()}</div>
                </div>
              </div>
              <div className="lootbox-result-stats">
                {lootboxStats.map(({ key, value }) => {
                  const meta = itemStatMeta[key];
                  return (
                    <div key={key} className="lootbox-result-stat">
                      <PixelIcon type={meta.icon} size={12} />
                      <span className="lootbox-stat-label">{meta.label}</span>
                      <span className="lootbox-stat-value">+{value}</span>
                    </div>
                  );
                })}
              </div>
              <div className="lootbox-result-hint">TAP TO CONTINUE</div>
            </div>
          </div>
        )}

        {lootboxRolling && (
          <div className="lootbox-overlay">
            <div className="lootbox-anim">
              <PixelIcon type="chest" size={46} />
              <div className="lootbox-text">OPENING...</div>
            </div>
          </div>
        )}
    </ModalShell>
  );
});
