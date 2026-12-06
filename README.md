<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/4f6a6947-8605-419c-ab2a-6acf537fc31f

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`


## KSOL UI development standard

All new and modified public learning pages must follow the [Compact Page Design Standard](docs/KSOL-COMPACT-PAGE-DESIGN.md). Reuse `PageHeaderBanner` and shared `ksol-page-content` / `ksol-page-stack` utilities rather than recreating legacy hero banners.
