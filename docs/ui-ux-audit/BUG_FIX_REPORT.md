# UI rework: bugs, causes and fixes

Updated 31 October 2026. Feature branch: codex/ui-ux-upgrade. The first implementation was published as fb0adaa; the follow-up described below is local pending review.

| Bug | Confirmed reason | Fix | Verification |
|---|---|---|---|
| Permission prompts counted as tab switches | Monitoring ran before the student completed assessment entry; native focus changes could be confused with departures. | Start monitoring after entry; count document visibility departures once; ignore native blur. | Automated permission/visibility lifecycle test. Real OS picker and separate secure popup still require manual verification. |
| Assessment could appear frozen after an overlay closed | Dialog background inertness/scroll ownership and nested focus restoration could outlive the active dialog. | Central layer stack, cleanup for either close order, safe focus restoration, inert exiting content and cancelled presence timers on reversal. | Nested dialog tests, browser focus checks, and 12 rapid mobile drawer open/Escape cycles. This confirms the repaired overlay cause; it cannot rule out unrelated device/compiler freezes. |
| Random clicks showed copy/paste-disabled notifications | Clipboard restrictions covered pointer/focus gestures instead of actual clipboard operations. | Restrict the guard to clipboard commands/events and clean up listeners. | Test verifies clicks, drag/drop, context menu and focus are not clipboard violations. |
| Repeated Next clicks could skip a question | Multiple asynchronous saves shared the same old question state; each completion could advance the index. | One shared exclusive action gate covers Previous, Next, question jumps, segment changes and submit-dialog entry. Expose pending state without removing keyboard focus. Remove redundant segment-submit save before the guarded transition. | Delayed-save browser fixture: forced repeated Next stayed on question 1 while pending, then advanced to question 2 only. Regression test verifies overlap suppression and unlock after rejection. |
| Group membership failure was reported as success | A failed members response only logged an error, then showed success and navigated away. | Keep the form open with a persistent error. Retain a newly created group ID so retry updates that group rather than creating a duplicate. | Failure/retry fixture: one create request, two membership attempts. Real local UI/API/database create/add/edit/remove flow also passed. |
| Group selection lists stacked on desktop | Transfer controls had no dedicated three-track layout. | Equal available/selected columns with arrows between them; stack on phones with vertical arrows. Native checkbox labels and distinct search names. | Desktop/mobile layout, transfers in both directions and real persisted membership checks. |
| Back button occupied a separate row | Return navigation lived in separate page toolbars. | Explicit PageContent backAction slot aligns Back to the title's right. Keep workflow-step Back controls in their forms. | 35 affected normal routes at 320px and 1440px: no overlap, matching vertical centers and no page overflow. |
| Oversized headings consumed space | Shared heading defaults were 26–32px / 24px / 20px. | Compact shared defaults: 20px / 18px / 16px. | Browser computed sizes and route layout checks. |
| Dialog/select/field keyboard inconsistencies | Duplicated key handlers, unstable focus restoration, missing feedback associations and mixed selection semantics. | Single key handler, valid active-option IDs, associated feedback context, stable confirmation identity/cancellation and explicit selected state. | Shared interaction fixture, automated checks and representative dialogs. |
| Mouse-only pane resizing | Separate document mouse listeners lacked a common cancellation and keyboard contract. | Shared pointer capture/RAF separator with keyboard bounds and cancellation cleanup. | Browser pointer drag and keyboard bounds; touch event cancellation simulated in tests where applicable. |

## Additional authoring and participant fixes

- Segment summaries showed zero MCQs after expansion because the detail response omitted the list-count aliases. Counts now prefer the loaded question arrays, then fall back to summary counts. Real API check confirms 0 coding / 3 MCQ.
- The question picker had unassociated filter labels and unnamed question checkboxes. Four filters now use FieldGroup; checkbox, score-override switch and mark inputs have question-specific names. The shared Switch accepts an explicit aria-label without adding visible table clutter.
- Time extension rebuilt the page via a loading refresh and removed its focus-return target. Refreshing participant rows in place preserves the trigger. Real API/SQL checks confirm two five-minute extensions changed overall time from 3600 to 4200 seconds while segment time stayed 3600; focus returned to Extend overall time. Attempt selectors now have user-specific accessible names.
- Real question picker empty/populated states at 390px dark: axe reported no violations or incompletes; Escape restored Add Question and released scroll lock.
- Conditional ledger currently records 40 checks across 22 named route/state pairs, with no reported axe violations or overflow. This is broader coverage, not exhaustive state sign-off. Incomplete contrast checks are retained for manual interpretation. The inline section audit stalled once in an old tab, then passed in a fresh tab; the stalled run is not counted as a pass.

## Real local workflow evidence

The real backend used a fresh isolated lnd_ui_qa database on loopback, with synthetic QA users. The main demo database was not used for these writes. Email is captured by the existing fixture service; no cloud upload or remote code execution was tested.

- Group: create → add QA student → save → list shows 1 member → edit/remove → save → list and SQL show 0 members.
- Assessment: seeded three MCQs/configuration → student starts through UI → answers saved → navigation → page reload/resume → previous answer restored → submit → completed list → results show 3/3 and 100%.
- SQL confirms COMPLETED, score 3/3, 100%, passed, resume_count 1 and tab_switch_count 0.
- See after/live-workflow-checks.json, group-live-persisted.png and assessment-live-result.png.

## Verification boundaries

Automated route, contrast and axe checks supplement manual review; they do not establish full WCAG compliance. Actual browser zoom, NVDA, physical touch/mobile keyboards/safe areas, OS permission prompts, the separate secure popup, CPU traces, remote compiler, email delivery and cloud uploads are not verified by these fixtures. Exhaustive conditional states across every feature are not yet signed off. The full roadmap must not be marked complete on the strength of representative flows alone.
