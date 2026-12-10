# Final iteration: Midterm continuity
Retains four-stage Maker–AI–Checker–Admin flow, three checks, immutable versions and existing six core modules. Enterprise route is retained for backwards compatibility but removed from navigation.
- Integrated previews, annotation and comparisons in existing review/asset pages; revision checklist compares advisory scores, not confirmed remediation.
- Deadline filter and estimated queue age; configurable SLA and escalation remain follow-up.
- Policy impact remains source snapshot comparison, not semantic policy diff.
- Release evidence remains available; manual Verify file UI is removed. SHA-256 integrity validation remains automatic during AI scoring and release; no new approval transition.
- Evaluation lab records observed A01–A10 results manually in browser session, calculates agreement, exports CSV; no synthetic results, no automatic test execution.
- Evidence verification v3.1 checks literal quotes against UTF-8 TXT/Markdown from storage, checks recorded hash where available, downgrades unsupported FAIL to human review. PDF/DOCX extraction, vector RAG, automatic visual region detection and persisted automated evaluation remain follow-up; full source files still provided to model as before.
- CSS motion uses reduced-motion preference, no animation dependencies.
- Production validation: separate Maker/Checker/Admin accounts; upload, score, review, reject/resubmit, release; verify old sessions cannot cross accounts; inspect cache; test artwork preview and PDF report. No database migration in this iteration.

- Scoring rubric 5.1: independent second-pass assessment covers every eligible decisive or potential-violation category in a single bounded additional request. Agreement and verified evidence are required for definitive scores; disagreements remain advisory. No historical scores are rewritten, and actual accuracy requires labelled-artwork evaluation.

- Rubric 5.2: check policy applicability and conditional triggers before judging conformity; verified NOT_APPLICABLE maps to 85 within the existing advisory PASS band. GPT-6.2 scoring explicitly uses high reasoning and original image detail. The second request verifies the draft against original evidence, repairs citation-only errors when verdict bands agree, retains concrete conflicting findings and does not fabricate unavailable brand references. Historical results and role workflow are unchanged. Accuracy requires real labelled-artwork evaluation.

- A scope-only review can be resolved when both passes inspect a readable artwork, the verifier establishes a non-trigger finding and explicitly cites the exact conditional policy clause. Unreadable evidence, a suspected violation, unverified correction and a genuinely conflicting definitive band remain subject to human review. Short extracted policies are included verbatim as additional grounding alongside the original policy file.
