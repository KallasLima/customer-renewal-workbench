import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accounts } from '../src/seed';
import { decodeWorkspace, encodeWorkspace } from '../src/storage';
import {
  adoptionText, assess, availableActions, createPlan, dateOnSample, evidenceSnapshot, interventionRecommendations,
  queueFor, SAMPLE_DAY, updateEvidence, usedSlots, validatePlan,
} from '../src/workbench';
import type { Account, PlanDraft, QueueEntry, Workspace } from '../src/workbench';

function account(id: string): Account {
  const value = accounts.find((item) => item.id === id);
  assert.ok(value);
  return value;
}

function entry(id: string, workspace: Workspace = {}): QueueEntry {
  const value = queueFor(accounts, workspace).find((item) => item.account.id === id);
  assert.ok(value);
  return value;
}

const coveDraft = {
  kind: 'intervention',
  action: 'support',
  owner: 'Maya Chen',
  followUp: dateOnSample(2),
  note: 'Confirm the recovery ETA.',
} as const satisfies PlanDraft;

test('two recommendations reflect urgency and an actionable problem, independent of contract value', () => {
  const queue = queueFor(accounts, {});
  assert.deepEqual(queue.map((item) => item.account.id), ['ember', 'cove', 'beacon', 'drift', 'atlas', 'field']);
  assert.deepEqual(interventionRecommendations(queue, {}).map((item) => item.account.id), ['ember', 'cove']);
  assert.equal(account('atlas').annualValue, 100_000);
  assert.equal(entry('atlas').assessment.attention, 'monitor');
  assert.deepEqual([entry('ember').assessment.action, entry('cove').assessment.action, entry('beacon').assessment.action], ['budget', 'support', 'sponsor']);
  assert.equal(adoptionText(entry('beacon').evidence), '70% → 20%');
});

test('Ember keeps the original sponsor attribution alongside restored and revised evidence', () => {
  const ember = account('ember');
  const legacy = { ember: { evidence: { ...ember.evidence, adoption: 36, note: '' } } };
  const restored = decodeWorkspace(encodeWorkspace(legacy), accounts);
  const saved = entry('ember', restored);
  const originalAttribution = 'At the start of the sample week, the sponsor said budget approval was pending.';

  assert.equal(saved.evidence.adoption, 36);
  assert.equal(saved.account.startingEvidenceNote, originalAttribution);
  assert.ok(evidenceSnapshot(saved.account, saved.evidence).includes('Starting evidence · ' + originalAttribution));

  const next = { ...saved.evidence, budget: 'approved', note: 'Finance confirmed approval.' } as const;
  const revised = entry('ember', updateEvidence(restored, saved, next));
  const snapshot = evidenceSnapshot(revised.account, revised.evidence);
  assert.ok(snapshot.includes('Budget · Approved'));
  assert.ok(snapshot.includes('Starting evidence · ' + originalAttribution));
  assert.ok(snapshot.includes('Evidence note · Finance confirmed approval.'));
});

test('Cove retains conflicting evidence; Drift keeps missing usage distinct from zero', () => {
  const cove = entry('cove');
  assert.equal(cove.evidence.adoption, 80);
  assert.equal(cove.evidence.sponsor, 'positive');
  assert.equal(cove.evidence.support, 'critical');
  assert.match(cove.assessment.conflict ?? '', /strong adoption.*positive sponsor.*critical/i);
  const drift = entry('drift');
  assert.equal(drift.evidence.adoption, null);
  assert.equal(adoptionText(drift.evidence), 'Unknown');
  assert.equal(drift.assessment.attention, 'verify');
  assert.equal(drift.assessment.action, 'data');
  const reportedZero = { ...drift.evidence, reporting: 'reported', adoption: 0 } as const;
  assert.equal(adoptionText(reportedZero), '0%');
  assert.equal(assess({ ...drift.account, daysToRenewal: 14 }, reportedZero).attention, 'intervene');
});

test('awaiting usage data asks for the report, and a failed report asks for restoration', () => {
  const atlas = entry('atlas');
  const waiting = { ...atlas.evidence, adoption: null, reporting: 'not-recorded' } as const;
  const failed = { ...waiting, reporting: 'failed' } as const;

  const waitingEntry = entry('atlas', { atlas: { evidence: waiting } });
  const failedEntry = entry('atlas', { atlas: { evidence: failed } });

  assert.equal(waitingEntry.assessment.action, 'collectUsage');
  assert.equal(failedEntry.assessment.action, 'data');
  assert.deepEqual(availableActions('information', waitingEntry), ['collectUsage', 'context']);
  assert.deepEqual(availableActions('information', failedEntry), ['data', 'context']);
});

