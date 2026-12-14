export type StudioTemplate = 'blank' | 'landing' | 'course' | 'article' | 'resources' | 'examguide' | 'noticeboard' | 'faqpage';
export type StudioTheme = 'original' | 'ocean' | 'forest' | 'sunset' | 'slate' | 'ruby' | 'indigo' | 'gold' | 'teal' | 'metallic';

export type StudioDraftPage = {
  id: string;
  slug: string;
  title: string;
  description: string;
  template: StudioTemplate;
  createdAt: string;
};

export const STUDIO_THEMES: Record<StudioTheme, { label: string; primary: string; accent: string; surface: string; variant?: 'metallic-3d' }> = {
  original: { label: 'Current KSOL – Purple Orange', primary: '#4c117e', accent: '#c44708', surface: '#f8f5fc' },
  ocean: { label: 'Ocean Blue', primary: '#155eaa', accent: '#0891b2', surface: '#eff8ff' },
  forest: { label: 'Forest Green', primary: '#166534', accent: '#65a30d', surface: '#f0fdf4' },
  sunset: { label: 'Sunset Coral', primary: '#9a3412', accent: '#ea580c', surface: '#fff7ed' },
  slate: { label: 'Modern Slate', primary: '#334155', accent: '#7c3aed', surface: '#f8fafc' },
  ruby: { label: 'Ruby Red', primary: '#9f1239', accent: '#dc2626', surface: '#fff1f2' },
  indigo: { label: 'Royal Indigo', primary: '#3730a3', accent: '#7c3aed', surface: '#eef2ff' },
  gold: { label: 'Academic Gold', primary: '#854d0e', accent: '#b45309', surface: '#fffbeb' },
  teal: { label: 'Emerald Teal', primary: '#115e59', accent: '#0f766e', surface: '#f0fdfa' },
  metallic: { label: 'KSOL Metallic Navy 3D', primary: '#102d54', accent: '#195ca5', surface: '#edf3fa', variant: 'metallic-3d' },
};

/** Theme-only styling shared by the Visual Editor Preview and published pages. */
export function studioPresetThemeCss(name: StudioTheme): string {
  const theme = STUDIO_THEMES[name];
  const variables = 'body{--studio-primary:' + theme.primary + ';--studio-accent:' + theme.accent + ';--studio-surface:' + theme.surface + ';}';
  if (theme.variant === 'metallic-3d') {
    return variables +
      'main{background-color:var(--studio-surface)!important;color:#102d54;}' +
      'main h1,main h2,main h3,main a{color:var(--studio-primary)!important;text-shadow:0 1px 0 rgba(255,255,255,.8);}' +
      'main button:not([data-visual-editor-ui]),main [data-builder-component-id="button"]{' +
        'position:relative;background:linear-gradient(180deg,#70a7da 0%,#3478b9 43%,#195ca5 52%,#173f70 100%)!important;' +
        'border:1px solid #427fb6!important;border-radius:8px!important;color:#fff!important;font-weight:750;' +
        'box-shadow:0 3px 0 #103b70,0 5px 10px rgba(16,45,84,.2),inset 0 1px 1px rgba(255,255,255,.62)!important;' +
        'transition:transform .16s ease,filter .16s ease,box-shadow .16s ease;}' +
      'main button:not([data-visual-editor-ui]):hover:not(:disabled),main [data-builder-component-id="button"]:hover{' +
        'filter:brightness(1.06);transform:translateY(-2px);box-shadow:0 5px 0 #103b70,0 8px 14px rgba(16,45,84,.22),inset 0 1px 1px rgba(255,255,255,.7)!important;}' +
      'main button:not([data-visual-editor-ui]):active:not(:disabled),main [data-builder-component-id="button"]:active{' +
        'transform:translateY(1px);box-shadow:inset 0 2px 4px rgba(0,20,50,.3)!important;}' +
      'main section[data-builder-component-id],main article[data-builder-component-id],main blockquote,main details{' +
        'border:1px solid var(--studio-accent)!important;border-radius:10px!important;' +
        'background:linear-gradient(145deg,#fff 0%,#f3f8fd 72%,#e7f0fa 100%);' +
        'box-shadow:0 5px 14px rgba(16,45,84,.13),inset 0 1px 1px rgba(255,255,255,.9)!important;}' +
      'main blockquote,main details{border-left:4px solid var(--studio-accent)!important;}' +
      'main table{border:1px solid #b9cce2;border-collapse:separate;border-spacing:0;border-radius:9px;overflow:hidden;}' +
      'main table th{background:linear-gradient(180deg,#70a7da 0%,#35699e 48%,#173e70 100%)!important;color:#fff!important;border-color:#8bb6dc!important;}' +
      'main table td{border-color:#d1deec!important;}' +
      'main hr{border-color:#9bb9d8!important;box-shadow:0 1px 0 rgba(255,255,255,.9);}' +
      'main :is(input,select,textarea):not([data-visual-editor-protected] *){border-color:#b4c9e0;border-radius:7px;background:linear-gradient(180deg,#fff,#f2f7fd);color:#183553;}';
  }
  return variables +
    'main h1,main h2,main h3,main a{color:var(--studio-primary)!important;}' +
    'main button:not([data-visual-editor-ui]),main [data-builder-component-id="button"]{background-color:var(--studio-primary)!important;}' +
    'main section[data-builder-component-id],main article[data-builder-component-id]{border-color:var(--studio-accent)!important;}' +
    'main blockquote,main details{border-left-color:var(--studio-accent)!important;}';
}

