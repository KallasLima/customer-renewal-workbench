import {
  actionLabels, attentionLabels, budgetLabels, reportingLabels, sponsorLabels, supportLabels,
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

function isPlan(value: unknown): value is Plan {
  if (!isObject(value)) return false;
  return (value.kind === 'intervention' || value.kind === 'information') && hasKey(actionLabels, value.action) &&
    typeof value.owner === 'string' && typeof value.followUp === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.followUp) &&
    Number.isFinite(Date.parse(value.followUp)) && typeof value.note === 'string' &&
    typeof value.hypothesis === 'string' && typeof value.savedAt === 'string' &&
    (value.status === 'scheduled' || value.status === 'completed') &&
    Array.isArray(value.basis) && value.basis.every((fact: unknown) => typeof fact === 'string');
}

function isRecord(value: unknown): value is AccountWorkspace {
  if (!isObject(value)) return false;
  const { evidence, plan, updates } = value;
  return (evidence === undefined || isEvidence(evidence)) && (plan === undefined || isPlan(plan)) &&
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
      if (!isRecord(record)) throw new Error('Invalid saved account data');
      workspace[account.id] = record;
    }
  }
  return workspace;
}

export function encodeWorkspace(state: Workspace) {
  return JSON.stringify({ version: 1, accounts: state });
}
