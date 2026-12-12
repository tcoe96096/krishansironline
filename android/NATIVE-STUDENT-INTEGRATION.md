# Native student debug integration status

The global mobile design debug workflow enables the existing student sign-in, result access, exam resume/start and now the RLS-protected notification inbox on Android and iOS. This is an authorized development channel, not public release approval. Missing or malformed browser-public Supabase configuration now fails this branch's build instead of producing a disconnected artifact. No private key, service role, database mutation or RLS change is introduced.

The Settings screen reports which adapters are configured. Compilation, Android lint/unit tests and iOS simulator launch do not establish real-account end-to-end validation. Use only an authorized test account to validate sign-in, exam start/resume/submission, results, authorized material export, notification receipt and in-app alerts. Do not create or mutate production student records merely to test these features without an approved test account.

Still gated: verified Google callback and registration, automatic password reset, OS push delivery, permanent signing and public release. The iOS debug artifact is simulator-only. No teacher portal changes.