export type StudioColourPalette = { primary: string; accent: string; surface: string };
export function safeStudioPalette(value: unknown): StudioColourPalette | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Partial<StudioColourPalette>;
  const hex = (colour: unknown): colour is string => typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour);
  if (!hex(input.primary) || !hex(input.accent) || !hex(input.surface)) return null;
  return { primary: input.primary, accent: input.accent, surface: input.surface };
}

// Only validated hex values enter the stylesheet. Leave forms and protected controls alone.
export function studioCustomPaletteCss(value: unknown): string {
  const palette = safeStudioPalette(value);
  if (!palette) return '';
  return 'main{--studio-primary:' + palette.primary + ';--studio-accent:' + palette.accent + ';--studio-surface:' + palette.surface + ';background-color:var(--studio-surface);}' +
    'main :is(h1,h2,h3):not(form *,[data-visual-editor-protected] *){color:var(--studio-primary);}' +
    'main :is(section,article,blockquote,details)[data-builder-component-id]{border-color:var(--studio-accent);}';
}

export const STUDIO_FONT_FAMILIES = {
  system: 'system-ui, sans-serif',
  arial: 'Arial, sans-serif',
  serif: 'Georgia, serif',
  hindi: '"Noto Sans Devanagari", "Mangal", "Nirmala UI", sans-serif',
  mono: 'ui-monospace, Consolas, monospace',
} as const;

export type StudioTypography = {
  fontFamily?: keyof typeof STUDIO_FONT_FAMILIES;
  lineHeight?: number;
  letterSpacing?: number;
  fontStyle?: 'normal' | 'italic';
};

export function applyStudioTypography(node: HTMLElement, style: StudioTypography) {
  if (style.fontFamily && Object.prototype.hasOwnProperty.call(STUDIO_FONT_FAMILIES, style.fontFamily)) {
    node.style.fontFamily = STUDIO_FONT_FAMILIES[style.fontFamily];
  }
  if (typeof style.lineHeight === 'number' && Number.isFinite(style.lineHeight)) node.style.lineHeight = String(Math.max(1, Math.min(2.5, style.lineHeight)));
  if (typeof style.letterSpacing === 'number' && Number.isFinite(style.letterSpacing)) node.style.letterSpacing = Math.max(-1, Math.min(5, style.letterSpacing)) + 'px';
  if (style.fontStyle === 'normal' || style.fontStyle === 'italic') node.style.fontStyle = style.fontStyle;
}

export const STUDIO_TEMPLATES: { value: StudioTemplate; label: string }[] = [
  { value: 'blank', label: 'Blank Page' },
  { value: 'landing', label: 'Landing Page' },
  { value: 'course', label: 'Course / Lesson' },
  { value: 'article', label: 'Article / Notes' },
  { value: 'resources', label: 'Study Resource Hub' },
  { value: 'examguide', label: 'Exam Preparation Guide' },
  { value: 'noticeboard', label: 'Announcements / Notices' },
  { value: 'faqpage', label: 'Help / FAQ Page' },
];

export function normalizeStudioSlug(text: string): string {
  return text.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
}

export function isStudioPage(value: unknown): value is StudioDraftPage {
  if (!value || typeof value !== 'object') return false;
  const page = value as Partial<StudioDraftPage>;
  return typeof page.id === 'string' && /^custom-[a-z0-9-]{3,48}$/.test(page.id)
    && typeof page.slug === 'string' && page.id === 'custom-' + page.slug
    && typeof page.title === 'string' && page.title.length <= 120
    && typeof page.description === 'string' && page.description.length <= 600
    && STUDIO_TEMPLATES.some(template => template.value === page.template);
}

export function parseStudioPages(value: unknown): StudioDraftPage[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.filter(isStudioPage).filter(page => {
    if (seen.has(page.id)) return false;
    seen.add(page.id);
    return true;
  }).slice(0, 30);
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, character => {
    if (character === '&') return '&amp;';
    if (character === '<') return '&lt;';
    if (character === '>') return '&gt;';
    if (character === '"') return '&quot;';
    return '&#39;';
  });
}

