import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, CalendarDays, Check, ChevronDown, CircleHelp, ClipboardList, Pencil, TrendingUp, X } from 'lucide-react';
import { accounts } from './seed';
import { AccountMark, AccountQueue, AttentionPill, CapacityBand, StorageWarning } from './components';
import type { QueueFilter } from './components';
import { EvidenceEditor, PlanEditor } from './editors';
import { decodeWorkspace, encodeWorkspace, STORAGE_KEY } from './storage';
import {
  actionLabels, adoptionText, attentionLabels, budgetLabels, createPlan, dateOnSample, displayDate, dollars,
  INTERVENTION_LIMIT, queueFor, reportingLabels, SAMPLE_DAY, sponsorLabels, supportLabels, updateEvidence,
  usedSlots, validatePlan,
} from './workbench';
import type { Evidence, Plan, PlanDraft, PlanErrors, QueueEntry, Workspace } from './workbench';

type EditorMode = 'intervention' | 'information' | 'evidence';

function loadWorkspace(): { workspace: Workspace; warning: string } {
  try {
    return { workspace: decodeWorkspace(window.localStorage.getItem(STORAGE_KEY), accounts), warning: '' };
  } catch {
    return { workspace: {}, warning: 'Saved workspace data could not be read. The sample accounts are shown.' };
  }
}

function PriorityGuide() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="guide-button" type="button" onClick={() => dialog.current?.showModal()}>
        <CircleHelp size={16} aria-hidden="true" /> How priorities work
      </button>
      <dialog ref={dialog} className="guide-dialog" aria-labelledby="guide-title">
        <div className="guide-header">
          <h2 id="guide-title">How priorities work</h2>
          <form method="dialog"><button type="submit" className="icon-button" aria-label="Close priority guide"><X size={19} aria-hidden="true" /></button></form>
        </div>
        <p>The queue recommends up to two accounts for manager-led interventions. Contract value provides commercial context.</p>
        <ol>
          <li><strong>Within 7 days:</strong> Any recorded concern, such as pending budget, weak adoption, sponsor trouble or an open support issue.</li>
          <li><strong>Within 30 days:</strong> A critical unresolved support issue.</li>
          <li><strong>Within 14 days:</strong> Sponsor trouble, pending budget, adoption below 40% or a drop of at least 25 percentage points.</li>
        </ol>
        <p>Inside each group, the nearer renewal comes first. Accounts outside those groups get <strong>Verify evidence</strong> when current usage or sponsor sentiment is missing, and <strong>Monitor</strong> otherwise.</p>
        <p>Information requests are delegated to the account owner and leave manager time available. A completed intervention still uses one of this week’s two slots.</p>
      </dialog>
    </>
  );
}

function EvidencePanel({ entry }: { entry: QueueEntry }) {
  const { evidence, assessment } = entry;
  return (
    <section className="detail-section" aria-labelledby="evidence-title">
      <h3 id="evidence-title">Current evidence</h3>
      <dl className="evidence-list">
        <div>
          <dt>Weekly adoption</dt>
          <dd>
            <strong>{adoptionText(evidence)}</strong>
            {evidence.adoption === null && <span>{reportingLabels[evidence.reporting]}</span>}
          </dd>
        </div>
        <div>
          <dt>Support</dt>
          <dd className={evidence.support === 'critical' ? 'evidence-critical' : undefined}>
            <strong>{supportLabels[evidence.support]}</strong>
          </dd>
        </div>
        <div>
          <dt>Sponsor</dt>
          <dd><strong>{sponsorLabels[evidence.sponsor]}</strong></dd>
        </div>
        <div>
          <dt>Budget</dt>
          <dd><strong>{budgetLabels[evidence.budget]}</strong></dd>
        </div>
      </dl>
      {evidence.note && <p className="evidence-note">{evidence.note}</p>}
      {assessment.conflict && <p className="conflict-note">{assessment.conflict}</p>}
    </section>
  );
}

