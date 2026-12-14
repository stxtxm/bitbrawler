import type { ComponentProps } from 'react';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Arena from '../../pages/Arena';
import { ArenaHeader } from '../../components/arena/ArenaHeader';
import { CharacterDisplay } from '../../components/arena/CharacterDisplay';
import { ExperienceBar } from '../../components/arena/ExperienceBar';
import { InventoryPanel } from '../../components/arena/InventoryPanel';
import { SceneBox } from '../../components/arena/SceneBox';
import { StatsPanel } from '../../components/arena/StatsPanel';
import { ArenaIdleViewModel, ArenaStatOption } from '../../components/arena/arenaTypes';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { getSurgeBiome } from '../../data/liveOps';
import { BIOMES } from '../../data/biomes';
import { BIOME_LIGHTING } from '../../components/arena/sceneLighting';
import { getRushBiomeId } from '../../utils/biomeRushUtils';
import { GAME_RULES } from '../../config/gameRules';
import { Character } from '../../types/Character';
import { PixelItemAsset } from '../../types/Item';
import { ITEM_STAT_META, getItemStatEntries, useInventory } from '../../hooks/useInventory';
import { ESSENCE_YIELD } from '../../data/forgeConstants';
import { computeDualXp } from '../../utils/dualXpUtils';
import { useGame } from '../../context/GameContext';
import { useConnectionGate } from '../../hooks/useConnectionGate';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useArenaCombat } from '../../hooks/useArenaCombat';
import { useArenaLevelUp } from '../../hooks/useArenaLevelUp';
import { useIdleCombat } from '../../hooks/useIdleCombat';
import { useModalExitTransition } from '../../hooks/useModalExitTransition';
import { useSettings } from '../../hooks/useSettings';
import { useSound } from '../../hooks/useSound';
import type { BossProgress } from '../../utils/bossUtils';

vi.mock('../../components/IdleRunnerScene', () => ({
  IdleRunnerScene: () => <div data-testid="idle-runner-scene">IDLE SCENE</div>,
}));

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(() => ({ activeCharacter: { level: 10 }, essence: 100 })),
}));
vi.mock('../../hooks/useInventory', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../hooks/useInventory')>(),
  useInventory: vi.fn(),
}));
vi.mock('../../hooks/useConnectionGate', () => ({ useConnectionGate: vi.fn() }));
vi.mock('../../hooks/useOnlineStatus', () => ({ useOnlineStatus: vi.fn() }));
vi.mock('../../hooks/useArenaCombat', () => ({ useArenaCombat: vi.fn() }));
vi.mock('../../hooks/useArenaLevelUp', () => ({ useArenaLevelUp: vi.fn() }));
vi.mock('../../hooks/useIdleCombat', () => ({ useIdleCombat: vi.fn() }));
vi.mock('../../hooks/useModalExitTransition', () => ({ useModalExitTransition: vi.fn() }));
vi.mock('../../hooks/useSettings', () => ({ useSettings: vi.fn() }));
vi.mock('../../hooks/useSound', () => ({
  useSound: vi.fn(() => ({ play: vi.fn(), enabled: true, setEnabled: vi.fn() })),
}));
vi.mock('../../components/CombatView', () => ({ CombatView: () => <div>COMBAT VIEW</div> }));
vi.mock('../../components/arena/BossScreen', () => ({ BossScreen: () => <div>BOSS SCREEN</div> }));
vi.mock('../../components/arena/ActionPanel', () => ({ ActionPanel: () => <div>ACTION PANEL</div> }));
vi.mock('../../components/arena/ComebackPanel', () => ({ ComebackPanel: () => <div>COMEBACK PANEL</div> }));

const { notifySpy } = vi.hoisted(() => ({ notifySpy: vi.fn() }));

vi.mock('../../hooks/useNotification', () => ({
  useNotification: () => ({
    notify: notifySpy,
    dismiss: vi.fn(),
    clear: vi.fn(),
  }),
}));

const getItem = (id: string): PixelItemAsset => {
  const item = ITEM_ASSETS.find((asset) => asset.id === id);
  if (!item) throw new Error(`Missing test item: ${id}`);
  return item;
};

const character: Character = {
  id: 'hero-id',
  seed: 'hero-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 3,
  experience: 120,
  strength: 8,
  vitality: 7,
  dexterity: 6,
  luck: 5,
  intelligence: 4,
  focus: 5,
  hp: 44,
  maxHp: 56,
  wins: 2,
  losses: 1,
  fightsLeft: 3,
  lastFightReset: 0,
};

const statOptions: ArenaStatOption[] = [
  { key: 'strength', label: 'STR', value: 8, hint: 'Damage', icon: 'strength' },
  { key: 'vitality', label: 'VIT', value: 7, hint: 'HP / Defense', icon: 'vitality' },
];

const idle: ArenaIdleViewModel = {
  currentMonster: 'goblin',
  scenePhase: 'running',
  lastCombatResult: null,
  lastCombatXp: 18,
  offlineGains: null, // { fights: number; xp: number; levels: number; essence: number; timeAway: number } | null
  clearOfflineGains: vi.fn(),
  currentStreak: 6,
  streakMilestone: null,
  efficiency: 1.2,
  xpPerMinute: 12,
  essencePerMinute: null,
  powerRatio: 1.4,
  remainingSeconds: 125,
  recentLevelUp: null,
  idleFightsCount: 4,
  totalKills: 9,
  efficiencyData: {
    powerRatio: 1.4,
    efficiency: 1.2,
    effectiveInterval: 8,
    xpPerMinute: 12,
    essencePerMinute: 0,
    streakBonus: 0,
    streakMilestone: null,
    nextLevelTime: 125,
    speedEfficiency: 1,
    statEssenceMultiplier: 1,
  },
};

