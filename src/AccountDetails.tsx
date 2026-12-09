import type { Ref } from 'react';
import { ArrowUpRight, Check, ChevronDown, ClipboardList, Pencil, X } from 'lucide-react';
import { AccountMark, AttentionPill } from './components';
import { EvidenceEditor, PlanEditor } from './editors';
import type { EditorMode } from './useInlineEditor';
import {
  actionLabels, adoptionText, attentionLabels, budgetLabels, dateOnSample, displayDate, dollars,
  reportingLabels, sponsorLabels, supportLabels,
} from './workbench';
import type { Evidence, Plan, PlanDraft, PlanErrors, QueueEntry } from './workbench';

type AccountDetailsProps = {
  entry: QueueEntry;
  editor: EditorMode | null;
  detailRef: Ref<HTMLElement>;
  hasOpenInterventionSlot: boolean;
  notice: string;
  onDismissNotice: () => void;
  onEditorChange: (editor: EditorMode | null) => void;
  onSavePlan: (draft: PlanDraft) => PlanErrors;
  onSaveEvidence: (evidence: Evidence) => void;
  onCompleteFollowUp: () => void;
};

export function AccountDetails({
  entry, editor, detailRef, hasOpenInterventionSlot, onEditorChange,
  notice, onDismissNotice, onSavePlan, onSaveEvidence, onCompleteFollowUp,
}: AccountDetailsProps) {
  const { account, assessment, evidence, plan } = entry;

  function closeEditor() {
    onEditorChange(null);
  }

  return (
    <aside className="detail surface" id="account-detail" tabIndex={-1} ref={detailRef} aria-labelledby="detail-title">
      <div className="detail-content" key={account.id}>
        <div className="detail-heading">
          <div className="detail-identity">
            <AccountMark />
            <h2 id="detail-title">{account.name}</h2>
          </div>
          <AttentionPill attention={assessment.attention} />
        </div>
        <dl className="account-summary">
          <div>
            <dt>Annual contract</dt>
            <dd>{dollars.format(account.annualValue)}</dd>
          </div>
          <div>
            <dt>Renewal date</dt>
            <dd>{displayDate(dateOnSample(account.daysToRenewal))} <span>· {account.daysToRenewal} days</span></dd>
          </div>
        </dl>
        <div className={editor ? undefined : 'account-view'}>
          {!editor && (
            <>
              <EvidencePanel entry={entry} />
              <section className="hypothesis" aria-labelledby="hypothesis-title">
                <h3 id="hypothesis-title">Working hypothesis</h3>
                <p>{assessment.hypothesis}</p>
              </section>
              {plan && <SavedPlan plan={plan} onComplete={onCompleteFollowUp} />}
            </>
          )}
          <AccountNotice notice={notice} onDismiss={onDismissNotice} />
          {editor ? (
            <section
              className="inline-editor"
              aria-labelledby="editor-title"
              key={editor}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && !event.defaultPrevented) closeEditor();
              }}
            >
              {editor === 'evidence'
                ? <EvidenceEditor evidence={evidence} onSave={onSaveEvidence} onCancel={closeEditor} />
                : <PlanEditor entry={entry} kind={editor} onSave={onSavePlan} onCancel={closeEditor} />}
            </section>
          ) : (
            <>
              <AccountActions
                entry={entry}
                hasOpenInterventionSlot={hasOpenInterventionSlot}
                onEditorChange={onEditorChange}
              />
              <EvidenceHistory entry={entry} />
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

function AccountNotice({ notice, onDismiss }: { notice: string; onDismiss: () => void }) {
  return (
    <div role="status">
      {notice && (
        <div className="notice" key={notice}>
          <Check size={17} aria-hidden="true" />
          <span>{notice}</span>
          <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={onDismiss}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

function AccountActions({
  entry, hasOpenInterventionSlot, onEditorChange,
}: Pick<AccountDetailsProps, 'entry' | 'hasOpenInterventionSlot' | 'onEditorChange'>) {
  const { plan, assessment } = entry;
  const hasIntervention = plan?.kind === 'intervention';
  const canIntervene = hasIntervention || hasOpenInterventionSlot;
  const canEditIntervention = canIntervene && !(hasIntervention && plan?.status === 'completed');
  const canRequestInformation = !hasIntervention;
  const isEditingInformationRequest = plan?.kind === 'information' && plan.status === 'scheduled';
  const recommendInformation = canRequestInformation && assessment.attention === 'verify';

  const interventionButton = canEditIntervention && (
    <button
      className={'button ' + (recommendInformation ? 'button--secondary' : 'button--primary')}
      type="button"
      data-editor-trigger="intervention"
      onClick={() => onEditorChange('intervention')}
    >
      {plan?.kind === 'intervention' ? 'Edit intervention' : 'Plan intervention'} <ArrowUpRight size={16} aria-hidden="true" />
    </button>
  );

  return (
    <>
      <div className="detail-actions">
        {!recommendInformation && interventionButton}
        {canRequestInformation && (
          <button
            className={'button ' + (recommendInformation ? 'button--primary' : 'button--secondary')}
            type="button"
            data-editor-trigger="information"
            onClick={() => onEditorChange('information')}
          >
            {isEditingInformationRequest ? 'Edit request' : 'Request information'}
          </button>
        )}
        {recommendInformation && interventionButton}
        <button className="button button--quiet" type="button" data-editor-trigger="evidence" onClick={() => onEditorChange('evidence')}>
          <Pencil size={14} aria-hidden="true" /> Update signals
        </button>
      </div>
      {!canIntervene && <p className="capacity-note">Both manager intervention slots are allocated.</p>}
    </>
  );
}

function EvidencePanel({ entry }: { entry: QueueEntry }) {
  const { account, evidence, assessment } = entry;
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
      {account.startingEvidenceNote && <p className="evidence-note">{account.startingEvidenceNote}</p>}
      {evidence.note && evidence.note !== account.startingEvidenceNote && <p className="evidence-note">{evidence.note}</p>}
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
