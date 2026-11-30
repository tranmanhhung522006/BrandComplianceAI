# Final iteration: Midterm continuity
Retains four-stage Maker–AI–Checker–Admin flow, three checks, immutable versions and existing six core modules. Enterprise route is retained for backwards compatibility but removed from navigation.
- Integrated previews, annotation and comparisons in existing review/asset pages; revision checklist compares advisory scores, not confirmed remediation.
- Deadline filter and estimated queue age; configurable SLA and escalation remain follow-up.
- Policy impact remains source snapshot comparison, not semantic policy diff.
- Release evidence and file verification are manual supporting checks; no new approval transition.
- Evaluation lab records observed A01–A10 results manually in browser session, calculates agreement, exports CSV; no synthetic results, no automatic test execution.
- Evidence verification v3.1 checks literal quotes against UTF-8 TXT/Markdown from storage, checks recorded hash where available, downgrades unsupported FAIL to human review. PDF/DOCX extraction, vector RAG, automatic visual region detection and persisted automated evaluation remain follow-up; full source files still provided to model as before.
- CSS motion uses reduced-motion preference, no animation dependencies.
- Production validation: separate Maker/Checker/Admin accounts; upload, score, review, reject/resubmit, release; verify old sessions cannot cross accounts; inspect cache; test artwork preview and PDF report. No database migration in this iteration.
