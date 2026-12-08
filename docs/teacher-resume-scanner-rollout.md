# Teacher resume scanner rollout

- The database scanner allowlist is empty by default. Only an individually approved dedicated account can read pending private resume bytes or write scan results. It cannot approve teachers or mark documents verified.
- Run the worker on an isolated trusted Linux worker with ClamAV and fresh official definitions; no file contents, user names, paths or credentials are logged. Default mode is self-test only. Do not use the service-role key.
- Before activating uploads: owner approves the dedicated scanner account, trusted runtime and processing of private resumes; configure KSOL_SCANNER_PUBLISHABLE_KEY, KSOL_SCANNER_EMAIL, KSOL_SCANNER_PASSWORD in secret storage; execute clean/EICAR self-test, verify scanner authorization, test actual quarantine/read and clean/flagged cases; implement Super Admin-only clean-document review and independent verification. Do not store credentials in GitHub code, artifacts or public logs.
- Set KSOL_SCANNER_MODE=production only after all gates pass. Run periodically on the approved isolated worker. A scan error, detection, or absent scan is not a verified document. The worker never approves applications.
- Resume upload frontend and server flags remain false. No new scheduled jobs or credentials are created by this change.