describe('arena extracted components', () => {
  it('ExperienceBar renders progress, xp gain, and max-level badge', () => {
    render(
      <ExperienceBar
        xpText="10 / 100 XP"
        xpPercentage={35}
        xpBarAnimating
        isMaxLevel
        showXpGain
        lastXpGain={25}
      />,
    );

    expect(screen.getByText('10 / 100 XP')).toBeInTheDocument();
    expect(screen.getByText('+25 XP')).toBeInTheDocument();
    expect(screen.getByText('★ MAX LEVEL ★')).toBeInTheDocument();
  });

  it('ExperienceBar keeps the legacy single lane without a dual snapshot', () => {
    const { container } = render(
      <ExperienceBar
        xpText="10 / 100 XP"
        xpPercentage={35}
        xpBarAnimating={false}
        isMaxLevel={false}
        showXpGain={false}
        lastXpGain={null}
      />,
    );

    expect(container.querySelector('.xp-dual-lanes')).toBeNull();
    expect(container.querySelector('.xp-dual-legend')).toBeNull();
  });

  it('ExperienceBar renders the active/passive split with shares', () => {
    const dual = computeDualXp(
      { ...character, fightHistory: [{ date: 1, opponentName: 'A', won: true, xpGained: 300 }], idleTotalXp: 100 },
    );
    const { container } = render(
      <ExperienceBar
        xpText="10 / 100 XP"
        xpPercentage={35}
        xpBarAnimating={false}
        isMaxLevel={false}
        showXpGain={false}
        lastXpGain={null}
        dual={dual}
      />,
    );

    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('PASSIVE')).toBeInTheDocument();
    expect(screen.getByText('+300')).toBeInTheDocument();
    expect(screen.getByText('+100')).toBeInTheDocument();
    const activeLane = container.querySelector('.xp-dual-lane.active .xp-dual-fill') as HTMLElement;
    expect(activeLane.style.width).toBe('75%');
  });

  it('ExperienceBar marks passive XP as capped beyond twice the active XP', () => {
    const dual = computeDualXp(
      { ...character, fightHistory: [{ date: 1, opponentName: 'A', won: true, xpGained: 100 }], idleTotalXp: 250 },
    );
    const { container } = render(
      <ExperienceBar
        xpText="10 / 100 XP"
        xpPercentage={35}
        xpBarAnimating={false}
        isMaxLevel={false}
        showXpGain={false}
        lastXpGain={null}
        dual={dual}
      />,
    );

    expect(container.querySelector('.xp-dual-lane.passive.capped')).not.toBeNull();
    expect(screen.getByText('CAP x2')).toBeInTheDocument();
  });

  it('StatsPanel renders combat stats, HP, and PvE efficiency', () => {
    render(
      <StatsPanel
        effectiveCharacter={character}
        pveMode
        statOptions={statOptions}
        idle={idle}
      />,
    );

    expect(screen.getByText('STR')).toBeInTheDocument();
    expect(screen.getByText('HP')).toBeInTheDocument();
    expect(screen.getByText('goblin')).toBeInTheDocument();
    expect(screen.getByText(/~0/)).toBeInTheDocument();
    expect(screen.getByText(/2m 5s/)).toBeInTheDocument();
    expect(screen.getByText('💀 9 slain')).toBeInTheDocument();
  });

  it('StatsPanel shows biome selector with locked/unlocked states and real-time rates', () => {
    const onSelectBiome = vi.fn();
    render(
      <StatsPanel
        effectiveCharacter={character}
        pveMode
        statOptions={statOptions}
        idle={{
          ...idle,
          activeBiomeId: 'plains',
          selectedBiomeId: 'plains',
          unlockedBiomeIds: ['plains', 'volcanic'],
          biomeRewardMultiplier: 1,
          onSelectBiome,
          efficiencyData: {
            ...idle.efficiencyData!,
            xpPerMinute: 120,
            essencePerMinute: 2.5,
          },
        }}
      />,
    );

    expect(screen.getByRole('radiogroup', { name: 'Idle biome' })).toBeInTheDocument();
    expect(screen.getByText('XP/min')).toBeInTheDocument();
    expect(screen.getByText(/~120/)).toBeInTheDocument();
    expect(screen.getByText(/~2.50/)).toBeInTheDocument();
    const volcanic = screen.getByRole('radio', { name: /Volcanic/i });
    expect(volcanic).not.toBeDisabled();
    fireEvent.click(volcanic);
    expect(onSelectBiome).toHaveBeenCalledWith('volcanic');
    const mountain = screen.getByRole('radio', { name: /Mountain/i });
    expect(mountain).toBeDisabled();
  });

  it('SceneBox switches between PvE runner and PvP avatar', () => {
    const { container, rerender } = render(
      <SceneBox character={character} effectiveCharacter={character} pveMode idle={idle} />,
    );

    expect(screen.getByTestId('idle-runner-scene')).toBeInTheDocument();

    rerender(<SceneBox character={character} effectiveCharacter={character} pveMode={false} idle={idle} />);
    expect(container.querySelector('.scene-pvp-center')).toBeTruthy();
  });

  it('SceneBox swaps the plains terrain for the scrolling volcanic BiomeTerrain once the first boss is slain (PvE)', () => {
    const bossSlayer: Character = {
      ...character,
      bossProgress: {
        bossId: 'void_titan',
        attacksLeft: 4,
        lastAttackReset: 0,
        bossHp: 0,
        bossMaxHp: 7008,
        bossLevel: 31,
        totalKills: 1,
        firstEncounterAt: 1,
      },
    };
    const { container } = render(
      <SceneBox character={bossSlayer} effectiveCharacter={bossSlayer} pveMode idle={idle} />,
    );

    // The static volcanic scene engine is gone…
    expect(container.querySelector('.scene-bg-root')).toBeNull();
    // …replaced by the scrolling volcanic BiomeTerrain canvas (the runner advances).
    expect(container.querySelector('canvas')).not.toBeNull();
    // The volcanic backdrop carries no corner badge (it must never mask the runner).
    expect(container.querySelector('.scene-bg-tag')).toBeNull();
  });

  it('SceneBox keeps the scrolling plains terrain before the first boss kill (PvE)', () => {
    const { container } = render(
      <SceneBox character={character} effectiveCharacter={character} pveMode idle={idle} />,
    );

    expect(container.querySelector('.scene-bg-root')).toBeNull();
    expect(container.querySelector('canvas')).not.toBeNull();
  });

  it('CharacterDisplay composes scene, XP, and stats sections', () => {
    render(
      <CharacterDisplay
        character={character}
        effectiveCharacter={character}
        pveMode
        xpBarAnimating={false}
        showXpGain
        lastXpGain={42}
        statOptions={statOptions}
        idle={idle}
      />,
    );

    expect(screen.getByTestId('idle-runner-scene')).toBeInTheDocument();
    expect(screen.getByText('EXP')).toBeInTheDocument();
    expect(screen.getByText('+42 XP')).toBeInTheDocument();
    expect(screen.getByText('LAST XP')).toBeInTheDocument();
  });

  it('CharacterDisplay shows the ascension title, essence bonus, and sprite tint', () => {
    const ascended: Character = { ...character, ascensionLevel: 5 };
    const { container } = render(
      <CharacterDisplay
        character={ascended}
        effectiveCharacter={ascended}
        pveMode
        xpBarAnimating={false}
        showXpGain={false}
        lastXpGain={null}
        statOptions={statOptions}
        idle={idle}
      />,
    );

    expect(screen.getByText('Junkyard Veteran')).toBeInTheDocument();
    expect(screen.getByText('+10% PvE ESSENCE')).toBeInTheDocument();
    const root = container.querySelector('.character-display') as HTMLElement;
    expect(root.getAttribute('data-ascension')).toBe('5');
    expect(root.style.getPropertyValue('--ascension-hue')).toBe('90deg');
  });

  it('CharacterDisplay turns the ascension badge golden at the terminal palier', () => {
    const terminal: Character = { ...character, ascensionLevel: GAME_RULES.ASCENSION.MAX_LEVEL };
    const { container } = render(
      <CharacterDisplay
        character={terminal}
        effectiveCharacter={terminal}
        pveMode
        xpBarAnimating={false}
        showXpGain={false}
        lastXpGain={null}
        statOptions={statOptions}
        idle={idle}
      />,
    );

    const badge = container.querySelector('.ascension-badge') as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.classList.contains('terminal')).toBe(true);
    expect(badge.getAttribute('data-terminal')).toBe('true');
    expect(screen.getByText('Junkyard Ascendant')).toBeInTheDocument();
    expect(screen.getByText('MAX')).toBeInTheDocument();
    expect(screen.getByText('+20% PvE ESSENCE')).toBeInTheDocument();
  });

  it('CharacterDisplay keeps the regular ascension badge below the terminal palier', () => {
    const ascended: Character = { ...character, ascensionLevel: GAME_RULES.ASCENSION.MAX_LEVEL - 1 };
    const { container } = render(
      <CharacterDisplay
        character={ascended}
        effectiveCharacter={ascended}
        pveMode
        xpBarAnimating={false}
        showXpGain={false}
        lastXpGain={null}
        statOptions={statOptions}
        idle={idle}
      />,
    );

    const badge = container.querySelector('.ascension-badge') as HTMLElement;
    expect(badge.classList.contains('terminal')).toBe(false);
    expect(badge.hasAttribute('data-terminal')).toBe(false);
    expect(screen.queryByText('MAX')).toBeNull();
  });

  it('CharacterDisplay hides ascension cosmetics at level 0', () => {
    const { container } = render(
      <CharacterDisplay
        character={character}
        effectiveCharacter={character}
        pveMode
        xpBarAnimating={false}
        showXpGain={false}
        lastXpGain={null}
        statOptions={statOptions}
        idle={idle}
      />,
    );

    expect(container.querySelector('.ascension-badge')).toBeNull();
    const root = container.querySelector('.character-display') as HTMLElement;
    expect(root.getAttribute('data-ascension')).toBe('0');
  });

  it('InventoryPanel renders loadout, item preview, and callbacks', () => {
    const rustySword = getItem('rusty_sword');
    const wornBracers = getItem('worn_bracers');
    const onClose = vi.fn();
    const onEquip = vi.fn();
    const onSelectItem = vi.fn();

    render(
      <InventoryPanel
        inventory={[rustySword.id]}
        inventoryCapacity={20}
        equippedItems={[wornBracers]}
        previewItem={rustySword}
        previewSlotLabel="WEAPON"
        previewStats={getItemStatEntries(rustySword)}
        totalBonusEntries={getItemStatEntries(wornBracers)}
        lootboxResult={null}
        lootboxRolling={false}
        canRollDailyLoot
        inventoryFull={false}
        streak={3}
        itemStatMeta={ITEM_STAT_META}
        isOfflineMode={false}
        onClose={onClose}
        onEquip={onEquip}
        onUnequip={vi.fn()}
        onLootboxRoll={vi.fn()}
        onCloseLootboxResult={vi.fn()}
        onSelectItem={onSelectItem}
        onHoverItem={vi.fn()}
        previewItemId={rustySword.id}
      />,
    );

    expect(screen.getByText('INVENTORY')).toBeInTheDocument();
    expect(screen.getByText('Rusty Sword')).toBeInTheDocument();
    expect(screen.getByText('TOTAL BONUS')).toBeInTheDocument();

    // Tapping an item in the grid only selects it (does not equip)
    fireEvent.click(screen.getByLabelText('View Rusty Sword'));
    expect(onSelectItem).toHaveBeenCalledWith(rustySword.id);
    expect(onEquip).not.toHaveBeenCalled();

    // Equipping is an explicit action from the detail view
    fireEvent.click(screen.getByLabelText('Equip Rusty Sword'));
    expect(onEquip).toHaveBeenCalledWith(rustySword.id, 'weapon');

    fireEvent.click(screen.getByLabelText('Close inventory'));
    expect(onClose).toHaveBeenCalled();
  });

  it('InventoryPanel shows the pity counter against PITY_THRESHOLD (30)', () => {
    render(
      <InventoryPanel
        inventory={[]}
        inventoryCapacity={20}
        equippedItems={[]}
        previewItem={null}
        previewSlotLabel=""
        previewStats={[]}
        totalBonusEntries={[]}
        lootboxResult={null}
        lootboxRolling={false}
        canRollDailyLoot
        inventoryFull={false}
        streak={1}
        pityCount={12}
        itemStatMeta={ITEM_STAT_META}
        isOfflineMode={false}
        onClose={vi.fn()}
        onEquip={vi.fn()}
        onUnequip={vi.fn()}
        onLootboxRoll={vi.fn()}
        onCloseLootboxResult={vi.fn()}
        onSelectItem={vi.fn()}
        onHoverItem={vi.fn()}
        previewItemId={null}
      />,
    );

    expect(screen.getByText('🎯 12/30')).toBeInTheDocument();
  });

  it('InventoryPanel affiche la garantie épique restante (issue #1140)', () => {
    render(
      <InventoryPanel
        inventory={[]}
        inventoryCapacity={20}
        equippedItems={[]}
        previewItem={null}
        previewSlotLabel=""
        previewStats={[]}
        totalBonusEntries={[]}
        lootboxResult={null}
        lootboxRolling={false}
        canRollDailyLoot
        inventoryFull={false}
        streak={1}
        pityCount={12}
        epicPityCount={12}
        itemStatMeta={ITEM_STAT_META}
        isOfflineMode={false}
        onClose={vi.fn()}
        onEquip={vi.fn()}
        onUnequip={vi.fn()}
        onLootboxRoll={vi.fn()}
        onCloseLootboxResult={vi.fn()}
        onSelectItem={vi.fn()}
        onHoverItem={vi.fn()}
        previewItemId={null}
      />,
    );

    expect(screen.getByText('✨ Épique garanti dans ≤ 4 ouvertures')).toBeInTheDocument();
  });

  it('InventoryPanel affiche le boost épique après des commons en série', () => {
    render(
      <InventoryPanel
        inventory={[]}
        inventoryCapacity={20}
        equippedItems={[]}
        previewItem={null}
        previewSlotLabel=""
        previewStats={[]}
        totalBonusEntries={[]}
        lootboxResult={null}
        lootboxRolling={false}
        canRollDailyLoot
        inventoryFull={false}
        streak={1}
        pityCount={0}
        epicPityCount={0}
        commonStreak={6}
        itemStatMeta={ITEM_STAT_META}
        isOfflineMode={false}
        onClose={vi.fn()}
        onEquip={vi.fn()}
        onUnequip={vi.fn()}
        onLootboxRoll={vi.fn()}
        onCloseLootboxResult={vi.fn()}
        onSelectItem={vi.fn()}
        onHoverItem={vi.fn()}
        previewItemId={null}
      />,
    );

    expect(screen.getByText('🍀 Chance épique boostée +3.0% !')).toBeInTheDocument();
  });

  it('InventoryPanel célèbre le pity dans la carte de récompense', () => {
    const epicItem = ITEM_ASSETS.find((asset) => asset.rarity === 'epic');
    if (!epicItem) throw new Error('Missing epic test item');
    render(
      <InventoryPanel
        inventory={[]}
        inventoryCapacity={20}
        equippedItems={[]}
        previewItem={null}
        previewSlotLabel=""
        previewStats={[]}
        totalBonusEntries={[]}
        lootboxResult={epicItem}
        lootboxRolling={false}
        canRollDailyLoot={false}
        inventoryFull={false}
        streak={1}
        pityCount={0}
        pityTriggered
        itemStatMeta={ITEM_STAT_META}
        isOfflineMode={false}
        onClose={vi.fn()}
        onEquip={vi.fn()}
        onUnequip={vi.fn()}
        onLootboxRoll={vi.fn()}
        onCloseLootboxResult={vi.fn()}
        onSelectItem={vi.fn()}
        onHoverItem={vi.fn()}
        previewItemId={null}
      />,
    );

    expect(screen.getByText('🍀 Le destin se rééquilibre !')).toBeInTheDocument();
  });

  it('InventoryPanel allows selecting an equipped item from the loadout to view its stats', () => {
    const rustySword = getItem('rusty_sword');
    const onSelectItem = vi.fn();

    render(
<InventoryPanel
        inventory={[]}
        inventoryCapacity={20}
        equippedItems={[rustySword]}
        previewItem={null}
        previewSlotLabel=""
        previewStats={[]}
        totalBonusEntries={[]}
        lootboxResult={null}
        lootboxRolling={false}
        canRollDailyLoot
        inventoryFull={false}
        streak={0}
        itemStatMeta={ITEM_STAT_META}
        isOfflineMode={false}
        onClose={vi.fn()}
        onEquip={vi.fn()}
        onUnequip={vi.fn()}
        onLootboxRoll={vi.fn()}
        onCloseLootboxResult={vi.fn()}
        onSelectItem={onSelectItem}
        onHoverItem={vi.fn()}
        previewItemId={null}
      />,
    );

    fireEvent.click(screen.getByLabelText('View equipped Rusty Sword'));
    expect(onSelectItem).toHaveBeenCalledWith(rustySword.id);
  });

  it('InventoryPanel displays lootbox rewards with stats', () => {
    const reward = getItem('flame_dagger');
    render(
      <InventoryPanel
        inventory={[]}
        inventoryCapacity={20}
        equippedItems={[]}
        previewItem={null}
        previewSlotLabel=""
        previewStats={[]}
        totalBonusEntries={[]}
        lootboxResult={reward}
        lootboxRolling={false}
        canRollDailyLoot
        inventoryFull={false}
        streak={0}
        itemStatMeta={ITEM_STAT_META}
        isOfflineMode={false}
        onClose={vi.fn()}
        onEquip={vi.fn()}
        onUnequip={vi.fn()}
        onLootboxRoll={vi.fn()}
        onCloseLootboxResult={vi.fn()}
        onSelectItem={vi.fn()}
        onHoverItem={vi.fn()}
        previewItemId={null}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Lootbox reward' });
    expect(within(dialog).getByText('NEW ITEM')).toBeInTheDocument();
    expect(within(dialog).getByText('Flame Dagger')).toBeInTheDocument();
  });

  it('ArenaHeader exposes settings, inventory, logout, and stat point actions', () => {
    const onOpenSettings = vi.fn();
    const onOpenInventory = vi.fn();
    const onLogout = vi.fn();

    render(
      <ArenaHeader
        characterName="Header Hero"
        level={7}
        essence={99}
        onOpenSettings={onOpenSettings}
        onOpenInventory={onOpenInventory}
        onLogout={onLogout}
      />,
    );

    expect(screen.getByText('💎 99.00')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Settings'));
    fireEvent.click(screen.getByLabelText('Inventory'));
    fireEvent.click(screen.getByTitle('Logout'));

    expect(onOpenSettings).toHaveBeenCalled();
    expect(onOpenInventory).toHaveBeenCalled();
    expect(onLogout).toHaveBeenCalled();
  });

  it('ArenaHeader shows a compact surge chip (no layout-breaking long text)', () => {
    const surge = getSurgeBiome(new Date());

    render(
      <ArenaHeader
        characterName="Surge Hero"
        level={7}
        essence={99}
        surgeBiome={surge}
        onOpenSettings={vi.fn()}
        onOpenInventory={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    const badge = screen.getByTitle(`Biome Surge: ${surge.label} — +25% essence & XP`);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('surge-badge');
    expect(badge).toHaveAttribute('aria-label', `Biome Surge ${surge.label}, bonus +25%`);
    expect(screen.getByText(surge.label)).toBeInTheDocument();
    expect(screen.getByText('+25%')).toBeInTheDocument();
    expect(screen.queryByText(/Biome Surge:/)).toBeNull();
  });

  it('ArenaHeader hides the rebirth badge when soul embers are absent', () => {
    render(
      <ArenaHeader
        characterName="Rebirth Hero"
        level={7}
        essence={99}
        onOpenSettings={vi.fn()}
        onOpenInventory={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    expect(screen.queryByTitle(/Soul Embers/)).toBeNull();
    expect(screen.queryByText('🔥')).toBeNull();
  });

  it('ArenaHeader hides the rebirth badge when soul embers are zero', () => {
    render(
      <ArenaHeader
        characterName="Rebirth Hero"
        level={7}
        essence={99}
        soulEmbers={0}
        rebirthCount={3}
        xpMultiplier={1.3}
        onOpenSettings={vi.fn()}
        onOpenInventory={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    expect(screen.queryByTitle(/Soul Embers/)).toBeNull();
    expect(screen.queryByText('🔥')).toBeNull();
  });

  it('ArenaHeader shows soul embers, rebirth count and XP bonus', () => {
    render(
      <ArenaHeader
        characterName="Rebirth Hero"
        level={7}
        essence={99}
        soulEmbers={12}
        rebirthCount={2}
        xpMultiplier={1.25}
        onOpenSettings={vi.fn()}
        onOpenInventory={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    const badge = screen.getByTitle('Soul Embers: 12 · Rebirths: 2 · Bonus XP: +25%');
    expect(badge).toHaveClass('rebirth-badge');
    expect(within(badge).getByText('12')).toBeInTheDocument();
    expect(within(badge).getByText('R2')).toBeInTheDocument();
    expect(within(badge).getByText('+25% XP')).toBeInTheDocument();
  });

  it('ArenaHeader exposes an accessible rebirth badge', () => {
    render(
      <ArenaHeader
        characterName="Rebirth Hero"
        level={7}
        essence={99}
        soulEmbers={8}
        rebirthCount={1}
        xpMultiplier={1.1}
        onOpenSettings={vi.fn()}
        onOpenInventory={vi.fn()}
        onLogout={vi.fn()}
      />,
    );

    const badge = screen.getByLabelText('Soul Embers: 8 · Rebirths: 1 · Bonus XP: +10%');
    expect(badge).toHaveAttribute('title', 'Soul Embers: 8 · Rebirths: 1 · Bonus XP: +10%');
    expect(within(badge).getByText('🔥')).toHaveAttribute('aria-hidden', 'true');
  });

  // ─── InventoryPanel Forge Integration ──────────────────────────────────────

  describe('InventoryPanel forge integration', () => {
    it('displays upgrade level on items when itemUpgradeLevels is provided', () => {
      const rustySword = getItem('rusty_sword');
      const wornBracers = getItem('worn_bracers');

      render(
        <InventoryPanel
          inventory={[rustySword.id, wornBracers.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={null}
          previewSlotLabel=""
          previewStats={[]}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={null}
          itemUpgradeLevels={{ rusty_sword: 3 }}
        />,
      );

      // The upgraded item name or card should show upgrade info
      const itemCard = screen.getByLabelText('View Rusty Sword');
      expect(itemCard).toBeInTheDocument();
      // The card should have the upgraded class (VISUALLY)
      expect(itemCard.className).toContain('upgraded');
    });

    it('shows the UPGRADE action in the detail view when onUpgrade is provided', async () => {
      const rustySword = getItem('rusty_sword');
      const onUpgrade = vi.fn().mockResolvedValue({ ...character, inventory: [rustySword.id], essence: 100 });
      notifySpy.mockClear();

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={rustySword}
          previewSlotLabel="WEAPON"
          previewStats={getItemStatEntries(rustySword)}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={rustySword.id}
          itemUpgradeLevels={{}}
          essence={100}
          onUpgrade={onUpgrade}
        />,
      );

      const upgradeBtn = screen.getByRole('button', { name: /upgrade rusty sword/i });
      fireEvent.click(upgradeBtn);

      await waitFor(() => expect(onUpgrade).toHaveBeenCalledWith(rustySword.id));
      await waitFor(() =>
        expect(notifySpy).toHaveBeenCalledWith(expect.stringContaining('Upgrade success'), 'success', 3000),
      );
    });

    it('hides the UPGRADE action when onUpgrade is not provided', () => {
      const rustySword = getItem('rusty_sword');

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={rustySword}
          previewSlotLabel="WEAPON"
          previewStats={getItemStatEntries(rustySword)}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={rustySword.id}
          itemUpgradeLevels={{}}
          essence={100}
        />,
      );

      expect(screen.queryByRole('button', { name: /upgrade rusty sword/i })).toBeNull();
    });

    it('shows the FUSION tab when the character level unlocks it', () => {
      const rustySword = getItem('rusty_sword');

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={null}
          previewSlotLabel=""
          previewStats={[]}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={null}
          itemUpgradeLevels={{}}
          essence={100}
        />,
      );

      const fusionTab = screen.getByRole('tab', { name: /FUSION/ });
      expect(fusionTab).toBeInTheDocument();

      fireEvent.click(fusionTab);
      expect(screen.getByText(/Combine 3 items of the same rarity/i)).toBeInTheDocument();
    });

    it('opens the Pixel Boutique from its own tab with the anti-P2W badge', () => {
      render(
        <InventoryPanel
          inventory={[]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={null}
          previewSlotLabel=""
          previewStats={[]}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={null}
          itemUpgradeLevels={{}}
          essence={100}
        />,
      );

      fireEvent.click(screen.getByRole('tab', { name: /BOUTIQUE/ }));

      expect(screen.getByText(/ZÉRO IMPACT COMBAT/)).toBeInTheDocument();
      expect(screen.getByText('~ PIXEL BOUTIQUE ~')).toBeInTheDocument();
    });

    it('renders salvage button in detail view when item is selected', async () => {
      const rustySword = getItem('rusty_sword');
      const onSalvage = vi.fn().mockResolvedValue(null);

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={rustySword}
          previewSlotLabel="WEAPON"
          previewStats={getItemStatEntries(rustySword)}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={rustySword.id}
          onSalvage={onSalvage}
          essence={50}
        />,
      );

      // Should show a salvage button in the detail view
      const salvageBtn = screen.getByRole('button', { name: /salvage/i });
      expect(salvageBtn).toBeInTheDocument();
      fireEvent.click(salvageBtn);
      expect(onSalvage).toHaveBeenCalledWith(rustySword.id);
      // Flush the async handler (avoids act warnings on trailing setState)
      await waitFor(() => expect(notifySpy).toHaveBeenCalled());
    });

    it('shows enriched toast and floating essence popup when salvaging from the detail view', async () => {
      const rustySword = getItem('rusty_sword');
      const onSalvage = vi.fn().mockResolvedValue({ ...character, inventory: [], essence: 55 });
      notifySpy.mockClear();

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={rustySword}
          previewSlotLabel="WEAPON"
          previewStats={getItemStatEntries(rustySword)}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={rustySword.id}
          onSalvage={onSalvage}
          essence={50}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /salvage rusty sword/i }));

      // Toast names the item, its rarity and the exact yield
      await waitFor(() => {
        expect(notifySpy).toHaveBeenCalledWith(
          `Salvaged ${rustySword.name} (${rustySword.rarity.toUpperCase()}) → +${ESSENCE_YIELD[rustySword.rarity]} Essence`,
          'success',
          3000,
        );
      });
      // Floating "+X Essence" popup above the essence total
      await waitFor(() => {
        expect(document.querySelector('.forge-essence-popup')).not.toBeNull();
      });
      expect(document.querySelector('.forge-essence-popup')!.textContent).toContain(
        `+${ESSENCE_YIELD[rustySword.rarity]}`,
      );
    });

    it('flips the button to SALVAGED and disables it after the last copy is salvaged', async () => {
      const rustySword = getItem('rusty_sword');
      const onSalvage = vi.fn().mockResolvedValue({ ...character, inventory: [], essence: 55 });
      notifySpy.mockClear();

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={rustySword}
          previewSlotLabel="WEAPON"
          previewStats={getItemStatEntries(rustySword)}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={rustySword.id}
          onSalvage={onSalvage}
          essence={50}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /salvage rusty sword/i }));

      const doneBtn = await screen.findByRole('button', { name: /rusty sword salvaged/i });
      expect(doneBtn).toBeDisabled();
      expect(doneBtn.textContent).toContain('SALVAGED');
      // No further salvage attempt possible
      expect(onSalvage).toHaveBeenCalledTimes(1);
    });

    it('shows an error toast when the salvage action fails', async () => {
      const rustySword = getItem('rusty_sword');
      const onSalvage = vi.fn().mockResolvedValue(null);
      notifySpy.mockClear();

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={rustySword}
          previewSlotLabel="WEAPON"
          previewStats={getItemStatEntries(rustySword)}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={rustySword.id}
          onSalvage={onSalvage}
          essence={50}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /salvage rusty sword/i }));

      await waitFor(() => {
        expect(notifySpy).toHaveBeenCalledWith(
          expect.stringContaining('Unable to salvage'),
          'error',
          3000,
        );
      });
      expect(document.querySelector('.forge-essence-popup')).toBeNull();
      // Button stays usable — the item was never destroyed
      expect(screen.getByRole('button', { name: /salvage rusty sword/i })).not.toBeDisabled();
    });

    it('auto-deselects after a successful salvage so the item does not stay selected', async () => {
      const rustySword = getItem('rusty_sword');
      const onSalvage = vi.fn().mockResolvedValue({ ...character, inventory: [], essence: 55 });
      const onDeselect = vi.fn();
      notifySpy.mockClear();

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={rustySword}
          previewSlotLabel="WEAPON"
          previewStats={getItemStatEntries(rustySword)}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={rustySword.id}
          onSalvage={onSalvage}
          onDeselect={onDeselect}
          essence={50}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /salvage rusty sword/i }));

      // Feedback appears (toast + floating popup, now anchored to the modal)…
      await waitFor(() => expect(document.querySelector('.forge-essence-popup')).not.toBeNull());
      // …and the selection is dropped immediately so the detail does not keep
      // the salvaged item displayed as selected.
      await waitFor(() => expect(onDeselect).toHaveBeenCalledTimes(1));
    });

    it('shows essence yield on item hover in detail view', () => {
      const rustySword = getItem('rusty_sword');

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[]}
          previewItem={rustySword}
          previewSlotLabel="WEAPON"
          previewStats={getItemStatEntries(rustySword)}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={vi.fn()}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={rustySword.id}
          onSalvage={vi.fn()}
          essence={50}
        />,
      );

      // The salvage yield label should be displayed
      expect(screen.getByText('SALVAGE YIELD')).toBeInTheDocument();
      // The essence total should be shown
      expect(screen.getByText('50.00')).toBeInTheDocument();
    });

    it('renders equip button in detail view and disables it when the item is already equipped', () => {
      const rustySword = getItem('rusty_sword');
      const onEquip = vi.fn();

      render(
        <InventoryPanel
          inventory={[rustySword.id]}
          inventoryCapacity={20}
          equippedItems={[rustySword]}
          previewItem={rustySword}
          previewSlotLabel="WEAPON"
          previewStats={getItemStatEntries(rustySword)}
          totalBonusEntries={[]}
          lootboxResult={null}
          lootboxRolling={false}
          canRollDailyLoot
          inventoryFull={false}
          streak={0}
          itemStatMeta={ITEM_STAT_META}
          isOfflineMode={false}
          onClose={vi.fn()}
          onEquip={onEquip}
          onUnequip={vi.fn()}
          onLootboxRoll={vi.fn()}
          onCloseLootboxResult={vi.fn()}
          onSelectItem={vi.fn()}
          onHoverItem={vi.fn()}
          previewItemId={rustySword.id}
          onSalvage={vi.fn()}
        />,
      );

      const equipBtn = screen.getByLabelText('Equip Rusty Sword');
      expect(equipBtn).toBeInTheDocument();
      expect(equipBtn).toBeDisabled();
      expect(equipBtn).toHaveTextContent('EQUIPPED');
      fireEvent.click(equipBtn);
      expect(onEquip).not.toHaveBeenCalled();

      // Salvage stays available even when a copy is equipped
      const salvageBtn = screen.getByRole('button', { name: /salvage/i });
      expect(salvageBtn).not.toBeDisabled();
    });
  });

  // ─── InventoryPanel equipment readability (issue #1210) ────────────────────

  describe('InventoryPanel equipment readability', () => {
    const baseProps: ComponentProps<typeof InventoryPanel> = {
      inventory: [],
      inventoryCapacity: 20,
      equippedItems: [],
      previewItem: null,
      previewSlotLabel: '',
      previewStats: [],
      totalBonusEntries: [],
      lootboxResult: null,
      lootboxRolling: false,
      canRollDailyLoot: false,
      inventoryFull: false,
      streak: 0,
      itemStatMeta: ITEM_STAT_META,
      isOfflineMode: false,
      onClose: vi.fn(),
      onEquip: vi.fn(),
      onUnequip: vi.fn(),
      onLootboxRoll: vi.fn(),
      onCloseLootboxResult: vi.fn(),
      onSelectItem: vi.fn(),
      onHoverItem: vi.fn(),
      previewItemId: null,
    };

    it('renders readable slot labels and a rarity frame on the equipped slot', () => {
      const shadowBoots = getItem('shadowstep_boots');
      render(
        <InventoryPanel {...baseProps} equippedItems={[shadowBoots]} inventory={[shadowBoots.id]} />,
      );

      expect(screen.getByText('WEAPON')).toBeInTheDocument();
      expect(screen.getByText('ARMOR')).toBeInTheDocument();
      expect(screen.getByText('ACCESSORY')).toBeInTheDocument();

      const armorSlot = document.querySelector('[data-slot="armor"]');
      expect(armorSlot).not.toBeNull();
      expect(armorSlot).toHaveClass('rarity-legendary');
      expect(armorSlot).toHaveAttribute('data-rarity', 'legendary');
    });

    it('renders the equipped loadout dual XP readout when provided', () => {
      const equipped = [getItem('shadowstep_boots')];
      const dual = computeDualXp(
        { ...character, fightHistory: [{ date: 1, opponentName: 'A', won: true, xpGained: 90 }], idleTotalXp: 10 },
        equipped,
      );
      render(<InventoryPanel {...baseProps} equippedItems={equipped} inventory={equipped.map((item) => item.id)} dualXp={dual} />);

      expect(screen.getByTestId('inventory-dual-xp')).toBeInTheDocument();
      expect(screen.getByText('ACTIVE XP')).toBeInTheDocument();
      expect(screen.getByText('+90')).toBeInTheDocument();
      expect(screen.getByText('PASSIVE XP')).toBeInTheDocument();
    });

    it('omits the dual XP readout without a snapshot', () => {
      render(<InventoryPanel {...baseProps} />);

      expect(screen.queryByTestId('inventory-dual-xp')).toBeNull();
    });

    it('renders the bag item icon inside its rarity frame with a crisp integer scale', () => {
      const glimmerBlade = getItem('glimmer_blade');
      render(<InventoryPanel {...baseProps} inventory={[glimmerBlade.id]} />);

      const card = screen.getByLabelText('View Glimmer Blade');
      expect(card).toHaveClass('rarity-legendary');
      expect(card).toHaveAttribute('data-rarity', 'legendary');

      const svg = card.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(Number.isInteger(Number(svg?.getAttribute('data-scale')))).toBe(true);
      expect(svg?.style.imageRendering).toBe('pixelated');
    });

    it('compares the selected bag item against the equipped item in the same slot', () => {
      const rustySword = getItem('rusty_sword');
      const glimmerBlade = getItem('glimmer_blade');

      render(
        <InventoryPanel
          {...baseProps}
          inventory={[glimmerBlade.id]}
          equippedItems={[rustySword]}
          previewItem={glimmerBlade}
          previewItemId={glimmerBlade.id}
          previewStats={getItemStatEntries(glimmerBlade)}
          previewSlotLabel="WEAPON"
        />,
      );

      const comparison = screen.getByTestId('equipment-comparison');
      expect(within(comparison).getByText('Rusty Sword')).toBeInTheDocument();

      const strengthRow = comparison.querySelector('[data-stat="strength"]');
      expect(strengthRow).not.toBeNull();
      expect(strengthRow).toHaveTextContent('+1');
      expect(comparison.querySelector('[data-stat="dexterity"]')).not.toBeNull();
    });

    it('omits the comparison when the selected item is already equipped', () => {
      const rustySword = getItem('rusty_sword');

      render(
        <InventoryPanel
          {...baseProps}
          inventory={[rustySword.id]}
          equippedItems={[rustySword]}
          previewItem={rustySword}
          previewItemId={rustySword.id}
          previewStats={getItemStatEntries(rustySword)}
          previewSlotLabel="WEAPON"
        />,
      );

      expect(screen.queryByTestId('equipment-comparison')).toBeNull();
    });
  });
});

