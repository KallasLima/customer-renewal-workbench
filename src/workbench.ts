export const SAMPLE_DAY = '2026-12-08';
export const INTERVENTION_LIMIT = 2;

export const RENEWAL_POLICY = {
  urgentRenewalDays: 7,
  criticalSupportDays: 30,
  nearTermRiskDays: 14,
  lowAdoptionPercent: 40,
  adoptionDropPoints: 25,
} as const;

const STRONG_ADOPTION_PERCENT = 65;

export const reportingLabels = {
  reported: 'Reported',
  failed: 'Reporting failed',
  'not-recorded': 'Awaiting data',
} as const;

export const supportLabels = {
  unknown: 'No support data',
  none: 'No unresolved issue',
  open: 'Open issue',
  critical: 'Critical issue open',
  resolved: 'Issue resolved',
} as const;

export const sponsorLabels = {
  unknown: 'Sentiment unknown',
  positive: 'Positive',
  concerned: 'Concerned',
  unreachable: 'Unreachable',
} as const;

export const budgetLabels = {
  unknown: 'Approval status unknown',
  pending: 'Approval pending',
  approved: 'Approved',
} as const;

export type Evidence = {
  adoption: number | null;
  previousAdoption: number | null;
  reporting: keyof typeof reportingLabels;
  support: keyof typeof supportLabels;
  sponsor: keyof typeof sponsorLabels;
  budget: keyof typeof budgetLabels;
  note: string;
};

export type Account = {
  id: string;
  name: string;
  annualValue: number;
  daysToRenewal: number;
  owner: string;
  evidence: Evidence;
  startingEvidenceNote?: string;
};

export const attentionLabels = {
  intervene: 'Act now',
  verify: 'Verify evidence',
  monitor: 'Monitor',
} as const;

export const actionLabels = {
  budget: 'Confirm budget approval',
  support: 'Escalate critical issue',
  supportFollowUp: 'Follow up with support',
  sponsor: 'Reconnect with sponsor',
  adoption: 'Run a recovery session',
  renewal: 'Plan a renewal check-in',
  data: 'Restore usage reporting',
  collectUsage: 'Get current usage report',
  sentiment: 'Check sponsor sentiment',
  context: 'Gather missing context',
} as const;

type Attention = keyof typeof attentionLabels;
export type Action = keyof typeof actionLabels;
export type PlanKind = 'intervention' | 'information';

const informationActions = new Set(['data', 'collectUsage', 'sentiment', 'context']);

export function isPlanAction(kind: PlanKind, action: unknown): action is Action {
  return typeof action === 'string' && Object.hasOwn(actionLabels, action) &&
    informationActions.has(action) === (kind === 'information');
}

export type Plan = {
  kind: PlanKind;
  action: Action;
  owner: string;
  followUp: string;
  note: string;
  status: 'scheduled' | 'completed';
  basis: string[];
  hypothesis: string;
  savedAt: string;
};

export type PlanDraft = Pick<Plan, 'kind' | 'owner' | 'followUp' | 'note'> & { action: Action | '' };
export type PlanErrors = Partial<Record<'action' | 'owner' | 'followUp' | 'note' | 'capacity', string>>;

type EvidenceUpdate = {
  at: string;
  from: Attention;
  to: Attention;
  changes: string[];
};

export type AccountWorkspace = {
  evidence?: Evidence;
  updates?: EvidenceUpdate[];
  plan?: Plan;
};

export type Workspace = Partial<Record<string, AccountWorkspace>>;

export type Assessment = {
  attention: Attention;
  priority: number;
  reason: string;
  hypothesis: string;
  action: Action;
  conflict?: string;
};

