# Public result QR verification — production implementation contract (not active)

Owner decisions: retain both QR and Code 128 on the official score card; remove duplicate verification from attempt history; show scores directly after server grading; only the official score-card PDF is downloadable. Public QR verification may show full student name and marks with appropriate student/guardian authorization. No paid service, no Preview release, no changes to old issued PDF bytes.

## Production preflight findings
- Existing private.ksol_result_release stores recipient, version, current state, PDF SHA-256 and private object key, but no immutable display snapshot or public token column.
- Existing renderer encodes the generic private Results URL, not a report-specific credential. Code 128 is a truncated attempt reference, not a secret.
- Do not derive public marks from mutable profile or current latest-five attempts: they may differ from the issued PDF.
- Do not treat account registration or competitive category as proof of adulthood or consent.

## Implementation contract
1. At official generation, bind a cryptographically random 256-bit token to attempt, version and exact immutable limited display snapshot of the same five (or fewer) examinations rendered in the PDF. Store only a token digest in a private table; never use barcode or attempt UUID as the access credential. Embed the token in a first-party verification URL fragment so it is not sent as a query parameter to the static host. Never include personal data in the QR itself.
2. Keep public disclosure disabled until documented per-document authorization from an eligible adult student or verified guardian of a minor exists. Unknown age/guardian status fails closed. Support withdrawal and revocation without deleting old private PDFs. Token validity must be tied to the current released version and SHA-256. A generic non-identifying result status may be considered separately; never label an unissued preview as verified.
3. Expose a narrowly scoped server endpoint accepting only the opaque token, optionally a client-computed SHA-256 for exact PDF verification. Return only approved student name, examination title(s), date(s), marks, percentages, report reference and document status. Never return recipient ID, contact, address, roll, school, answers, storage key or private PDF. Enforce bounded request sizes, rate limiting, cache-control no-store and generic unavailable responses. No directory/list/search endpoints.
4. First-party page: Purple/Orange, noindex/nofollow, no-referrer, no third-party analytics/scripts, clear invalid/revoked state, explicit distinction between issued record verification and exact-byte PDF verification. Keep private download RPC and storage policies unchanged.
5. Keep both printed codes. Existing PDFs retain their original private QR and unchanged digest; never silently regenerate under the same version. New official versions with public verification use the new token QR. Private cumulative preview must not be represented as an issued document.
6. Before activation: verify exact snapshot-to-PDF binding, public token entropy, consent and withdrawal, revoked/old version denial, unauthenticated private file denial, altered PDF rejection, cross-account denial, and no data exposure from guesses or search. Apply additive production changes only after reviewed implementation; keep existing release workflow operational. No destructive SQL.

Current state: design contract only. No public data endpoint, consent table, token issuance, renderer change or activation is included in this file.
