# Customer Renewal Workbench

A customer success manager can scan renewal evidence, allocate two intervention slots for the sample week, and give the account owner a clear next step with a follow-up date.

[Open the public prototype](https://kallaslima.github.io/customer-renewal-workbench/)

The buyer is the Head of Customer Success at a fictional B2B subscription business. The manager normally pieces together renewal dates, usage and support from separate spreadsheets. The workbench puts those facts beside sponsor and budget signals, a working hypothesis, and the plan the manager records. The account owner’s follow-up is simulated in the same app.

## Try the reviewer path

Open the deployed app in a fresh browser. The sample day is December 8, 2026. All dates are relative to that sample, including on a later visit. Weekly adoption is the share of licensed users active that week.

1. Start with **Cove**. It has 80% adoption and a positive sponsor alongside one critical open support issue. With 21 days to renewal, the queue recommends escalating that issue. The working hypothesis is that it could delay renewal.
2. Open **Drift**. Its usage reporting failed and sponsor sentiment is unknown. Both gaps remain visible. Use **Request information** to assign a reporting check to the owner without taking a manager slot.
3. Return to **Cove** and click **Plan intervention**. Try saving with the follow-up date blank. Then keep the suggested support action, add a follow-up such as December 10 and save. The plan, owner and date appear next to the live evidence. The capacity display changes to **1 of 2 allocated**. Reload and expand **Evidence when planned** to see the preserved snapshot.
4. On Cove, choose **Update signals**, set **Support status** to **Issue resolved**, and save. Attention changes from **Act now** to **Monitor**. Reload again and confirm the current signal, the change history and the evidence captured with the plan are still available. **Simulate owner follow-up** records completion without outreach.
5. Record Ember’s budget follow-up to fill the second slot. Open Beacon to see the capacity message. Search for a nonexistent account to see the no-match state, then use **Clear filters** to recover.

The editors open inside the account pane. **Account details**, **Cancel**, and **Escape** return to the details and restore focus. The page keeps its scroll position when the focus target is visible. An offscreen target is brought just into view. Interface animations respect the browser’s reduced-motion setting.

## How the two slots are allocated

The six fictional sample accounts represent competing decisions in a larger portfolio. The workbench keeps annual contract value visible and orders by explicit attention rules.

| Priority | Rule |
| --- | --- |
| First | Renewal in 7 days or less, with at least one observed concern. |
| Second | Critical unresolved support issue and renewal in 30 days or less. |
| Third | Renewal in 14 days or less with sponsor trouble, pending budget, reported adoption below 40%, or a drop of at least 25 percentage points. |
| Verify evidence | No intervention rule matched and current adoption or sponsor sentiment is missing. |
| Monitor | The remaining accounts. Future or weaker concerns can still be visible here. |

Within a priority group, nearer renewal comes first, then account name for a stable tie. These cutoffs are demo policy, not calibrated predictions. Ember ranks first because its renewal is 7 days away and the sponsor reports pending budget approval. Cove comes next because a critical support escalation gives the manager an actionable path. Beacon is still flagged, with a steep usage decline and an unreachable sponsor. Atlas has the largest contract, with no immediate concern in the sample evidence.

Recommendations leave the choice with the manager. The editor offers actions supported by the current evidence and a general renewal check-in. A saved action remains available when editing its schedule or owner. A recorded intervention uses one of this week’s two slots, including after simulated completion. An information request is delegated to the account owner and uses no slot. There is one current plan per account. If information is still missing after owner follow-up, the manager can record a fresh request. A scheduled information request can be promoted to an intervention when an appropriate action is identified. A completed intervention remains in the sample week.

A signal is an observed fact, the hypothesis is an explanation to verify, and a plan is the action, owner and due date the manager selects. Unknown usage remains distinct from reported 0%. A known previous adoption percentage stays visible when the current report is missing. High adoption or positive feedback cannot cancel a critical support signal.

## Success to measure

Measure the share of accounts entering the **Act now** queue with a documented evidence-backed intervention and a named owner before renewal. Count an account once per renewal cycle. Use all accounts that enter Act now in that cycle as the denominator and count those with a specific action and follow-up due by renewal as the numerator. Track first flag date, time to assigned action and observed follow-up in a pilot. The measure rewards timely coordination and depends on evidence coverage and the rule thresholds. It does not measure whether the intervention prevented churn.

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

React and TypeScript power one static page. Vite builds it for GitHub Pages. The domain module contains deterministic rules shared by the queue and editor validation. A versioned browser storage record holds the evidence edits, last 10 evidence changes per account, and the current plan including its decision-time evidence. An action change captures a new evidence snapshot. Editing the follow-up or recording a new signal preserves the existing snapshot. A browser with unavailable or unreadable storage can explore and edit in memory and sees a persistence warning. Unreadable saved data is preserved. Demo access needs no login, environment variables, or paid API.

## Read the source

- [App and save handlers](src/App.tsx) connect the queue and account pane to the rules. Start with `savePlan` or `saveEvidence` to trace a write.
- [Renewal rules](src/workbench.ts) define priority, remaining capacity, valid actions, and which evidence stays with a plan. The priority guide reads its cutoffs from the same policy.
- [Account details](src/AccountDetails.tsx) and [editors](src/editors.tsx) show the current evidence, past decisions, and forms. [Inline editor navigation](src/useInlineEditor.ts) manages focus and scroll when the pane changes.
- [Workspace persistence](src/useWorkspace.ts) reads and writes browser storage with the [versioned codec](src/storage.ts). [The tests](tests/workbench.test.ts) show the policy boundaries and how saved plans survive evidence updates.

## Verification and limits

The workflow runs tests, type checking, and a production build on pull requests to `main`. Type checking flags unused declarations and parameters. Pushes to `main` and manual runs use the Pages publish path.

- The automated suite covers the six-account ordering, two-slot policy, unknown versus reported zero usage, conflicting evidence, inclusive timing and adoption boundaries, evidence-based action choices, required plan fields, resolution-driven attention changes, and persistence format.
- The signed-out Chromium check on the public deployment covered the Cove and Drift comparison, the missing-date error, saving and reloading a plan, resolving the critical issue, the simulated owner follow-up, the two-slot limit and clearing an empty search. A local 390px viewport check exercised the narrow layout and keyboard account selection.
- Firefox and Safari were not manually tested. This is a single-browser, fixed-week simulation. Cross-device persistence, simultaneous writers, auth, real notifications, usage and support integrations, a churn model and bulk CRM work are outside scope. The sample does not establish causality, business impact or recommended policy for a real portfolio. With a customer pilot, the next step would be to test the rules against real account histories and review disagreements with CSMs before automating triage.

## AI assistance

Codex assisted with the React and TypeScript implementation, the rules and storage tests, and browser verification. An AI-generated interface reference informed the working layout. The application itself uses explainable rules. The deployed demo uses no model, external API, or predictions.
