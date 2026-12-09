import { useRef } from 'react';
import { ArrowDownRight, ArrowRight, Building2, CircleHelp, Search, Target, TriangleAlert, X } from 'lucide-react';
import type { QueueEntry } from './workbench';
import {
  adoptionText, attentionLabels, displayDate, dateOnSample, dollars, INTERVENTION_LIMIT, usedSlots,
  interventionRecommendations, RENEWAL_POLICY,
} from './workbench';
import type { Workspace } from './workbench';

export function AttentionPill({ attention }: { attention: QueueEntry['assessment']['attention'] }) {
  return <span className={'attention attention--' + attention}>{attentionLabels[attention]}</span>;
}

export function AccountMark() {
  return <span className="account-mark" aria-hidden="true"><Building2 size={19} /></span>;
}

export function CapacityBand({
  queue, workspace, select,
}: {
  queue: QueueEntry[];
  workspace: Workspace;
  select: (id: string, viaKeyboard?: boolean) => void;
}) {
  const reserved = usedSlots(workspace);
  const allocatedEntries = queue.filter((item) => item.plan?.kind === 'intervention');
  const recommendedEntries = interventionRecommendations(queue, workspace);
  const orderedEntries = [...allocatedEntries, ...recommendedEntries];
  const slots = Array.from({ length: INTERVENTION_LIMIT }, (_, index) => {
    const entry = orderedEntries[index];
    const intervention = entry?.plan?.kind === 'intervention' ? entry.plan : undefined;
    return { entry, intervention };
  });

  return (
    <section className="capacity-band" aria-label="Weekly intervention capacity">
      <div className="capacity-intro">
        <Target size={29} aria-hidden="true" />
        <div>
          <h2>This week’s interventions</h2>
          <div className="capacity-meter">
            <span className="meter-segments" aria-hidden="true">
              {slots.map((slot, index) => <i key={index} data-filled={Boolean(slot.intervention)} />)}
            </span>
            <span><strong>{reserved} of {INTERVENTION_LIMIT}</strong> allocated</span>
          </div>
        </div>
      </div>
      <div className="capacity-slots">
        {slots.map(({ entry, intervention }, index) => entry ? (
          <button
            key={index}
            type="button"
            className="capacity-slot"
            onClick={(event) => select(entry.account.id, event.detail === 0)}
          >
            <span className="slot-copy" key={entry.account.id}>
              <small>{intervention ? (intervention.status === 'completed' ? 'Follow-up completed' : 'Allocated') : 'Recommended'}</small>
              <strong>{entry.account.name}</strong>
              <span>{intervention ? intervention.owner + ' · ' + displayDate(intervention.followUp) : entry.assessment.reason}</span>
            </span>
            <ArrowRight aria-hidden="true" size={17} />
          </button>
        ) : (
          <div key={index} className="capacity-slot capacity-slot--empty">
            <span className="slot-copy"><small>Available</small><strong>Open slot</strong><span>No further account meets the priority rules.</span></span>
          </div>
        ))}
      </div>
    </section>
  );
}

const filters = [
  ['all', 'All accounts'],
  ['intervene', 'Act now'],
  ['verify', 'Verify evidence'],
  ['monitor', 'Monitor'],
] as const;
export type QueueFilter = typeof filters[number][0];

