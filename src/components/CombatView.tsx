import { useState, useEffect, useRef, useMemo } from 'react';
import { Character } from '../types/Character';
import { SpriteCanvas, SPRITE_ATTACK_IMPACT_MS } from './sprite/SpriteCanvas';
import { PixelMonster } from './PixelMonster';
import { PixelIcon } from './PixelIcon';
import { simulateCombat } from '../utils/combatUtils';
import { getMatchDifficultyLabel, MatchType } from '../utils/matchmakingUtils';
import { parseCombatDetail, CombatAction, CombatActionType } from '../utils/combatLogUtils';
import { calculateFightXp, getActiveXp } from '../utils/xpUtils';
import { getActiveXpRewards, getActiveXpVictoryParticleCount } from '../utils/activeXpMilestoneUtils';
import { getActiveWinXpMultiplier } from '../utils/activeBonusUtils';
import { getDefeatDebrief } from '../utils/defeatDebriefUtils';
import { useSound, playSound } from '../hooks/useSound';
import { useHaptics } from '../hooks/useHaptics';
import { getJuiceConfig, readJuiceIntensity, type JuicePreset } from '../utils/combatJuice';
import { MonsterId, MONSTER_ASSETS } from '../data/monsterAssets';
import { BOSS_ID, BossId, BOSS_ASSETS, getBossDef } from '../data/bossAssets';
import { getBossKillXp, getBossProgressForId, getBossRewards } from '../utils/bossUtils';
import { ParticleSystem, type ParticleType } from '../utils/particleSystem';
import { COMBAT_BALANCE } from '../config/combatBalance';
import { type CombatSpeed } from '../config/gameRules';
import { getPveXpModifier } from '../utils/biomeSurge';
import { useLowPerformanceMode } from '../hooks/useLowPerformanceMode';
import { useGoldenWisp } from '../hooks/useGoldenWisp';
import { GoldenWisp } from './GoldenWisp';
import { SceneBackground } from './SceneBackground';
import { previewActiveXp } from '../dualXP/session';
import { getDualXpSession } from '../dualXP/store';
import { getCombatPerformance, type CombatPerformance } from '../dualXP/combat';

const CODEX_KILL_MILESTONE = 25;

const HIT_FLASH_DURATION = 90;

const SCREEN_FLASH_DURATION: Record<string, number> = {
  crit: 80,
  ko: 150,
};

function extractDamage(detail: string): number | null {
    const match = detail.match(/(\d+)\s*DMG/);
    return match ? parseInt(match[1], 10) : null;
}

const ACTION_DURATIONS: Record<CombatActionType, number> = {
  hit: 380,
  crit: 560,
  magic: 600,
  miss: 420,
  counter: 440,
};

function extractActionColor(detail: string): string {
    const lower = detail.toLowerCase();
    if (lower.includes('crit')) return 'crit';
    if (lower.includes('magic')) return 'magic';
    if (lower.includes('counter')) return 'counter';
    if (lower.includes('miss')) return 'miss';
    if (lower.includes('hit')) return 'hit';
    return '';
}

function getComboClass(count: number): string {
    if (count >= 5) return 'combo-large';
    if (count >= 3) return 'combo-medium';
    return 'combo-small';
}

function getActionPreset(type: CombatActionType, koBlow: boolean): JuicePreset | null {
    if (type === 'miss') return null;
    if (koBlow || type === 'crit') return 'critical';
    if (type === 'counter' || type === 'magic') return 'heavy';
    return 'light';
}

type CombatPhase = 'intro' | 'vs' | 'combat' | 'result';

interface CombatWispProps {
    characterId: string;
    phase: CombatPhase;
    onTapFx: () => void;
}

function CombatWisp({ characterId, phase, onTapFx }: CombatWispProps) {
    const { wispVisible, onFightStart, onWispTap, onFightEnd } = useGoldenWisp(characterId);
    const fightingRef = useRef(false);

    useEffect(() => {
        const fighting = phase === 'combat';
        if (fighting === fightingRef.current) return;
        fightingRef.current = fighting;
        if (fighting) {
            onFightStart();
        } else {
            onFightEnd();
        }
    }, [phase, onFightStart, onFightEnd]);

    if (!wispVisible) return null;

    return (
        <GoldenWisp
            className="combat-wisp"
            onTap={() => {
                if (onWispTap()) onTapFx();
            }}
        />
    );
}

interface CombatViewProps {
    player: Character;
    opponent: Character;
    matchType: MatchType;
    monsterId?: MonsterId | BossId;
    onComplete: (won: boolean, xpGained: number, bossHpLeft?: number, performance?: CombatPerformance) => void;
    onClose: () => void;
    candidates?: Character[];
    comboCount?: number;
    combatSpeed?: CombatSpeed;
    onToggleCombatSpeed?: () => void;
    bossPatterns?: boolean;
}

