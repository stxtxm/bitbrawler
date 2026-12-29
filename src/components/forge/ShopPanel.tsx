import { memo, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useGame } from '../../context/GameContext';
import { useNotification } from '../../hooks/useNotification';
import { useSound } from '../../hooks/useSound';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { getItemStatEntries, ITEM_STAT_META } from '../../hooks/useInventory';
import { SHOP_OFFERS, REROLL_COST, getShopPrice } from '../../data/shopConstants';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { getShopOffers, canBuyOffer, isOfferSoldOut, mergeLockedOffer, type ShopOffer } from '../../utils/shopUtils';
import { getFreeRerolls, getLockedOffer, grantRewardedReroll, isRerollUsed } from '../../utils/shopStorage';
import { getAdsRemaining } from '../../utils/rewardedAdUtils';
import { REWARDED_AD_MESSAGES } from '../../config/rewardedAdConfig';
import { PixelIcon } from '../PixelIcon';
import { PixelItemIcon } from '../PixelItemIcon';
import type { PixelItemAsset, ItemSlot } from '../../types/Item';
import type { Character } from '../../types/Character';
import '../../styles/components/_forge.scss';

interface ShopTierDef {
  id: 'novice' | 'adventurer' | 'veteran';
  name: string;
  minLevel: number;
  maxLevel: number | null;
  perk: string;
}

const SHOP_TIER_DEFS: readonly ShopTierDef[] = [
  { id: 'novice', name: 'Novice', minLevel: 1, maxLevel: 10, perk: 'Starter essentials at novice prices' },
  { id: 'adventurer', name: 'Adventurer', minLevel: 11, maxLevel: 30, perk: 'Rare gear & balanced offers' },
  { id: 'veteran', name: 'Veteran', minLevel: 31, maxLevel: null, perk: 'Epic picks & veteran bundles' },
];

const ITEM_SLOTS: readonly ItemSlot[] = ['weapon', 'armor', 'accessory'];

interface DynamicShopOffer extends ShopOffer {
  recommended?: boolean;
  recommendationReason?: string;
  offerKind?: 'standard' | 'bundle' | 'starter';
  bundleItems?: string[];
  description?: string;
}

interface ShopRecommendation {
  index: number;
  label: string;
  reason: string;
}

interface ShopBundleInfo {
  index: number;
  tag: string;
  description: string;
}

function getShopTierProgress(level: number) {
  const safeLevel = Math.max(1, Math.floor(level || 1));
  const found = SHOP_TIER_DEFS.findIndex(
    (tier) => safeLevel >= tier.minLevel && (tier.maxLevel === null || safeLevel <= tier.maxLevel),
  );
  const index = found === -1 ? 0 : found;
  const tier = SHOP_TIER_DEFS[index];
  const next = SHOP_TIER_DEFS[index + 1] ?? null;
  const progress = next
    ? Math.min(100, Math.max(0, Math.round(((safeLevel - tier.minLevel + 1) / (next.minLevel - tier.minLevel)) * 100)))
    : 100;
  return {
    tier,
    index,
    next,
    progress,
    levelsToNext: next ? Math.max(0, next.minLevel - safeLevel) : 0,
  };
}

function getEmptySlots(character: Character): Set<ItemSlot> {
  const owned = new Set<string>(character.inventory ?? []);
  const equipped = character.equippedItems;
  if (equipped) {
    for (const slot of ITEM_SLOTS) {
      const itemId = equipped[slot];
      if (itemId) owned.add(itemId);
    }
  }
  const filled = new Set<ItemSlot>();
  for (const asset of ITEM_ASSETS) {
    if (owned.has(asset.id)) filled.add(asset.slot);
  }
  const gaps = new Set<ItemSlot>();
  for (const slot of ITEM_SLOTS) {
    if (!filled.has(slot)) gaps.add(slot);
  }
  return gaps;
}

function isStarterOffer(offer: DynamicShopOffer): boolean {
  return offer.offerKind === 'starter' || /starter|bienvenue/i.test(offer.label);
}

function isBundleOffer(offer: DynamicShopOffer): boolean {
  return offer.offerKind === 'bundle'
    || isStarterOffer(offer)
    || Boolean(offer.bundleItems?.length)
    || /bundle|pack|lot/i.test(offer.label);
}

