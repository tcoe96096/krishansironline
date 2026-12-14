# Mobile Current Affairs feed (review-only)
Generate after the existing website build: python3 scripts/generate_mobile_current_affairs.py --output dist/mobile-data/current-affairs
Fixture tests: python3 scripts/generate_mobile_current_affairs.py --self-test
Proposed paths: /mobile-data/current-affairs/index.json and /mobile-data/current-affairs/YYYY-MM.json.
One source archive, one-year inclusive IST retention, no images, no extra database or scheduler. Reviewed items take precedence over duplicate automatic entries. Only available source languages are exported. Before deployment test against the full current main archive, then integrate into the existing Pages workflow. Native reader and bounded in-memory cache are implemented on the feature branch. Full main-archive verification, GK practice questions and live feed publishing remain pending. No production changes.

Native read-only client and archive UI are integrated with a fixed HTTPS origin, validated index/month paths, date retention, counts, language availability and source links. Mock tests and Python generator fixture validation run in branch CI. Live publishing and full real-archive verification remain pending. No production modifications.

Native GK screen is integrated with optional feed injection, rolling archive display, month navigation, category filter, search, Hindi/English fallback, 20-item pagination, expansion and verified HTTPS source link opening. No images or persistent cache. Default build remains disconnected until feed generation against actual website archive and controlled publication are verified. This is UI integration only; no live requests or website changes.

Pages build integration is prepared on the mobile feature branch, off unless KSOL_MOBILE_CURRENT_AFFAIRS_ENABLED=true. Existing Pages schedule and source archive are reused; no second scheduler/database. Independent read-only Ubuntu CI generates and validates the full branch archive against native bounds and uploads a three-day review artifact, without deploying. Preliminary archive inspection found 31 reviewed and 7,851 automatic rows with basic required fields; actual filtered/deduplicated counts must come from CI. Enable only after full main archive and live endpoint verification. No production deployment or repo variable change in this commit.


## Native reader request cache
The shared current-affairs client now keeps only a short-lived in-memory cache: homepage headlines for 90 seconds, archive index and one selected month for four minutes. It does not persist full article payloads, uses no student credentials, and retains at most one month in memory. The home and archive refresh controls explicitly invalidate this cache. Fixture tests verify repeat reads are served from cache and explicit refresh fetches fresh public data. This reduces repeated polling without changing the website feed, publication schedule, or enabling any production student feature.
