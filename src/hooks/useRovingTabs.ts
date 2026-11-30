import { useCallback, useRef } from 'react';
import type { KeyboardEvent, RefObject } from 'react';

export interface RovingTabsOptions<T extends string> {
    /** Onglets dans l'ordre d'affichage (utilisé pour ←/→, Home/End). */
    tabs: readonly T[];
    activeTab: T;
    onChange: (tab: T) => void;
    /** Onglets verrouillés : exclus de la navigation clavier. */
    isDisabled?: (tab: T) => boolean;
    /** Préfixe des ids ARIA (`${idPrefix}-tab-${id}` / `${idPrefix}-panel-${id}`). */
    idPrefix?: string;
}

export interface TabProps {
    id: string;
    role: 'tab';
    'aria-selected': boolean;
    'aria-controls': string;
    tabIndex: number;
    'data-tab': string;
    onClick: () => void;
}

export interface RovingTabsResult<T extends string> {
    /** À poser sur le conteneur `role="tablist"` (ref + onKeyDown). */
    listRef: RefObject<HTMLDivElement>;
    handleKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
    getTabProps: (tab: T) => TabProps;
    getPanelProps: (tab: T) => {
        id: string;
        role: 'tabpanel';
        'aria-labelledby': string;
        tabIndex: number;
    };
}

/**
 * Pattern ARIA « tabs » complet : roving tabindex, navigation ←/→/Home/End
 * avec activation automatique, et helpers id/aria-controls synchronisés.
 *
 * Le conteneur doit porter `role="tablist"` et recevoir `listRef` +
 * `handleKeyDown` ; chaque bouton reçoit `{...getTabProps(tab)}` et chaque
 * panneau `{...getPanelProps(tab)}`.
 */
export function useRovingTabs<T extends string>({
    tabs,
    activeTab,
    onChange,
    isDisabled,
    idPrefix = 'tab',
}: RovingTabsOptions<T>): RovingTabsResult<T> {
    const listRef = useRef<HTMLDivElement>(null);

    const enabledTabs = useCallback(
        () => tabs.filter((tab) => !isDisabled?.(tab)),
        [tabs, isDisabled],
    );

    const handleKeyDown = useCallback(
        (event: KeyboardEvent<HTMLElement>) => {
            const { key } = event;
            if (key !== 'ArrowRight' && key !== 'ArrowLeft' && key !== 'Home' && key !== 'End') return;

            const enabled = enabledTabs();
            if (enabled.length === 0) return;

            const currentIndex = enabled.indexOf(activeTab as T);
            let nextIndex: number;
            if (key === 'Home') {
                nextIndex = 0;
            } else if (key === 'End') {
                nextIndex = enabled.length - 1;
            } else {
                const direction = key === 'ArrowRight' ? 1 : -1;
                nextIndex =
                    currentIndex === -1
                        ? direction === 1 ? 0 : enabled.length - 1
                        : (currentIndex + direction + enabled.length) % enabled.length;
            }

            const nextTab = enabled[nextIndex];
            event.preventDefault();
            onChange(nextTab);

            // L'onglet actif change de tabIndex après le render : on déplace
            // le focus dans la frame suivante pour viser le bon bouton.
            requestAnimationFrame(() => {
                listRef.current
                    ?.querySelector<HTMLElement>(`[data-tab="${nextTab}"]`)
                    ?.focus();
            });
        },
        [activeTab, enabledTabs, onChange],
    );

    const getTabProps = useCallback(
        (tab: T): TabProps => ({
            id: `${idPrefix}-tab-${tab}`,
            role: 'tab',
            'aria-selected': activeTab === tab,
            'aria-controls': `${idPrefix}-panel-${tab}`,
            tabIndex: activeTab === tab ? 0 : -1,
            'data-tab': tab,
            onClick: () => onChange(tab),
        }),
        [activeTab, idPrefix, onChange],
    );

    const getPanelProps = useCallback(
        (tab: T) => ({
            id: `${idPrefix}-panel-${tab}`,
            role: 'tabpanel' as const,
            'aria-labelledby': `${idPrefix}-tab-${tab}`,
            tabIndex: 0,
        }),
        [idPrefix],
    );

    return { listRef, handleKeyDown, getTabProps, getPanelProps };
}