test('known previous adoption stays visible in the history and plan when the current report failed', () => {
  const drift = entry('drift');
  const evidence = { ...drift.evidence, previousAdoption: 70 };
  const workspace = updateEvidence({}, drift, evidence);
  const updatedDrift = entry('drift', workspace);
  const plan = createPlan({
    kind: 'information',
    action: 'data',
    owner: drift.account.owner,
    followUp: dateOnSample(2),
    note: '',
  }, updatedDrift);

  assert.equal(adoptionText(evidence), 'Unknown (previous 70%)');
  assert.match(updatedDrift.updates[0].changes[0], /Unknown · Reporting failed → Unknown \(previous 70%\)/);
  assert.ok(plan.basis.includes('Weekly adoption · Unknown (previous 70%) · Reporting failed'));
});

test('inclusive urgency and evidence thresholds are explicit', () => {
  const cove = account('cove');
  assert.equal(assess({ ...cove, daysToRenewal: 30 }, cove.evidence).attention, 'intervene');
  assert.equal(assess({ ...cove, daysToRenewal: 31 }, cove.evidence).attention, 'monitor');

  const atlas = account('atlas');
  const adoption = { ...atlas.evidence, adoption: 40, previousAdoption: 65 };
  assert.equal(assess({ ...atlas, daysToRenewal: 14 }, adoption).attention, 'intervene');
  assert.equal(assess({ ...atlas, daysToRenewal: 15 }, adoption).attention, 'monitor');
  assert.equal(assess({ ...atlas, daysToRenewal: 14 }, { ...adoption, previousAdoption: 64 }).attention, 'monitor');
  assert.equal(assess({ ...atlas, daysToRenewal: 14 }, { ...adoption, adoption: 39, previousAdoption: null }).attention, 'intervene');

  const open = { ...atlas.evidence, support: 'open' } as const;
  assert.equal(assess({ ...atlas, daysToRenewal: 7 }, open).attention, 'intervene');
  assert.equal(assess({ ...atlas, daysToRenewal: 8 }, open).attention, 'monitor');
});

test('an urgent open support issue offers follow-up without a critical escalation', () => {
  const ember = entry('ember');
  const evidence = {
    ...ember.evidence, adoption: 80, support: 'open', sponsor: 'positive', budget: 'approved',
  } as const;
  const workspace = updateEvidence({}, ember, evidence);
  const updatedEmber = entry('ember', workspace);
  const draft = {
    kind: 'intervention',
    action: 'supportFollowUp',
    owner: ember.account.owner,
    followUp: dateOnSample(2),
    note: '',
  } as const;

  assert.equal(updatedEmber.assessment.attention, 'intervene');
  assert.equal(updatedEmber.assessment.action, 'supportFollowUp');
  assert.deepEqual(availableActions('intervention', updatedEmber), ['supportFollowUp', 'renewal']);
  assert.deepEqual(validatePlan(draft, updatedEmber, workspace), {});
  assert.match(createPlan(draft, updatedEmber).hypothesis, /open issue may affect renewal/);
});

test('validation requires a fitting action, owner and real follow-up within the renewal window', () => {
  const cove = entry('cove');
  assert.deepEqual(Object.keys(validatePlan({ ...coveDraft, action: '', owner: '   ', followUp: '' }, cove, {})), [
    'action', 'owner', 'followUp',
  ]);
  assert.ok(validatePlan({ ...coveDraft, followUp: '2026-02-31' }, cove, {}).followUp);
  assert.ok(validatePlan({ ...coveDraft, followUp: dateOnSample(-1) }, cove, {}).followUp);
  assert.ok(validatePlan({ ...coveDraft, followUp: dateOnSample(22) }, cove, {}).followUp);
  assert.deepEqual(validatePlan({ ...coveDraft, followUp: SAMPLE_DAY }, cove, {}), {});
  assert.deepEqual(validatePlan({ ...coveDraft, followUp: dateOnSample(21) }, cove, {}), {});
});

test('action choices follow evidence and the saved hypothesis follows the selected action', () => {
  const atlas = entry('atlas');
  assert.deepEqual(availableActions('intervention', atlas), ['renewal']);
  assert.ok(validatePlan(coveDraft, atlas, {}).action);
  assert.deepEqual(availableActions('information', atlas), ['context']);
  assert.deepEqual(availableActions('information', entry('drift')), ['data', 'sentiment', 'context']);

  const beacon = entry('beacon');
  assert.deepEqual(availableActions('intervention', beacon), ['sponsor', 'adoption', 'renewal']);
  const adoptionPlan = { ...coveDraft, action: 'adoption' } as const;
  assert.deepEqual(validatePlan(adoptionPlan, beacon, {}), {});
  const saved = createPlan(adoptionPlan, beacon);
  assert.match(saved.hypothesis, /struggling to adopt/i);
  assert.ok(saved.basis.includes('Weekly adoption · 70% → 20%'));
});