describe('Arena — bandeau Eclipse débloqué', () => {
  const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
  const mockUseConnectionGate = useConnectionGate as unknown as ReturnType<typeof vi.fn>;
  const mockUseOnlineStatus = useOnlineStatus as unknown as ReturnType<typeof vi.fn>;
  const mockUseArenaCombat = useArenaCombat as unknown as ReturnType<typeof vi.fn>;
  const mockUseArenaLevelUp = useArenaLevelUp as unknown as ReturnType<typeof vi.fn>;
  const mockUseIdleCombat = useIdleCombat as unknown as ReturnType<typeof vi.fn>;
  const mockUseInventory = useInventory as unknown as ReturnType<typeof vi.fn>;
  const mockUseSettings = useSettings as unknown as ReturnType<typeof vi.fn>;
  const mockUseSound = useSound as unknown as ReturnType<typeof vi.fn>;
  const mockUseModalExitTransition = useModalExitTransition as unknown as ReturnType<typeof vi.fn>;

  const eclipseProgress = (totalKills: number): BossProgress => ({
    bossId: 'eclipse_warden',
    attacksLeft: 3,
    lastAttackReset: 0,
    bossHp: 100,
    bossMaxHp: 100,
    bossLevel: 80,
    totalKills,
    firstEncounterAt: 0,
  });

  const renderArena = (activeCharacter: Character) => {
    mockUseGame.mockReturnValue({
      activeCharacter,
      logout: vi.fn(),
      useFight: vi.fn(),
      useBossFight: vi.fn(),
      startMatchmaking: vi.fn(),
      findOpponent: vi.fn(),
      lastXpGain: null,
      clearXpNotifications: vi.fn(),
      dbAvailable: true,
      saveStatAllocations: vi.fn(),
      saveEquipment: vi.fn(),
      rollLootbox: vi.fn(),
      setAutoMode: vi.fn(),
      deleteCharacter: vi.fn(),
      setCharacter: vi.fn(),
      syncCharacterToBackend: vi.fn(),
      pityCount: 0,
      epicPityCount: 0,
      commonStreak: 0,
      pityTriggered: false,
      essence: 100,
      salvageItems: vi.fn(),
      upgradeItem: vi.fn(),
      purchaseIdleBoost: vi.fn(),
    });
    return render(<MemoryRouter><Arena /></MemoryRouter>);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOnlineStatus.mockReturnValue(true);
    mockUseConnectionGate.mockReturnValue({
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      closeModal: vi.fn(),
      connectionModal: { open: false, message: '' },
    });
    mockUseArenaCombat.mockReturnValue({
      mode: 'pve',
      pveMode: true,
      combatData: null,
      fightsLeft: 3,
      pveFightsLeft: 5,
      bossAttacksLeft: 3,
      actionPanelProps: { canFight: true, onFight: vi.fn() },
      bossScreenProps: { attacksLeft: 3 },
    });
    mockUseIdleCombat.mockReturnValue({
      currentMonster: null,
      scenePhase: 'idle',
      lastCombatResult: null,
      lastCombatXp: 0,
      offlineGains: null,
      clearOfflineGains: vi.fn(),
      currentStreak: 0,
      idleFightsCount: 0,
      totalKills: 0,
      efficiencyData: null,
      remainingSeconds: null,
      activeBiomeId: 'plains',
      selectedBiomeId: null,
      unlockedBiomeIds: ['plains'],
      biomeRewardMultiplier: 1,
      selectBiome: vi.fn(),
    });
    mockUseArenaLevelUp.mockReturnValue({
      xpBarAnimating: false,
      showXpGain: false,
      recentLevelUp: null,
      queueLevelUp: vi.fn(),
    });
    mockUseInventory.mockReturnValue({
      inventoryOpen: false,
      inventoryFilterElement: undefined,
      openInventory: vi.fn(),
      openInventoryFiltered: vi.fn(),
    });
    mockUseSettings.mockReturnValue({
      settingsOpen: false,
      combinedHistory: [],
      sessionWrapReminder: false,
      onToggleSessionWrapReminder: vi.fn(),
      soundEnabled: true,
      combatSpeed: 1,
    });
    mockUseSound.mockReturnValue({ play: vi.fn(), enabled: true, setEnabled: vi.fn() });
    mockUseModalExitTransition.mockReturnValue({ mounted: false, closing: false });
  });

  it('ne notifie pas sans victoire sur la sentinelle Eclipse', () => {
    renderArena(character);
    expect(notifySpy).not.toHaveBeenCalled();
  });

  it('notifie une seule fois quand la sentinelle Eclipse est vaincue', () => {
    renderArena({ ...character, bossProgresses: { eclipse_warden: eclipseProgress(1) } });
    expect(notifySpy).toHaveBeenCalledTimes(1);
    expect(notifySpy).toHaveBeenCalledWith('Nouveau : Eclipse débloqué !', 'success', 3000);
  });

  it('ne re-notifie pas après plusieurs rendus du même personnage', () => {
    const view = renderArena({ ...character, bossProgresses: { eclipse_warden: eclipseProgress(2) } });
    view.rerender(<MemoryRouter><Arena /></MemoryRouter>);
    view.rerender(<MemoryRouter><Arena /></MemoryRouter>);
    expect(notifySpy).toHaveBeenCalledTimes(1);
  });

  it('notifie à nouveau pour un autre personnage qui vient de débloquer Eclipse', () => {
    const view = renderArena({ ...character, id: 'first-hero', bossProgresses: { eclipse_warden: eclipseProgress(1) } });
    expect(notifySpy).toHaveBeenCalledTimes(1);
    view.rerender(<MemoryRouter><Arena /></MemoryRouter>);
    mockUseGame.mockReturnValue({
      activeCharacter: { ...character, id: 'second-hero', bossProgresses: { eclipse_warden: eclipseProgress(1) } },
    });
    view.rerender(<MemoryRouter><Arena /></MemoryRouter>);
    expect(notifySpy).toHaveBeenCalledTimes(2);
  });
});

