import { useEffect } from 'react';

/**
 * Échap en phase de capture : se déclenche AVANT les écouteurs `keydown`
 * bubble (ex. `useFocusTrap` des modales parentes). Sert à fermer une
 * surcouche interne (confirm, reveal) sans démonter la modale en dessous.
 */
export function useEscapeKey(active: boolean, onClose: () => void) {
    useEffect(() => {
        if (!active) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            onClose();
        };
        document.addEventListener('keydown', handleKeyDown, true);
        return () => document.removeEventListener('keydown', handleKeyDown, true);
    }, [active, onClose]);
}