function buildRecommendations(offers: DynamicShopOffer[], character: Character): ShopRecommendation[] {
  const gaps = getEmptySlots(character);
  const result: ShopRecommendation[] = [];
  for (const offer of offers) {
    if (offer.recommended) {
      result.push({
        index: offer.index,
        label: offer.item?.name ?? 'Daily lootbox',
        reason: offer.recommendationReason ?? 'Picked for your tier',
      });
      continue;
    }
    if (offer.item) {
      const asset = ITEM_ASSETS.find((entry) => entry.id === offer.item?.id);
      if (asset && gaps.has(asset.slot)) {
        result.push({
          index: offer.index,
          label: offer.item.name,
          reason: `Fills your empty ${asset.slot} slot`,
        });
      }
      continue;
    }
    if (offer.type === 'lootbox' && gaps.size > 0 && result.length === 0) {
      result.push({
        index: offer.index,
        label: 'Daily lootbox',
        reason: 'Chance to fill an empty slot',
      });
    }
  }
  return result.slice(0, 2);
}

function buildBundles(offers: DynamicShopOffer[]): ShopBundleInfo[] {
  return offers.filter(isBundleOffer).map((offer) => ({
    index: offer.index,
    tag: isStarterOffer(offer) ? 'STARTER PACK' : 'BUNDLE',
    description: offer.description
      ?? (isStarterOffer(offer)
        ? 'Guaranteed essential gear to start your run'
        : 'Multiple essentials grouped into one value offer'),
  }));
}

const NEW_UI_STYLES = {
  section: {
    position: 'relative',
    zIndex: 1,
    margin: '0 16px 12px',
    padding: '10px 12px',
    background: 'linear-gradient(180deg, rgba(42, 26, 14, 0.95) 0%, rgba(26, 15, 8, 0.98) 100%)',
    border: '2px solid #5c3a1e',
    boxShadow: 'inset 0 1px 0 rgba(212, 165, 90, 0.12)',
  },
  title: {
    fontFamily: "'Press Start 2P', monospace",
    fontSize: '0.42rem',
    letterSpacing: '2px',
    color: '#e8c86a',
    marginBottom: '8px',
  },
  muted: {
    color: '#8b7355',
    fontSize: '0.4rem',
  },
  pill: {
    padding: '2px 6px',
    fontSize: '0.36rem',
    letterSpacing: '1px',
    border: '1px solid #c49a2a',
    background: '#2a1a0e',
    color: '#e8c86a',
  },
  badge: {
    position: 'absolute',
    top: '6px',
    left: '6px',
    padding: '2px 5px',
    fontSize: '0.34rem',
    letterSpacing: '1px',
    border: '1px solid #c49a2a',
    background: '#2a1a0e',
    color: '#e8c86a',
    zIndex: 2,
  },
} satisfies Record<string, CSSProperties>;

interface ShopPanelProps {
  onClose: () => void;
}