export function AccountQueue({
  entries, visible, filter, search, activeId, onFilter, onSearch, onSelect,
}: {
  entries: QueueEntry[];
  visible: QueueEntry[];
  filter: QueueFilter;
  search: string;
  activeId?: string;
  onFilter: (filter: QueueFilter) => void;
  onSearch: (search: string) => void;
  onSelect: (id: string, viaKeyboard?: boolean) => void;
}) {
  return (
    <section className="queue surface" aria-labelledby="queue-title">
      <div className="queue-heading">
        <div>
          <h2 id="queue-title">Account queue</h2>
          <p>Ordered by attention and renewal timing.</p>
        </div>
        <span className="queue-count" aria-live="polite">{visible.length} of {entries.length} accounts</span>
      </div>
      <div className="queue-toolbar">
        <div className="filter-line" role="group" aria-label="Filter by attention">
          {filters.map(([key, label]) => (
            <button type="button" key={key} className="filter-button" aria-pressed={filter === key} onClick={() => onFilter(key)}>
              {label}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search accounts</span>
          <input type="search" value={search} placeholder="Search accounts" onChange={(event) => onSearch(event.target.value)} />
        </label>
      </div>
      {visible.length === 0 ? (
        <div className="empty-state">
          <Search size={23} aria-hidden="true" />
          <h3>No matching accounts</h3>
          <p>Clear the search or change the attention filter.</p>
          <button className="button button--secondary" type="button" onClick={() => { onFilter('all'); onSearch(''); }}>Clear filters</button>
        </div>
      ) : (
        <div className="table-scroll" key={filter}>
          <table className="accounts-table">
            <caption className="sr-only">Renewal timing, annual contract value, weekly adoption and attention by account</caption>
            <thead><tr>
              <th scope="col">Account</th><th scope="col">Renewal</th>
              <th scope="col" className="numeric">Annual value</th><th scope="col" className="numeric">Adoption</th>
              <th scope="col">Attention</th>
            </tr></thead>
            <tbody>
              {visible.map((entry) => {
                const { account, evidence, assessment, plan } = entry;
                const selected = activeId === account.id;
                const lostAdoption = evidence.adoption !== null && evidence.previousAdoption !== null && evidence.adoption < evidence.previousAdoption;
                return (
                  <tr key={account.id} data-selected={selected} onClick={() => onSelect(account.id)}>
                    <th scope="row">
                      <button type="button" className="account-select" aria-pressed={selected} aria-controls="account-detail"
                        onClick={(event) => { event.stopPropagation(); onSelect(account.id, event.detail === 0); }}>
                        <AccountMark />
                        <span className="account-cell">
                          <strong>{account.name}</strong>
                          <span>{assessment.reason}</span>
                        </span>
                      </button>
                    </th>
                    <td><strong className="cell-primary">{account.daysToRenewal} days</strong><span className="cell-secondary">{displayDate(dateOnSample(account.daysToRenewal))}</span></td>
                    <td className="numeric" data-mobile-label="Annual value">{dollars.format(account.annualValue)}</td>
                    <td className="numeric" data-mobile-label="Adoption">
                      <span className={'adoption-cell' + (evidence.adoption === null ? ' muted' : '')}>
                        {lostAdoption && <ArrowDownRight size={14} aria-hidden="true" />}
                        {adoptionText(evidence)}
                      </span>
                    </td>
                    <td className="attention-cell">
                      <AttentionPill attention={assessment.attention} />
                      {plan && <span className="cell-secondary">{plan.status === 'completed' ? 'Follow-up complete' : plan.kind === 'information' ? 'Info requested' : 'Plan saved'}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function StorageWarning({ message }: { message: string }) {
  return <p className="warning" role="status"><TriangleAlert size={17} aria-hidden="true" />{message}</p>;
}

export function PriorityGuide() {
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
        <p>Weekly adoption is the share of licensed users active that week.</p>
        <ol>
          <li><strong>Within {RENEWAL_POLICY.urgentRenewalDays} days:</strong> Any recorded concern, such as pending budget, weak adoption, sponsor trouble or an open support issue.</li>
          <li><strong>Within {RENEWAL_POLICY.criticalSupportDays} days:</strong> A critical unresolved support issue.</li>
          <li><strong>Within {RENEWAL_POLICY.nearTermRiskDays} days:</strong> Sponsor trouble, pending budget, adoption below {RENEWAL_POLICY.lowAdoptionPercent}% or a drop of at least {RENEWAL_POLICY.adoptionDropPoints} percentage points.</li>
        </ol>
        <p>Inside each group, the nearer renewal comes first. Accounts outside those groups get <strong>Verify evidence</strong> when current usage or sponsor sentiment is missing, and <strong>Monitor</strong> otherwise.</p>
        <p>Information requests are delegated to the account owner and leave manager time available. A completed intervention still uses one of this week’s two slots.</p>
      </dialog>
    </>
  );
}
