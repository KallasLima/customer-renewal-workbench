import {
  attentionLabels, budgetLabels, INTERVENTION_LIMIT, isCalendarDate, isPlanAction, isPlanOwner,
  isWithinRenewalWindow, PLAN_NOTE_LIMIT, reportingLabels, sponsorLabels, supportLabels, usedSlots,
} from './workbench';
import type { Account, AccountWorkspace, Evidence, Plan, Workspace } from './workbench';

export const STORAGE_KEY = 'renewal-workbench.v1';

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasKey(map: object, value: unknown) {
  return typeof value === 'string' && Object.hasOwn(map, value);
}

function isPercent(value: unknown) {
  return value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100);
}

function isEvidence(value: unknown): value is Evidence {
  if (!isObject(value)) return false;
  return isPercent(value.adoption) && isPercent(value.previousAdoption) &&
    hasKey(reportingLabels, value.reporting) && (value.adoption === null) === (value.reporting !== 'reported') &&
    hasKey(supportLabels, value.support) && hasKey(sponsorLabels, value.sponsor) &&
    hasKey(budgetLabels, value.budget) && typeof value.note === 'string' && value.note.length <= 500;
}

function isNonBlankText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPlan(value: unknown, account: Account): value is Plan {
  if (!isObject(value)) return false;
  return (value.kind === 'intervention' || value.kind === 'information') && isPlanAction(value.kind, value.action) &&
    isPlanOwner(value.owner) && typeof value.followUp === 'string' && isCalendarDate(value.followUp) &&
    isWithinRenewalWindow(value.followUp, account.daysToRenewal) &&
    typeof value.note === 'string' && value.note.length <= PLAN_NOTE_LIMIT &&
    isNonBlankText(value.hypothesis) && typeof value.savedAt === 'string' &&
    (value.status === 'scheduled' || value.status === 'completed') &&
    Array.isArray(value.basis) && value.basis.length > 0 && value.basis.every(isNonBlankText);
}

function isRecord(value: unknown, account: Account): value is AccountWorkspace {
  if (!isObject(value)) return false;
  const { evidence, plan, updates } = value;
  return (evidence === undefined || isEvidence(evidence)) && (plan === undefined || isPlan(plan, account)) &&
    (updates === undefined || (Array.isArray(updates) && updates.every((update: unknown) =>
      isObject(update) && typeof update.at === 'string' && hasKey(attentionLabels, update.from) &&
      hasKey(attentionLabels, update.to) && Array.isArray(update.changes) &&
      update.changes.every((change: unknown) => typeof change === 'string'),
    )));
}

export function decodeWorkspace(raw: string | null, accounts: readonly Account[]): Workspace {
  if (raw === null) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!isObject(parsed) || parsed.version !== 1 || !isObject(parsed.accounts)) {
    throw new Error('Unsupported workspace data');
  }
  const stored = parsed.accounts;
  const workspace: Workspace = {};
  for (const account of accounts) {
    const record = stored[account.id];
    if (record !== undefined) {
      if (!isRecord(record, account)) throw new Error('Invalid saved account data');
      workspace[account.id] = record;
    }
  }
  if (usedSlots(workspace) > INTERVENTION_LIMIT) {
    throw new Error('Saved interventions exceed weekly capacity');
  }
  return workspace;
}

export function encodeWorkspace(state: Workspace) {
  return JSON.stringify({ version: 1, accounts: state });
}
