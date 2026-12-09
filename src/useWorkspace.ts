import { useEffect, useState } from 'react';
import { accounts } from './seed';
import { decodeWorkspace, encodeWorkspace, STORAGE_KEY } from './storage';
import type { Workspace } from './workbench';

function readWorkspace(): { workspace: Workspace; storageWarning: string } {
  try {
    return {
      workspace: decodeWorkspace(window.localStorage.getItem(STORAGE_KEY), accounts),
      storageWarning: '',
    };
  } catch {
    return {
      workspace: {},
      storageWarning: 'Saved workspace data could not be read. The sample accounts are shown.',
    };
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
    try {
      window.localStorage.setItem(STORAGE_KEY, encodeWorkspace(workspace));
      setSaved({ workspace, storageWarning: '' });
    } catch {
      setSaved({
        workspace,
        storageWarning: 'Browser storage is unavailable. Changes apply in this tab and may be lost on reload.',
      });
    }
  }

  return { ...saved, saveWorkspace };
}
