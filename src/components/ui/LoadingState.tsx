export interface LoadingStateProps {
    /** Texte affiché (défaut : « LOADING... »). */
    label?: string;
    className?: string;
}

/** Indicateur de chargement standardisé (texte clignotant rétro). */
export function LoadingState({ label = 'LOADING...', className = '' }: LoadingStateProps) {
    return (
        <div className={`loading-state ui-loading-state ${className}`.trim()} role="status" aria-live="polite">
            <p className="blink">{label}</p>
        </div>
    );
}
