// The steps of deleting a whole trip, without any UI. Pure apart from the store and saveFile passed in.
// First press: check the password and save a backup file. Second press: check again, then delete.
// The browser never says whether a download worked, so the person confirms the file by pressing again.
import { toBackup, backupFileName, isCovered } from './trip.js';

const isEmpty = (trip) => !(trip?.days?.length) && !(trip?.cards?.length);

/**
 * @param {{store: {signIn: Function, readTrip: Function, deleteTrip: Function}, saveFile: (text: string, name: string) => void}} opts
 */
export function createDeleteFlow({ store, saveFile }) {
  let attempt = 0;
  let saved = false;
  // Kept across attempts: after a delete that stopped halfway the server only has leftovers
  let lastBackup = null;

  const restart = () => {
    attempt += 1;
    saved = false;
  };

  return {
    /** The sheet was opened. */
    start: restart,
    /** The sheet was closed: whatever is still running must not delete anything. */
    cancel: restart,

    /**
     * @param {string} password
     * @param {() => void} [onDeleting] called right before the delete, which can no longer be stopped
     * @returns {Promise<{step: 'wrong-password'|'cancelled'|'saved'|'deleted', fileName?: string}>}
     */
    async press(password, onDeleting) {
      const mine = attempt;
      const ok = await store.signIn(password);
      if (mine !== attempt) return { step: 'cancelled' };
      if (!ok) return { step: 'wrong-password' };

      const trip = await store.readTrip();
      if (mine !== attempt) return { step: 'cancelled' };
      if (isEmpty(trip)) {
        lastBackup = null;
        return { step: 'deleted' };
      }

      const covered = isCovered(trip, lastBackup);
      if (!saved || !covered) {
        lastBackup = covered ? lastBackup : trip;
        const fileName = backupFileName(lastBackup);
        saveFile(toBackup(lastBackup), fileName);
        saved = true;
        return { step: 'saved', fileName };
      }

      onDeleting?.();
      await store.deleteTrip();
      lastBackup = null;
      saved = false;
      return { step: 'deleted' };
    },
  };
}
