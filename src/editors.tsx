import { useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, CalendarDays, Save } from 'lucide-react';
import {
  actionLabels, availableActions, budgetLabels, dateOnSample, displayDate, PLAN_NOTE_LIMIT, PLAN_OWNER_LIMIT,
  reportingLabels, SAMPLE_DAY, sponsorLabels, supportLabels,
} from './workbench';
import type { Action, Evidence, PlanDraft, PlanErrors, PlanKind, QueueEntry } from './workbench';

function EditorTitle({ title, onCancel }: { title: string; onCancel: () => void }) {
  return (
    <>
      <button className="back-button" type="button" onClick={onCancel}><ArrowLeft size={15} aria-hidden="true" /> Account details</button>
      <h3 className="editor-title" id="editor-title" tabIndex={-1}>{title}</h3>
    </>
  );
}

function FieldError({ id, error }: { id: string; error?: string }) {
  return error ? <span id={id} className="field-error" role="alert">{error}</span> : null;
}

function focusValidationError(target: HTMLElement | null | undefined) {
  if (!target) return;
  target.focus({ preventScroll: true });

  const field = target.closest('.form-field') ?? target;
  const bounds = field.getBoundingClientRect();
  if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
    field.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
}

export function PlanEditor({
  entry, kind, onSave, onCancel,
}: {
  entry: QueueEntry;
  kind: PlanKind;
  onSave: (draft: PlanDraft) => PlanErrors;
  onCancel: () => void;
}) {
  const { account, plan, assessment } = entry;
  const previous = plan?.kind === kind && plan.status === 'scheduled' ? plan : undefined;
  const actions = availableActions(kind, entry);
  const draft = previous ?? {
    kind,
    action: actions.includes(assessment.action) ? assessment.action : '',
    owner: account.owner,
    followUp: '',
    note: '',
  };
  const [errors, setErrors] = useState<PlanErrors>({});
  const form = useRef<HTMLFormElement>(null);
  const capacityError = useRef<HTMLParagraphElement>(null);
  const isInformation = kind === 'information';
  const due = dateOnSample(account.daysToRenewal);

  useLayoutEffect(() => {
    const firstField = Object.keys(errors).find((key) => key !== 'capacity');
    const target = firstField
      ? form.current?.querySelector<HTMLElement>('[name="' + firstField + '"]')
      : capacityError.current;
    focusValidationError(target);
  }, [errors]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const result = onSave({
      kind,
      action: String(fields.get('action') ?? '') as Action | '',
      owner: String(fields.get('owner') ?? ''),
      followUp: String(fields.get('followUp') ?? ''),
      note: String(fields.get('note') ?? ''),
    });
    setErrors(result);
  }

  return (
    <div className="editor">
      <EditorTitle title={isInformation ? 'Request information' : 'Plan intervention'} onCancel={onCancel} />
      <p className="editor-summary">{isInformation
        ? 'Assign a check to the account owner. This uses no manager intervention slot.'
        : 'Record what the account owner will do and when you’ll follow up.'}</p>
      <form ref={form} className="editor-form" noValidate onSubmit={submit}>
        {errors.capacity && (
          <p ref={capacityError} role="alert" className="form-error" tabIndex={-1}>{errors.capacity}</p>
        )}
        <div className="form-field">
          <label htmlFor="plan-action">Action</label>
          <select id="plan-action" name="action" required defaultValue={draft.action}
            aria-invalid={!!errors.action} aria-describedby={errors.action ? 'plan-action-error' : undefined}>
            <option value="">Choose an action</option>
            {actions.map((action) => <option key={action} value={action}>{actionLabels[action]}</option>)}
          </select>
          <FieldError id="plan-action-error" error={errors.action} />
        </div>
        <div className="form-field">
          <label htmlFor="plan-owner">Account owner</label>
          <input id="plan-owner" name="owner" defaultValue={draft.owner} maxLength={PLAN_OWNER_LIMIT} required
            aria-invalid={!!errors.owner} aria-describedby={errors.owner ? 'plan-owner-error' : undefined} />
          <FieldError id="plan-owner-error" error={errors.owner} />
        </div>
        <div className="form-field">
          <label htmlFor="plan-date">Next follow-up</label>
          <input id="plan-date" name="followUp" type="date" defaultValue={draft.followUp} min={SAMPLE_DAY} max={due} required
            aria-invalid={!!errors.followUp} aria-describedby={errors.followUp ? 'plan-date-error' : 'followup-hint'} />
          <FieldError id="plan-date-error" error={errors.followUp} />
          {!errors.followUp && <span id="followup-hint" className="field-hint"><CalendarDays size={13} aria-hidden="true" /> Renewal is {displayDate(due)}.</span>}
        </div>
        <div className="form-field">
          <label htmlFor="plan-note">Notes <span>optional</span></label>
          <textarea id="plan-note" name="note" rows={3} defaultValue={draft.note} maxLength={PLAN_NOTE_LIMIT}
            aria-invalid={!!errors.note} aria-describedby={errors.note ? 'plan-note-error' : undefined}
            placeholder={isInformation ? 'What should the owner confirm?' : 'What should the owner prepare or verify?'} />
          <FieldError id="plan-note-error" error={errors.note} />
        </div>
        <div className="form-actions">
          <button className="button button--primary" type="submit"><Save size={16} aria-hidden="true" /> {isInformation ? 'Save request' : 'Save intervention'}</button>
          <button className="button button--quiet" type="button" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function EvidenceSelect<K extends 'reporting' | 'support' | 'sponsor' | 'budget'>({
  label, name, options, value, onChange,
}: {
  label: string;
  name: K;
  options: Record<Evidence[K], string>;
  value: Evidence[K];
  onChange?: (value: Evidence[K]) => void;
}) {
  return (
    <div className="form-field">
      <label htmlFor={'evidence-' + name}>{label}</label>
      <select id={'evidence-' + name} name={name} defaultValue={value} onChange={(event) => onChange?.(event.target.value as Evidence[K])}>
        {Object.entries(options).map(([key, text]) => <option value={key} key={key}>{String(text)}</option>)}
      </select>
    </div>
  );
}

function toPercent(raw: string): number | null {
  if (raw.trim() === '') return null;
  return Number(raw);
}

function validPercent(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= 0 && value <= 100;
}

export function EvidenceEditor({
  evidence, onSave, onCancel,
}: { evidence: Evidence; onSave: (next: Evidence) => void; onCancel: () => void }) {
  const [reporting, setReporting] = useState(evidence.reporting);
  const [currentAdoptionDraft, setCurrentAdoptionDraft] = useState(evidence.adoption?.toString() ?? '');
  const [errors, setErrors] = useState<{ current?: string; prior?: string }>({});
  const currentInput = useRef<HTMLInputElement>(null);
  const priorInput = useRef<HTMLInputElement>(null);
  const reported = reporting === 'reported';

  useLayoutEffect(() => {
    if (errors.current) focusValidationError(currentInput.current);
    else if (errors.prior) focusValidationError(priorInput.current);
  }, [errors]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const status = fields.get('reporting') as Evidence['reporting'];
    const current = String(fields.get('adoption') ?? '');
    const prior = String(fields.get('previousAdoption') ?? '');
    const adoption = status === 'reported' ? toPercent(current) : null;
    const previousAdoption = toPercent(prior);
    // Unfinished number input can serialize as blank even when the user typed a value.
    const invalidPrior = priorInput.current?.validity.badInput ||
      (prior !== '' && !validPercent(previousAdoption));
    const nextErrors = {
      current: status === 'reported' && !validPercent(adoption) ? 'Enter a whole percentage from 0 to 100.' : undefined,
      prior: invalidPrior ? 'Enter a whole percentage from 0 to 100 or leave blank.' : undefined,
    };
    setErrors(nextErrors);
    if (nextErrors.current || nextErrors.prior) return;
    onSave({
      adoption,
      previousAdoption,
      reporting: status,
      support: fields.get('support') as Evidence['support'],
      sponsor: fields.get('sponsor') as Evidence['sponsor'],
      budget: fields.get('budget') as Evidence['budget'],
      note: String(fields.get('note') ?? '').trim(),
    });
  }

  return (
    <div className="editor">
      <EditorTitle title="Update signals" onCancel={onCancel} />
      <p className="editor-summary">Change the evidence on this account. Its attention status will update automatically.</p>
      <form className="editor-form" noValidate onSubmit={submit}>
        <EvidenceSelect label="Usage reporting" name="reporting" options={reportingLabels} value={evidence.reporting} onChange={setReporting} />
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="evidence-adoption">Current adoption (%)</label>
            <input
              ref={currentInput}
              id="evidence-adoption"
              name="adoption"
              type="number"
              min={0}
              max={100}
              step={1}
              inputMode="numeric"
              disabled={!reported}
              required={reported}
              value={reported ? currentAdoptionDraft : ''}
              onChange={(event) => setCurrentAdoptionDraft(event.currentTarget.value)}
              placeholder={reported ? undefined : 'Unknown'}
              aria-invalid={reported && !!errors.current}
              aria-describedby={reported && errors.current ? 'current-adoption-error' : undefined}
            />
            <FieldError id="current-adoption-error" error={reported ? errors.current : undefined} />
          </div>
          <div className="form-field">
            <label htmlFor="evidence-prior">Previous adoption (%)</label>
            <input ref={priorInput} id="evidence-prior" name="previousAdoption" type="number" min={0} max={100} step={1} inputMode="numeric"
              defaultValue={evidence.previousAdoption ?? ''} placeholder="Unknown"
              aria-invalid={!!errors.prior} aria-describedby={errors.prior ? 'prior-adoption-error' : undefined} />
            <FieldError id="prior-adoption-error" error={errors.prior} />
          </div>
        </div>
        <EvidenceSelect label="Support status" name="support" options={supportLabels} value={evidence.support} />
        <EvidenceSelect label="Sponsor" name="sponsor" options={sponsorLabels} value={evidence.sponsor} />
        <EvidenceSelect label="Budget approval" name="budget" options={budgetLabels} value={evidence.budget} />
        <div className="form-field">
          <label htmlFor="evidence-note">Evidence note <span>optional</span></label>
          <textarea id="evidence-note" name="note" rows={2} maxLength={500} defaultValue={evidence.note}
            placeholder="What changed and how was it confirmed?" />
        </div>
        <div className="form-actions">
          <button className="button button--primary" type="submit"><Save size={16} aria-hidden="true" /> Save signals</button>
          <button className="button button--quiet" type="button" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
