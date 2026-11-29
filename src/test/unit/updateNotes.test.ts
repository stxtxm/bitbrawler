import { describe, it, expect } from 'vitest';
import { UPDATE_NOTES } from '../../data/updateNotes';

// Semver compare (not parseFloat): '5.10.0' > '5.9.5' even though
// parseFloat('5.10.0') === 5.1 < parseFloat('5.9.5') === 5.9.
const cmpVersion = (a: string, b: string): number => {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
};

describe('Update notes', () => {
  it('has at least 10 entries', () => {
    expect(UPDATE_NOTES.length).toBeGreaterThanOrEqual(10);
  });

  it('each entry has required fields', () => {
    UPDATE_NOTES.forEach(note => {
      expect(note.version).toBeTruthy();
      expect(note.date).toBeTruthy();
      expect(note.title).toBeTruthy();
      expect(Array.isArray(note.changes)).toBe(true);
      expect(note.changes.length).toBeGreaterThan(0);
    });
  });

  it('versions are in descending order', () => {
    for (let i = 1; i < UPDATE_NOTES.length; i++) {
      expect(cmpVersion(UPDATE_NOTES[i - 1].version, UPDATE_NOTES[i].version)).toBeGreaterThanOrEqual(0);
    }
  });

  it('most recent entry is the latest version', () => {
    const versions = UPDATE_NOTES.map(n => n.version);
    const sorted = [...versions].sort((a, b) => cmpVersion(b, a));
    expect(versions[0]).toBe(sorted[0]);
  });

  it('all dates are valid YYYY-MM-DD', () => {
    UPDATE_NOTES.forEach(note => {
      expect(note.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  it('each change entry is a non-empty string', () => {
    UPDATE_NOTES.forEach(note => {
      note.changes.forEach(change => {
        expect(typeof change).toBe('string');
        expect(change.length).toBeGreaterThan(0);
      });
    });
  });
});