export function studioTemplateSections(template: StudioTemplate): { tag: 'section' | 'article'; title: string; description: string }[] {
  const section = (title: string, description: string) => ({ tag: 'section' as const, title, description });
  switch (template) {
    case 'course': return [section('Course overview','Add lesson outlines, documents and video learning resources.')];
    case 'article': return [{ tag: 'article', title: 'Introduction', description: 'Add notes, references, quotations and reading materials.' }];
    case 'landing': return [section('Explore the content','Design hero sections, feature cards and calls to action.')];
    case 'resources': return [
      section('Study materials','Add chapter notes, worksheets and reference documents.'),
      section('Video lessons','Add instructional videos and supporting resources.'),
      section('Practice resources','Add practice questions and revision material.'),
    ];
    case 'examguide': return [
      section('Exam overview','Add exam information and eligibility guidance.'),
      section('Syllabus and study plan','Add topics, preparation milestones and recommended reading.'),
      section('Practice and revision','Add practice resources and revision tips.'),
    ];
    case 'noticeboard': return [
      section('Latest announcements','Add dated announcements and important updates.'),
      section('Upcoming events','Add dates and event information.'),
      section('Important notices','Add notices and related documents.'),
    ];
    case 'faqpage': return [
      section('Getting started','Add common questions and answers using FAQ components.'),
      section('Study materials and tests','Add guidance about learning resources and assessments.'),
      section('Help and support','Add support information and helpful links.'),
    ];
    default: return [section('Start designing','Choose Components to build your custom page.')];
  }
}

/** Generates a static same-origin srcDoc preview. This is NOT a public route. */
export function studioPagePreviewHtml(page: StudioDraftPage): string {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description || 'Build this page using floating components.');
  const section = studioTemplateSections(page.template).map(item =>
    '<' + item.tag + '><h2>' + escapeHtml(item.title) + '</h2><p>' + escapeHtml(item.description) + '</p></' + item.tag + '>'
  ).join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + title + ' (Draft)</title><style>*,*:before,*:after{box-sizing:border-box}'
    + 'body{margin:0;font-family:system-ui,Arial,sans-serif;background:#f8f5fc;color:#29233b}'
    + 'header{background:#36075f;color:white;padding:8px 12px;font-size:13px;font-weight:700}'
    + 'main{max-width:1280px;margin:0 auto;padding:clamp(8px,1vw,14px) clamp(12px,2vw,24px)}'
    + 'h1{font-size:clamp(18px,2vw,20px);line-height:1.4;color:#4c117e;margin:0 0 8px;overflow-wrap:anywhere}'
    + 'h2{font-size:16px;color:#4c117e;margin:0 0 4px}p{font-size:14px;line-height:1.6;margin:0;overflow-wrap:anywhere}'
    + 'section,article{background:white;border:1px solid #dfd2ef;border-radius:8px;padding:12px;margin-top:12px}'
    + '</style></head><body><header>KRISHAN SIR · NEW PAGE DRAFT</header><main>'
    + '<h1>' + title + '</h1><p>' + description + '</p>' + section
    + '</main><footer style="padding:8px 12px;color:#64748b">Preview draft · Not published</footer></body></html>';
}

export function safeStudioMediaUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function studioYouTubeEmbed(value: string): string | null {
  const safe = safeStudioMediaUrl(value);
  if (!safe) return null;
  const url = new URL(safe);
  const domain = url.hostname.toLowerCase();
  let id: string | null = null;
  if (domain === 'youtu.be') id = url.pathname.slice(1);
  if (['youtube.com','www.youtube.com','m.youtube.com'].includes(domain)) {
    id = url.pathname === '/watch' ? url.searchParams.get('v')
      : url.pathname.startsWith('/shorts/') || url.pathname.startsWith('/embed/') ? url.pathname.split('/')[2] : null;
  }
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  return 'https://www.youtube-nocookie.com/embed/' + id;
}