function SavedPlan({ plan, onComplete }: { plan: Plan; onComplete: () => void }) {
  const isInformation = plan.kind === 'information';
  return (
    <section className="detail-section saved-plan" aria-labelledby="saved-title">
      <div className="saved-heading">
        <ClipboardList size={17} aria-hidden="true" />
        <h3 id="saved-title">{isInformation ? 'Saved information request' : 'Saved intervention'}</h3>
      </div>
      <p className="saved-action">{actionLabels[plan.action]}</p>
      <dl className="saved-facts">
        <div><dt>Owner</dt><dd>{plan.owner}</dd></div>
        <div><dt>Next follow-up</dt><dd>{displayDate(plan.followUp, true)}</dd></div>
      </dl>
      {plan.note && <p className="saved-note">{plan.note}</p>}
      <details className="disclosure">
        <summary>Evidence when planned <ChevronDown size={15} aria-hidden="true" /></summary>
        <ul>{plan.basis.map((fact) => <li key={fact}>{fact}</li>)}</ul>
        <p>{plan.hypothesis}</p>
      </details>
      {plan.status === 'completed' ? (
        <p className="completed"><Check size={16} aria-hidden="true" /> Follow-up completed in the simulation</p>
      ) : (
        <button className="button button--secondary follow-up-button" type="button" onClick={onComplete}>
          <Check size={15} aria-hidden="true" /> Simulate owner follow-up
        </button>
      )}
    </section>
  );
}

function EvidenceHistory({ entry }: { entry: QueueEntry }) {
  if (entry.updates.length === 0) return null;
  return (
    <details className="detail-section disclosure history" open>
      <summary>Evidence changes <ChevronDown size={15} aria-hidden="true" /></summary>
      {entry.updates.map((update, index) => (
        <div key={update.at + index} className="history-item">
          {update.from !== update.to
            ? <strong>{attentionLabels[update.from]} → {attentionLabels[update.to]}</strong>
            : <strong>{attentionLabels[update.to]}</strong>}
          <ul>{update.changes.map((change) => <li key={change}>{change}</li>)}</ul>
        </div>
      ))}
    </details>
  );
}

function chooseInitialAccount() {
  const id = new URLSearchParams(window.location.search).get('account');
  return accounts.some((account) => account.id === id) ? id! : 'cove';
}

