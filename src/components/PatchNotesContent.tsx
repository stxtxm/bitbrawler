import { useRef, useState } from 'react';
import { UPDATE_NOTES } from '../data/updateNotes';

interface PatchNotesContentProps {
  /** Affiche le bouton CLOSE (modale dédiée). Absent = vue embarquée. */
  onClose?: () => void;
}

/**
 * Liste des patch notes de la homepage, partagée entre la modale PATCH NOTES
 * de la homepage et la vue PATCH NOTES des réglages de l'arène.
 */
export function PatchNotesContent({ onClose }: PatchNotesContentProps) {
  const [showArchived, setShowArchived] = useState(false);
  const notesListRef = useRef<HTMLDivElement>(null);

  const visibleNotes = showArchived
    ? UPDATE_NOTES
    : UPDATE_NOTES.filter((note) => !note.archived);

  const hasArchived = UPDATE_NOTES.some((note) => note.archived);

  const handleToggleArchived = () => {
    setShowArchived((prev) => !prev);
    // Scroll to top when toggling SHOW ALL / SHOW LESS
    // to prevent the browser from jumping to a weird scroll position
    // after the list expands or collapses (especially on mobile).
    requestAnimationFrame(() => {
      notesListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  return (
    <div className="modal-body patch-notes-content">
      <div className="home-notes-list" ref={notesListRef}>
        {visibleNotes.map((note) => (
          <article key={`${note.version}-${note.date}`} className={`home-note-entry${note.archived ? ' archived' : ''}`}>
            <h3>{note.version} · {note.date}</h3>
            <p className="home-note-title">{note.title}</p>
            <ul>
              {note.changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <div className="home-notes-actions">
        {hasArchived && (
          <button
            type="button"
            className="button secondary"
            onClick={handleToggleArchived}
          >
            {showArchived ? 'SHOW LESS' : 'SHOW ALL'}
          </button>
        )}
        {onClose && (
          <button type="button" className="button primary-btn" onClick={onClose}>
            CLOSE
          </button>
        )}
      </div>
    </div>
  );
}