/** Shared editor/public rendering of structured content blocks. No HTML injection. */
export function renderStructuredStudioBlock(doc: Document, item: { kind: string; text: string; subtitle?: string; url?: string }): HTMLElement | null {
  if (!['list','table','progress','featuregrid','resource','columns','container'].includes(item.kind)) return null;
  const make = (tag: string, text: string, css = '') => {
    const node = doc.createElement(tag);
    node.textContent = text.slice(0, 2000);
    node.style.cssText = css;
    return node;
  };
  const section = make('section', '', 'margin:16px 0;padding:18px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;min-width:0;overflow-wrap:anywhere;');
  section.dataset.studioBlockKind = item.kind;
  if (item.kind !== 'columns') section.appendChild(make('h3', item.text, 'font-size:20px;font-weight:700;color:#0b3979;margin:0 0 12px;'));
  const lines = (item.subtitle || '').slice(0,2000).split('\n').map(line => line.trim()).filter(Boolean).slice(0,20);
  if (item.kind === 'container') {
    const slot = make('div', '', 'display:flex;flex-direction:column;flex-wrap:wrap;gap:12px;min-height:48px;min-width:0;');
    slot.dataset.studioContainerSlot = 'true';
    section.appendChild(slot);
  } else if (item.kind === 'columns') {
    const container = make('div', '', 'display:flex;flex-wrap:wrap;gap:16px;align-items:stretch;');
    container.dataset.studioFlexContainer = 'true';
    [item.text, item.subtitle || 'Second column'].forEach(text => {
      const column = make('div', text, 'flex:1 1 180px;min-width:0;padding:14px;background:#f8fafc;border:1px solid #dbeafe;border-radius:10px;white-space:pre-wrap;line-height:1.7;');
      container.appendChild(column);
    });
    section.appendChild(container);
  } else if (item.kind === 'list') {
    const list = make('ul', '', 'padding-left:24px;list-style:disc;line-height:1.8;');
    lines.forEach(line => list.appendChild(make('li', line)));
    section.appendChild(list);
  } else if (item.kind === 'table') {
    const wrapper = make('div', '', 'overflow-x:auto;');
    const table = make('table', '', 'border-collapse:collapse;width:100%;font-size:14px;text-align:left;');
    table.setAttribute('aria-label', item.text.slice(0,200));
    const head = doc.createElement('thead'), body = doc.createElement('tbody');
    const columns = (lines[0] || 'Topic | Details').split('|').slice(0,6);
    const addRow = (target: HTMLElement, values: string[], header: boolean) => {
      const row = doc.createElement('tr');
      columns.forEach((_, index) => {
        const cell = make(header ? 'th' : 'td', (values[index] || '').trim(), 'border:1px solid #cbd5e1;padding:9px;' + (header ? 'background:#eff6ff;font-weight:700;' : ''));
        if (header) cell.setAttribute('scope','col');
        row.appendChild(cell);
      });
      target.appendChild(row);
    };
    addRow(head, columns, true);
    lines.slice(1).forEach(line => addRow(body, line.split('|'), false));
    table.append(head,body); wrapper.appendChild(table); section.appendChild(wrapper);
  } else if (item.kind === 'progress') {
    const raw = Number(lines[0]);
    const value = Number.isFinite(raw) ? Math.max(0,Math.min(100,raw)) : 0;
    const progress = doc.createElement('progress'); progress.max = 100; progress.value = value;
    progress.setAttribute('aria-label', item.text.slice(0,200));
    progress.style.cssText = 'display:block;width:100%;height:20px;accent-color:var(--studio-accent,#0d9488);';
    section.append(make('p', value + '%', 'font-weight:700;margin:4px 0;'),progress);
    if (lines.length > 1) section.appendChild(make('p',lines.slice(1).join(' '),'font-size:14px;margin-top:8px;'));
  } else if (item.kind === 'featuregrid') {
    const grid = make('div','','display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px;');
    grid.dataset.studioFeatureGrid = 'true';
    lines.slice(0,12).forEach(line => {
      const [heading,...details] = line.split('|');
      const card = make('div','','padding:14px;border:1px solid #dbeafe;border-radius:10px;background:#f8fafc;');
      card.append(make('strong',heading.trim()),make('p',details.join('|').trim(),'font-size:14px;margin-top:8px;line-height:1.6;'));
      grid.appendChild(card);
    });
    section.appendChild(grid);
  } else {
    if (item.subtitle) section.appendChild(make('p',item.subtitle,'line-height:1.7;margin-bottom:12px;'));
    const url = safeStudioMediaUrl(item.url || '');
    if (url) {
      const link = doc.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.textContent = 'Open resource'; link.style.cssText = 'display:inline-block;background:#0b3979;color:#fff;padding:10px 16px;border-radius:8px;font-weight:700;';
      section.appendChild(link);
    } else section.appendChild(make('p','HTTPS resource URL required.','color:#64748b;font-size:13px;'));
  }
  return section;
}


