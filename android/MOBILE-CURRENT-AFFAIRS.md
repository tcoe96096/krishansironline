# Mobile Current Affairs feed (review-only)
Generate after the existing website build: python3 scripts/generate_mobile_current_affairs.py --output dist/mobile-data/current-affairs
Fixture tests: python3 scripts/generate_mobile_current_affairs.py --self-test
Proposed paths: /mobile-data/current-affairs/index.json and /mobile-data/current-affairs/YYYY-MM.json.
One source archive, one-year inclusive IST retention, no images, no extra database or scheduler. Reviewed items take precedence over duplicate automatic entries. Only available source languages are exported. Before deployment test against the full current main archive, then integrate into the existing Pages workflow. Native reader, cache expiry, GK practice questions and live feed publishing remain pending. No production changes.