const actionHypotheses: Record<Action, string> = {
  support: 'The unresolved issue could delay renewal. Confirm the blocker, owner and recovery timing with support.',
  supportFollowUp: 'The open issue may affect renewal. Confirm its impact, owner and next step with support.',
  budget: 'The approval timeline could miss renewal. Verify the approver, decision date and next step.',
  sponsor: 'The team may lack alignment on renewal. Reconnect with the sponsor and ask what is blocking a decision.',
  adoption: 'The team may be struggling to adopt a core workflow. Confirm the cause before proposing training or process changes.',
  renewal: 'A routine renewal check can confirm timing and surface concerns that the available evidence misses.',
  data: 'The latest report may be missing or unreliable. Verify coverage before making an adoption judgment.',
  collectUsage: 'A current usage report is needed to assess adoption. Ask the account owner to supply it.',
  sentiment: 'The sponsor’s position is unconfirmed. Ask the account owner for a recent update.',
  context: 'The account owner can confirm which evidence needs updating before the manager chooses the next step.',
};

function riskSignals(evidence: Evidence) {
  const { adoption, previousAdoption, support, sponsor, budget } = evidence;
  const declining = adoption !== null && previousAdoption !== null &&
    previousAdoption - adoption >= RENEWAL_POLICY.adoptionDropPoints;
  return {
    declining,
    adoptionRisk: declining || (adoption !== null && adoption < RENEWAL_POLICY.lowAdoptionPercent),
    critical: support === 'critical',
    openSupport: support === 'open',
    sponsorRisk: sponsor === 'unreachable' || sponsor === 'concerned',
    budgetPending: budget === 'pending',
  };
}

function primaryConcern(
  evidence: Evidence,
  signals: ReturnType<typeof riskSignals>,
): Pick<Assessment, 'reason' | 'action'> {
  if (signals.critical) return { reason: 'Critical support issue', action: 'support' };
  if (signals.budgetPending) return { reason: 'Budget approval pending', action: 'budget' };
  if (signals.sponsorRisk) {
    return {
      reason: evidence.sponsor === 'unreachable' ? 'Sponsor unreachable' : 'Sponsor raised a concern',
      action: 'sponsor',
    };
  }
  if (signals.adoptionRisk) {
    return {
      reason: signals.declining ? 'Adoption fell sharply' : 'Low reported adoption',
      action: 'adoption',
    };
  }
  if (signals.openSupport) return { reason: 'Open support issue', action: 'supportFollowUp' };
  return { reason: 'No urgent concern in the supplied evidence', action: 'renewal' };
}

function conflictingEvidence(evidence: Evidence, signals: ReturnType<typeof riskSignals>) {
  const { adoption, sponsor } = evidence;
  const { critical, adoptionRisk } = signals;
  if (critical && adoption !== null && adoption >= STRONG_ADOPTION_PERCENT) {
    return sponsor === 'positive'
      ? 'Strong adoption and a positive sponsor coexist with a critical support issue.'
      : 'Strong adoption coexists with a critical support issue.';
  }
  if (sponsor === 'positive' && (critical || adoptionRisk)) {
    return 'Positive sponsor sentiment coexists with an independent concern.';
  }
}

function usageRequestAction(reporting: Evidence['reporting']) {
  return reporting === 'failed' ? 'data' : 'collectUsage';
}

export function assess(account: Account, evidence: Evidence): Assessment {
  const { daysToRenewal } = account;
  const signals = riskSignals(evidence);
  const { adoptionRisk, critical, openSupport, sponsorRisk, budgetPending } = signals;
  const hasNearTermRisk = sponsorRisk || adoptionRisk || budgetPending;
  const hasObservedConcern = critical || hasNearTermRisk || openSupport;

  const concern = primaryConcern(evidence, signals);
  const hypothesis = actionHypotheses[concern.action];
  const conflict = conflictingEvidence(evidence, signals);

  if (hasObservedConcern && daysToRenewal <= RENEWAL_POLICY.urgentRenewalDays) {
    return { ...concern, hypothesis, attention: 'intervene', priority: 0, conflict };
  }
  if (critical && daysToRenewal <= RENEWAL_POLICY.criticalSupportDays) {
    return { ...concern, hypothesis, attention: 'intervene', priority: 1, conflict };
  }
  if (hasNearTermRisk && daysToRenewal <= RENEWAL_POLICY.nearTermRiskDays) {
    return { ...concern, hypothesis, attention: 'intervene', priority: 2, conflict };
  }
  if (evidence.adoption === null || evidence.sponsor === 'unknown') {
    const verifyUsage = evidence.adoption === null;
    const action = verifyUsage ? usageRequestAction(evidence.reporting) : 'sentiment';
    return {
      attention: 'verify',
      priority: 3,
      reason: verifyUsage
        ? (evidence.reporting === 'failed' ? 'Usage reporting failed' : 'Usage is missing')
        : 'Sponsor sentiment is missing',
      hypothesis: actionHypotheses[action],
      action,
      conflict,
    };
  }
  return { ...concern, hypothesis, attention: 'monitor', priority: 4, conflict };
}