export type StudioMediaLayout = { widthPercent?: number; maxHeight?: number; fit?: 'contain' | 'cover' };
export function applyStudioMediaLayout(node: HTMLElement, layout: StudioMediaLayout | undefined) {
  if (!layout || typeof layout !== 'object') return;
  if (typeof layout.widthPercent === 'number' && Number.isFinite(layout.widthPercent)) {
    node.style.width = Math.max(20, Math.min(100, layout.widthPercent)) + '%';
    node.style.maxWidth = '100%';
  }
  if (typeof layout.maxHeight === 'number' && Number.isFinite(layout.maxHeight)) {
    node.style.maxHeight = Math.max(100, Math.min(900, layout.maxHeight)) + 'px';
  }
  if (layout.fit === 'contain' || layout.fit === 'cover') node.style.objectFit = layout.fit;
}


export type StudioDevice = 'desktop' | 'tablet' | 'mobile';
export type StudioResponsiveRule = { width?: number; padding?: number; gap?: number; align?: 'left' | 'center' | 'right'; columns?: number; hidden?: boolean; position?: 'start' | 'center' | 'end'; direction?: 'row' | 'column'; justify?: 'start' | 'center' | 'end' | 'space-between'; crossAlign?: 'start' | 'center' | 'end' | 'stretch'; wrap?: 'wrap' | 'nowrap' };
export type StudioResponsiveLayout = Partial<Record<StudioDevice, StudioResponsiveRule>>;

// CSS is scoped to an exact editor-owned component ID. Values are bounded;
// media queries use the actual iframe/browser viewport, not editor zoom.
export function attachStudioResponsiveLayout(node: HTMLElement, id: string, layout?: StudioResponsiveLayout) {
  if (!/^builder-[a-z0-9-]{5,100}$/i.test(id) || !layout || typeof layout !== 'object') return;
  const style = node.ownerDocument.createElement('style');
  style.dataset.studioResponsiveLayout = id;
  const selector = '[data-builder-component-id="' + id + '"]';
  const queries: Record<StudioDevice,string> = {desktop:'(min-width:1024px)',tablet:'(min-width:600px) and (max-width:1023px)',mobile:'(max-width:599px)'};
  const bounded = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.max(min, Math.min(max,value))) : null;
  style.textContent = (Object.keys(queries) as StudioDevice[]).map(device => {
    const rule = layout[device];
    if (!rule || typeof rule !== 'object') return '';
    const width = bounded(rule.width,20,100), padding = bounded(rule.padding,0,80), gap = bounded(rule.gap,0,48), columns = bounded(rule.columns,1,4);
    const properties: string[] = [];
    if (width !== null) properties.push('width:'+width+'%!important','max-width:100%!important');
    if (padding !== null) properties.push('padding:'+padding+'px!important');
    if (gap !== null) properties.push('gap:'+gap+'px!important');
    if (['left','center','right'].includes(String(rule.align))) properties.push('text-align:'+rule.align+'!important');
    if (rule.position === 'start') properties.push('margin-left:0!important','margin-right:auto!important');
    if (rule.position === 'center') properties.push('margin-left:auto!important','margin-right:auto!important');
    if (rule.position === 'end') properties.push('margin-left:auto!important','margin-right:0!important');
    if (rule.hidden === true) properties.push('display:none!important');
    const flex: string[] = [];
    if (rule.direction === 'row' || rule.direction === 'column') {
      flex.push('flex-direction:'+rule.direction+'!important');
      if (rule.direction === 'column') flex.push('--studio-column-basis:auto');
    }
    if (rule.justify === 'start' || rule.justify === 'center' || rule.justify === 'end' || rule.justify === 'space-between') flex.push('justify-content:'+({start:'flex-start',end:'flex-end',center:'center','space-between':'space-between'}[rule.justify])+'!important');
    if (rule.crossAlign === 'start' || rule.crossAlign === 'center' || rule.crossAlign === 'end' || rule.crossAlign === 'stretch') flex.push('align-items:'+({start:'flex-start',end:'flex-end',center:'center',stretch:'stretch'}[rule.crossAlign])+'!important');
    if (rule.wrap === 'wrap' || rule.wrap === 'nowrap') flex.push('flex-wrap:'+rule.wrap+'!important');
    if (gap !== null) flex.push('gap:'+gap+'px!important');
    const flexCss = selector+' > :is([data-studio-flex-container],[data-studio-container-slot]){'+flex.join(';')+';}'+selector+' > [data-studio-flex-container] > div{flex-basis:var(--studio-column-basis,180px);}';
    const grid = selector+' > [data-studio-feature-grid]{'+(columns === null ? '' : 'grid-template-columns:repeat('+columns+',minmax(0,1fr))!important;')+(gap === null ? '' : 'gap:'+gap+'px!important;')+'}';
    return '@media '+queries[device]+'{'+selector+'{'+properties.join(';')+';}'+grid+flexCss+'}';
  }).join('');
  if (style.textContent) node.ownerDocument.head.appendChild(style);
}


