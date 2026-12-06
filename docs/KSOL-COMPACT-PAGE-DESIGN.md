# KSOL Compact Page Design Standard

Status: Required for new public pages and future redesigns.
Approved: 2026-12-06.

## Layout
- Reuse the shared global header, footer, and navigation. Each page has one meaningful visible H1 in the compact PageHeaderBanner (or a single equivalent heading if a functional screen needs a custom header).
- Do not duplicate the page name in a large hero, breadcrumb, badge, subtitle, or another content heading. Keep distinct functional section headings when needed.
- Place useful content, search, filters and actions directly after the title. Do not add decorative intro panels or empty spacer rows. Keep existing disclosures, accessibility labels and essential guidance.
- Use ksol-page-content and ksol-page-stack from src/index.css. Page vertical padding is 8–14px at normal viewport widths; use approximately 8–12px gaps between related controls and adequate space inside text and interactive targets. Avoid large top margins, fixed-height title banners, and excessive nested padding. Allow wrapping and readable line lengths; do not shrink touch targets to save space.
- Use the current Royal Purple / Orange / Light Lavender palette with the shared --ksol-* design tokens. Keep white reading surfaces and sufficient text contrast. Do not revert to outdated templates.
- Use responsive mobile-first layout, avoid horizontal overflow and unnecessary motion, and support reduced-motion preferences and keyboard navigation.
- Each navigation item or sub-item must open its own relevant content view. Do not repeat complete content from separate pages.
- Preserve existing background artwork, posters, PPTs, results, documents, logos, image ratios and QR codes unless explicitly asked to modify them.
- Do not change business logic, exam timing, authentication, data or access control for cosmetic work. Keep document viewers, actual exam interfaces, generated PDF artwork, admin workspaces and accessibility requirements appropriately scoped; use compact styling only where suitable.
- In visual-editor-generated pages, use compact templates and page-specific controls rather than restoring legacy banners. Preserve intentionally designed custom artwork and content.

## Developer example

```tsx
<div>
  <PageHeaderBanner
    titleEn="Study Materials"
    titleHi="अध्ययन सामग्री"
    icon={BookOpen}
    onBackHome={() => navigateTo('home')}
  />
  <section className="ksol-page-content ksol-page-stack">
    {/* Search, filters and actual page content */}
  </section>
</div>
```

## Review before publishing
Confirm one clear heading, no repeated introduction, minimal initial whitespace, mobile and desktop fit, usable controls, both language modes, intact links and assets, and no changes to exam or access-control logic. New pages should use the reusable compact layout rather than copying old page code.