test('information work leaves capacity available and simulated completion keeps the slot used', () => {
  const drift = entry('drift');
  const info = createPlan({ ...coveDraft, kind: 'information', action: 'data' }, drift);
  const cove = createPlan(coveDraft, entry('cove'));
  const ember = createPlan({ ...coveDraft, action: 'budget' }, entry('ember'));
  const state: Workspace = { drift: { plan: info }, cove: { plan: { ...cove, status: 'completed' } }, ember: { plan: ember } };
  assert.equal(usedSlots({ drift: { plan: info } }), 0);
  assert.equal(usedSlots(state), 2);
  assert.deepEqual(interventionRecommendations(queueFor(accounts, state), state), []);
  assert.ok(validatePlan({ ...coveDraft, action: 'sponsor' }, entry('beacon'), state).capacity);
  assert.equal(validatePlan(coveDraft, entry('cove', state), state).capacity, undefined);
});

test('resolving Cove’s issue changes attention, keeps the original plan evidence and survives storage round-trip', () => {
  const cove = entry('cove');
  const plan = createPlan(coveDraft, cove);
  const before: Workspace = { cove: { plan } };
  const edit = { ...cove.evidence, support: 'resolved' } as const;
  const after = updateEvidence(before, entry('cove', before), edit);
  const restored = decodeWorkspace(encodeWorkspace(after), accounts);
  const persisted = entry('cove', restored);
  assert.equal(persisted.assessment.attention, 'monitor');
  assert.equal(persisted.evidence.support, 'resolved');
  assert.ok(persisted.plan?.basis.includes('Support · Critical issue open'));
  assert.equal(persisted.plan?.owner, 'Maya Chen');
  assert.equal(persisted.plan?.followUp, dateOnSample(2));
  assert.equal(persisted.updates[0].from, 'intervene');
  assert.equal(persisted.updates[0].to, 'monitor');
  assert.equal(updateEvidence(restored, persisted, edit), restored);
});

test('unsupported or malformed saved data is reported without breaking the seed loader', () => {
  assert.deepEqual(decodeWorkspace(null, accounts), {});
  assert.throws(() => decodeWorkspace('{', accounts));
  assert.throws(() => decodeWorkspace('{"version":2,"accounts":{}}', accounts));
  assert.throws(() => decodeWorkspace('{"version":1,"accounts":{"drift":{"evidence":{"adoption":0}}}}', accounts));
});

test('decoding preserves valid stored plans and rejects broken dates, actions or decision evidence', () => {
  const plan = createPlan(coveDraft, entry('cove'));
  const valid = { cove: { plan } };
  assert.deepEqual(decodeWorkspace(encodeWorkspace(valid), accounts), valid);

  for (const overrides of [
    { followUp: '2027-02-31' },
    { followUp: '2026-12-30' },
    { action: 'data' },
    { owner: ' ' },
    { hypothesis: '' },
    { basis: [] },
    { basis: [' '] },
  ]) {
    const damaged = JSON.stringify({ version: 1, accounts: { cove: { plan: { ...plan, ...overrides } } } });
    assert.throws(() => decodeWorkspace(damaged, accounts), /Invalid saved account data/);
  }
});

test('stored information requests leave room within the two saved intervention slots', () => {
  const cove = createPlan(coveDraft, entry('cove'));
  const ember = createPlan({ ...coveDraft, action: 'budget' }, entry('ember'));
  const beacon = createPlan({ ...coveDraft, action: 'sponsor' }, entry('beacon'));
  const drift = createPlan({ ...coveDraft, kind: 'information', action: 'data' }, entry('drift'));
  const workspace = { cove: { plan: cove }, ember: { plan: ember }, drift: { plan: drift } };

  assert.deepEqual(decodeWorkspace(encodeWorkspace(workspace), accounts), workspace);
  const overCapacity = encodeWorkspace({ ...workspace, beacon: { plan: beacon } });
  assert.throws(() => decodeWorkspace(overCapacity, accounts), /Saved interventions exceed weekly capacity/);
});

test('changing a saved action records the current evidence while editing a due date preserves the original decision', () => {
  const cove = entry('cove');
  const plan = createPlan(coveDraft, cove);
  const before: Workspace = { cove: { plan } };
  const changed = updateEvidence(before, entry('cove', before), {
    ...cove.evidence, support: 'resolved', budget: 'pending',
  });
  const current = entry('cove', changed);
  const rescheduled = createPlan({ ...coveDraft, followUp: dateOnSample(3) }, current);
  assert.deepEqual(validatePlan({ ...coveDraft, followUp: dateOnSample(3) }, current, changed), {});
  assert.deepEqual(rescheduled.basis, plan.basis);
  assert.equal(rescheduled.savedAt, plan.savedAt);
  const budgetPlan = createPlan({ ...coveDraft, action: 'budget' }, current);
  assert.ok(budgetPlan.basis.includes('Support · Issue resolved'));
  assert.ok(budgetPlan.basis.includes('Budget · Approval pending'));
  assert.match(budgetPlan.hypothesis, /approval timeline/i);
});
