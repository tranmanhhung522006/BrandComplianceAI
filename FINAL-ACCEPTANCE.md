# Final release acceptance
AI v5 uses bounded local lexical retrieval (not vector RAG), high-detail image inputs and structured region-level observations with suggested actions. Full policy remains attached. At most one independent recheck per scoring attempt, one selected uncertain check; set AI_SELECTIVE_RECHECK=false to disable. Recheck cannot promote ambiguous results to definitive outcomes; disagreements and unavailable verification route to human review. No new schema or infrastructure. Actual input/output token totals are summed when available; unknown on provider errors. PDF scan OCR, precise pixel measurements, legal interpretation, live model accuracy and real production tests are not established.

## Acceptance steps (run in production-like test campaign, never fabricate results)
- Verify single System Owner configuration and SSO; Maker/Checker cannot create campaign; Admin owner cannot create asset; permissions scoped to campaign; self-review and unauthorized API denied.
- Use three separate accounts. Hide campaign as one account; verify other accounts and workflow queues unchanged. Unhide; Archive/Restore as campaign Owner.
- Upload compliant and violating artwork, verify scoring job, source document version, quotes, actual model/prompt version; check region and suggested action.
- Reject v1, upload v2, approve as Checker, release as Admin; verify immutable v1, audit and export.
- Test missing policy, unreadable scan, source mismatch, provider failure and retry.
- A01–A10: record expected result before running, asset version, policy hash, observed scores, exact agreement, false pass/fail, unsupported/unverified fails, latency and tokens. Repeat same input to assess stability; export Evaluation Lab CSV. Do not treat synthetic unit tests as AI accuracy.
- Verify iNET and Railway deploy commit, smoke tests, responsive desktop/mobile; update report and screenshots. 
- Freeze features once acceptance passes; no further modules.

## Workflow regression checks
- Assigned Checker alone can review or annotate; unassigned reviews are open to eligible Checkers. Removing or changing an assigned Checker clears pending assignments.
- Every AI check needs a recorded decision; accepting a fail cannot accompany approval unless explicitly overridden to pass with justification.
- Maker or campaign Admin/Owner can recover DRAFT scoring; failed jobs retry with the existing limit rather than create a replacement job. Checker cannot start/retry scoring.
- Refresh on Overview updates permissions after assignment; Workflow & Insights and AI Evaluation are reachable via navigation. Verify directory visibility and unauthorized direct API denial.
- Review and release transaction claims recheck campaign status and actor authorization. Test before/after archive, reassignment and concurrent actions.