export const dateOnSample = (days: number) => {
  const date = new Date(SAMPLE_DAY + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export function displayDate(value: string, year = false) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: year ? 'numeric' : undefined, timeZone: 'UTC',
  }).format(new Date(value + 'T00:00:00Z'));
}

export const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
});

export function adoptionText(evidence: Evidence) {
  if (evidence.adoption === null) {
    return evidence.previousAdoption === null ? 'Unknown' : `Unknown (previous ${evidence.previousAdoption}%)`;
  }
  return evidence.previousAdoption === null
    ? evidence.adoption + '%'
    : evidence.previousAdoption + '% → ' + evidence.adoption + '%';
}

function usageEvidenceText(evidence: Evidence) {
  const adoption = adoptionText(evidence);
  return evidence.adoption === null ? adoption + ' · ' + reportingLabels[evidence.reporting] : adoption;
}

export function evidenceSnapshot(account: Account, evidence: Evidence) {
  const usage = 'Weekly adoption · ' + usageEvidenceText(evidence);
  const facts = [
    'Renews ' + displayDate(dateOnSample(account.daysToRenewal)) + ' · ' + account.daysToRenewal + ' days from sample day',
    usage,
    'Support · ' + supportLabels[evidence.support],
    'Sponsor · ' + sponsorLabels[evidence.sponsor],
    'Budget · ' + budgetLabels[evidence.budget],
  ];
  if (account.startingEvidenceNote) facts.push('Starting evidence · ' + account.startingEvidenceNote);
  if (evidence.note && evidence.note !== account.startingEvidenceNote) facts.push('Evidence note · ' + evidence.note);
  return facts;
}

export function queueFor(accounts: readonly Account[], state: Workspace) {
  return accounts.map((account) => {
    const record = state[account.id];
    const evidence = record?.evidence ?? account.evidence;
    return { account, evidence, assessment: assess(account, evidence), plan: record?.plan, updates: record?.updates ?? [] };
  }).sort((a, b) =>
    a.assessment.priority - b.assessment.priority ||
    a.account.daysToRenewal - b.account.daysToRenewal ||
    a.account.name.localeCompare(b.account.name),
  );
}

export type QueueEntry = ReturnType<typeof queueFor>[number];

export function usedSlots(state: Workspace) {
  return Object.values(state).filter((record) => record?.plan?.kind === 'intervention').length;
}

export function remainingInterventionSlots(state: Workspace) {
  return Math.max(0, INTERVENTION_LIMIT - usedSlots(state));
}

export function interventionRecommendations(queue: readonly QueueEntry[], state: Workspace) {
  return queue.filter((entry) => entry.assessment.attention === 'intervene' && entry.plan?.kind !== 'intervention')
    .slice(0, remainingInterventionSlots(state));
}

export function availableActions(kind: PlanKind, entry: QueueEntry): Action[] {
  const { assessment, evidence, plan } = entry;
  const { adoptionRisk, critical, openSupport, sponsorRisk, budgetPending } = riskSignals(evidence);
  const actions: Action[] = [];
  if (kind === 'information') {
    if (evidence.adoption === null) actions.push(usageRequestAction(evidence.reporting));
    if (evidence.sponsor === 'unknown' || sponsorRisk) actions.push('sentiment');
    actions.push('context');
  } else {
    if (critical) actions.push('support');
    if (openSupport) actions.push('supportFollowUp');
    if (budgetPending) actions.push('budget');
    if (sponsorRisk) actions.push('sponsor');
    if (adoptionRisk) actions.push('adoption');
    actions.push('renewal');
  }
  if (plan?.kind === kind && plan.status === 'scheduled' && isPlanAction(kind, plan.action) && !actions.includes(plan.action)) {
    actions.push(plan.action);
  }
  return actions.includes(assessment.action)
    ? [assessment.action, ...actions.filter((action) => action !== assessment.action)]
    : actions;
}

