import { useEffect, useState } from 'react';
import { accounts } from './seed';
import { decodeWorkspace, encodeWorkspace, STORAGE_KEY } from './storage';
import type { Workspace } from './workbench';

const storageWarnings = {
  available: '',
  unreadable: 'Saved workspace data could not be read. The sample accounts are shown. The original data is preserved and edits apply in this tab only.',
  unavailable: 'Browser storage is unavailable. Changes apply in this tab only.',
};

type StorageStatus = keyof typeof storageWarnings;
type SavedWorkspace = { workspace: Workspace; storageStatus: StorageStatus };

function readWorkspace(): SavedWorkspace {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return { workspace: {}, storageStatus: 'unavailable' };
  }

  try {
    return { workspace: decodeWorkspace(raw, accounts), storageStatus: 'available' };
  } catch {
    return { workspace: {}, storageStatus: 'unreadable' };
  }
}

export function useWorkspace() {
  const [saved, setSaved] = useState(readWorkspace);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === STORAGE_KEY || event.key === null) setSaved(readWorkspace());
    }

    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function saveWorkspace(workspace: Workspace) {
    // Preserve unreadable data, including a record that changed since this tab loaded.
    const storageStatus = saved.storageStatus === 'unreadable' ? 'unreadable' : readWorkspace().storageStatus;
    if (storageStatus !== 'available') {
      setSaved({ workspace, storageStatus });
      return false;
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, encodeWorkspace(workspace));
      setSaved({ workspace, storageStatus: 'available' });
      return true;
    } catch {
      setSaved({ workspace, storageStatus: 'unavailable' });
      return false;
    }
  }

  return {
    workspace: saved.workspace,
    storageWarning: storageWarnings[saved.storageStatus],
    saveWorkspace,
  };
}