export const CombatView = ({ player, opponent, matchType, monsterId, onComplete, onClose, candidates = [], comboCount = 0, combatSpeed = 1, onToggleCombatSpeed, bossPatterns = false }: CombatViewProps) => {
    const { play } = useSound();
    const lowPerf = useLowPerformanceMode();
    const juiceIntensity = useMemo(() => readJuiceIntensity(), []);
    const activeXpRewards = useMemo(() => getActiveXpRewards(getActiveXp(player)), [player]);
    const victoryParticleCount = useMemo(
        () => getActiveXpVictoryParticleCount(getActiveXp(player), lowPerf),
        [player, lowPerf],
    );
    const { vibrateHit, vibrateKO } = useHaptics(juiceIntensity);
    const [phase, setPhase] = useState<CombatPhase>('intro');
    const scaleDuration = (ms: number) => Math.max(16, Math.round(ms / combatSpeed));
    // The attack pose only reaches ATTACK_IMPACT_FRAME after a wind-up. Hit
    // feedback (damage number, target reaction, screen shake) must wait for
    // that frame instead of firing on the round tick — otherwise the hit
    // visibly happens before the punch.
    const attackImpactDelay = lowPerf ? 0 : scaleDuration(SPRITE_ATTACK_IMPACT_MS);
    const [combatResult, setCombatResult] = useState<{
        winner: 'attacker' | 'defender' | 'draw';
        rounds: number;
        details: string[];
        timeline: { attackerHp: number; defenderHp: number }[];
    } | null>(null);
    const [currentRound, setCurrentRound] = useState(0);
    const logRef = useRef<HTMLDivElement | null>(null);
    const [actionPulse, setActionPulse] = useState<CombatAction | null>(null);
    const [impactPulse, setImpactPulse] = useState<CombatAction | null>(null);
    const pulseTimeoutRef = useRef<number | null>(null);
    const impactTimeoutRef = useRef<number | null>(null);
    const [scanIndex, setScanIndex] = useState(0);
    const [scanLocked, setScanLocked] = useState(false);
    const [fighterEntrance, setFighterEntrance] = useState(false);
    const [showAutoResolve, setShowAutoResolve] = useState(false);
    const [hitStop, setHitStop] = useState(false);
    const [screenFlash, setScreenFlash] = useState<'none' | 'crit' | 'ko'>('none');
    const [hitFlashSide, setHitFlashSide] = useState<'left' | 'right' | null>(null);
    const [isKO, setIsKO] = useState(false);
    const hitStopTimerRef = useRef<number | null>(null);
    const flashTimerRef = useRef<number | null>(null);
    const hitFlashTimerRef = useRef<number | null>(null);
    const [visibilityKey, setVisibilityKey] = useState(0);
    const bgStartRef = useRef<number | null>(null);
    const roundIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const roundIndexRef = useRef(0);
    /** Wall-clock timestamp of mount — used in the round interval and watchdog
     *  to check if elapsed time exceeds fightHardTimeoutMs. */
    const fightStartRef = useRef<number>(Date.now());

    // Two-stage health bar state (track percentages for the ghost bar)
    const initialPlayerPct = player.maxHp > 0 ? (player.hp / player.maxHp) * 100 : 100;
    const initialOpponentPct = opponent.maxHp > 0 ? (opponent.hp / opponent.maxHp) * 100 : 100;
    const [ghostPlayerHpPct, setGhostPlayerHpPct] = useState(initialPlayerPct);
    const [ghostOpponentHpPct, setGhostOpponentHpPct] = useState(initialOpponentPct);
    const prevPlayerHpPctRef = useRef(initialPlayerPct);
    const prevOpponentHpPctRef = useRef(initialOpponentPct);

    const leftLayerRef = useRef<HTMLDivElement | null>(null);
    const rightLayerRef = useRef<HTMLDivElement | null>(null);
    const leftParticleSystemRef = useRef<ParticleSystem | null>(null);
    const rightParticleSystemRef = useRef<ParticleSystem | null>(null);

    const emitWispTapFx = () => {
        const layer = rightLayerRef.current ?? leftLayerRef.current;
        const particles = rightParticleSystemRef.current ?? leftParticleSystemRef.current;
        const width = layer?.clientWidth || 300;
        particles?.emit('xp_star', width * 0.5, 36, lowPerf ? 1 : 4);
        particles?.emit('spark', width * 0.5, 40, lowPerf ? 1 : 2);
    };

    const scanList = useMemo(() => {
        const map = new Map<string, Character>();
        const add = (entry: Character) => {
            const key = entry.id || entry.name;
            if (!map.has(key)) {
                map.set(key, entry);
            }
        };
        candidates.forEach(add);
        add(opponent);
        return Array.from(map.values());
    }, [candidates, opponent]);

    const selectedKey = opponent.id || opponent.name;

    // Boss window theming: when the fight is a raid, resolve the boss def so the
    // modal gets its own chrome (accent border) and a data-driven background.
    const bossDef = matchType === 'boss' && monsterId && BOSS_ASSETS.some((b) => b.id === monsterId)
        ? getBossDef(monsterId as BossId)
        : undefined;

    useEffect(() => {
        if (leftLayerRef.current && !leftParticleSystemRef.current) {
            const ps = new ParticleSystem();
            ps.mount(leftLayerRef.current);
            leftParticleSystemRef.current = ps;
        }
        if (rightLayerRef.current && !rightParticleSystemRef.current) {
            const ps = new ParticleSystem();
            ps.mount(rightLayerRef.current);
            rightParticleSystemRef.current = ps;
        }
        return () => {
            leftParticleSystemRef.current?.destroy();
            leftParticleSystemRef.current = null;
            rightParticleSystemRef.current?.destroy();
            rightParticleSystemRef.current = null;
        };
    }, [phase]);

    // Hard timeout watchdog — force-finish the fight if it exceeds the limit.
    // Uses a polling interval (1000ms) with wall-clock checks, plus a safety-net
    // setTimeout at 60s. The polling approach is more robust than a single
    // setTimeout because even if the browser throttles timers in background tabs,
    // the first tick after throttle lifts immediately detects elapsed >= threshold.
    // Set once on mount, NOT reset on phase transitions or HP changes.
    const hardTimeoutRef = useRef<number | null>(null);
    const watchdogIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    useEffect(() => {
        // Primary watchdog: polling interval checks elapsed time every 1000ms
        watchdogIntervalRef.current = setInterval(() => {
            const elapsed = Date.now() - fightStartRef.current;
            if (elapsed >= COMBAT_BALANCE.fightHardTimeoutMs) {
                console.warn(`[CombatView] Watchdog interval — ${elapsed}ms elapsed (≥${COMBAT_BALANCE.fightHardTimeoutMs}ms), force-finishing`);
                if (watchdogIntervalRef.current !== null) {
                    clearInterval(watchdogIntervalRef.current);
                    watchdogIntervalRef.current = null;
                }
                if (hardTimeoutRef.current !== null) {
                    clearTimeout(hardTimeoutRef.current);
                    hardTimeoutRef.current = null;
                }
                setCombatResult(prev => prev ?? {
                    winner: 'draw',
                    rounds: 0,
                    details: ['Fight timed out'],
                    timeline: [{ attackerHp: player.hp, defenderHp: opponent.hp }],
                });
                setPhase('result');
            }
        }, 1000);

        // Secondary watchdog: safety-net setTimeout at 60s (1.33x base threshold).
        // Catches edge cases where the interval fails to fire (extreme throttling).
        hardTimeoutRef.current = window.setTimeout(() => {
            console.warn(`[CombatView] Safety-net timeout — forcing result phase after 60000ms`);
            hardTimeoutRef.current = null;
            if (watchdogIntervalRef.current !== null) {
                clearInterval(watchdogIntervalRef.current);
                watchdogIntervalRef.current = null;
            }
            setCombatResult(prev => prev ?? {
                winner: 'draw',
                rounds: 0,
                details: ['Fight timed out'],
                timeline: [{ attackerHp: player.hp, defenderHp: opponent.hp }],
            });
            setPhase('result');
        }, 60000);

        return () => {
            if (hardTimeoutRef.current !== null) {
                window.clearTimeout(hardTimeoutRef.current);
                hardTimeoutRef.current = null;
            }
            if (watchdogIntervalRef.current !== null) {
                clearInterval(watchdogIntervalRef.current);
                watchdogIntervalRef.current = null;
            }
        };
    }, []); // mount only — never resets

    // Clear both watchdogs when the fight completes naturally (result phase reached)
    useEffect(() => {
        if (phase === 'result') {
            if (hardTimeoutRef.current !== null) {
                window.clearTimeout(hardTimeoutRef.current);
                hardTimeoutRef.current = null;
            }
            if (watchdogIntervalRef.current !== null) {
                clearInterval(watchdogIntervalRef.current);
                watchdogIntervalRef.current = null;
            }
        }
    }, [phase]);

    // Visibility change — pause/resume fight when tab goes to background
    useEffect(() => {
        const handleVisibility = () => {
            if (document.visibilityState === 'hidden') {
                bgStartRef.current = Date.now();
            } else if (document.visibilityState === 'visible' && bgStartRef.current !== null) {
                const elapsed = Date.now() - bgStartRef.current;
                bgStartRef.current = null;

                if (elapsed > 2000) {
                    // Force CSS animations to restart by remounting key elements
                    setVisibilityKey(k => k + 1);

                    if (phase === 'combat' && combatResult) {
                        // Clear the round interval
                        if (roundIntervalRef.current !== null) {
                            clearInterval(roundIntervalRef.current);
                            roundIntervalRef.current = null;
                        }
                        // Fast-forward: show all rounds and go to result
                        setCurrentRound(combatResult.details.length - 1);
                        setTimeout(() => {
                            setPhase('result');
                            const winner = combatResult.winner;
                            if (winner === 'attacker' || winner === 'defender') {
                                const winningSide = winner === 'attacker' ? rightParticleSystemRef.current : leftParticleSystemRef.current;
                                const winningLayer = winner === 'attacker' ? rightLayerRef.current : leftLayerRef.current;
                                const w = winningLayer?.clientWidth || 300;
                                if (winningSide) {
                                    winningSide.emit('xp_star', w * 0.3, 30, lowPerf ? 2 : 5);
                                    winningSide.emit('spark', w * 0.5, 40, lowPerf ? 1 : 3);
                                }
                            }
                        }, scaleDuration(300));
                    } else if ((phase === 'intro' || phase === 'vs') && combatResult) {
                        // Skip to combat if we've been away long enough
                        setFighterEntrance(true);
                        setTimeout(() => {
                            setPhase('combat');
                        }, scaleDuration(200));
                    }
                }
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);
        return () => document.removeEventListener('visibilitychange', handleVisibility);
    }, [phase, combatResult, lowPerf, combatSpeed]);

    // Auto-resolve warning timer — shows "Le combat s'éternise..." after 30s in combat phase
    useEffect(() => {
        if (phase !== 'combat') {
            setShowAutoResolve(false);
            return;
        }

        const warningTimer = window.setTimeout(() => {
            setShowAutoResolve(true);
        }, scaleDuration(COMBAT_BALANCE.autoResolveWarningMs));

        return () => window.clearTimeout(warningTimer);
    }, [phase, combatSpeed]);

    useEffect(() => {
        if (phase !== 'intro') return;
        const delay = scaleDuration((matchType === 'pve' || matchType === 'boss') ? 1200 : 2000);
        const introTimer = setTimeout(() => {
            const result = simulateCombat(player, opponent, bossPatterns ? { bossPatterns: true } : undefined);
            setCombatResult(result);
            setPhase('vs');
        }, delay);
        return () => clearTimeout(introTimer);
    }, [phase, player, opponent, matchType, combatSpeed, bossPatterns]);

    useEffect(() => {
        if (phase !== 'vs') return;
        play('vs');
        const vsTimer = setTimeout(() => {
            setFighterEntrance(true);

            // Emit spark particles on fighter entrance
            const leftPs = leftParticleSystemRef.current;
            const rightPs = rightParticleSystemRef.current;
            if (leftPs && rightPs) {
                if (!lowPerf) {
                    leftPs.emit('spark', 80, 50, 3);
                    rightPs.emit('spark', 80, 50, 3);
                }
            }

            // Emit combo burst particles if combo is active
            if (comboCount >= 2 && !lowPerf) {
                const leftPsCombo = leftParticleSystemRef.current;
                const rightPsCombo = rightParticleSystemRef.current;
                if (leftPsCombo) leftPsCombo.emit('combo', 80, 50, Math.min(comboCount * 2, 16));
                if (rightPsCombo) rightPsCombo.emit('combo', 80, 50, Math.min(comboCount * 2, 16));
            }

            setTimeout(() => {
                setPhase('combat');
            }, scaleDuration(500));
        }, scaleDuration(900));
        return () => clearTimeout(vsTimer);
    }, [phase, play, lowPerf, comboCount, combatSpeed]);

    useEffect(() => {
        if (phase !== 'intro') return;
        if (scanList.length <= 1) {
            setScanIndex(0);
            setScanLocked(true);
            return;
        }

        let index = 0;
        setScanIndex(0);
        setScanLocked(false);

        const scanInterval = scaleDuration(140);
        const scanDuration = scaleDuration(1900);

        const intervalId = window.setInterval(() => {
            index = (index + 1) % scanList.length;
            setScanIndex(index);
            play('scanTick');
        }, scanInterval);

        const lockTimer = window.setTimeout(() => {
            window.clearInterval(intervalId);
            const finalIndex = scanList.findIndex((entry) => (entry.id || entry.name) === selectedKey);
            setScanIndex(finalIndex >= 0 ? finalIndex : 0);
            setScanLocked(true);
            play('scan');
        }, scanDuration);

        return () => {
            window.clearInterval(intervalId);
            window.clearTimeout(lockTimer);
        };
    }, [phase, scanList, selectedKey, combatSpeed]);

    useEffect(() => {
        if (phase === 'combat' && combatResult) {
            let roundIndex = roundIndexRef.current;
            const roundInterval = setInterval(() => {
                roundIntervalRef.current = roundInterval;

                // Wall-clock watchdog: if elapsed time from mount exceeds hard
                // timeout, force-finish immediately. This catches cases where
                // the browser throttles setTimeout (background tab, main thread
                // blocked) making the mount-level timeout fire too late.
                if (Date.now() - fightStartRef.current >= COMBAT_BALANCE.fightHardTimeoutMs) {
                    console.warn(`[CombatView] Wall-clock watchdog — ${Date.now() - fightStartRef.current}ms elapsed, force-finishing`);
                    clearInterval(roundInterval);
                    roundIntervalRef.current = null;
                    setCombatResult(prev => prev ?? {
                        winner: 'draw',
                        rounds: 0,
                        details: ['Fight timed out'],
                        timeline: [{ attackerHp: player.hp, defenderHp: opponent.hp }],
                    });
                    setPhase('result');
                    return;
                }

                if (roundIndex < combatResult.details.length) {
                    setCurrentRound(roundIndex);
                    const detail = combatResult.details[roundIndex];
                    const action = parseCombatDetail(detail, player.name, opponent.name);

                    if (action) {
                        const actionRoundIndex = roundIndex;
                        setActionPulse(action);
                        setImpactPulse(null);
                        if (pulseTimeoutRef.current !== null) {
                            window.clearTimeout(pulseTimeoutRef.current);
                        }
                        if (impactTimeoutRef.current !== null) {
                            window.clearTimeout(impactTimeoutRef.current);
                        }
                        const duration = Math.max(
                            scaleDuration(ACTION_DURATIONS[action.type] ?? 320),
                            attackImpactDelay + scaleDuration(260),
                        );
                        pulseTimeoutRef.current = window.setTimeout(() => {
                            setActionPulse(null);
                            pulseTimeoutRef.current = null;
                        }, duration);

                        // The punch starts on the round tick but only lands on
                        // ATTACK_IMPACT_FRAME. Keep the damage number, target
                        // reaction and screen FX on that frame, otherwise the
                        // hit visibly resolves before the animation.
                        impactTimeoutRef.current = window.setTimeout(() => {
                            impactTimeoutRef.current = null;
                            setImpactPulse(action);
                            // --- Hit Flash (target sprite) ---
                            if (action.type !== 'miss') {
                                setHitFlashSide(action.actor === 'player' ? 'right' : 'left');
                                if (hitFlashTimerRef.current !== null) window.clearTimeout(hitFlashTimerRef.current);
                                hitFlashTimerRef.current = window.setTimeout(() => {
                                    setHitFlashSide(null);
                                    hitFlashTimerRef.current = null;
                                }, scaleDuration(HIT_FLASH_DURATION));
                            }

                            // --- Hit Stop, Screen Flash & Juice (every landed blow) ---
                            if (action.type !== 'miss') {
                                const lastRound = actionRoundIndex >= combatResult.details.length - 1;
                                const koBlow = lastRound && (
                                    (action.actor === 'player' && combatResult.winner === 'attacker') ||
                                    (action.actor === 'opponent' && combatResult.winner === 'defender')
                                );
                                const preset = getActionPreset(action.type, koBlow);
                                const juice = preset ? getJuiceConfig(preset, juiceIntensity, lowPerf) : null;

                                if (!lowPerf && koBlow) {
                                    setIsKO(true);
                                    setScreenFlash('ko');
                                    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
                                    flashTimerRef.current = window.setTimeout(() => {
                                        setScreenFlash('none');
                                        flashTimerRef.current = null;
                                    }, scaleDuration(SCREEN_FLASH_DURATION.ko));
                                } else if (!lowPerf && action.type === 'crit') {
                                    setScreenFlash('crit');
                                    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
                                    flashTimerRef.current = window.setTimeout(() => {
                                        setScreenFlash('none');
                                        flashTimerRef.current = null;
                                    }, scaleDuration(SCREEN_FLASH_DURATION.crit));
                                }

                                if (juice && juice.hitStopMs > 0) {
                                    setHitStop(true);
                                    if (hitStopTimerRef.current !== null) window.clearTimeout(hitStopTimerRef.current);
                                    hitStopTimerRef.current = window.setTimeout(() => {
                                        setHitStop(false);
                                        hitStopTimerRef.current = null;
                                    }, scaleDuration(juice.hitStopMs));
                                }
                            }

                            const dmg = extractDamage(detail);
                            const targetPs = action.actor === 'player' ? rightParticleSystemRef.current : leftParticleSystemRef.current;
                            const targetLayer = action.actor === 'player' ? rightLayerRef.current : leftLayerRef.current;
                            const targetLayerWidth = targetLayer?.clientWidth || 300;
                            const x = action.actor === 'player' ? targetLayerWidth * 0.3 : targetLayerWidth * 0.7;

                            // Damage number
                            // Always emit action-specific VFX
                            const actionParticleType: ParticleType =
                                action.type === 'magic' ? 'magic' :
                                action.type === 'crit' ? 'crit' :
                                action.type === 'hit' ? 'hit' :
                                action.type === 'counter' ? 'hit' : 'hit';

                            if (!lowPerf) {
                                if (action.type === 'crit') {
                                    targetPs?.emit('hit_ring', x, 36, 1);
                                    targetPs?.emit('dust', x, 50, 2);
                                    targetPs?.emit('spark_burst', x, 40, 6);
                                } else if (action.type !== 'miss') {
                                    targetPs?.emit('dust', x, 50, 1);
                                }

                                // Special floating text based on action type
                                if (action.type === 'counter') {
                                    targetPs?.emit('counter_text', x, 30, 1);
                                } else if (action.type === 'miss') {
                                    targetPs?.emit('dodge', x, 30, 1);
                                } else if (action.type === 'hit') {
                                    targetPs?.emit('blocked', x, 30, 1);
                                }

                                // Blood pixel splatter when target HP is below 25%
                                // Use timeline data to check post-action HP
                                const timelineIndex = actionRoundIndex + 1;
                                const postActionHp = combatResult.timeline[timelineIndex];
                                if (postActionHp) {
                                    const targetPostHp = action.actor === 'player' ? postActionHp.defenderHp : postActionHp.attackerHp;
                                    const targetMax = action.actor === 'player' ? opponentMaxHp : playerMaxHp;
                                    const targetHpPercent = targetMax > 0 ? (targetPostHp / targetMax) * 100 : 100;
                                    if (targetHpPercent <= 25 && action.type !== 'miss') {
                                        targetPs?.emit('blood_pixel', x, 44, 3);
                                    }
                                }
                            }

                            // Damage number (always, even alongside crit FX)
                            if (dmg !== null) {
                                targetPs?.emit('damage', x, 44, 1, dmg);
                            } else if (action.type === 'miss') {
                                targetPs?.emit('miss', x, 44, 1);
                            } else {
                                targetPs?.emit(actionParticleType, x, 44, 1);
                            }
                        }, attackImpactDelay);
                    }
                    roundIndex++;
                    roundIndexRef.current = roundIndex;
                } else {
                    clearInterval(roundInterval);
                    // The watchdog interval at 45s will force-finish if this
                    // setTimeout is throttled (background tab). Normal foreground
                    // operation uses a simple 1200ms delay for the result transition.
                    setTimeout(() => {
                        setPhase('result');

                        // Victory particles
                        const leftPs = leftParticleSystemRef.current;
                        const rightPs = rightParticleSystemRef.current;
                        const winner = combatResult.winner;
                        if (winner === 'attacker' || winner === 'defender') {
                            const winningSide = winner === 'attacker' ? rightPs : leftPs;
                            const winningLayer = winner === 'attacker' ? rightLayerRef.current : leftLayerRef.current;
                            const w = winningLayer?.clientWidth || 300;
                            if (winningSide) {
                                winningSide.emit('xp_star', w * 0.3, 30, lowPerf ? 2 : 5);
                                winningSide.emit('spark', w * 0.5, 40, lowPerf ? 1 : 3);
                                if (winner === 'attacker' && victoryParticleCount > 0) {
                                    winningSide.emit('confetti', w * 0.5, 30, victoryParticleCount);
                                }
                            }

                            // Streak milestone burst at comboCount 3/5/10
                            if (!lowPerf && (comboCount === 3 || comboCount === 5 || comboCount === 10)) {
                                const milestonePs = winner === 'attacker' ? rightPs : leftPs;
                                if (milestonePs) {
                                    milestonePs.emit('xp_burst', w * 0.5, 40, 8);
                                }
                            }
                        }
                    }, scaleDuration(1200));
                }
            }, scaleDuration(520));

            return () => {
                roundIntervalRef.current = null;
                clearInterval(roundInterval);
                if (impactTimeoutRef.current !== null) {
                    window.clearTimeout(impactTimeoutRef.current);
                    impactTimeoutRef.current = null;
                }
            };
        }
    }, [phase, combatResult, player.name, opponent.name, lowPerf, comboCount, combatSpeed, victoryParticleCount]);

    useEffect(() => {
        if (!impactPulse) return;
        if (impactPulse.type === 'miss') {
            play('miss');
            return;
        }
        if (juiceIntensity === 'off') return;
        if (isKO) {
            playSound('ko');
            vibrateKO();
            return;
        }
        if (impactPulse.type === 'crit') {
            playSound('hit_critical');
            vibrateHit();
            return;
        }
        if (impactPulse.type === 'counter' || impactPulse.type === 'magic') {
            playSound('hit_heavy');
            vibrateHit();
            return;
        }
        playSound('hit_light');
        vibrateHit();
    }, [impactPulse, isKO, juiceIntensity, play, vibrateHit, vibrateKO]);

    useEffect(() => {
        return () => {
            if (pulseTimeoutRef.current !== null) {
                window.clearTimeout(pulseTimeoutRef.current);
            }
            if (hitStopTimerRef.current !== null) {
                window.clearTimeout(hitStopTimerRef.current);
            }
            if (flashTimerRef.current !== null) {
                window.clearTimeout(flashTimerRef.current);
            }
            if (hitFlashTimerRef.current !== null) {
                window.clearTimeout(hitFlashTimerRef.current);
            }
            if (impactTimeoutRef.current !== null) {
                window.clearTimeout(impactTimeoutRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (phase !== 'combat') {
            roundIndexRef.current = 0;
            setActionPulse(null);
            setImpactPulse(null);
            if (impactTimeoutRef.current !== null) {
                window.clearTimeout(impactTimeoutRef.current);
                impactTimeoutRef.current = null;
            }
            setHitStop(false);
            setScreenFlash('none');
            setHitFlashSide(null);
            setIsKO(false);
            if (hitStopTimerRef.current !== null) {
                window.clearTimeout(hitStopTimerRef.current);
                hitStopTimerRef.current = null;
            }
            if (flashTimerRef.current !== null) {
                window.clearTimeout(flashTimerRef.current);
                flashTimerRef.current = null;
            }
            if (hitFlashTimerRef.current !== null) {
                window.clearTimeout(hitFlashTimerRef.current);
                hitFlashTimerRef.current = null;
            }
        }
    }, [phase]);

    useEffect(() => {
        if (phase === 'result' && combatResult) {
            play(combatResult.winner === 'attacker' ? 'victory' : 'defeat');
        }
    }, [phase, combatResult, play]);

    useEffect(() => {
        if (phase !== 'combat') return;
        const node = logRef.current;
        if (!node) return;
        requestAnimationFrame(() => {
            node.scrollTop = node.scrollHeight;
        });
    }, [currentRound, phase]);

    const handleAutoResolve = () => {
        if (phase !== 'combat') return;
        setPhase('result');
    };

    const handleFinish = async () => {
        if (!combatResult) return;

        try {
            // For boss fights, report the boss's remaining HP so the caller can
            // persist the shared HP pool across attacks.
            const finalSnapshot = combatResult.timeline[combatResult.timeline.length - 1];
            const bossHpLeft = matchType === 'boss'
                ? (finalSnapshot?.defenderHp ?? opponent.hp)
                : undefined;
            const performance = getCombatPerformance(combatResult, player.maxHp || player.hp);
            await onComplete(combatResult.winner === 'attacker', xpGained, bossHpLeft, performance);
        } finally {
            onClose();
        }
    };

    const won = combatResult?.winner === 'attacker';
    const draw = combatResult?.winner === 'draw';

    const xpGained = useMemo(() => {
        if (!combatResult) return 0;
        const wonFight = combatResult.winner === 'attacker';
        const session = getDualXpSession();
        if (matchType === 'boss') {
            const bossId = monsterId && BOSS_ASSETS.some((boss) => boss.id === monsterId)
                ? monsterId as BossId
                : undefined;
            if (wonFight) {
                return previewActiveXp(session, getBossKillXp(player, bossId), true);
            }
            const effectiveBossId = bossId ?? BOSS_ID;
            const progress = getBossProgressForId(player, effectiveBossId);
            return previewActiveXp(session, getBossRewards(player, false, progress ?? effectiveBossId).xpGained, false);
        }
        const baseXp = calculateFightXp(wonFight, player.level, opponent.level);
        const activeXp = baseXp * getActiveWinXpMultiplier(player, wonFight);
        const rewardXp = matchType === 'pve'
            ? Math.floor(activeXp * getPveXpModifier((monsterId ?? '') as MonsterId))
            : Math.floor(activeXp);
        return previewActiveXp(session, rewardXp, wonFight);
    }, [player, combatResult, matchType, monsterId, opponent]);

    const defeatDebrief = useMemo(() => {
        if (!combatResult || phase !== 'result') return null;
        if (combatResult.winner !== 'defender') return null;
        return getDefeatDebrief({ combatResult, player, opponent, matchType });
    }, [combatResult, phase, player, opponent, matchType]);

    const codexLine = useMemo(() => {
        if (phase !== 'result' || matchType !== 'pve' || !monsterId) return null;
        const monster = MONSTER_ASSETS.find((entry) => entry.id === monsterId);
        if (!monster) return null;
        // Le compteur n'est persisté qu'au CONTINUE (useFight) : pendant l'écran
        // de résultat, on ajoute le kill de CE combat pour que le palier 25/25
        // s'affiche au moment où il est atteint.
        const stored = Math.max(0, Math.floor(player.monsterKills?.[monster.id] ?? 0));
        const kills = stored + (combatResult?.winner === 'attacker' ? 1 : 0);
        return `CODEX — ${monster.name} ${Math.min(kills, CODEX_KILL_MILESTONE)}/${CODEX_KILL_MILESTONE} ✦`;
    }, [phase, matchType, monsterId, player.monsterKills, combatResult]);

    const playerMaxHp = player.maxHp || player.hp;
    const opponentMaxHp = opponent.maxHp || opponent.hp;

    const getSnapshot = () => {
        if (!combatResult?.timeline?.length) {
            return { attackerHp: player.hp, defenderHp: opponent.hp };
        }
        if (phase === 'result') {
            return combatResult.timeline[combatResult.timeline.length - 1];
        }
        const index = Math.min(currentRound, combatResult.timeline.length - 1);
        return combatResult.timeline[index];
    };

    const snapshot = getSnapshot();
    const playerHp = Math.max(0, Math.min(playerMaxHp, snapshot.attackerHp));
    const opponentHp = Math.max(0, Math.min(opponentMaxHp, snapshot.defenderHp));
    const playerHpPercent = Math.max(0, Math.min(100, (playerHp / playerMaxHp) * 100));
    const opponentHpPercent = Math.max(0, Math.min(100, (opponentHp / opponentMaxHp) * 100));
    const reactionType = impactPulse && impactPulse.type !== 'miss' ? impactPulse.type : null;
    const shakeIntensity = isKO ? getJuiceConfig('critical', juiceIntensity, lowPerf).shakeTrauma : 0;

    // Manage ghost bar transitions — when HP changes, ghost first snaps to old then transitions to new
    // Placed here after variable definitions so all dependencies are available
    useEffect(() => {
        const pctCompute = (hp: number, maxHp: number) => maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 100;
        const currPlayerPct = pctCompute(playerHp, playerMaxHp);
        const currOpponentPct = pctCompute(opponentHp, opponentMaxHp);
        const prevP = prevPlayerHpPctRef.current;
        const prevO = prevOpponentHpPctRef.current;
        prevPlayerHpPctRef.current = currPlayerPct;
        prevOpponentHpPctRef.current = currOpponentPct;

        if (prevP !== currPlayerPct || prevO !== currOpponentPct) {
            // Snap ghost to previous value instantly
            setGhostPlayerHpPct(prevP);
            setGhostOpponentHpPct(prevO);
            // On next frame, set ghost to current — CSS transition handles the smooth animation
            requestAnimationFrame(() => {
                setGhostPlayerHpPct(currPlayerPct);
                setGhostOpponentHpPct(currOpponentPct);
            });
        }
    }, [playerHp, opponentHp, playerMaxHp, opponentMaxHp]);

    // Defeat detection
    const playerDefeated = phase === 'result' && !won && !draw;
    const opponentDefeated = phase === 'result' && won;
    const isLastRound = phase === 'result' ||
        (combatResult && currentRound >= combatResult.details.length - 1);
    const showPlayerDefeat = (phase === 'combat' && isLastRound && impactPulse !== null && combatResult?.winner === 'defender') || playerDefeated;
    const showOpponentDefeat = (phase === 'combat' && isLastRound && impactPulse !== null && combatResult?.winner === 'attacker') || opponentDefeated;

    return (
        <div className="combat-overlay" onClick={(e) => e.target === e.currentTarget && phase === 'result' && handleFinish()}>
            <div
                className={`combat-modal${bossDef ? ' boss-modal' : ''}`}
                style={bossDef ? ({
                    '--boss-accent': bossDef.background.accent,
                    '--boss-accent-alt': bossDef.background.accentAlt ?? bossDef.background.accent,
                } as React.CSSProperties) : undefined}
                onClick={(e) => e.target === e.currentTarget && phase === 'result' && handleFinish()}
            >
                <div className="particle-layer left" ref={leftLayerRef} />
                <div className="particle-layer right" ref={rightLayerRef} />
                {player.id ? (
                    <CombatWisp characterId={player.id} phase={phase} onTapFx={emitWispTapFx} />
                ) : null}
                {phase === 'intro' && ((matchType === 'pve' || matchType === 'boss') ? (
                    <div className={`combat-intro ${matchType === 'boss' ? 'pve-intro boss-intro' : 'pve-intro'}`}>
                        {comboCount >= 2 && (
                            <div className={`combo-ring ${getComboClass(comboCount)}`}>
                                <span className="combo-count">{comboCount}</span>
                                <span className="combo-label">COMBO</span>
                            </div>
                        )}
                        <div className="match-type-badge">{getMatchDifficultyLabel(matchType)}</div>
                        <div className="monster-encounter">
                            <div className="encounter-text">{matchType === 'boss' ? 'A RAID BOSS' : 'A WILD'}</div>
                            <div className="encounter-name">{opponent.name}</div>
                            <div className="encounter-text">APPEARS!</div>
                            <div className="encounter-level">LVL {opponent.level}</div>
                        </div>
                    </div>
                ) : (
                    <div className="combat-intro">
                        {comboCount >= 2 && (
                            <div className={`combo-ring ${getComboClass(comboCount)}`}>
                                <span className="combo-count">{comboCount}</span>
                                <span className="combo-label">COMBO</span>
                            </div>
                        )}
                        <div className="match-type-badge">{getMatchDifficultyLabel(matchType)}</div>
                        <h2 className="combat-title">MATCHMAKING</h2>
                        <div className="matchmaking-stage">
                            <div className={`scan-card ${scanLocked ? 'locked' : 'scanning'}`}>
                                <div className="scan-subtitle">{scanLocked ? 'OPPONENT FOUND' : 'SCANNING...'}</div>
                                <div className="scan-avatar">
                                    <SpriteCanvas
                                        seed={scanList[scanIndex]?.seed || opponent.seed}
                                        gender={scanList[scanIndex]?.gender || opponent.gender}
                                        appearance={scanList[scanIndex]?.appearance ?? opponent.appearance}
                                        scale={8}
                                        animate="idle"
                                        className="pixel-character"
                                    />
                                </div>
                                <div className="scan-name">{scanList[scanIndex]?.name || opponent.name}</div>
                                <div className="scan-level">LVL {scanList[scanIndex]?.level ?? opponent.level}</div>
                            </div>
                            <div className="scan-caption">LEVEL {opponent.level} OPPONENTS</div>
                            {scanLocked && scanList.length > 1 && (
                                <div className="scan-lock">
                                    <span className="lock-pulse" aria-hidden="true"></span>
                                    LOCKED
                                </div>
                            )}
                        </div>
                    </div>
                ))}
                {phase === 'vs' && (
                    <div key={`combat-vs-${visibilityKey}`} className="combat-vs">
                        <div className="vs-fighter vs-left">
                            <SpriteCanvas
                                seed={player.seed}
                                gender={player.gender}
                                appearance={player.appearance}
                                equippedItems={player.equippedItems}
                                scale={8}
                                animate="idle"
                                className="pixel-character"
                            />
                            <div className="vs-fighter-name">{player.name}</div>
                            <div className="vs-fighter-lvl">LVL {player.level}</div>
                        </div>
                        <div className="vs-center">
                            <div className="vs-text">VS</div>
                        </div>
                        <div className="vs-fighter vs-right">
                            {(matchType === 'pve' || matchType === 'boss') && monsterId ? (
                                <div className="monster-vs-display">
                                    <PixelMonster monsterId={monsterId} scale={8} aura={matchType === 'boss' ? bossDef?.element ?? null : null} />
                                    {(() => {
                                        const def = MONSTER_ASSETS.find(m => m.id === monsterId)
                                            ?? BOSS_ASSETS.find(b => b.id === monsterId);
                                        return def ? (
                                            <div className={`monster-specialty ${matchType === 'boss' ? 'boss-specialty' : ''}`}>{def.specialty}</div>
                                        ) : null;
                                    })()}
                                </div>
                            ) : (
                                <SpriteCanvas
                                    seed={opponent.seed}
                                    gender={opponent.gender}
                                    appearance={opponent.appearance}
                                    equippedItems={opponent.equippedItems}
                                    scale={8}
                                    animate="idle"
                                    className="pixel-character"
                                    flip
                                />
                            )}
                            <div className="vs-fighter-name">{opponent.name}</div>
                            <div className="vs-fighter-lvl">LVL {opponent.level}</div>
                        </div>
                    </div>
                )}
                {phase === 'combat' && combatResult && (
                    <div key={`combat-action-${visibilityKey}`}
                        className={`combat-action${actionPulse ? ` action-${actionPulse.type}` : ''}${hitStop ? ' hit-stop' : ''}${isKO ? ' action-ko' : ''}`}
                        style={{
                            '--shake-dir': actionPulse?.actor === 'player' ? -1 : 1,
                            '--shake-intensity': shakeIntensity,
                            // The CSS hit sparks/shake follow the sprite impact,
                            // not the wind-up tick.
                            '--impact-delay': `${attackImpactDelay}ms`,
                        } as React.CSSProperties}
                    >
                        {screenFlash !== 'none' && <div className={`screen-flash flash-${screenFlash}`} />}
                        <div className="combat-fighters">
                            {bossDef && <SceneBackground def={bossDef.background} />}
                            <div key={`player-${currentRound}`} className={`fighter-side left${fighterEntrance ? ' enter-left' : ''}${actionPulse?.actor === 'player' ? ` action-${actionPulse.type}` : reactionType && impactPulse?.actor === 'opponent' ? ` react-${reactionType}` : ''}${hitFlashSide === 'left' ? ' hit-flash' : ''}${showPlayerDefeat ? ' defeated' : ''}`}>
                                <div className="fighter-character-wrap">
                                    <SpriteCanvas
                                        seed={player.seed}
                                        gender={player.gender}
                                        appearance={player.appearance}
                                        equippedItems={player.equippedItems}
                                        scale={6}
                                        speed={combatSpeed}
                                        animate={
                                            showPlayerDefeat
                                                ? 'hit'
                                                : showOpponentDefeat
                                                    ? 'victory'
                                                    : actionPulse?.actor === 'player'
                                                        ? 'attack'
                                                        : impactPulse?.actor === 'opponent' && impactPulse.type !== 'miss'
                                                            ? 'hit'
                                                            : 'idle'
                                        }
                                        className="pixel-character"
                                    />
                                    <div className="fighter-shadow" />
                                </div>
                                <div className="fighter-name-small">{player.name}</div>
                                <div className="fighter-health">
                                    <div className="health-bar">
                                        <div className="health-bar-ghost" style={{ width: `${ghostPlayerHpPct}%` }} />
                                        <div className={`health-bar-fill ${playerHpPercent <= 25 ? 'low' : ''}`} style={{ width: `${playerHpPercent}%` }}/>
                                    </div>
                                    <div className="health-values">{playerHp} / {playerMaxHp}</div>
                                </div>
                            </div>
                            <div key={`opponent-${currentRound}`} className={`fighter-side right${fighterEntrance ? ' enter-right' : ''}${actionPulse?.actor === 'opponent' ? ` action-${actionPulse.type}` : reactionType && impactPulse?.actor === 'player' ? ` react-${reactionType}` : ''}${hitFlashSide === 'right' ? ' hit-flash' : ''}${showOpponentDefeat ? ' defeated' : ''}`}>
                                <div className="fighter-character-wrap">
                                    {(matchType === 'pve' || matchType === 'boss') && monsterId ? (
                                        <PixelMonster monsterId={monsterId} scale={5} aura={matchType === 'boss' ? bossDef?.element ?? null : null} />
                                    ) : (
                                        <SpriteCanvas
                                            seed={opponent.seed}
                                            gender={opponent.gender}
                                            appearance={opponent.appearance}
                                            equippedItems={opponent.equippedItems}
                                            scale={6}
                                            speed={combatSpeed}
                                            // PvP: the opponent stands on the right and faces the
                                            // player, so their weapon ends up in the other hand.
                                            flip
                                            animate={
                                                showOpponentDefeat
                                                    ? 'hit'
                                                    : showPlayerDefeat
                                                        ? 'victory'
                                                        : actionPulse?.actor === 'opponent'
                                                            ? 'attack'
                                                            : impactPulse?.actor === 'player' && impactPulse.type !== 'miss'
                                                                ? 'hit'
                                                                : 'idle'
                                            }
                                            className="pixel-character"
                                        />
                                    )}
                                    <div className="fighter-shadow" />
                                </div>
                                <div className="fighter-name-small">{opponent.name}</div>
                                <div className="fighter-health">
                                    <div className="health-bar">
                                        <div className="health-bar-ghost" style={{ width: `${ghostOpponentHpPct}%` }} />
                                        <div className={`health-bar-fill ${opponentHpPercent <= 25 ? 'low' : ''}`} style={{ width: `${opponentHpPercent}%` }}/>
                                    </div>
                                    <div className="health-values">{opponentHp} / {opponentMaxHp}</div>
                                </div>
                            </div>
                        </div>
                        <div className="combat-progress-section">
                            <div className="round-counter">
                                <span className="round-label">ROUND</span>
                                <span className="round-value">{Math.min(currentRound + 1, combatResult.details.length)}/{combatResult.details.length}</span>
                            </div>
                            <div className="combat-progress-bar">
                                <div className="combat-progress-fill" style={{ width: `${Math.min(100, ((currentRound + 1) / combatResult.details.length) * 100)}%` }} />
                            </div>
                            {onToggleCombatSpeed && (
                                <button
                                    type="button"
                                    className="combat-speed-toggle"
                                    onClick={onToggleCombatSpeed}
                                    aria-label="Combat speed"
                                >
                                    ⏩ x{combatSpeed}
                                </button>
                            )}
                        </div>
                        <div className="combat-log" ref={logRef}>
                            {combatResult.details.slice(0, currentRound + 1).map((detail, idx) => (
                                <div key={idx} className={`log-entry ${idx === currentRound ? `active action-${extractActionColor(detail)}` : ''}`}>
                                    {detail}
                                </div>
                            ))}
                        </div>
                        {showAutoResolve && (
                            <div className="auto-resolve-banner">
                                <span className="auto-resolve-text">⚔️ Le combat s'éternise...</span>
                                <button className="auto-resolve-btn" onClick={handleAutoResolve}>
                                    Auto-resolve ⏩
                                </button>
                            </div>
                        )}
                    </div>
                )}
                {phase === 'result' && combatResult && (
                    <div key={`combat-result-${visibilityKey}`} className={`combat-result${won ? ' victory' : draw ? ' draw' : ' defeat'}${!won ? ' combat-result-shake' : ''}`}>
                        {won && <><div className="result-badge victory">VICTORY!{activeXpRewards.emote ? <span className="active-xp-victory-emote" aria-label="Active XP emote"> {activeXpRewards.emote}</span> : null}</div><div className="result-icon pixel victory"><PixelIcon type="trophy" size={80}/></div><div className="result-message"><div className="result-xp victory result-xp-popup">+{xpGained} XP</div><div className="result-sub">{matchType === 'boss' ? `You slew ${opponent.name}!` : `Victory over ${opponent.name}`}</div></div></>}
                        {!won && !draw && <><div className="result-badge defeat">DEFEAT</div><div className="result-icon pixel defeat"><PixelIcon type="skull" size={72}/></div><div className="result-message">{matchType === 'boss' ? <><div className="result-xp defeat result-xp-popup">{xpGained > 0 ? `+${xpGained} XP` : 'BOSS REMAINS'}</div><div className="result-sub">{opponent.name} survives — its HP persists for your next attack.</div></> : <><div className="result-xp defeat result-xp-popup">+{xpGained} XP</div><div className="result-sub">Defeated by {opponent.name}</div></>}{defeatDebrief ? <div className="result-debrief">{defeatDebrief}</div> : null}</div></>}
                        {draw && <><div className="result-badge draw">DRAW</div><div className="result-icon pixel draw"><PixelIcon type="swords" size={72}/></div><div className="result-message"><div className="result-xp draw result-xp-popup">+{xpGained} XP</div><div className="result-sub">Stalemate vs {opponent.name}</div></div></>}
                        {codexLine ? <div className="result-sub codex-field-ops-line">{codexLine}</div> : null}
                        <button className="button primary-btn result-btn" onClick={handleFinish}>CONTINUE</button>
                    </div>
                )}
            </div>
        </div>
    );
};
