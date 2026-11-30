import { useEffect } from 'react';

// Verrou de scroll du body partagé entre modales : compteur pour supporter
// les cas où deux verrous seraient actifs en même temps (ex. modale + confirm).
let scrollLockCount = 0;

function acquireScrollLock() {
    scrollLockCount += 1;
    if (scrollLockCount === 1) document.body.classList.add('modal-open');
}

function releaseScrollLock() {
    scrollLockCount = Math.max(0, scrollLockCount - 1);
    if (scrollLockCount === 0) document.body.classList.remove('modal-open');
}

/**
 * Verrouille le scroll du body tant que `active` est vrai. Utilisable seul
 * pour les modales historiques qui gèrent déjà leur focus trap.
 */
export function useModalScrollLock(active: boolean) {
    useEffect(() => {
        if (!active) return;
        acquireScrollLock();
        return releaseScrollLock;
    }, [active]);
}
