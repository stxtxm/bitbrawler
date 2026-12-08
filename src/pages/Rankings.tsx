import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../config/supabase'
import { Character } from '../types/Character'
import { SpriteCanvas } from '../components/sprite/SpriteCanvas'
import { useGame } from '../context/GameContext'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useModalScrollLock } from '../hooks/useModalScrollLock'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingState } from '../components/ui/LoadingState'
import { useStreakLadder } from '../hooks/useStreakLadder'
import { StreakLadderPanel } from '../components/streak/StreakLadderPanel'
import { useRovingTabs } from '../hooks/useRovingTabs'
import { useWeekendSurgeLeaderboard } from '../hooks/useWeekendSurgeLeaderboard'
import { RANKINGS_SELECT_COLUMNS } from '../utils/supabaseUtils'
import { getRival, isRivalStale } from '../utils/rivalUtils'

type RankingsTab = 'hall' | 'weekend'

const RANKINGS_TABS: readonly RankingsTab[] = ['hall', 'weekend']

const Rankings = () => {
    const navigate = useNavigate()
    const { dbAvailable, retryConnection, activeCharacter } = useGame()
    const streakLadder = useStreakLadder()
    const weekendKills = useWeekendSurgeLeaderboard()
    const [activeTab, setActiveTab] = useState<RankingsTab>('hall')
    const rankingsTabs = useRovingTabs<RankingsTab>({
        tabs: RANKINGS_TABS,
        activeTab,
        onChange: setActiveTab,
        idPrefix: 'rankings',
    })
    const [characters, setCharacters] = useState<Character[]>([])
    const [loading, setLoading] = useState(true)
    const [showResetModal, setShowResetModal] = useState(false)
    const [resetStatus, setResetStatus] = useState<'confirm' | 'success' | 'error' | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const isOnline = useOnlineStatus()

    const fetchCharacters = useCallback(async () => {
        setLoading(true)
        setLoadError(null)

        try {
            const { data, error } = await supabase
                .from('characters')
                .select(RANKINGS_SELECT_COLUMNS)
                .order('level', { ascending: false })
                .order('name', { ascending: true })
                .limit(100);

            if (error) throw error;

            const fetchedChars: Character[] = (data ?? []).map(row => ({
                id: row.id,
                name: row.name,
                gender: row.gender as 'male' | 'female',
                seed: row.seed,
                appearance: (row as any).appearance ?? undefined,
                level: row.level,
                hp: 0,
                maxHp: 0,
                strength: 0,
                vitality: 0,
                dexterity: 0,
                luck: 0,
                intelligence: 0,
                focus: 0,
                experience: 0,
                wins: 0,
                losses: 0,
                fightsLeft: 0,
                lastFightReset: 0,
                fightHistory: [],
                foughtToday: [],
                statPoints: 0,
                inventory: [],
                lastLootRoll: 0,
                incomingFightHistory: [],
                isBot: false,
            }));

            setCharacters(fetchedChars)
        } catch (error) {
            console.error("Error fetching characters:", error)
            setLoadError('Unable to load rankings. Please retry when you are online.')
            setCharacters([])
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        if (!isOnline || !dbAvailable) {
            setCharacters([])
            setLoading(false)
            return
        }

        fetchCharacters()
    }, [fetchCharacters, dbAvailable, isOnline])

    // ALPHA TOOL: Reset Function
    const handleAlphaResetClick = () => {
        setResetStatus('confirm');
        setShowResetModal(true);
    }

    const confirmReset = async () => {
        setLoading(true);
        try {
            if (!isOnline || !dbAvailable) {
                setLoading(false)
                return
            }

            const { error } = await supabase
                .from('characters')
                .delete()
                .neq('id', '00000000-0000-0000-0000-000000000000');

            if (error) throw error;

            setCharacters([]);
            setResetStatus('success');
            setTimeout(() => {
                setShowResetModal(false);
                setResetStatus(null);
            }, 2000);
        } catch (error) {
            console.error("Error clearing database:", error);
            setResetStatus('error');
            setTimeout(() => {
                setShowResetModal(false);
                setResetStatus(null);
            }, 2000);
        } finally {
            setLoading(false);
        }
    }

    const cancelReset = () => {
        setShowResetModal(false);
        setResetStatus(null);
    }

    const resetModalRef = useFocusTrap<HTMLDivElement>(showResetModal, resetStatus === 'confirm' ? cancelReset : undefined);
    useModalScrollLock(showResetModal);

    const rival = getRival()
    const rivalPlayerLevel = activeCharacter?.level ?? rival?.level ?? 1
    const rivalCard = rival && !isRivalStale(rival, rivalPlayerLevel) ? (
        <section className="rival-card" aria-label="Your rival">
            <div className="rival-card-avatar">
                <SpriteCanvas seed={rival.seed} gender={rival.gender} scale={2} animate="idle" />
            </div>
            <div className="rival-card-info">
                <span className="rival-card-label">YOUR RIVAL</span>
                <span className="rival-card-name">{rival.name}</span>
                <span className="rival-card-meta">{`LVL ${rival.level} · ${rival.wins}-${rival.losses} CONTRE TOI`}</span>
            </div>
            <button
                type="button"
                className="button retro-btn rival-card-cta"
                onClick={() => navigate('/arena?mode=pvp&rival=1')}
            >
                REVANCHE
            </button>
        </section>
    ) : null

    return (
        <div className="container retro-container rankings-page">
            <header className="game-header">
                <h1 className="hero-text">HALL OF FAME</h1>
                <p className="subtitle">LEGENDARY FIGHTERS</p>
            </header>

            <StreakLadderPanel
                weekKey={streakLadder.weekKey}
                entries={streakLadder.entries}
                ownEntry={streakLadder.ownEntry}
                badges={streakLadder.badges}
                loading={streakLadder.loading}
                available={streakLadder.available}
                onRefresh={streakLadder.refresh}
            />

            <div
                className="settings-medals-categories"
                role="tablist"
                aria-label="Hall of Fame sections"
                ref={rankingsTabs.listRef}
                onKeyDown={rankingsTabs.handleKeyDown}
            >
                <button
                    type="button"
                    {...rankingsTabs.getTabProps('hall')}
                    className={`settings-medals-category-btn ${activeTab === 'hall' ? 'active' : ''}`}
                >
                    HALL OF FAME
                </button>
                <button
                    type="button"
                    {...rankingsTabs.getTabProps('weekend')}
                    className={`settings-medals-category-btn ${activeTab === 'weekend' ? 'active' : ''}`}
                >
                    WEEKEND KILLS
                </button>
            </div>

            <main className="rankings-content" {...rankingsTabs.getPanelProps(activeTab)}>
                {activeTab === 'hall' && rivalCard}
                {activeTab === 'hall' ? (
                    !isOnline || !dbAvailable ? (
                        <EmptyState
                            title="CONNECTION REQUIRED"
                            subtitle="Connect to load the Hall of Fame."
                            action={
                                <button
                                    className="button retro-btn"
                                    onClick={async () => {
                                        if (!isOnline) return
                                        const ok = await retryConnection()
                                        if (ok) fetchCharacters()
                                    }}
                                >
                                    RETRY CONNECTION
                                </button>
                            }
                        />
                    ) : loading ? (
                        <LoadingState label="LOADING DATA..." />
                    ) : loadError ? (
                        <EmptyState
                            title="CONNECTION REQUIRED"
                            subtitle={loadError}
                            action={
                                <button
                                    className="button retro-btn"
                                    onClick={async () => {
                                        if (!isOnline) return
                                        const ok = await retryConnection()
                                        if (ok) fetchCharacters()
                                    }}
                                >
                                    RETRY CONNECTION
                                </button>
                            }
                        />
                    ) : characters.length === 0 ? (
                        <EmptyState
                            title="NO FIGHTERS REGISTERED YET"
                            action={
                                <button className="button retro-btn" onClick={() => navigate('/create-character')}>
                                    BE THE FIRST
                                </button>
                            }
                        />
                    ) : (
                        <div className="rankings-grid">
                            <div className="rankings-header">
                                <div className="col-rank">#</div>
                                <div className="col-avatar">AVATAR</div>
                                <div className="col-name">NAME</div>
                                <div className="col-lvl">LVL</div>
                            </div>

                            <div className="rankings-list">
                                {characters.map((char, index) => (
                                    <div
                                        key={index}
                                        className={`ranking-row${index < 3 ? ` rank-${index + 1}` : ''}`}
                                    >
                                        <div className={`col-rank rank-${index + 1}`}>{index + 1}</div>
                                        <div className="col-avatar">
                                            <div className="mini-avatar">
                                                <SpriteCanvas seed={char.seed} gender={char.gender} appearance={char.appearance} scale={3} animate="idle" />
                                            </div>
                                        </div>
                                        <div className="col-name">
                                            <span className="char-name">{char.name}</span>
                                            <span className="char-class">{char.gender === 'male' ? 'WARRIOR' : 'VALKYRIE'}</span>
                                        </div>
                                        <div className="col-lvl">
                                            <span className="lvl-badge">{char.level}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )
                ) : (
                    <section className="streak-ladder-panel" aria-label="Weekend Kills leaderboard">
                        <div className="streak-ladder-toggle">
                            <span className="streak-ladder-title">☠ WEEKEND KILLS</span>
                            <span className="streak-ladder-week">{weekendKills.weekKey}</span>
                            {weekendKills.ownRank !== null && (
                                <span className="streak-ladder-own-rank">#{weekendKills.ownRank}</span>
                            )}
                        </div>

                        <div className="streak-ladder-body">
                            <p className="streak-ladder-description">
                                KILLS PvE ENREGISTRÉS PENDANT LE WEEKEND SURGE. MODIFICATEURS IDENTIQUES POUR TOUS.
                            </p>

                            {!weekendKills.available ? (
                                <EmptyState
                                    title="WEEKEND SURGE INACTIF"
                                    subtitle="Revenez vendredi 18h (Paris) pour le prochain surge."
                                />
                            ) : weekendKills.entries.length === 0 ? (
                                <EmptyState
                                    title="AUCUN KILL ENREGISTRÉ"
                                    subtitle="Gagnez des combats PvE pendant le surge pour entrer au classement."
                                />
                            ) : (
                                <ol className="streak-ladder-list">
                                    {weekendKills.entries.map((entry, index) => (
                                        <li
                                            key={entry.characterId}
                                            className={`streak-ladder-row${weekendKills.ownEntry?.characterId === entry.characterId ? ' own' : ''}`}
                                        >
                                            <span className="streak-ladder-rank">{index + 1}</span>
                                            <span className="streak-ladder-name">{entry.name}</span>
                                            <span className="streak-ladder-streak">{entry.kills} K</span>
                                            <span className="streak-ladder-tier" aria-hidden="true">☠</span>
                                        </li>
                                    ))}
                                </ol>
                            )}

                            {weekendKills.ownEntry &&
                                weekendKills.ownRank !== null &&
                                weekendKills.ownRank > weekendKills.entries.length && (
                                    <p className="streak-ladder-best">
                                        VOTRE RANG : #{weekendKills.ownRank} · {weekendKills.ownEntry.kills} KILLS
                                    </p>
                                )}

                            <button
                                type="button"
                                className="streak-ladder-refresh"
                                onClick={weekendKills.refresh}
                            >
                                REFRESH
                            </button>
                        </div>
                    </section>
                )}
            </main>

            <div className="actions">
                <button className="button secondary" onClick={() => navigate('/')}>
                    BACK TO MENU
                </button>
                <button
                    className="button alpha-reset-btn"
                    onClick={handleAlphaResetClick}
                    disabled={!isOnline || !dbAvailable}
                >
                    [ALPHA] RESET DB
                </button>
            </div>

            {showResetModal && (
                <div className="retro-modal-overlay" role="dialog" aria-modal="true" aria-label={resetStatus === 'confirm' ? 'Confirm database reset' : resetStatus === 'success' ? 'Database reset successful' : 'Database reset error'} ref={resetModalRef}>
                    <div className="retro-modal" style={{ borderColor: resetStatus === 'error' ? '#ff3333' : '#fff' }}>
                        {resetStatus === 'confirm' && (
                            <>
                                <div className="modal-header" style={{ color: '#ff3333', textShadow: '2px 2px 0 #990000' }}>WARNING</div>
                                <div className="modal-body">
                                    <p>YOU ARE ABOUT TO DELETE ALL DATA.</p>
                                    <h2 style={{ color: '#ff3333', textShadow: 'none' }}>CONFIRM RESET?</h2>
                                    <p className="sub-text">THIS CANNOT BE UNDONE.</p>
                                    <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '20px' }}>
                                        <button className="button" style={{ borderColor: '#ff3333', color: '#ff3333' }} onClick={confirmReset}>DELETE ALL</button>
                                        <button className="button secondary" onClick={cancelReset}>CANCEL</button>
                                    </div>
                                </div>
                            </>
                        )}
                        {resetStatus === 'success' && (
                            <>
                                <div className="modal-header">SUCCESS</div>
                                <div className="modal-body">
                                    <p>DATABASE CLEARED</p>
                                    <h2 className="glitch-text">SYSTEM PURGED</h2>
                                </div>
                            </>
                        )}
                        {resetStatus === 'error' && (
                            <>
                                <div className="modal-header" style={{ color: '#ff3333' }}>ERROR</div>
                                <div className="modal-body">
                                    <p>OPERATION FAILED</p>
                                    <p className="sub-text">CHECK PERMISSIONS</p>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}

export default Rankings