/** Only editor-owned, explicitly rendered containers may receive nested blocks. */
export function findStudioContainerSlot(doc: Document, id: unknown): HTMLElement | null {
  if (typeof id !== 'string' || !/^builder-[a-z0-9-]{5,100}$/i.test(id)) return null;
  const container = doc.querySelector<HTMLElement>('[data-builder-component-id="'+id+'"][data-studio-block-kind="container"]');
  return container?.querySelector<HTMLElement>(':scope > [data-studio-container-slot]') || null;
}


export type StudioComponentDesign = {
  background?: string; foreground?: string; gradientEnd?: string; gradientAngle?: number;
  borderColor?: string; borderWidth?: number; borderStyle?: 'solid' | 'dashed' | 'dotted';
  radius?: number; shadow?: 'none' | 'soft' | 'medium' | 'strong';
  padding?: number; marginTop?: number; marginBottom?: number; opacity?: number;
  width?: number; height?: number; minWidth?: number; maxWidth?: number; minHeight?: number; maxHeight?: number;
};

/** Allowlisted styles only; no arbitrary CSS or selectors in persisted data. */
export function applyStudioComponentDesign(node: HTMLElement, design?: StudioComponentDesign) {
  if (!design || typeof design !== 'object') return;
  const hex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const bounded = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) ? Math.max(min,Math.min(max,value)) : null;
  if (hex(design.background)) {
    if (hex(design.gradientEnd)) node.style.backgroundImage = 'linear-gradient('+(bounded(design.gradientAngle,0,360) ?? 135)+'deg,'+design.background+','+design.gradientEnd+')';
    else { node.style.backgroundImage = 'none'; node.style.backgroundColor = design.background; }
  }
  if (hex(design.foreground)) node.style.color = design.foreground;
  if (hex(design.borderColor)) node.style.borderColor = design.borderColor;
  const width = bounded(design.borderWidth,0,12);
  if (width !== null) {
    node.style.borderWidth = width+'px';
    node.style.borderStyle = design.borderStyle === 'dashed' || design.borderStyle === 'dotted' ? design.borderStyle : 'solid';
  }
  const values = { borderRadius: bounded(design.radius,0,64), padding: bounded(design.padding,0,80), marginTop: bounded(design.marginTop,0,120), marginBottom: bounded(design.marginBottom,0,120) };
  for (const [key,value] of Object.entries(values)) if (value !== null) node.style.setProperty(key.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase()),value+'px');
  const positive = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? bounded(value,min,max) : null;
  const sizing = { width: positive(design.width,40,2400), height: positive(design.height,24,1600), minWidth: positive(design.minWidth,1,2400), maxWidth: positive(design.maxWidth,40,2400), minHeight: positive(design.minHeight,1,1600), maxHeight: positive(design.maxHeight,24,1600) };
  if (Object.values(sizing).some(value => value !== null)) node.style.boxSizing = 'border-box';
  for (const [key,value] of Object.entries(sizing)) if (value !== null) node.style.setProperty(key.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase()),value+'px');
  const opacity = bounded(design.opacity,20,100);
  if (opacity !== null) node.style.opacity = String(opacity/100);
  const shadows = {none:'none',soft:'0 4px 12px #0f172a18',medium:'0 8px 24px #0f172a26',strong:'0 16px 36px #0f172a40'};
  if (design.shadow && Object.prototype.hasOwnProperty.call(shadows,design.shadow)) node.style.boxShadow = shadows[design.shadow];
}


