export const SAMPLE_DAY = '2026-12-08';
export const INTERVENTION_LIMIT = 2;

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
};

export const attentionLabels = {
  intervene: 'Act now',
  verify: 'Verify evidence',
  monitor: 'Monitor',
} as const;

export const actionLabels = {
  budget: 'Confirm the budget approval path',
  support: 'Escalate the critical support issue',
  sponsor: 'Reconnect with the sponsor',
  adoption: 'Run an adoption recovery session',
  renewal: 'Schedule a renewal check-in',
  data: 'Restore and validate usage reporting',
  sentiment: 'Confirm the sponsor’s position',
  context: 'Gather missing account context',
} as const;

type Attention = keyof typeof attentionLabels;
export type Action = keyof typeof actionLabels;
export type PlanKind = 'intervention' | 'information';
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

export function assess(account: Account, evidence: Evidence): Assessment {
  const { daysToRenewal } = account;
  const { adoption, previousAdoption, support, sponsor, budget } = evidence;
  const declining = adoption !== null && previousAdoption !== null && previousAdoption - adoption >= 25;
  const lowAdoption = adoption !== null && adoption < 40;
  const adoptionRisk = declining || lowAdoption;
  const critical = support === 'critical';
  const sponsorRisk = sponsor === 'unreachable' || sponsor === 'concerned';
  const verifiedConcern = critical || sponsorRisk || adoptionRisk || budget === 'pending' || support === 'open';
  let conflict: string | undefined;
  if (critical && adoption !== null && adoption >= 65) {
    conflict = sponsor === 'positive'
      ? 'Strong adoption and a positive sponsor coexist with a critical support issue.'
      : 'Strong adoption coexists with a critical support issue.';
  } else if (sponsor === 'positive' && (critical || adoptionRisk)) {
    conflict = 'Positive sponsor sentiment coexists with an independent concern.';
  }

  let concern: Pick<Assessment, 'reason' | 'hypothesis' | 'action'>;
  if (critical) {
    concern = {
      reason: 'Critical support issue',
      hypothesis: 'The unresolved issue could delay renewal. Confirm the blocker, owner and recovery timing with support.',
      action: 'support',
    };
  } else if (budget === 'pending') {
    concern = {
      reason: 'Budget approval pending',
      hypothesis: 'The approval timeline could miss renewal. Verify the approver, decision date and next step.',
      action: 'budget',
    };
  } else if (sponsorRisk) {
    concern = {
      reason: sponsor === 'unreachable' ? 'Sponsor unreachable' : 'Sponsor raised a concern',
      hypothesis: 'The team may lack alignment on renewal. Reconnect with the sponsor and ask what is blocking a decision.',
      action: 'sponsor',
    };
  } else if (adoptionRisk) {
    concern = {
      reason: declining ? 'Adoption fell sharply' : 'Low reported adoption',
      hypothesis: 'The team may be struggling to adopt a core workflow. Confirm the cause before proposing training or process changes.',
      action: 'adoption',
    };
  } else {
    concern = {
      reason: support === 'open' ? 'Open support issue' : 'No urgent concern in the supplied evidence',
      hypothesis: 'A routine renewal check can confirm timing and surface concerns that the available evidence misses.',
      action: 'renewal',
    };
  }

  if (verifiedConcern && daysToRenewal <= 7) {
    return { ...concern, attention: 'intervene', priority: 0, conflict };
  }
  if (critical && daysToRenewal <= 30) {
    return { ...concern, attention: 'intervene', priority: 1, conflict };
  }
  if ((sponsorRisk || adoptionRisk || budget === 'pending') && daysToRenewal <= 14) {
    return { ...concern, attention: 'intervene', priority: 2, conflict };
  }
  if (adoption === null || sponsor === 'unknown') {
    const verifyUsage = adoption === null;
    return {
      attention: 'verify',
      priority: 3,
      reason: verifyUsage
        ? (evidence.reporting === 'failed' ? 'Usage reporting failed' : 'Usage is missing')
        : 'Sponsor sentiment is missing',
      hypothesis: verifyUsage
        ? 'The latest report may be missing or unreliable. Verify coverage before making an adoption judgment.'
        : 'The sponsor’s position is unconfirmed. Ask the account owner for a recent update.',
      action: verifyUsage ? 'data' : 'sentiment',
      conflict,
    };
  }
  return { ...concern, attention: 'monitor', priority: 4, conflict };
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
  if (evidence.adoption === null) return 'Unknown';
  return evidence.previousAdoption === null
    ? evidence.adoption + '%'
    : evidence.previousAdoption + '% → ' + evidence.adoption + '%';
}