export const ShopPanel = memo(function ShopPanel({ onClose }: ShopPanelProps) {
  const { activeCharacter, essence, buyShopOffer, rerollShopOffers, lockShopOffer, unlockShopOffer, lockedShopOffer } = useGame();
  const { notify } = useNotification();
  const { play } = useSound();

  const [buying, setBuying] = useState(false);
  const [confirmIndex, setConfirmIndex] = useState<number | null>(null);
  const [soldOut, setSoldOut] = useState<boolean[]>(() => SHOP_OFFERS.map(() => false));
  const [purchasedIndex, setPurchasedIndex] = useState<number | null>(null);
  const [showItemGlow, setShowItemGlow] = useState(false);
  const [rerollMode, setRerollMode] = useState<'essence' | 'rewarded' | null>(null);
  const [rerolling, setRerolling] = useState(false);
  const [rerolledOffers, setRerolledOffers] = useState<ShopOffer[] | null>(null);
  const [rerollUsed, setRerollUsed] = useState(false);
  const [freeRerolls, setFreeRerolls] = useState(0);
  const [adsRemaining, setAdsRemaining] = useState(0);
  const [revealItem, setRevealItem] = useState<PixelItemAsset | null>(null);

  const { offers, lockedIndex, recommendations, bundles, tierProgress } = useMemo(() => {
    if (!activeCharacter) {
      return {
        offers: [] as DynamicShopOffer[],
        lockedIndex: null as number | null,
        recommendations: [] as ShopRecommendation[],
        bundles: [] as ShopBundleInfo[],
        tierProgress: getShopTierProgress(1),
      };
    }
    const locked = lockedShopOffer ?? getLockedOffer(activeCharacter.id ?? activeCharacter.seed);
    const base = rerolledOffers ?? getShopOffers(activeCharacter, ITEM_ASSETS);
    const merged: DynamicShopOffer[] = mergeLockedOffer(base, locked);
    return {
      offers: merged,
      lockedIndex: locked?.index ?? null,
      recommendations: buildRecommendations(merged, activeCharacter),
      bundles: buildBundles(merged),
      tierProgress: getShopTierProgress(activeCharacter.level ?? 1),
    };
  }, [activeCharacter, rerolledOffers, lockedShopOffer]);

  useEffect(() => {
    if (!activeCharacter) return;
    const newSoldOut = SHOP_OFFERS.map((_, i) => isOfferSoldOut(i, activeCharacter));
    setSoldOut(newSoldOut);
    const charId = activeCharacter.id ?? activeCharacter.seed;
    setRerollUsed(isRerollUsed(charId));
    setFreeRerolls(getFreeRerolls(charId));
    setAdsRemaining(getAdsRemaining(charId));
    // Reset rerolled offers if character changes
    setRerolledOffers(null);
  }, [activeCharacter]);

  const handleBuyClick = useCallback((index: number) => {
    if (buying || soldOut[index]) return;
    setConfirmIndex(index);
  }, [buying, soldOut]);

  const handleConfirm = useCallback(async () => {
    if (confirmIndex === null || buying) return;
    setBuying(true);
    try {
      const purchase = await buyShopOffer(confirmIndex);
      if (purchase) {
        const updatedSoldOut = [...soldOut];
        updatedSoldOut[confirmIndex] = true;
        setSoldOut(updatedSoldOut);
        setPurchasedIndex(confirmIndex);
        setShowItemGlow(true);
        play('purchase');
        const offerConfig = SHOP_OFFERS[confirmIndex];
        if (offerConfig.type === 'lootbox' && purchase.grantedItem) {
          // Reveal the rolled item — the card shows what the Coffre mystère contained
          notify(`${offerConfig.label} purchased!`, 'success', 3000);
          setRevealItem(purchase.grantedItem);
        } else if (purchase.grantedItem) {
          notify(`${offerConfig.label} purchased! → ${purchase.grantedItem.name}`, 'success', 3000);
        } else {
          notify(`${offerConfig.label} purchased!`, 'success', 3000);
        }
        setTimeout(() => {
          setShowItemGlow(false);
          setPurchasedIndex(null);
        }, 1200);
      } else {
        play('error');
        notify('Purchase failed — not enough essence or already sold out.', 'error', 3000);
      }
    } catch {
      play('error');
      notify('Failed to purchase. Try again.', 'error', 3000);
    } finally {
      setBuying(false);
      setConfirmIndex(null);
    }
  }, [confirmIndex, buying, buyShopOffer, notify, play, soldOut]);

  const handleCloseReveal = useCallback(() => {
    setRevealItem(null);
  }, []);

  const handleCancel = useCallback(() => {
    setConfirmIndex(null);
  }, []);

  const handleRerollClick = useCallback(() => {
    if (rerolling || rerollUsed) return;
    const hasFreeReroll = freeRerolls > 0;
    if (!hasFreeReroll && (activeCharacter?.essence ?? 0) < REROLL_COST) {
      play('error');
      notify(`Not enough essence to reroll (${REROLL_COST} 💎).`, 'error', 3000);
      return;
    }
    setRerollMode('essence');
  }, [rerolling, rerollUsed, freeRerolls, activeCharacter, notify, play]);

  const handleRewardedRerollClick = useCallback(() => {
    if (rerolling || adsRemaining <= 0) return;
    setRerollMode('rewarded');
  }, [rerolling, adsRemaining]);

  const handleRerollConfirm = useCallback(async () => {
    if (rerolling || rerollMode === null) return;
    setRerolling(true);
    try {
      if (rerollMode === 'rewarded') {
        const character = activeCharacter;
        const charId = character?.id ?? character?.seed;
        if (!character || !charId) return;
        const granted = grantRewardedReroll(charId);
        const remaining = getAdsRemaining(charId);
        setAdsRemaining(remaining);
        if (!granted) {
          play('error');
          notify(
            remaining === 0
              ? REWARDED_AD_MESSAGES.dailyCapReached
              : 'Rewarded ad unavailable. Try again.',
            'error',
            3000,
          );
          return;
        }
        setRerolledOffers(getShopOffers(character, ITEM_ASSETS, undefined, Math.random));
        play('reroll');
        notify('Shop offers rerolled! (rewarded ad)', 'success', 3000);
        return;
      }
      const newOffers = await rerollShopOffers();
      if (newOffers) {
        setRerolledOffers(newOffers);
        setRerollUsed(true);
        const charId = activeCharacter?.id ?? activeCharacter?.seed;
        if (charId) setFreeRerolls(getFreeRerolls(charId));
        play('reroll');
        notify(freeRerolls > 0 ? 'Shop offers rerolled! (free reroll)' : `Shop offers rerolled! (-${REROLL_COST} 💎)`, 'success', 3000);
      } else {
        play('error');
        notify('Reroll failed — not enough essence or already used today.', 'error', 3000);
      }
    } catch {
      play('error');
      notify('Failed to reroll. Try again.', 'error', 3000);
    } finally {
      setRerolling(false);
      setRerollMode(null);
    }
  }, [rerolling, rerollMode, rerollShopOffers, notify, play, activeCharacter, freeRerolls]);

  const handleRerollCancel = useCallback(() => {
    setRerollMode(null);
  }, []);

  // Échap ferme la surcouche la plus haute sans démonter la modale inventaire.
  useEscapeKey(confirmIndex !== null, handleCancel);
  useEscapeKey(rerollMode !== null, handleRerollCancel);
  useEscapeKey(revealItem !== null, handleCloseReveal);

  const canReroll = !rerollUsed && !rerolling && (freeRerolls > 0 || (activeCharacter?.essence ?? 0) >= REROLL_COST);
  const canRewardedReroll = !rerolling && adsRemaining > 0;

  if (!activeCharacter) return null;

  if (offers.length === 0) {
    return (
      <div className="forge-panel">
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
          <div className="forge-panel-title">SHOP</div>
          <button className="forge-close-btn" onClick={onClose} aria-label="Close shop panel">
            ×
          </button>
        </div>
        <div className="forge-essence-bar">
          <span className="forge-essence-label">ESSENCE</span>
          <span className="forge-essence-value">{essence.toFixed(2)}</span>
        </div>
        <div className="forge-empty-state">
          <div className="forge-empty-text">No offers available today.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="forge-panel shop-panel">
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
        <div className="forge-panel-title">🏪 SHOP</div>
        <button className="forge-close-btn" onClick={onClose} aria-label="Close shop panel">
          ×
        </button>
      </div>

      <div className="forge-essence-bar">
        <span className="forge-essence-label">ESSENCE</span>
        <span className="forge-essence-value">{essence.toFixed(2)}</span>
        </div>

      {/* Canopy / Awning */}
      <div className="shop-canopy">
        {Array.from({ length: 16 }, (_, i) => (
          <div key={i} className="shop-canopy-stripe" />
        ))}
      </div>

      {/* Shop sign */}
      <div className="shop-sign">
        <span className="shop-sign-text">~ 8-BIT EMPORIUM ~</span>
        <span className="shop-sign-sub">Daily Wares</span>
      </div>

      <div className="shop-tier-section" style={NEW_UI_STYLES.section} data-shop-tier={tierProgress.tier.id}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <span style={NEW_UI_STYLES.title}>CURRENT TIER</span>
          <span className={`shop-tier-badge shop-tier-badge-${tierProgress.tier.id}`} style={NEW_UI_STYLES.pill}>
            {tierProgress.tier.name.toUpperCase()}
          </span>
        </div>
        <div className="shop-tier-perk" style={NEW_UI_STYLES.muted}>{tierProgress.tier.perk}</div>
        <div
          className="shop-tier-milestones"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginTop: 10 }}
          role="group"
          aria-label="Tier progression milestones"
        >
          {SHOP_TIER_DEFS.map((tier, index) => (
            <div
              key={tier.id}
              className={`shop-tier-milestone ${index === tierProgress.index ? 'shop-tier-milestone-active' : ''} ${index < tierProgress.index ? 'shop-tier-milestone-done' : ''}`}
              style={{
                border: `1px solid ${index <= tierProgress.index ? '#c49a2a' : '#3a2818'}`,
                padding: '5px 4px',
                background: index === tierProgress.index ? '#2a1a0e' : '#140c07',
                textAlign: 'center',
              }}
            >
              <div style={{ color: index <= tierProgress.index ? '#e8c86a' : '#7a5a3a', fontSize: '0.36rem', letterSpacing: '1px' }}>
                {tier.name.toUpperCase()} {tier.maxLevel === null ? '31+' : `${tier.minLevel}-${tier.maxLevel}`}
              </div>
              <div className="shop-tier-bar" style={{ height: 4, marginTop: 5, background: '#0d0805', border: '1px solid #3a2818' }}>
                <div
                  style={{
                    height: '100%',
                    width: index < tierProgress.index ? '100%' : index === tierProgress.index ? `${tierProgress.progress}%` : '0%',
                    background: '#c49a2a',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="shop-tier-next" style={{ ...NEW_UI_STYLES.muted, marginTop: 8 }}>
          {tierProgress.next
            ? `${tierProgress.levelsToNext} levels to ${tierProgress.next.name}`
            : 'MAX TIER REACHED'}
        </div>
      </div>

      <div className="shop-welcome">Welcome, traveler! Browse my wares...</div>

      {/* Candle decorations */}
      <div className="shop-candle shop-candle-left" />
      <div className="shop-candle shop-candle-right" />

      {recommendations.length > 0 && (
        <div className="shop-recommendations" style={NEW_UI_STYLES.section}>
          <div style={NEW_UI_STYLES.title}>RECOMMENDED FOR YOU</div>
          {recommendations.map((rec) => (
            <div
              key={rec.index}
              className="shop-recommendation-item"
              data-recommended-index={rec.index}
              style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, padding: '4px 0', borderTop: '1px solid #3a2818' }}
            >
              <span className="shop-recommendation-name" style={{ color: '#e8c86a', fontSize: '0.4rem' }}>{rec.label}</span>
              <span className="shop-recommendation-reason" style={NEW_UI_STYLES.muted}>{rec.reason}</span>
            </div>
          ))}
        </div>
      )}

      {bundles.length > 0 && (
        <div className="shop-bundles" style={NEW_UI_STYLES.section}>
          <div style={NEW_UI_STYLES.title}>BUNDLES & STARTER PACKS</div>
          {bundles.map((bundle) => (
            <div
              key={bundle.index}
              className="shop-bundle-item"
              data-bundle-index={bundle.index}
              style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '4px 0', borderTop: '1px solid #3a2818' }}
            >
              <span className="shop-bundle-tag" style={{ ...NEW_UI_STYLES.pill, borderColor: '#4cd964', color: '#4cd964' }}>
                {bundle.tag}
              </span>
              <span className="shop-bundle-desc" style={NEW_UI_STYLES.muted}>{bundle.description}</span>
            </div>
          ))}
        </div>
      )}

      {/* Offers grid */}
      <div className="shop-vitrine">
        {offers.map((offer) => {
          // Config index (not array position): epic-replacement puts index 3 at position 1
          const index = offer.index;
          const isSold = soldOut[index];
          const isLocked = lockedIndex === index;
          const canBuy = canBuyOffer(index, activeCharacter) && !isSold && !buying;
          const isPurchasing = confirmIndex === index;

          return (
            <div
              key={index}
              data-offer-index={index}
              className={`shop-offer-card forge-rarity-${offer.item?.rarity ?? 'common'} ${isSold ? 'shop-sold' : ''} ${isLocked ? 'shop-locked' : ''} ${purchasedIndex === index && showItemGlow ? 'shop-anim-purchased' : ''}`}
            >
              {isLocked && <div className="shop-lock-badge">🔒</div>}
              {recommendations.some((rec) => rec.index === index) && (
                <div className="shop-recommendation-badge" style={NEW_UI_STYLES.badge}>FOR YOU</div>
              )}
              {bundles.some((bundle) => bundle.index === index) && (
                <div
                  className="shop-bundle-badge"
                  style={{ ...NEW_UI_STYLES.badge, left: 'auto', right: '6px', borderColor: '#4cd964', color: '#4cd964' }}
                >
                  {isStarterOffer(offer) ? 'STARTER' : 'BUNDLE'}
                </div>
              )}
              {/* Item preview area */}
              <div className={`shop-offer-preview shop-rarity-bg-${offer.item?.rarity ?? 'common'}`}>
                {offer.type === 'lootbox' ? (
                  <div className="shop-lootbox-icon">📦</div>
                ) : (
                  (() => {
                    const itemData = ITEM_ASSETS.find(a => a.id === offer.item!.id);
                    return itemData ? (
                      <PixelItemIcon pixels={itemData.pixels} size={48} />
                    ) : (
                      <div className="shop-item-placeholder" />
                    );
                  })()
                )}
              </div>

              {/* Offer label */}
              <div className="shop-offer-label">{offer.label}</div>

              {offer.item && (
                <>
                  <div className="shop-offer-name">{offer.item.name}</div>
                  <div className={`shop-offer-rarity shop-rarity-${offer.item.rarity}`}>
                    {offer.item.rarity.toUpperCase()}
                  </div>
                </>
              )}

              {offer.type === 'lootbox' && (
                <div className="shop-offer-desc">Random item (simple roll)</div>
              )}

              {/* Stats */}
              {offer.item && (
                <div className="shop-offer-stats">
                  {(() => {
                    const itemData = ITEM_ASSETS.find(a => a.id === offer.item!.id);
                    if (!itemData) return null;
                    return Object.entries(itemData.stats).map(([key, val]) => {
                      if (!val) return null;
                      const label = key === 'strength' ? 'STR' : key === 'vitality' ? 'VIT' : key === 'dexterity' ? 'DEX' : key === 'luck' ? 'LUK' : key === 'intelligence' ? 'INT' : key === 'focus' ? 'FOC' : key === 'hp' ? 'HP' : key.toUpperCase();
                      return <span key={key} className="shop-stat">{label}+{val}</span>;
                    });
                  })()}
                </div>
              )}

              {/* Price */}
              <div className="shop-price">{offer.price} 💎</div>

              {/* Buy / Sold button */}
              <button
                className={`shop-buy-btn ${isSold ? 'shop-sold-btn' : ''}`}
                onClick={() => handleBuyClick(index)}
                disabled={!canBuy}
                title={!canBuy && !isSold ? 'Not enough essence' : ''}
                aria-label={`Buy ${offer.label}`}
              >
                {isSold ? 'SOLD' : buying && isPurchasing ? '...' : 'BUY'}
              </button>

              {!isSold && (
                <button
                  className={`shop-lock-btn ${isLocked ? 'shop-lock-btn-active' : ''}`}
                  onClick={() => (isLocked ? unlockShopOffer() : lockShopOffer(offer))}
                  aria-label={`${isLocked ? 'Unlock' : 'Lock'} offer ${offer.label}`}
                  aria-pressed={isLocked}
                >
                  {isLocked ? '🔓' : '🔒'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Reroll button */}
      <div className="shop-reroll-row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button
          className={`shop-reroll-btn ${rerollUsed ? 'shop-reroll-used' : ''}`}
          onClick={handleRerollClick}
          disabled={!canReroll}
          title={rerollUsed ? 'Already rerolled today' : !canReroll ? `Need ${REROLL_COST} 💎` : `Reroll offers for ${REROLL_COST} 💎`}
          aria-label="Reroll shop offers"
        >
          {rerollUsed ? 'REROLLED' : rerolling ? 'REROLLING...' : freeRerolls > 0 ? `RELANCE (FREE x${freeRerolls})` : `RELANCE (${REROLL_COST} 💎)`}
        </button>
        <button
          className="shop-reroll-btn"
          onClick={handleRewardedRerollClick}
          disabled={!canRewardedReroll}
          title={adsRemaining <= 0 ? REWARDED_AD_MESSAGES.dailyCapReached : `Watch a short ad to reroll (${adsRemaining} left today)`}
          aria-label="Reroll offers with a rewarded ad"
        >
          {rerolling && rerollMode === 'rewarded' ? 'PUB...' : 'REROLL AVEC PUB'}
        </button>
      </div>

      {/* Reroll confirmation overlay */}
      {rerollMode !== null && (
        <div className="forge-confirm-overlay" role="alertdialog" aria-modal="true" aria-label="Confirm reroll">
          <div className="forge-confirm-dialog">
            <div className="forge-confirm-title">Confirm Reroll</div>
            <div className="forge-confirm-item">
              <span className="forge-confirm-item-name">Refresh all offers</span>
              <span className="forge-confirm-yield">{rerollMode === 'rewarded' ? 'PUB' : freeRerolls > 0 ? 'FREE' : `${REROLL_COST} 💎`}</span>
            </div>
            <div className="forge-confirm-warning">
              {rerollMode === 'rewarded'
                ? 'Watch a short ad to replace all 3 offers with new ones.'
                : 'This will replace all 3 offers with new ones.'}
            </div>
            <div className="forge-confirm-actions">
              <button className="forge-confirm-cancel" onClick={handleRerollCancel}>Cancel</button>
              <button
                className="forge-confirm-ok"
                onClick={handleRerollConfirm}
                disabled={rerolling}
                aria-label="Confirm reroll"
                data-click-sound="none"
              >
                {rerolling ? 'REROLLING...' : 'CONFIRM'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Purchase confirmation overlay */}
      {confirmIndex !== null && (() => {
        const confirmOffer = offers.find(o => o.index === confirmIndex);
        return (
          <div className="forge-confirm-overlay" role="alertdialog" aria-modal="true" aria-label="Confirm purchase">
            <div className="forge-confirm-dialog">
              <div className="forge-confirm-title">Confirm Purchase</div>
              <div className="forge-confirm-item">
                <span className="forge-confirm-item-name">{confirmOffer?.label ?? SHOP_OFFERS[confirmIndex].label}</span>
                {confirmOffer?.item && (
                  <span className="forge-confirm-item-rarity">{confirmOffer.item.rarity.toUpperCase()}</span>
                )}
                <span className="forge-confirm-yield">{confirmOffer?.price ?? getShopPrice(confirmIndex)} 💎</span>
              </div>
              <div className="forge-confirm-actions">
                <button className="forge-confirm-cancel" onClick={handleCancel}>Cancel</button>
                <button
                  className="forge-confirm-ok"
                  onClick={handleConfirm}
                  disabled={buying}
                  aria-label="Confirm purchase"
                  data-click-sound="none"
                >
                  {buying ? 'PURCHASING...' : 'CONFIRM'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Lootbox reveal — shows the item the Coffre mystère contained */}
      {revealItem && (
        <div
          className={`lootbox-result-overlay ${revealItem.rarity === 'legendary' ? 'lootbox-result-overlay-legendary' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label="Lootbox reward"
          onClick={handleCloseReveal}
        >
          <div
            className={`lootbox-result-card rarity-${revealItem.rarity} ${revealItem.rarity === 'epic' ? 'rare-reveal-epic' : ''} ${revealItem.rarity === 'legendary' ? 'rare-reveal-legendary' : ''}`}
            onClick={handleCloseReveal}
          >
            <div className="lootbox-result-glow" />
            <div className="lootbox-result-title">NEW ITEM</div>
            <div className="lootbox-result-item">
              <div className="lootbox-result-icon">
                <PixelItemIcon pixels={revealItem.pixels} size={64} />
              </div>
              <div className="lootbox-result-meta">
                <div className="lootbox-result-name">{revealItem.name}</div>
                <div className="lootbox-result-rarity">{revealItem.rarity.toUpperCase()}</div>
              </div>
            </div>
            <div className="lootbox-result-stats">
              {getItemStatEntries(revealItem).map(({ key, value }) => {
                const meta = ITEM_STAT_META[key];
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
    </div>
  );
});
