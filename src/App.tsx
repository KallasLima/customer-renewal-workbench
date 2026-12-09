import { useRef, useState } from 'react';
import { CalendarDays, Check, TrendingUp, X } from 'lucide-react';
import { AccountDetails } from './AccountDetails';
import { AccountQueue, CapacityBand, PriorityGuide, StorageWarning } from './components';
import type { QueueFilter } from './components';
import { revealInViewport } from './revealInViewport';
import { accounts } from './seed';
import { useInlineEditor } from './useInlineEditor';
import type { EditorMode } from './useInlineEditor';
import { useWorkspace } from './useWorkspace';
import {
  attentionLabels, createPlan, displayDate, queueFor, remainingInterventionSlots, SAMPLE_DAY,
  updateEvidence, validatePlan,
} from './workbench';
import type { Evidence, PlanDraft, PlanErrors } from './workbench';

function chooseInitialAccount() {
  const id = new URLSearchParams(window.location.search).get('account');
  return accounts.find((account) => account.id === id)?.id ?? 'cove';
}

export function App() {
  const [selectedId, setSelectedId] = useState(chooseInitialAccount);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const detailRef = useRef<HTMLElement>(null);
  const { editor, scrollReserveRef, transitionEditor, resetEditor } = useInlineEditor(detailRef);
  const { workspace, storageWarning, saveWorkspace } = useWorkspace();

  const queue = queueFor(accounts, workspace);
  const entry = queue.find((item) => item.account.id === selectedId)!;
  const { account, plan } = entry;
  const query = search.trim().toLowerCase();
  const visible = queue.filter((item) =>
    (filter === 'all' || item.assessment.attention === filter) &&
    item.account.name.toLowerCase().includes(query),
  );
  const hasOpenInterventionSlot = remainingInterventionSlots(workspace) > 0;

  function selectAccount(id: string, viaKeyboard = false) {
    if (id !== selectedId) {
      const url = new URL(window.location.href);
      url.searchParams.set('account', id);
      window.history.replaceState(null, '', url);
      setSelectedId(id);
      resetEditor();
      setNotice('');
    }
    const stacked = window.matchMedia('(max-width: 900px)').matches;
    if (viaKeyboard || stacked) {
      requestAnimationFrame(() => {
        const target = detailRef.current;
        if (!target) return;
        target.focus({ preventScroll: true });
        if (stacked && target.getBoundingClientRect().top >= window.innerHeight) {
          target.scrollIntoView({ block: 'start' });
        } else if (viaKeyboard) {
          revealInViewport(target.querySelector('#detail-title'));
        }
      });
    }
  }

  function changeEditor(next: EditorMode | null) {
    if (next) setNotice('');
    transitionEditor(next);
  }

  function confirmChange(message: string, persisted = true) {
    setNotice(persisted ? message : message + ' Changes apply in this tab only.');
    if (editor) changeEditor(null);
  }

  function savePlan(draft: PlanDraft): PlanErrors {
    const errors = validatePlan(draft, entry, workspace);
    if (Object.keys(errors).length > 0 || !draft.action) return errors;

    const nextPlan = createPlan({ ...draft, action: draft.action }, entry);
    const persisted = saveWorkspace({
      ...workspace,
      [account.id]: { ...workspace[account.id], plan: nextPlan },
    });
    confirmChange(draft.kind === 'information' ? 'Information request saved.' : 'Intervention saved.', persisted);
    return {};
  }

  function saveEvidence(next: Evidence) {
    const updated = updateEvidence(workspace, entry, next);
    if (updated === workspace) {
      confirmChange('Signals already match the saved evidence.');
      return;
    }

    const persisted = saveWorkspace(updated);

    const transition = updated[account.id]!.updates![0];
    const message = transition.from === transition.to
      ? 'Signals saved.'
      : `Signals saved. Attention changed from ${attentionLabels[transition.from]} to ${attentionLabels[transition.to]}.`;
    confirmChange(message, persisted);
  }

  function completeFollowUp() {
    if (!plan || plan.status === 'completed') return;

    const persisted = saveWorkspace({
      ...workspace,
      [account.id]: { ...workspace[account.id], plan: { ...plan, status: 'completed' } },
    });
    confirmChange('Owner follow-up recorded in the simulation.', persisted);
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to workbench</a>
      <header className="site-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-mark"><TrendingUp size={20} aria-hidden="true" /></span>
            <div className="brand-text">
              <span>Renewal Workbench</span>
              <span className="brand-credit">Built by Kallas Lima</span>
            </div>
          </div>
          <div className="header-actions">
            <span className="sample-tag"><i /> Sample workspace</span>
            <PriorityGuide />
          </div>
        </div>
      </header>
      <main className="workbench" id="main">
        <div className="page-heading">
          <div>
            <h1>Renewal workbench</h1>
            <p>Review renewal evidence and plan the two interventions you can lead this week.</p>
          </div>
          <p className="sample-day"><CalendarDays size={16} aria-hidden="true" /><span>Sample day <span aria-hidden="true">·</span> <strong>{displayDate(SAMPLE_DAY, true)}</strong></span></p>
        </div>
        {storageWarning && <StorageWarning message={storageWarning} />}
        <CapacityBand queue={queue} workspace={workspace} select={selectAccount} />
        <div className="workbench-grid">
          <AccountQueue
            entries={queue}
            visible={visible}
            filter={filter}
            search={search}
            activeId={selectedId}
            onFilter={setFilter}
            onSearch={setSearch}
            onSelect={selectAccount}
          />
          <AccountDetails
            entry={entry}
            editor={editor}
            detailRef={detailRef}
            hasOpenInterventionSlot={hasOpenInterventionSlot}
            onEditorChange={changeEditor}
            onSavePlan={savePlan}
            onSaveEvidence={saveEvidence}
            onCompleteFollowUp={completeFollowUp}
          />
        </div>
        <footer className="app-footer">
          <span>Fictional accounts. Plans and signal updates stay in this browser.</span>
          <span>Built by <strong>Kallas Lima</strong></span>
        </footer>
        <div className="editor-scroll-reserve" ref={scrollReserveRef} aria-hidden="true" />
      </main>
      <div className="notice-area" role="status">
        {notice && (
          <div className="notice" key={notice}>
            <Check size={17} aria-hidden="true" /><span>{notice}</span>
            <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={15} aria-hidden="true" /></button>
          </div>
        )}
      </div>
    </>
  );
}