export function App() {
  const [loaded, setLoaded] = useState(loadWorkspace);
  const [selectedId, setSelectedId] = useState(chooseInitialAccount);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<EditorMode | null>(null);
  const [notice, setNotice] = useState('');
  const detail = useRef<HTMLElement>(null);
  const scrollReserve = useRef<HTMLDivElement>(null);
  const editorChange = useRef<{ top: number; mode: EditorMode }>(null);
  const { workspace, warning } = loaded;
  const queue = queueFor(accounts, workspace);
  const entry = queue.find((item) => item.account.id === selectedId)!;
  const query = search.trim().toLowerCase();
  const visible = queue.filter((item) => (filter === 'all' || item.assessment.attention === filter) &&
    item.account.name.toLowerCase().includes(query));
  const full = usedSlots(workspace) >= INTERVENTION_LIMIT;
  const { account, assessment, evidence, plan } = entry;

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === STORAGE_KEY || event.key === null) setLoaded(loadWorkspace());
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    function clearReserveWhenItFits() {
      const reserve = scrollReserve.current;
      if (reserve?.style.blockSize && reserve.getBoundingClientRect().top >= window.innerHeight) {
        reserve.style.blockSize = '';
      }
    }
    window.addEventListener('scroll', clearReserveWhenItFits, { passive: true });
    window.addEventListener('resize', clearReserveWhenItFits);
    return () => {
      window.removeEventListener('scroll', clearReserveWhenItFits);
      window.removeEventListener('resize', clearReserveWhenItFits);
    };
  }, []);

  useLayoutEffect(() => {
    const change = editorChange.current;
    if (!change) return;
    editorChange.current = null;

    const reserve = scrollReserve.current;
    if (reserve) {
      // Keep the current offset reachable if the replacement panel is shorter.
      const naturalBottom = reserve.getBoundingClientRect().top + window.scrollY;
      const missingSpace = Math.ceil(change.top + window.innerHeight - naturalBottom);
      reserve.style.blockSize = missingSpace > 0 ? missingSpace + 'px' : '';
    }

    const selector = editor ? '#editor-title' : '[data-editor-trigger="' + change.mode + '"]';
    const target = detail.current?.querySelector<HTMLElement>(selector) ?? detail.current;
    target?.focus({ preventScroll: true });
    if (Math.abs(window.scrollY - change.top) > 0.5) {
      window.scrollTo({ top: change.top, behavior: 'instant' });
    }
  }, [editor]);

  function commit(next: Workspace) {
    try {
      window.localStorage.setItem(STORAGE_KEY, encodeWorkspace(next));
      setLoaded({ workspace: next, warning: '' });
    } catch {
      setLoaded({ workspace: next, warning: 'Browser storage is unavailable. Changes apply in this tab and may be lost on reload.' });
    }
  }

  function select(id: string, viaKeyboard = false) {
    if (id !== selectedId) {
      const url = new URL(window.location.href);
      url.searchParams.set('account', id);
      window.history.replaceState(null, '', url);
      setSelectedId(id);
      setEditor(null);
      setNotice('');
    }
    const stacked = window.matchMedia('(max-width: 900px)').matches;
    if (viaKeyboard || stacked) {
      requestAnimationFrame(() => {
        const target = detail.current;
        if (!target) return;
        target.focus({ preventScroll: true });
        if (stacked && target.getBoundingClientRect().top >= window.innerHeight) {
          target.scrollIntoView({ block: 'start' });
        }
      });
    }
  }

  function changeEditor(next: EditorMode | null) {
    const mode = next ?? editor;
    if (!mode) return;
    editorChange.current = { top: window.scrollY, mode };
    if (next) setNotice('');
    setEditor(next);
  }

  function finish(message: string) {
    setNotice(message);
    if (editor) changeEditor(null);
  }

  function savePlan(draft: PlanDraft): PlanErrors {
    const errors = validatePlan(draft, entry, workspace);
    if (Object.keys(errors).length > 0 || !draft.action) return errors;
    const updated = createPlan({ ...draft, action: draft.action }, entry);
    commit({ ...workspace, [account.id]: { ...workspace[account.id], plan: updated } });
    finish(draft.kind === 'information' ? 'Information request saved.' : 'Intervention saved.');
    return {};
  }

  function saveEvidence(next: Evidence) {
    const updated = updateEvidence(workspace, entry, next);
    if (updated === workspace) {
      finish('Signals already match the saved evidence.');
      return;
    }
    commit(updated);
    const transition = updated[account.id]!.updates![0];
    const message = transition.from === transition.to ? 'Signals saved.' :
      'Signals saved. Attention changed from ' + attentionLabels[transition.from] + ' to ' + attentionLabels[transition.to] + '.';
    finish(message);
  }

  function completeFollowUp() {
    if (!plan || plan.status === 'completed') return;
    commit({ ...workspace, [account.id]: { ...workspace[account.id], plan: { ...plan, status: 'completed' } } });
    finish('Owner follow-up recorded in the simulation.');
  }

  const canIntervene = plan?.kind === 'intervention' || !full;
  const canEditIntervention = canIntervene && !(plan?.kind === 'intervention' && plan.status === 'completed');
  const canRequestInformation = plan?.kind !== 'intervention' && plan?.status !== 'completed';
  const recommendInformation = assessment.attention === 'verify' &&
    plan?.kind !== 'intervention' && plan?.status !== 'completed';

  const interventionButton = canEditIntervention && (
    <button className={'button ' + (recommendInformation ? 'button--secondary' : 'button--primary')} type="button"
      data-editor-trigger="intervention" onClick={() => changeEditor('intervention')}>
      {plan?.kind === 'intervention' ? 'Edit intervention' : 'Plan intervention'} <ArrowUpRight size={16} aria-hidden="true" />
    </button>
  );

  return (
    <>
      <a className="skip-link" href="#main">Skip to workbench</a>
      <header className="site-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-mark"><TrendingUp size={20} aria-hidden="true" /></span>
            <div className="brand-text"><span>Renewal Workbench</span><span className="brand-credit">Built by Kallas Lima</span></div>
          </div>
          <div className="header-actions"><span className="sample-tag"><i /> Sample workspace</span><PriorityGuide /></div>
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
        {warning && <StorageWarning message={warning} />}
        <CapacityBand queue={queue} workspace={workspace} select={select} />
        <div className="workbench-grid">
          <AccountQueue entries={queue} visible={visible} filter={filter} search={search}
            activeId={selectedId} onFilter={setFilter} onSearch={setSearch} onSelect={select} />
          <aside className="detail surface" id="account-detail" tabIndex={-1} ref={detail} aria-labelledby="detail-title">
            <div className="detail-content" key={account.id}>
              <div className="detail-heading">
                <div className="detail-identity"><AccountMark /><h2 id="detail-title">{account.name}</h2></div>
                <AttentionPill attention={assessment.attention} />
              </div>
              <dl className="account-summary">
                <div><dt>Annual contract</dt><dd>{dollars.format(account.annualValue)}</dd></div>
                <div><dt>Renewal date</dt><dd>{displayDate(dateOnSample(account.daysToRenewal))} <span>· {account.daysToRenewal} days</span></dd></div>
              </dl>
              {editor ? (
                <section className="inline-editor" aria-labelledby="editor-title" key={editor}
                  onKeyDown={(event) => { if (event.key === 'Escape' && !event.defaultPrevented) changeEditor(null); }}>
                  {editor === 'evidence'
                    ? <EvidenceEditor evidence={evidence} onSave={saveEvidence} onCancel={() => changeEditor(null)} />
                    : <PlanEditor entry={entry} kind={editor} onSave={savePlan} onCancel={() => changeEditor(null)} />}
                </section>
              ) : (
                <div className="account-view">
                  <EvidencePanel entry={entry} />
                  <section className="hypothesis" aria-labelledby="hypothesis-title">
                    <h3 id="hypothesis-title">Working hypothesis</h3>
                    <p>{assessment.hypothesis}</p>
                  </section>
                  {plan && <SavedPlan plan={plan} onComplete={completeFollowUp} />}
                  <div className="detail-actions">
                    {!recommendInformation && interventionButton}
                    {canRequestInformation && (
                      <button className={'button ' + (recommendInformation ? 'button--primary' : 'button--secondary')} type="button"
                        data-editor-trigger="information" onClick={() => changeEditor('information')}>
                        {plan?.kind === 'information' ? 'Edit request' : 'Request information'}
                      </button>
                    )}
                    {recommendInformation && interventionButton}
                    <button className="button button--quiet" type="button" data-editor-trigger="evidence" onClick={() => changeEditor('evidence')}>
                      <Pencil size={14} aria-hidden="true" /> Update signals
                    </button>
                  </div>
                  {!canIntervene && <p className="capacity-note">Both manager intervention slots are allocated.</p>}
                  <EvidenceHistory entry={entry} />
                </div>
              )}
            </div>
          </aside>
        </div>
        <footer className="app-footer">
          <span>Fictional accounts. Plans and signal updates stay in this browser.</span>
          <span>Built by <strong>Kallas Lima</strong></span>
        </footer>
        <div className="editor-scroll-reserve" ref={scrollReserve} aria-hidden="true" />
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
