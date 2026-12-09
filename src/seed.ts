import type { Account, Evidence } from './workbench';

const unknown: Evidence = {
  adoption: null,
  previousAdoption: null,
  reporting: 'not-recorded',
  support: 'unknown',
  sponsor: 'unknown',
  budget: 'unknown',
  note: '',
};

export const accounts: readonly Account[] = [
  {
    id: 'atlas', name: 'Atlas', annualValue: 100_000, daysToRenewal: 45, owner: 'Maya Chen',
    evidence: { ...unknown, adoption: 85, reporting: 'reported', support: 'none', sponsor: 'positive' },
  },
  {
    id: 'beacon', name: 'Beacon', annualValue: 18_000, daysToRenewal: 14, owner: 'Jordan Lee',
    evidence: { ...unknown, adoption: 20, previousAdoption: 70, reporting: 'reported', sponsor: 'unreachable' },
  },
  {
    id: 'cove', name: 'Cove', annualValue: 80_000, daysToRenewal: 21, owner: 'Maya Chen',
    evidence: { ...unknown, adoption: 80, reporting: 'reported', support: 'critical', sponsor: 'positive' },
  },
  {
    id: 'drift', name: 'Drift', annualValue: 40_000, daysToRenewal: 30, owner: 'Sam Rivera',
    evidence: { ...unknown, reporting: 'failed' },
  },
  {
    id: 'ember', name: 'Ember', annualValue: 55_000, daysToRenewal: 7, owner: 'Jordan Lee',
    evidence: {
      ...unknown,
      adoption: 35,
      reporting: 'reported',
      budget: 'pending',
      note: 'At the start of the sample week, the sponsor said budget approval was pending.',
    },
  },
  {
    id: 'field', name: 'Field', annualValue: 25_000, daysToRenewal: 60, owner: 'Sam Rivera',
    evidence: { ...unknown, adoption: 65, reporting: 'reported', support: 'resolved', sponsor: 'positive' },
  },
];
