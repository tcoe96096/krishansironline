# Mobile Current Affairs feed (review-only)
Generate after the existing website build: python3 scripts/generate_mobile_current_affairs.py --output dist/mobile-data/current-affairs
Fixture tests: python3 scripts/generate_mobile_current_affairs.py --self-test
Proposed paths: /mobile-data/current-affairs/index.json and /mobile-data/current-affairs/YYYY-MM.json.
One source archive, one-year inclusive IST retention, no images, no extra database or scheduler. Reviewed items take precedence over duplicate automatic entries. Only available source languages are exported. Before deployment test against the full current main archive, then integrate into the existing Pages workflow. Native reader, cache expiry, GK practice questions and live feed publishing remain pending. No production changes.

Native read-only client added with fixed HTTPS origin, validated index/month paths and date retention, counts, language availability and source links. Mock tests and Python generator fixture test step added to branch-only CI. Live publishing, native UI binding, cache and real archive verification remain pending. No production modifications.

Native GK screen added with optional feed injection, rolling archive display, month navigation, category filter, search, Hindi/English fallback, 20-item pagination, expansion and verified HTTPS source link opening. No images or persistent cache. Default build remains disconnected until feed generation against actual website archive and controlled publication are verified. This is UI integration only; no live requests or website changes.