export function evidenceSnapshot(account: Account, evidence: Evidence) {
  const usage = evidence.adoption === null
    ? 'Adoption unknown · ' + reportingLabels[evidence.reporting]
    : 'Weekly adoption · ' + adoptionText(evidence);
  const facts = [
    'Renews ' + displayDate(dateOnSample(account.daysToRenewal)) + ' · ' + account.daysToRenewal + ' days from sample day',
    usage,
    'Support · ' + supportLabels[evidence.support],
    'Sponsor · ' + sponsorLabels[evidence.sponsor],
    'Budget · ' + budgetLabels[evidence.budget],
  ];
  return evidence.note ? [...facts, 'Evidence note · ' + evidence.note] : facts;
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

export function interventionRecommendations(queue: readonly QueueEntry[], state: Workspace) {
  return queue.filter((entry) => entry.assessment.attention === 'intervene' && entry.plan?.kind !== 'intervention')
    .slice(0, Math.max(0, INTERVENTION_LIMIT - usedSlots(state)));
}

export function availableActions(kind: PlanKind, assessment: Assessment): Action[] {
  if (kind === 'information') return ['data', 'sentiment', 'context'];
  const general: Action[] = ['renewal', 'support', 'sponsor', 'adoption', 'budget'];
  return general.includes(assessment.action)
    ? [assessment.action, ...general.filter((action) => action !== assessment.action)]
    : general;
}

export function validatePlan(draft: PlanDraft, entry: QueueEntry, state: Workspace): PlanErrors {
  const errors: PlanErrors = {};
  if (!draft.action || !availableActions(draft.kind, entry.assessment).includes(draft.action)) {
    errors.action = 'Choose an action for this type of follow-up.';
  }
  if (!draft.owner.trim() || draft.owner.trim().length > 80) errors.owner = 'Enter an owner name between 1 and 80 characters.';
  if (!isDate(draft.followUp)) {
    errors.followUp = 'Choose a follow-up date.';
  } else if (draft.followUp < SAMPLE_DAY || draft.followUp > dateOnSample(entry.account.daysToRenewal)) {
    errors.followUp = 'Choose a date from the sample day through the renewal date.';
  }
  if (draft.note.length > 500) errors.note = 'Keep the note within 500 characters.';
  if (draft.kind === 'intervention' && entry.plan?.kind !== 'intervention' && usedSlots(state) >= INTERVENTION_LIMIT) {
    errors.capacity = 'Both manager intervention slots are allocated. You can still request information.';
  }
  return errors;
}

function isDate(text: string) {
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
    hypothesis: sameDecision ? prior.hypothesis : entry.assessment.hypothesis,
    savedAt: sameDecision ? prior.savedAt : new Date().toISOString(),
  };
}

export function changesFrom(previous: Evidence, next: Evidence) {
  const changes: string[] = [];
  if (previous.adoption !== next.adoption || previous.previousAdoption !== next.previousAdoption ||
      previous.reporting !== next.reporting) {
    changes.push('Adoption: ' + adoptionText(previous) + ' → ' + adoptionText(next) +
      (next.adoption === null ? ' (' + reportingLabels[next.reporting] + ')' : ''));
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