export function validatePlan(draft: PlanDraft, entry: QueueEntry, state: Workspace): PlanErrors {
  const errors: PlanErrors = {};
  if (!draft.action || !availableActions(draft.kind, entry).includes(draft.action)) {
    errors.action = 'Choose an action that fits the available evidence.';
  }
  if (!isPlanOwner(draft.owner)) errors.owner = 'Enter an owner name between 1 and 80 characters.';
  if (!isCalendarDate(draft.followUp)) {
    errors.followUp = 'Choose a follow-up date.';
  } else if (!isWithinRenewalWindow(draft.followUp, entry.account.daysToRenewal)) {
    errors.followUp = 'Choose a date from the sample day through the renewal date.';
  }
  if (draft.note.length > PLAN_NOTE_LIMIT) errors.note = 'Keep the note within 500 characters.';
  if (draft.kind === 'intervention' && entry.plan?.kind !== 'intervention' && remainingInterventionSlots(state) === 0) {
    errors.capacity = 'Both manager intervention slots are allocated. You can still request information.';
  }
  return errors;
}

export const PLAN_OWNER_LIMIT = 80;
export const PLAN_NOTE_LIMIT = 500;

export function isPlanOwner(owner: unknown): owner is string {
  if (typeof owner !== 'string') return false;
  const length = owner.trim().length;
  return length > 0 && length <= PLAN_OWNER_LIMIT;
}

export function isWithinRenewalWindow(followUp: string, daysToRenewal: number) {
  return followUp >= SAMPLE_DAY && followUp <= dateOnSample(daysToRenewal);
}

export function isCalendarDate(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(text + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(text);
}

export function createPlan(draft: PlanDraft & { action: Action }, entry: QueueEntry): Plan {
  const prior = entry.plan;
  const sameDecision = prior?.status === 'scheduled' && prior.kind === draft.kind && prior.action === draft.action;
  return {
    ...draft,
    owner: draft.owner.trim(),
    note: draft.note.trim(),
    status: 'scheduled',
    basis: sameDecision ? prior.basis : evidenceSnapshot(entry.account, entry.evidence),
    hypothesis: sameDecision ? prior.hypothesis : actionHypotheses[draft.action],
    savedAt: sameDecision ? prior.savedAt : new Date().toISOString(),
  };
}

export function changesFrom(previous: Evidence, next: Evidence) {
  const changes: string[] = [];
  if (previous.adoption !== next.adoption || previous.previousAdoption !== next.previousAdoption ||
      previous.reporting !== next.reporting) {
    changes.push('Adoption: ' + usageEvidenceText(previous) + ' → ' + usageEvidenceText(next));
  }
  if (previous.support !== next.support) changes.push('Support: ' + supportLabels[previous.support] + ' → ' + supportLabels[next.support]);
  if (previous.sponsor !== next.sponsor) changes.push('Sponsor: ' + sponsorLabels[previous.sponsor] + ' → ' + sponsorLabels[next.sponsor]);
  if (previous.budget !== next.budget) changes.push('Budget: ' + budgetLabels[previous.budget] + ' → ' + budgetLabels[next.budget]);
  if (previous.note !== next.note) changes.push(next.note ? 'Evidence note updated' : 'Evidence note cleared');
  return changes;
}

export function updateEvidence(workspace: Workspace, entry: QueueEntry, next: Evidence): Workspace {
  const changes = changesFrom(entry.evidence, next);
  if (changes.length === 0) return workspace;
  const update = {
    at: new Date().toISOString(),
    from: entry.assessment.attention,
    to: assess(entry.account, next).attention,
    changes,
  };
  return {
    ...workspace,
    [entry.account.id]: { ...workspace[entry.account.id], evidence: next, updates: [update, ...entry.updates].slice(0, 10) },
  };
}