// Bulk styling uses fixed semantic groups, never arbitrary selectors or CSS.
// Shared chrome rules work across public pages, including after navigation.
export const STUDIO_BULK_GROUPS = {
  header:'header', navigation:'header nav, nav[aria-label="Main navigation"]',
  navButtons:'nav[aria-label="Main navigation"] button, nav[aria-label="Main navigation"] a, header nav button, header nav a',
  footer:'footer', headings:'main h1,main h2,main h3,main h4,main h5,main h6',
  paragraphs:'main p', text:'main h1,main h2,main h3,main h4,main h5,main h6,main p,main li,main span,main strong,main em',
  buttons:'main button,main a', sections:'main section,main article', images:'main img'
} as const;
export type StudioBulkGroup = keyof typeof STUDIO_BULK_GROUPS;
export type StudioBulkStyle = StudioTypography & {color?:string;backgroundColor?:string;fontSize?:number;borderRadius?:number;padding?:number;fontWeight?:'400'|'500'|'600'|'700'|'800'; textAlign?:'left'|'center'|'right'|'justify'; gap?:number; marginTop?:number; marginBottom?:number};
export type StudioBulkRules = Partial<Record<StudioBulkGroup,StudioBulkStyle>>;
export const STUDIO_SHARED_GROUPS: StudioBulkGroup[] = ['header','navigation','navButtons','footer'];
export function studioBulkTargets(doc:Document,group:StudioBulkGroup):HTMLElement[] {
  if (!Object.prototype.hasOwnProperty.call(STUDIO_BULK_GROUPS,group)) return [];
  return Array.from(doc.querySelectorAll<HTMLElement>(STUDIO_BULK_GROUPS[group])).filter(node=>!node.closest('form,input,textarea,select,[data-visual-editor-protected],[data-visual-editor-ui]'));
}
export type StudioMultiRules = Record<string,StudioBulkStyle>;
function studioBulkDeclarations(rule:StudioBulkStyle):string[] {
    const properties:string[]=[];
    for(const key of ['color','backgroundColor'] as const) if(typeof rule[key]==='string'&&/^#[0-9a-f]{6}$/i.test(rule[key]!)) properties.push((key==='color'?'color':'background-color')+':'+rule[key]+'!important');
    for(const [key,property,min,max] of [['fontSize','font-size',8,72],['borderRadius','border-radius',0,48],['padding','padding',0,40],['gap','gap',0,64],['marginTop','margin-top',0,120],['marginBottom','margin-bottom',0,120]] as const) {
      const value=rule[key];if(typeof value==='number'&&Number.isFinite(value))properties.push(property+':'+Math.max(min,Math.min(max,value))+'px!important');
    }
    if(['400','500','600','700','800'].includes(rule.fontWeight||''))properties.push('font-weight:'+rule.fontWeight+'!important');
    if(['left','center','right','justify'].includes(rule.textAlign||''))properties.push('text-align:'+rule.textAlign+'!important');
    if(rule.fontFamily && Object.prototype.hasOwnProperty.call(STUDIO_FONT_FAMILIES,rule.fontFamily))properties.push('font-family:'+STUDIO_FONT_FAMILIES[rule.fontFamily]+'!important');
    if(typeof rule.lineHeight==='number'&&Number.isFinite(rule.lineHeight))properties.push('line-height:'+Math.max(1,Math.min(2.5,rule.lineHeight))+'!important');
    if(typeof rule.letterSpacing==='number'&&Number.isFinite(rule.letterSpacing))properties.push('letter-spacing:'+Math.max(-1,Math.min(5,rule.letterSpacing))+'px!important');
    if(rule.fontStyle==='normal'||rule.fontStyle==='italic')properties.push('font-style:'+rule.fontStyle+'!important');
  return properties;
}
export function studioMultiEligible(node:Element):node is HTMLElement {
  return node instanceof node.ownerDocument.defaultView!.HTMLElement && node.matches('main,header,nav,footer,section,article,aside,figure,div,h1,h2,h3,h4,h5,h6,p,li,span,strong,em,button,a,img,label') && !node.closest('form,input,textarea,select,[data-visual-editor-protected],[data-visual-editor-ui],[data-builder-component-id]') && node.id!=='root' && !!node.closest('main,header,nav,footer');
}
export function renderStudioMultiRules(doc:Document,rules:StudioMultiRules|undefined,designOnly=false,resolve?:(selector:string)=>HTMLElement|null){
  doc.querySelector('style[data-studio-multi-rules]')?.remove();
  doc.querySelectorAll('[data-studio-multi-target]').forEach(node=>node.removeAttribute('data-studio-multi-target'));
  if(designOnly||!rules||typeof rules!=='object')return;
  const css:string[]=[];
  Object.entries(rules).slice(0,1000).forEach(([selector,rule],index)=>{
    if(selector.length>=1024||!/^body( > [a-z][a-z0-9-]*:nth-of-type\([1-9]\d*\))+$/.test(selector)||!rule||typeof rule!=='object')return;
    const node=resolve?resolve(selector):doc.querySelector<HTMLElement>(selector);
    if(!node||!studioMultiEligible(node))return;
    const props=studioBulkDeclarations(rule);if(!props.length)return;
    node.dataset.studioMultiTarget=String(index);
    css.push('[data-studio-multi-target="'+index+'"]{'+props.join(';')+';}');
  });
  if(css.length){const style=doc.createElement('style');style.dataset.studioMultiRules='1';style.textContent=css.join('\n');doc.head.appendChild(style);}
}
export function renderStudioBulkRules(doc:Document,rules:StudioBulkRules|undefined,shared:StudioBulkRules|undefined,designOnly=false) {
  doc.querySelector('style[data-studio-bulk-rules]')?.remove();
  // Shared defaults apply to every editable public page; page rules override only explicitly set properties.
  const combined:StudioBulkRules={};
  for(const group of Object.keys(STUDIO_BULK_GROUPS) as StudioBulkGroup[]){
    if(designOnly&&!STUDIO_SHARED_GROUPS.includes(group))continue;
    const global=shared?.[group],local=STUDIO_SHARED_GROUPS.includes(group)?undefined:rules?.[group];
    if(global||local)combined[group]={...global,...local};
  }
  const css:string[]=[];
  for(const group of Object.keys(STUDIO_BULK_GROUPS) as StudioBulkGroup[]) {
    if(designOnly&&!STUDIO_SHARED_GROUPS.includes(group)) continue;
    const rule=combined[group]; if(!rule||typeof rule!=='object') continue;
    const properties=studioBulkDeclarations(rule);
    if(!properties.length)continue;
    const selector=STUDIO_BULK_GROUPS[group].split(',').map(part=>part+':not(form *,[data-visual-editor-protected],[data-visual-editor-protected] *,[data-visual-editor-ui] *)').join(',');
    css.push(selector+'{'+properties.join(';')+';}');
  }
  if(css.length){const style=doc.createElement('style');style.dataset.studioBulkRules='1';style.textContent=css.join('\n');doc.head.appendChild(style);}
}


export type StudioColourReplacement = {property:'color'|'backgroundColor'; from:string; to:string};
export function safeStudioColourReplacements(value:unknown):StudioColourReplacement[]{
  if(!Array.isArray(value))return [];
  return value.slice(0,20).filter((item):item is StudioColourReplacement=>!!item&&['color','backgroundColor'].includes(item.property)&&typeof item.from==='string'&&typeof item.to==='string'&&/^#[0-9a-f]{6}$/i.test(item.from)&&/^#[0-9a-f]{6}$/i.test(item.to)&&item.from.toLowerCase()!==item.to.toLowerCase()).map(item=>({property:item.property,from:item.from.toLowerCase(),to:item.to.toLowerCase()}));
}
export function studioComputedHex(value:string):string{
  const match=value.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/i);
  if(!match||(match[4]!==undefined&&Number(match[4])!==1))return '';
  return '#'+match.slice(1,4).map(part=>Number(part).toString(16).padStart(2,'0')).join('');
}
/** Bounded, property-specific global replacement, evaluated on each editable page.
 * Never copies text, attributes, URLs or arbitrary CSS. Does not chain colours. */
export function installStudioGlobalColours(doc:Document,value:unknown):()=>void{
  const rules=safeStudioColourReplacements(value),view=doc.defaultView;
  if(!rules.length||!view)return ()=>{};
  const style=doc.createElement('style');
  style.dataset.studioGlobalColours='1';doc.head.appendChild(style);
  let frame=0,active=true,marked:HTMLElement[]=[];
  const clear=()=>{marked.forEach(node=>node.removeAttribute('data-studio-global-colour'));marked=[];style.textContent='';};
  const apply=()=>{
    if(!active)return;
    // Disable transitions only during measurement so previous replacements cannot
    // become the source colour of a later pass.
    const guard=doc.createElement('style');guard.textContent=':is(main,header,nav,footer),:is(main,header,nav,footer) *{transition:none!important;}';doc.head.appendChild(guard);
    clear();
    const nodes=Array.from(doc.querySelectorAll('main,header,nav,footer,main *,header *,nav *,footer *')).filter(studioMultiEligible).slice(0,4000);
    const matches:{node:HTMLElement;declarations:string[]}[]=[];
    for(const node of nodes){
      const computed=view.getComputedStyle(node),declarations:string[]=[];
      for(const property of ['color','backgroundColor'] as const){
        if(property==='color'&&!node.matches('h1,h2,h3,h4,h5,h6,p,li,span,strong,em,button,a,label'))continue;
        const base=studioComputedHex(computed[property]),rule=rules.find(item=>item.property===property&&item.from===base);
        if(rule)declarations.push((property==='color'?'color':'background-color')+':'+rule.to+'!important');
      }
      if(declarations.length)matches.push({node,declarations});
    }
    style.textContent=matches.map(({node,declarations},index)=>{node.dataset.studioGlobalColour=String(index);marked.push(node);return '[data-studio-global-colour="'+index+'"][data-studio-global-colour]{'+declarations.join(';')+';}';}).join('\n');
    // Resolve the new styles before normal transitions resume.
    void doc.documentElement.offsetWidth;guard.remove();
  };
  const schedule=()=>{if(!active||frame)return;frame=view.requestAnimationFrame(()=>{frame=0;apply();});};
  const observer=new view.MutationObserver(schedule);
  if(doc.body)observer.observe(doc.body,{childList:true,subtree:true});
  view.addEventListener('resize',schedule);schedule();
  return ()=>{active=false;observer.disconnect();view.removeEventListener('resize',schedule);if(frame)view.cancelAnimationFrame(frame);clear();style.remove();};
}
