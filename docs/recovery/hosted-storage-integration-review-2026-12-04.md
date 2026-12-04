# Hosted cloud recovery integration — review only (4 December 2026)

Evidence: paired isolated database and Storage archive run 46676331979; hosted empty target preflight run 47322812533. Neither proves a real hosted restore. Keep release gate NO_GO.

The orchestrator composes the pinned encrypted archive reader, recovery-only SQL catalog inspection, bounded Storage API and checksum engine. Tests use fake process and HTTP adapters; no real payloads, secrets or destination writes in PR CI. All modules are libraries, not an executable workflow.

## Remaining operational prerequisites

- Independently verify current free-tier capacity including storage, database, egress and runner usage; no paid resources.
- Approve a private isolated cloud runner and destination-only Storage secret. Never use source credentials for destination or real records in public synthetic CI.
- Pin the exact paired database archive marker and Storage manifest; re-verify their digests and metadata match. Evidence booleans supplied to libraries are not independent attestation.
- Review compatible application schema/data, managed Auth records and role/grant migration separately. Do not replace managed schemas from raw dump or import live sessions, external integration credentials, jobs or delivery settings. Quarantine application data before exposing it.
- Provision private buckets with reviewed configuration on recovery only, preserve quarantine, and establish ownership/content metadata reconciliation plan. Current byte adapter uses generic content type and does not restore ownership or original metadata. It refuses existing objects and oversized objects; partial restore requires manual review, not overwrite or deletion.
- Review an authorized private entrypoint that establishes evidence from real checks, rather than setting booleans unconditionally. No executable live workflow is included here.
- Verify restored bytes, ownership/metadata, application database, Auth with synthetic accounts, effective role grants and RLS. Record sanitized evidence only. Keep production unchanged and no release until separate approval.

The recovery CI can pass while other repository CI fails. At commit 50a3f60feaf1286c51db1a7f98a449e0a3e27962, recovery identity tests passed 26/26; Preview and Teacher isolated CI reported TypeScript errors in existing student/result files. Those areas are outside this recovery-only change.