describe('SceneBox — bannière Biome Rush', () => {
  const saturdayRush = new Date('2026-12-12T12:00:00Z');
  const mondayOutsideRush = new Date('2026-12-14T12:00:00Z');
  const unlockedCharacter = {
    ...character,
    bossProgresses: {
      void_titan: { totalKills: 1 },
      stone_colossus: { totalKills: 1 },
      abyssal_monarch: { totalKills: 1 },
      eclipse_warden: { totalKills: 1 },
    },
  } as Character;

  const lockedBiomeSaturday = [
    new Date('2026-12-12T12:00:00Z'),
    new Date('2026-12-19T12:00:00Z'),
    new Date('2026-12-26T12:00:00Z'),
    new Date('2027-01-02T12:00:00Z'),
    new Date('2027-01-09T12:00:00Z'),
  ].find((date) => getRushBiomeId(date) !== 'plains')!;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('affiche une bannière discrète avec le label et la couleur du biome en Rush', () => {
    vi.setSystemTime(saturdayRush);
    const rushBiomeId = getRushBiomeId(saturdayRush);
    const label = BIOMES.find((biome) => biome.id === rushBiomeId)!.label;

    const { container } = render(
      <SceneBox
        character={unlockedCharacter}
        effectiveCharacter={unlockedCharacter}
        pveMode
        idle={idle}
      />,
    );

    const banner = screen.getByLabelText(`Biome Rush: ${label}`);
    expect(banner).toHaveClass('biome-rush-banner');
    expect(banner).toHaveAttribute('data-biome', rushBiomeId);
    expect(banner.style.getPropertyValue('--rush-tint')).toBe(BIOME_LIGHTING[rushBiomeId].tint);
    expect(container.querySelector('.scene-box')!.getAttribute('style')).toContain(BIOME_LIGHTING[rushBiomeId].tint);
  });

  it('n’affiche pas la bannière hors de la fenêtre Rush', () => {
    vi.setSystemTime(mondayOutsideRush);

    render(
      <SceneBox
        character={unlockedCharacter}
        effectiveCharacter={unlockedCharacter}
        pveMode
        idle={idle}
      />,
    );

    expect(screen.queryByLabelText(/Biome Rush/)).toBeNull();
    expect(document.querySelector('.biome-rush-banner')).toBeNull();
  });

  it('affiche Plains quand le biome planifié est verrouillé pour le personnage', () => {
    vi.setSystemTime(lockedBiomeSaturday);
    expect(getRushBiomeId(lockedBiomeSaturday)).not.toBe('plains');

    render(<SceneBox character={character} effectiveCharacter={character} pveMode idle={idle} />);

    const banner = screen.getByLabelText('Biome Rush: Plains');
    expect(banner).toHaveAttribute('data-biome', 'plains');
    expect(banner).toHaveTextContent('Plains');
    expect(banner.style.getPropertyValue('--rush-tint')).toBe(BIOME_LIGHTING.plains.tint);
  });

  it('ne rend ni modale ni popup bloquante pendant le Rush', () => {
    vi.setSystemTime(saturdayRush);

    const { container } = render(
      <SceneBox
        character={unlockedCharacter}
        effectiveCharacter={unlockedCharacter}
        pveMode
        idle={idle}
      />,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelectorAll('.scene-box')).toHaveLength(1);
  });
});
