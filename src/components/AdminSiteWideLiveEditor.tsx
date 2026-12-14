import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlignLeft, BarChart3, BookOpen, ChevronDown, ChevronUp, Columns2, Copy, Download, HelpCircle, Image as ImageIcon, Megaphone, Minus, MousePointerClick, MoveVertical, Palette, Plus, Quote, Search, Settings2, Square, Trash2, Type, Video, Move, MoveDiagonal2, ListTree, GripVertical } from 'lucide-react';
import { STUDIO_BULK_GROUPS, STUDIO_SHARED_GROUPS, studioBulkTargets, renderStudioBulkRules, installStudioGlobalColours, safeStudioColourReplacements, type StudioColourReplacement, renderStudioMultiRules, studioMultiEligible, type StudioMultiRules, type StudioBulkGroup, type StudioBulkStyle, type StudioBulkRules, STUDIO_THEMES, STUDIO_FONT_FAMILIES, applyStudioTypography, safeStudioPalette, studioCustomPaletteCss, studioPresetThemeCss, renderStructuredStudioBlock, applyStudioMediaLayout, attachStudioResponsiveLayout, findStudioContainerSlot, applyStudioComponentDesign, type StudioComponentDesign, type StudioDevice, type StudioResponsiveRule, type StudioResponsiveLayout, type StudioMediaLayout, type StudioColourPalette, safeStudioMediaUrl, studioYouTubeEmbed, type StudioDraftPage, type StudioTheme, type StudioTypography } from '../visual-editor/studioBuilder';
import { STUDIO_ANIMATIONS, STUDIO_FILTERS, STUDIO_HOVERS, STUDIO_DESIGN_PRESETS, DEFAULT_STUDIO_EFFECT, applyStudioEffects, ensureStudioEffectsStyles, contrastTextForHex, safeStudioEffect, type StudioEffect, type StudioDesignPreset } from '../visual-editor/effects';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { getActiveWebsiteConfigVersions, saveWebsiteConfigDraft, type WebsiteConfig } from '../services/siteConfigService';

type Kind = 'heading' | 'text' | 'button' | 'image' | 'card' | 'columns' | 'video' | 'pdf' | 'divider' | 'spacer' | 'quote' | 'faq' | 'callout' | 'stat' | 'hero' | 'steps' | 'list' | 'table' | 'progress' | 'featuregrid' | 'resource' | 'container';
type Media = { name: string; altText?: string; path: string; type: 'image' | 'video'; url: string };
type Added = { id: string; locked?: boolean; groupId?: string; kind: Kind; text: string; parentSelector: string; parentContainerId?: string; subtitle?: string; mediaPath?: string; altText?: string; url?: string; mediaLayout?: StudioMediaLayout; responsive?: StudioResponsiveLayout; design?: StudioComponentDesign; effects?: StudioEffect };
type StyleDraft = StudioTypography & { color: string; backgroundColor: string; fontSize: number; fontWeight: string; textAlign: 'left' | 'center' | 'right' | 'justify'; marginTop: number; marginBottom: number; marginLeft: number; padding: number; borderRadius: number; width: number; height: number; minWidth: number; maxWidth: number; minHeight: number; maxHeight: number; moveX: number; moveY: number; hidden?: boolean; effects?: StudioEffect };
type Override = { selector: string; text: string; textEditable: boolean; style: StyleDraft };
type Draft = { version: 1; pages: Record<string, Record<string, Override>>; addedComponents?: Record<string, Added[]>; themes?: Record<string, StudioTheme>; customPalettes?: Record<string, StudioColourPalette | null>; globalPalette?: StudioColourPalette | null; customPages?: StudioDraftPage[]; bulkRules?: Record<string, StudioBulkRules>; sharedBulkRules?: StudioBulkRules; multiRules?: Record<string,StudioMultiRules>; globalColourReplacements?: StudioColourReplacement[] };
type Selected = { tag: string; text: string; selector: string; width: number; height: number; textEditable: boolean };
type ExplorerItem = { selector: string; tag: string; label: string; readOnly: boolean; parent: string | null; depth: number; hasChildren: boolean };
type VisualDeleteSnapshot = { selector: string; previous?: Override; display: string; displayPriority: string };

const defaults: StyleDraft = { color: '#18263b', backgroundColor: 'original', fontSize: 16, fontWeight: '400', textAlign: 'left', marginTop: 0, marginBottom: 0, marginLeft: 0, padding: 0, borderRadius: 0, width: 0, height: 0, minWidth: 0, maxWidth: 0, minHeight: 0, maxHeight: 0, moveX: 0, moveY: 0, hidden: false, effects: DEFAULT_STUDIO_EFFECT };
const applyElementSizing = (element: HTMLElement, sizing: Pick<StyleDraft, 'width' | 'height' | 'minWidth' | 'maxWidth' | 'minHeight' | 'maxHeight'>) => {
  const values = { width: sizing.width, height: sizing.height, minWidth: sizing.minWidth, maxWidth: sizing.maxWidth, minHeight: sizing.minHeight, maxHeight: sizing.maxHeight };
  const hasSizing = Object.values(values).some(value => Number.isFinite(value) && value > 0);
  element.style.boxSizing = hasSizing ? 'border-box' : '';
  for (const [property, value] of Object.entries(values)) element.style.setProperty(property.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase()), Number.isFinite(value) && value > 0 ? value + 'px' : '');
};
type ComponentCategory = 'Content' | 'Layout' | 'Media' | 'Interactive';
const componentCategories: Record<Kind, ComponentCategory> = {
  heading: 'Content', text: 'Content', quote: 'Content', callout: 'Content', stat: 'Content',
  card: 'Layout', columns: 'Layout', divider: 'Layout', spacer: 'Layout', hero: 'Layout', steps: 'Layout',
  image: 'Media', video: 'Media', pdf: 'Media', button: 'Interactive', faq: 'Interactive',
  list: 'Content', table: 'Content', progress: 'Content', featuregrid: 'Layout', resource: 'Interactive', container: 'Layout',
};
const palette: { kind: Kind; label: string; hint: string; icon: React.ElementType }[] = [
  { kind: 'heading', label: 'Heading', hint: 'Section title or headline', icon: Type },
  { kind: 'text', label: 'Text', hint: 'Paragraph or description', icon: AlignLeft },
  { kind: 'button', label: 'Button', hint: 'Call-to-action button', icon: MousePointerClick },
  { kind: 'image', label: 'Image', hint: 'Add an image block', icon: ImageIcon },
  { kind: 'card', label: 'Card', hint: 'Content card', icon: Square },
  { kind: 'columns', label: 'Columns', hint: 'Two-column section', icon: Columns2 },
  { kind: 'video', label: 'Video Player', hint: 'MP4, WEBM or YouTube URL', icon: Video },
  { kind: 'pdf', label: 'PDF Reader', hint: 'Embed an HTTPS PDF link', icon: BookOpen },
  { kind: 'divider', label: 'Divider', hint: 'Horizontal separator', icon: Minus },
  { kind: 'spacer', label: 'Spacer', hint: 'Vertical spacing', icon: MoveVertical },
  { kind: 'quote', label: 'Quote', hint: 'Quotation and author', icon: Quote },
  { kind: 'faq', label: 'FAQ', hint: 'Expandable question and answer', icon: HelpCircle },
  { kind: 'callout', label: 'Callout', hint: 'Highlight a notice', icon: Megaphone },
  { kind: 'stat', label: 'Statistic', hint: 'Important number and context', icon: BarChart3 },
  { kind: 'hero', label: 'Hero Banner', hint: 'Page hero and supporting text', icon: ImageIcon },
  { kind: 'steps', label: 'Learning Steps', hint: 'Step-by-step timeline', icon: Columns2 },
  { kind: 'list', label: 'Bullet List', hint: 'One item per line', icon: ListTree },
  { kind: 'table', label: 'Data Table', hint: 'Pipe-separated columns; one row per line', icon: Columns2 },
  { kind: 'progress', label: 'Progress Bar', hint: 'Manual percentage display', icon: BarChart3 },
  { kind: 'featuregrid', label: 'Feature Grid', hint: 'Responsive cards: title | description', icon: Square },
  { kind: 'resource', label: 'Resource Link', hint: 'External HTTPS study resource', icon: BookOpen },
  { kind: 'container', label: 'Layout Container', hint: 'Organize components inside a flexible section', icon: Square },
];
const safeSelector = (selector: string) => {
  const parts = selector.split(' > ');
  return parts[0] === 'body' && parts.length > 1 && parts.slice(1).every(part => /^[a-z][a-z0-9-]*:nth-of-type\([1-9]\d*\)$/i.test(part));
};
const selectorFor = (element: HTMLElement) => {
  const parts: string[] = [];
  let current: HTMLElement | null = element;
  while (current && current.tagName.toLowerCase() !== 'body') {
    const parentElement: HTMLElement | null = current.parentElement;
    if (!parentElement) break;
    const siblings = Array.from(parentElement.children) as HTMLElement[];
    const index = siblings.filter(item => item.tagName === current!.tagName).indexOf(current) + 1;
    parts.unshift(current.tagName.toLowerCase() + ':nth-of-type(' + index + ')');
    current = parentElement;
  }
  return ['body', ...parts].join(' > ');
};
// Style ordinary buttons and links even inside forms, but never edit form values,
// credentials, interactive behavior, or protected application controls.
const protectedElement = (element: Element) =>
  Boolean(element.closest('input,textarea,select,[data-visual-editor-protected],[data-visual-editor-ui]')) ||
  Boolean(element.closest('form') && !element.matches('button,a')) ||
  Boolean(element.closest('[role=button]') && !element.matches('button,a'));
const textLeaf = (element: Element) =>
  ['H1','H2','H3','H4','H5','H6','P','LI','SPAN','STRONG','EM','BUTTON','A'].includes(element.tagName) &&
  element.children.length === 0 && Boolean(element.textContent?.trim()) &&
  !element.closest('form,[data-visual-editor-protected]') && !protectedElement(element);
const selectable = (element: Element) => !['HTML','BODY','SCRIPT','STYLE','INPUT','TEXTAREA','SELECT','OPTION','SVG'].includes(element.tagName) && !protectedElement(element);
// Design previews may style a protected form control's appearance without reading values,
// changing attributes, submitting forms or mutating the production app's behavior.
const protectedDesignTarget = (element: Element) =>
  ['FORM','LABEL','INPUT','TEXTAREA','SELECT','BUTTON'].includes(element.tagName) &&
  !element.closest('[data-visual-editor-protected],[data-visual-editor-ui]');
const hex = (value: string, fallback: string) => {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  if (value.trim().toLowerCase() === 'transparent') return fallback;
  const match = value.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/i);
  if (!match || (match[4] !== undefined && Number(match[4]) < 1)) return fallback;
  return '#' + match.slice(1, 4).map(part => Number(part).toString(16).padStart(2, '0')).join('');
};

const isVisualMoveTarget = (node: HTMLElement) =>
  studioMultiEligible(node) &&
  !['LABEL','MAIN','HEADER','FOOTER','NAV'].includes(node.tagName) &&
  !node.closest('form,input,textarea,select,[role=button],[data-visual-editor-protected],[data-visual-editor-ui]') &&
  !node.querySelector('input,textarea,select,form,[role=button],[data-visual-editor-protected]');
const isVisualDeleteTarget = (node: HTMLElement) =>
  isVisualMoveTarget(node) &&
  !['BUTTON','A'].includes(node.tagName) &&
  !node.querySelector('button,a');

const studioMoveBase = new WeakMap<HTMLElement, { inline: string; x: string; y: string; z?: string }>();
const applyStudioMove = (element: HTMLElement, moveX: number, moveY: number) => {
  let base = studioMoveBase.get(element);
  if (!base) {
    const computed = element.ownerDocument.defaultView?.getComputedStyle(element).getPropertyValue('translate') || 'none';
    const values = computed === 'none' ? [] : (computed.match(/calc\([^)]*\)|[^\s]+/g) || []);
    base = { inline: element.style.getPropertyValue('translate'), x: values[0] || '0px', y: values[1] || '0px', z: values[2] };
    studioMoveBase.set(element, base);
  }
  if (!moveX && !moveY) {
    if (base.inline) element.style.setProperty('translate', base.inline);
    else element.style.removeProperty('translate');
    return;
  }
  element.style.setProperty('translate', `calc(${base.x} + ${moveX}px) calc(${base.y} + ${moveY}px)${base.z ? ` ${base.z}` : ''}`);
};

const studioDisplayBase = new WeakMap<HTMLElement, { value: string; priority: string }>();
const applyStudioVisibility = (element: HTMLElement, hidden: boolean) => {
  let base = studioDisplayBase.get(element);
  if (!base) {
    base = { value: element.style.getPropertyValue('display'), priority: element.style.getPropertyPriority('display') };
    studioDisplayBase.set(element, base);
  }
  if (hidden) element.style.setProperty('display', 'none', 'important');
  else if (base.value) element.style.setProperty('display', base.value, base.priority);
  else element.style.removeProperty('display');
};

const visualStyleFromElement = (element: HTMLElement, existing?: Override): StyleDraft => {
  if (existing?.style) return { ...defaults, ...existing.style };
  const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
  return {
    ...defaults,
    color: hex(computed?.color || '', '#18263b'), backgroundColor: 'original',
    fontSize: Number.parseFloat(computed?.fontSize || '') || 16, fontWeight: computed?.fontWeight || '400',
    textAlign: (['left','center','right','justify'].includes(computed?.textAlign || '') ? computed?.textAlign : 'left') as StyleDraft['textAlign'],
    marginTop: Number.parseFloat(computed?.marginTop || '') || 0, marginBottom: Number.parseFloat(computed?.marginBottom || '') || 0,
    marginLeft: Number.parseFloat(computed?.marginLeft || '') || 0, padding: Number.parseFloat(computed?.paddingTop || '') || 0,
    borderRadius: Number.parseFloat(computed?.borderRadius || '') || 0,
  };
};

export const AdminSiteWideLiveEditor: React.FC<{ src: string; srcDoc?: string; pageId: string; pageLabel: string; mobile?: boolean; tablet?: boolean; fullScreen?: boolean; onExitFullScreen?: () => void; designOnly?: boolean; onDraftSaved?: (draftId: string) => void; onUnsavedChange?: (dirty: boolean) => void }> = ({ src, srcDoc, pageId, pageLabel, mobile = false, tablet = false, fullScreen = false, onExitFullScreen, designOnly = false, onDraftSaved, onUnsavedChange }) => {
  const { user, isAdmin } = useAuth();
  const iframe = useRef<HTMLIFrameElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const originalStyleRef = useRef<string | null>(null);
  const originalOutlineRef = useRef('');
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<Selected | null>(null);
  const selectedRef = useRef(selected); selectedRef.current = selected;
  const [style, setStyle] = useState<StyleDraft>(defaults);
  const styleRef = useRef(style); styleRef.current = style;
  const [backgroundSwatch, setBackgroundSwatch] = useState('#ffffff');
  const [draft, setDraft] = useState<Draft>({ version: 1, pages: {}, addedComponents: {} });
  const [status, setStatus] = useState('Cloud Draft loading…');
  const [cloudReady, setCloudReady] = useState(false);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [autoSave, setAutoSave] = useState(true);
  const [dirtyRevision, setDirtyRevision] = useState(0);
  const [savedRevision, setSavedRevision] = useState(0);
  const revisionRef = useRef(0);
  const savingRef = useRef(false);
  const attemptedRevision = useRef(-1);
  const pendingOverrides = useRef<Record<string, Override>>({});
  const selectionBaseline = useRef('');
  type ElementEdit = { text: string; style: StyleDraft };
  const [elementHistory, setElementHistory] = useState<Record<string, { undo: ElementEdit[]; redo: ElementEdit[] }>>({});
  const [visualDeleteUndo, setVisualDeleteUndo] = useState<VisualDeleteSnapshot[][]>([]);
  const initialBackground = useRef<Record<string, { value: string; priority: string }>>({});
  const originalTypography = useRef(new WeakMap<HTMLElement, Record<string, string>>());
  const renderTypography = (element: HTMLElement, typography: StudioTypography) => {
    const properties = { fontFamily: 'font-family', lineHeight: 'line-height', letterSpacing: 'letter-spacing', fontStyle: 'font-style' } as const;
    let original = originalTypography.current.get(element);
    if (!original) {
      original = Object.fromEntries(Object.values(properties).map(property => [property, element.style.getPropertyValue(property)]));
      originalTypography.current.set(element, original);
    }
    for (const key of Object.keys(properties) as (keyof StudioTypography)[]) {
      if (typography[key] === undefined) {
        const property = properties[key];
        if (original[property]) element.style.setProperty(property, original[property]);
        else element.style.removeProperty(property);
      }
    }
    applyStudioTypography(element, typography);
  };
  const currentDraft = useRef(draft);
  currentDraft.current = draft;
  const replaceComponentsRef = useRef<(next: Added[], message: string) => void>(() => {});
  const insertComponentRef = useRef<(kind: Kind, target?: HTMLElement) => void>(() => {});
  const deleteComponentRef = useRef<(id: string) => void>(() => {});
  const deleteVisualElementRef = useRef<(element: HTMLElement) => void>(() => {});
  const writeVisualOverrideRef = useRef<(element: HTMLElement, patch: Partial<StyleDraft>) => void>(() => {});
  const createFrameRef = useRef<(parent: HTMLElement, width: number, height: number) => void>(() => {});
  const markDirty = () => { revisionRef.current += 1; setDirtyRevision(revisionRef.current); };
  const dirty = dirtyRevision !== savedRevision;
  useEffect(() => { onUnsavedChange?.(dirty || saving); }, [dirty, saving, onUnsavedChange]);
  useEffect(() => {
    if (!dirty || !user || !isAdmin) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, user, isAdmin]);
  const [componentsOpen, setComponentsOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [themesOpen, setThemesOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [canvasTool, setCanvasTool] = useState<'select' | 'frame' | 'text' | 'move' | 'delete'>('select');
  const canvasToolRef = useRef(canvasTool); canvasToolRef.current = canvasTool;
  const [floatingTools, setFloatingTools] = useState(false);
  const [toolsHidden, setToolsHidden] = useState(false);
  const [zoom, setZoom] = useState(100);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [canvasHeight, setCanvasHeight] = useState(480);
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const measure = () => {
      setCanvasWidth(Math.max(1, workspace.clientWidth - 8));
      setCanvasHeight(Math.max(1, workspace.clientHeight - 8));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(workspace);
    return () => observer.disconnect();
  }, []);
  const viewportWidth = mobile ? 390 : tablet ? 768 : Math.max(1280, canvasWidth);
  const fitScale = canvasWidth ? Math.min(1, canvasWidth / viewportWidth) : 1;
  const canvasScale = fitScale * zoom / 100;
  useEffect(() => {
    if (!fullScreen || !ready) return;
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); onExitFullScreen?.(); } };
    doc.addEventListener('keydown', escape);
    return () => doc.removeEventListener('keydown', escape);
  }, [fullScreen, ready, onExitFullScreen]);
  const [media, setMedia] = useState<Media[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [mediaAlt, setMediaAlt] = useState('');
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaType, setMediaType] = useState<'all' | 'image' | 'video'>('all');
  const filteredMedia = media.filter(asset => (mediaType === 'all' || asset.type === mediaType) && (asset.name + ' ' + (asset.altText || '')).toLowerCase().includes(mediaSearch.trim().toLowerCase()));
  const [componentQuery, setComponentQuery] = useState('');
  const [componentCategory, setComponentCategory] = useState<ComponentCategory | 'All'>('All');
  const [copiedStyle, setCopiedStyle] = useState<StyleDraft | null>(null);
  const [smartToolsOpen, setSmartToolsOpen] = useState(false);
  const [bulkOpen,setBulkOpen] = useState(false);
  const [multiMode,setMultiMode]=useState(false);
  const [multiSelectors,setMultiSelectors]=useState<string[]>([]);
  const multiSelectorsRef = useRef(multiSelectors); multiSelectorsRef.current = multiSelectors;
  const [rectangleMode,setRectangleMode]=useState(false);
  const rectangleRef=useRef(false);rectangleRef.current=rectangleMode;
  const [findColour,setFindColour]=useState('#1d4ed8');
  const [replaceColour,setReplaceColour]=useState('#b91c1c');
  const [replaceProperty,setReplaceProperty]=useState<'color'|'backgroundColor'>('color');
  const [replaceScope,setReplaceScope]=useState<'selection'|'page'|'website'>('page');
  const [replaceMatches,setReplaceMatches]=useState<string[]>([]);
  const [replaceScanned,setReplaceScanned]=useState(false);
  const globalColourRevision=useRef(0);
  const [globalColourUndo,setGlobalColourUndo]=useState<StudioColourReplacement[][]>([]);
  const globalColourRules=draft.globalColourReplacements||[];
  const writeGlobalColours=(value:StudioColourReplacement[])=>{
    if(designOnly||(user&&isAdmin&&!cloudReady))return;
    setDraft(prev=>({...prev,globalColourReplacements:safeStudioColourReplacements(value)}));markDirty();globalColourRevision.current=revisionRef.current;
  };
  const updateGlobalColours=(value:StudioColourReplacement[])=>{
    setGlobalColourUndo(prev=>[...prev,globalColourRules].slice(-20));writeGlobalColours(value);
  };
  useEffect(()=>{
    const doc=iframe.current?.contentDocument;if(!ready||!doc||designOnly)return;
    return installStudioGlobalColours(doc,draft.globalColourReplacements);
  },[ready,designOnly,pageId,draft.globalColourReplacements,draft.multiRules,draft.bulkRules,draft.sharedBulkRules,draft.themes,draft.customPalettes,draft.globalPalette]);
  useEffect(()=>{setReplaceMatches([]);setReplaceScanned(false);},[findColour,replaceColour,replaceProperty,replaceScope,multiSelectors,pageId]);
  const scanColour=()=>{
    const doc=iframe.current?.contentDocument,view=doc?.defaultView;
    if(!doc||!view||designOnly)return [];
    const nodes=replaceScope==='selection'?multiSelectors.map(selector=>doc.querySelector(selector)).filter((node):node is Element=>!!node):Array.from(doc.querySelectorAll('main *,header *,nav *,footer *,main,header,nav,footer'));
    const matches=Array.from(new Set(nodes.filter(studioMultiEligible).filter(node=>{
      if(node.getClientRects().length===0)return false;
      const computed=view.getComputedStyle(node);
      if(replaceProperty==='color'&&!node.matches('h1,h2,h3,h4,h5,h6,p,li,span,strong,em,button,a,label'))return false;
      return hex(computed[replaceProperty],'')===findColour.toLowerCase();
    }).map(selectorFor).filter(selector=>selector.length<1024&&safeSelector(selector))));
    setReplaceMatches(matches.slice(0,1000));setReplaceScanned(true);
    if(matches.length>1000)setNotice('More than 1000 matches; use a narrower selection or semantic groups.');
    return matches;
  };
  const applyColourReplacement=()=>{
    if(designOnly||(user&&isAdmin&&!cloudReady))return;
    if(replaceScope==='website'){
      if(!replaceScanned||findColour===replaceColour)return;
      const next=[...globalColourRules.filter(rule=>rule.property!==replaceProperty||rule.from!==findColour),{property:replaceProperty,from:findColour,to:replaceColour}];
      if(next.length>20){setNotice('Maximum 20 global colour rules. Remove an old rule first.');return;}
      updateGlobalColours(next);setReplaceScanned(false);setReplaceMatches([]);setNotice('Global colour rule added to draft. Other editable pages are evaluated when opened.');return;
    }
    const matches=scanColour();if(!matches.length||matches.length>1000)return;
    const before=draft.multiRules?.[pageId]||{},after={...before};
    matches.forEach(selector=>{after[selector]={...after[selector],[replaceProperty]:replaceColour};});
    if(Object.keys(after).length>1000){setNotice('Limit: 1000 individual bulk targets per page.');return;}
    setMultiUndo(prev=>[...prev,before].slice(-30));setMultiRedo([]);setMultiRules(after);
    setMultiSelectors(matches);setReplaceScanned(false);setReplaceMatches([]);
    setNotice('Replaced '+matches.length+' matching colours in the current page draft.');
  };
  useEffect(()=>{if(!multiMode||!bulkOpen||designOnly)setRectangleMode(false);},[multiMode,bulkOpen,designOnly]);
  const [multiUndo,setMultiUndo]=useState<StudioMultiRules[]>([]);
  const [painterStyle,setPainterStyle]=useState<StudioBulkStyle|null>(null);
  const [presetName,setPresetName]=useState('');
  const [presetChoice,setPresetChoice]=useState('');
  const [bulkPresets,setBulkPresets]=useState<{name:string;style:StudioBulkStyle}[]>(()=>{
    try{const saved=JSON.parse(localStorage.getItem('ksol-studio-bulk-presets-v1')||'[]');return Array.isArray(saved)?saved.filter(item=>item&&typeof item.name==='string'&&item.style&&typeof item.style==='object').slice(0,20):[];}catch{return [];}
  });
  const copyBulkAppearance=()=>{
    const doc=iframe.current?.contentDocument,view=doc?.defaultView;
    if(!doc||!view||!multiSelectors.length)return;
    const node=doc.querySelector<HTMLElement>(multiSelectors[multiSelectors.length-1]);
    if(!node||!studioMultiEligible(node))return;
    const computed=view.getComputedStyle(node);
    const copied:StudioBulkStyle={color:hex(computed.color,'#18263b'),backgroundColor:hex(computed.backgroundColor,'')||undefined,
      fontSize:Math.min(72,Math.max(8,parseFloat(computed.fontSize)||16)),borderRadius:Math.min(48,Math.max(0,parseFloat(computed.borderRadius)||0)),
      padding:Math.min(40,Math.max(0,parseFloat(computed.paddingTop)||0)),marginTop:Math.min(120,Math.max(0,parseFloat(computed.marginTop)||0)),marginBottom:Math.min(120,Math.max(0,parseFloat(computed.marginBottom)||0)),
      fontWeight:(['400','500','600','700','800'].includes(computed.fontWeight)?computed.fontWeight:'400') as StudioBulkStyle['fontWeight'],
      textAlign:(['left','center','right','justify'].includes(computed.textAlign)?computed.textAlign:'left') as StudioBulkStyle['textAlign']};
    setPainterStyle(copied);setNotice('Appearance copied from the last selected element. Select targets and paste style.');
  };
  const saveBulkPreset=()=>{
    const name=presetName.trim().slice(0,50);if(!name||!painterStyle)return;
    const next=[...bulkPresets.filter(item=>item.name!==name),{name,style:painterStyle}].slice(-20);
    setBulkPresets(next);setPresetChoice(name);setPresetName('');
    try{localStorage.setItem('ksol-studio-bulk-presets-v1',JSON.stringify(next));setNotice('Style preset saved in this browser.');}catch{setNotice('Preset retained for this session only.');}
  };
  const removeBulkPreset=()=>{
    const next=bulkPresets.filter(item=>item.name!==presetChoice);setBulkPresets(next);setPresetChoice('');
    try{localStorage.setItem('ksol-studio-bulk-presets-v1',JSON.stringify(next));}catch{/* session only */}
  };
  const [multiRedo,setMultiRedo]=useState<StudioMultiRules[]>([]);
  const multiRef=useRef(false);multiRef.current=multiMode;
  const setMultiTargets=(nodes:HTMLElement[],append=false)=>{
    const selectors=nodes.filter(studioMultiEligible).map(selectorFor).filter(s=>s.length<1024&&safeSelector(s));
    setMultiSelectors(prev=>Array.from(new Set([...(append?prev:[]),...selectors])).slice(0,1000));
  };
  const multiExpand=(kind:'parent'|'children'|'similar')=>{
    const doc=iframe.current?.contentDocument;if(!doc||designOnly)return;
    const anchor=doc.querySelector<HTMLElement>(multiSelectors[multiSelectors.length-1]||selected?.selector||'body');
    if(!anchor||!studioMultiEligible(anchor))return;
    if(kind==='parent'){if(anchor.parentElement&&studioMultiEligible(anchor.parentElement))setMultiTargets([anchor.parentElement]);}
    else if(kind==='children')setMultiTargets(Array.from(anchor.querySelectorAll<HTMLElement>('*')).filter(studioMultiEligible));
    else setMultiTargets(Array.from(doc.querySelectorAll<HTMLElement>(anchor.tagName.toLowerCase())).filter(studioMultiEligible));
  };
  const setMultiRules=(rules:StudioMultiRules)=>{
    if(designOnly||(user&&isAdmin&&!cloudReady))return;
    setDraft(prev=>({...prev,multiRules:{...prev.multiRules,[pageId]:rules}}));markDirty();
  };
  const changeMulti=(patch:StudioBulkStyle|null)=>{
    if(!multiSelectors.length||designOnly||(user&&isAdmin&&!cloudReady))return;
    const before=draft.multiRules?.[pageId]||{},after={...before};
    multiSelectors.forEach(selector=>{if(patch)after[selector]={...after[selector],...patch};else delete after[selector];});
    if(Object.keys(after).length>1000){setNotice('Limit: 1000 individual bulk targets per page. Use semantic groups for larger changes.');return;}
    setMultiUndo(prev=>[...prev,before].slice(-30));setMultiRedo([]);setMultiRules(after);
  };
  const multiHistory=(redo:boolean)=>{
    const stack=redo?multiRedo:multiUndo;if(!stack.length)return;
    const before=draft.multiRules?.[pageId]||{};
    setMultiRules(stack[stack.length-1]);
    if(redo){setMultiRedo(prev=>prev.slice(0,-1));setMultiUndo(prev=>[...prev,before]);}
    else{setMultiUndo(prev=>prev.slice(0,-1));setMultiRedo(prev=>[...prev,before]);}
  };
  useEffect(()=>{
    const doc=iframe.current?.contentDocument;if(!ready||!doc)return;
    renderStudioMultiRules(doc,draft.multiRules?.[pageId],designOnly);
    if(!multiMode)return;
    const nodes=multiSelectors.map(selector=>doc.querySelector<HTMLElement>(selector)).filter((node):node is HTMLElement=>!!node&&studioMultiEligible(node));
    nodes.forEach(node=>node.setAttribute('data-studio-multi-selected','true'));
    const highlight=doc.createElement('style');highlight.textContent='[data-studio-multi-selected="true"]{outline:2px dashed #0d9488!important;outline-offset:-2px;}';doc.head.appendChild(highlight);
    return()=>{nodes.forEach(node=>node.removeAttribute('data-studio-multi-selected'));highlight.remove();};
  },[ready,multiMode,multiSelectors,draft.multiRules,pageId,designOnly]);
  const [bulkGroup,setBulkGroup] = useState<StudioBulkGroup>('navigation');
  const [bulkScope,setBulkScope]=useState<'page'|'website'>('page');
  const [bulkCount,setBulkCount] = useState(0);
  const [bulkUndo,setBulkUndo] = useState<{group:StudioBulkGroup; shared:boolean; before:StudioBulkStyle|undefined; after:StudioBulkStyle|undefined}[]>([]);
  const [bulkRedo,setBulkRedo] = useState<{group:StudioBulkGroup; shared:boolean; before:StudioBulkStyle|undefined; after:StudioBulkStyle|undefined}[]>([]);
  const bulkSharedRevision = useRef(0);
  const bulkIsShared = STUDIO_SHARED_GROUPS.includes(bulkGroup)||bulkScope==='website';
  const bulkStyle = (bulkIsShared ? draft.sharedBulkRules?.[bulkGroup] : draft.bulkRules?.[pageId]?.[bulkGroup]) || {};
  const writeBulkStyle = (group:StudioBulkGroup,value:StudioBulkStyle|undefined,shared:boolean) => {
    if (user && isAdmin && !cloudReady) return;
    if (designOnly && !STUDIO_SHARED_GROUPS.includes(group)) return;
    setDraft(prev=>{
      const rules = {...(shared?prev.sharedBulkRules:prev.bulkRules?.[pageId])};
      if(value && Object.values(value).some(v=>v!==undefined))rules[group]=value;else delete rules[group];
      return shared?{...prev,sharedBulkRules:rules}:{...prev,bulkRules:{...prev.bulkRules,[pageId]:rules}};
    });
    markDirty();
    if(shared)bulkSharedRevision.current=revisionRef.current;
  };
  const changeBulkStyle = (value:StudioBulkStyle|undefined) => {
    if(user&&isAdmin&&!cloudReady)return;
    const before = bulkIsShared?draft.sharedBulkRules?.[bulkGroup]:draft.bulkRules?.[pageId]?.[bulkGroup];
    setBulkUndo(prev=>[...prev,{group:bulkGroup,shared:bulkIsShared,before,after:value}].slice(-40));setBulkRedo([]);
    writeBulkStyle(bulkGroup,value,bulkIsShared);
  };
  const bulkHistory = (redo:boolean) => {
    const stack=redo?bulkRedo:bulkUndo;
    const edit=stack[stack.length-1];if(!edit)return;
    writeBulkStyle(edit.group,redo?edit.after:edit.before,edit.shared);
    if(redo){setBulkRedo(prev=>prev.slice(0,-1));setBulkUndo(prev=>[...prev,edit]);}
    else{setBulkUndo(prev=>prev.slice(0,-1));setBulkRedo(prev=>[...prev,edit]);}
  };
  useEffect(()=>{
    const doc=iframe.current?.contentDocument;if(!ready||!doc)return;
    renderStudioBulkRules(doc,draft.bulkRules?.[pageId],draft.sharedBulkRules,designOnly);
    if(!bulkOpen||multiMode)return;
    const nodes=studioBulkTargets(doc,bulkGroup);
    setBulkCount(nodes.length);
    const outlines=nodes.map(node=>({node,previous:node.style.outline}));
    nodes.forEach(node=>{node.style.outline='2px dashed #0284c7';});
    return()=>{outlines.forEach(({node,previous})=>{node.style.outline=previous;});};
  },[ready,bulkOpen,multiMode,bulkGroup,draft.bulkRules,draft.sharedBulkRules,pageId,designOnly]);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [explorerSearch, setExplorerSearch] = useState('');
  const [explorerItems, setExplorerItems] = useState<ExplorerItem[]>([]);
  const [collapsedLayers, setCollapsedLayers] = useState<string[]>([]);
  const [layerFilter, setLayerFilter] = useState<'all' | 'editable' | 'sections'>('all');
  const [layerLimit, setLayerLimit] = useState(80);
  const [sectionTargets, setSectionTargets] = useState<{ selector: string; label: string }[]>([]);
  const [componentDestination, setComponentDestination] = useState('');

  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [managedComponentId, setManagedComponentId] = useState<string | null>(null);
  const [componentUndo, setComponentUndo] = useState<Record<string, Added[][]>>({});
  const [componentRedo, setComponentRedo] = useState<Record<string, Added[][]>>({});
  const toolbarRootRef = useRef<HTMLDivElement>(null);
  const inspectorRootRef = useRef<HTMLElement>(null);
  const [toolbarPos, setToolbarPos] = useState(() => ({ x: 12, y: Math.min(260, Math.max(12, window.innerHeight - 140)) }));
  const [inspectorPos, setInspectorPos] = useState(() => ({ x: Math.max(12, window.innerWidth - 372), y: window.innerWidth < 1200 ? Math.max(300, Math.round(window.innerHeight * 0.5)) : 180 }));
  const [inspectorSize, setInspectorSize] = useState(() => ({
    width: Math.min(340, Math.max(240, window.innerWidth - 24)),
    height: window.innerWidth < 1200 ? Math.min(430, Math.max(240, window.innerHeight - Math.max(300, Math.round(window.innerHeight * 0.5)) - 12)) : Math.min(520, Math.max(240, window.innerHeight - 200)),
  }));
  const clampToViewport = (position: number, size: number, viewport: number) =>
    Math.max(8, Math.min(position, Math.max(8, viewport - size - 8)));
  const startFloatingDrag = (event: React.PointerEvent<HTMLButtonElement>, kind: 'toolbar' | 'inspector') => {
    if (event.button !== 0) return;
    const rect = (kind === 'toolbar' ? toolbarRootRef.current : inspectorRootRef.current)?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    const startX = event.clientX, startY = event.clientY;
    const onMove = (move: PointerEvent) => {
      const x = clampToViewport(rect.left + move.clientX - startX, rect.width, window.innerWidth);
      const y = clampToViewport(rect.top + move.clientY - startY, rect.height, window.innerHeight);
      if (kind === 'toolbar') setToolbarPos({ x, y });
      else setInspectorPos({ x, y });
    };
    const stop = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop, { once: true });
    window.addEventListener('pointercancel', stop, { once: true });
  };
  const startInspectorResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const rect = inspectorRootRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    const startX = event.clientX, startY = event.clientY;
    const onMove = (move: PointerEvent) => {
      const availableWidth = Math.max(240, window.innerWidth - rect.left - 8);
      const availableHeight = Math.max(240, window.innerHeight - rect.top - 8);
      setInspectorSize({
        width: Math.max(Math.min(280, availableWidth), Math.min(availableWidth, rect.width + move.clientX - startX)),
        height: Math.max(Math.min(240, availableHeight), Math.min(availableHeight, rect.height + move.clientY - startY)),
      });
    };
    const stop = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop, { once: true });
    window.addEventListener('pointercancel', stop, { once: true });
  };
  useEffect(() => {
    const ensureVisible = () => {
      const toolbar = toolbarRootRef.current?.getBoundingClientRect();
      setToolbarPos(current => ({ x: clampToViewport(current.x, toolbar?.width || 600, window.innerWidth), y: clampToViewport(current.y, toolbar?.height || 85, window.innerHeight) }));
      setInspectorSize(current => ({ width: Math.min(current.width, Math.max(240, window.innerWidth - 24)), height: Math.min(current.height, Math.max(240, window.innerHeight - 24)) }));
      setInspectorPos(current => ({ x: clampToViewport(current.x, inspectorRootRef.current?.getBoundingClientRect().width || 340, window.innerWidth), y: clampToViewport(current.y, inspectorRootRef.current?.getBoundingClientRect().height || 520, window.innerHeight) }));
    };
    window.addEventListener('resize', ensureVisible);
    return () => window.removeEventListener('resize', ensureVisible);
  }, []);
  const themeName: StudioTheme = draft.themes?.[pageId] && STUDIO_THEMES[draft.themes[pageId]]
    ? draft.themes[pageId] : 'original';
  const customPalette = safeStudioPalette(draft.customPalettes?.[pageId]);
  const globalPalette = safeStudioPalette(draft.globalPalette);
  const effectivePalette = customPalette || (themeName === 'original' && !designOnly ? globalPalette : null);
  const globalPaletteRevision = useRef(0);
  const [globalInput, setGlobalInput] = useState<StudioColourPalette>({ primary: '#0b3979', accent: '#0d9488', surface: '#ffffff' });
  useEffect(() => {
    setGlobalInput(globalPalette || { primary: '#0b3979', accent: '#0d9488', surface: '#ffffff' });
  }, [globalPalette?.primary, globalPalette?.accent, globalPalette?.surface]);
  const applyGlobalPalette = (value: StudioColourPalette | null) => {
    if (designOnly || (user && isAdmin && !cloudReady)) return;
    const next = value === null ? null : safeStudioPalette(value);
    if (value && !next) return;
    setDraft(current => ({ ...current, globalPalette: next }));
    markDirty();
    globalPaletteRevision.current = revisionRef.current;
    setNotice(next ? 'Global palette applied to eligible pages without local themes. Save Draft to keep it.' : 'Global palette removed from Draft.');
  };
  const [paletteInput, setPaletteInput] = useState<StudioColourPalette>({ primary: '#0b3979', accent: '#0d9488', surface: '#ffffff' });
  useEffect(() => {
    const preset = STUDIO_THEMES[themeName];
    setPaletteInput(customPalette || { primary: preset.primary, accent: preset.accent, surface: preset.surface });
  }, [pageId, themeName, customPalette?.primary, customPalette?.accent, customPalette?.surface]);
  const applyCustomPalette = (value: StudioColourPalette | null) => {
    if (designOnly || (user && isAdmin && !cloudReady)) return;
    const next = value === null ? null : safeStudioPalette(value);
    if (value && !next) return;
    setDraft(current => ({ ...current, customPalettes: { ...(current.customPalettes || {}), [pageId]: next } }));
    markDirty();
    setNotice(next ? 'Custom page palette applied to Preview. Save Draft to retain it.' : 'Custom palette cleared; selected theme restored.');
  };
  const chooseTheme = (next: StudioTheme) => {
    if (user && isAdmin && !cloudReady) { setNotice('Load Cloud Draft before changing themes.'); return; }
    setDraft(current => ({ ...current, themes: { ...(current.themes || {}), [pageId]: next }, customPalettes: { ...(current.customPalettes || {}), [pageId]: null } }));
    markDirty();
    setThemesOpen(false);
    setNotice('Theme changed in Preview. Save Cloud Draft to keep the selected theme.');
  };


  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const history = await getActiveWebsiteConfigVersions();
        if (!active) return;
        const latest = history.find(item => item.status === 'draft') || history.find(item => item.status === 'published');
        const saved = latest?.config.visualEditor as Draft | undefined;
        if (saved?.version === 1 && saved.pages && typeof saved.pages === 'object') setDraft({ version: 1, pages: saved.pages, addedComponents: saved.addedComponents || {}, themes: saved.themes || {}, customPalettes: saved.customPalettes || {}, globalPalette: safeStudioPalette(saved.globalPalette), customPages: saved.customPages || [], bulkRules:saved.bulkRules||{}, sharedBulkRules:saved.sharedBulkRules||{}, multiRules:saved.multiRules||{}, globalColourReplacements:safeStudioColourReplacements(saved.globalColourReplacements) });
        setStatus(latest ? 'Cloud Draft · Version ' + latest.version_number : 'Cloud Draft अभी खाली है');
        setCloudReady(true);
      } catch (error) {
        if (active) { setStatus(error instanceof Error ? error.message : 'Cloud Draft load नहीं हुआ'); setCloudReady(false); }
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => { setReady(false); setSelected(null); setManagedComponentId(null); targetRef.current = null; }, [src, srcDoc, pageId]);

  const addDomNode = (doc: Document, item: Added, mediaUrl?: string) => {
    if (!safeSelector(item.parentSelector) || doc.querySelector('[data-builder-component-id="' + item.id + '"]')) return;
    const parent = item.parentContainerId && item.kind !== 'container' ? findStudioContainerSlot(doc, item.parentContainerId) : item.parentContainerId ? null : doc.querySelector(item.parentSelector);
    if (!parent) return;
    let node: HTMLElement;
    const structured = renderStructuredStudioBlock(doc, item);
    if (structured) node = structured;
    else if (item.kind === 'image') {
      const img = doc.createElement('img');
      img.alt = item.altText || item.text;
      const source = mediaUrl || (!item.mediaPath ? safeStudioMediaUrl(item.url || '') : null);
      if (source) img.src = source;
      img.style.cssText = 'display:block;max-width:100%;max-height:420px;object-fit:contain;border-radius:12px;margin:16px 0;';
      if (source) node = img;
      else { const placeholder = doc.createElement('div'); placeholder.textContent = 'Image · Choose a library asset or public HTTPS image URL in Inspector'; placeholder.style.cssText = 'padding:24px;border:2px dashed #93c5fd;border-radius:12px;margin:16px 0;'; node = placeholder; }
    } else if (item.kind === 'divider') {
      const hr = doc.createElement('hr'); hr.style.cssText = 'margin:24px 0;border:0;border-top:1px solid #cbd5e1;'; node = hr;
    } else if (item.kind === 'spacer') {
      const spacer = doc.createElement('div'); spacer.style.cssText = 'height:32px;'; spacer.setAttribute('aria-hidden', 'true'); node = spacer;
    } else if (item.kind === 'button') {
      const button = doc.createElement('button'); button.type = 'button'; button.textContent = item.text; button.style.cssText = 'display:inline-flex;padding:10px 18px;border:0;border-radius:10px;background:#0b3979;color:white;font-weight:700;margin:12px 0;'; node = button;
    } else if (item.kind === 'heading') {
      const h = doc.createElement('h2'); h.textContent = item.text; h.style.cssText = 'font-size:28px;font-weight:800;color:#0b3979;margin:20px 0 12px;'; node = h;
    } else if (item.kind === 'text') {
      const p = doc.createElement('p'); p.textContent = item.text; p.style.cssText = 'font-size:16px;line-height:1.7;color:#334155;margin:12px 0;'; node = p;
    } else if (item.kind === 'columns') {
      const div = doc.createElement('div'); div.textContent = item.text + '  |  Second column'; div.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;padding:18px;background:#eff6ff;border-radius:14px;margin:16px 0;'; node = div;
    } else if (item.kind === 'video' && mediaUrl) {
      const video = doc.createElement('video'); video.src = mediaUrl; video.controls = true;
      video.style.cssText = 'display:block;width:100%;max-height:440px;background:#0f172a;border-radius:14px;margin:16px 0;';
      node = video;
    } else if (item.kind === 'video' && item.url && studioYouTubeEmbed(item.url)) {
      const player = doc.createElement('iframe');
      player.title = item.text || 'YouTube video player';
      player.src = studioYouTubeEmbed(item.url)!;
      player.allow = 'accelerometer; encrypted-media; gyroscope; picture-in-picture';
      player.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
      player.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      player.style.cssText = 'display:block;width:100%;aspect-ratio:16/9;border:0;border-radius:14px;background:#0f172a;margin:16px 0;';
      node = player;
    } else if (item.kind === 'video' && item.url && safeStudioMediaUrl(item.url)) {
      const video = doc.createElement('video');
      video.src = safeStudioMediaUrl(item.url)!; video.controls = true; video.preload = 'metadata';
      video.style.cssText = 'display:block;width:100%;max-height:460px;background:#0f172a;border-radius:14px;margin:16px 0;';
      node = video;
    } else if (item.kind === 'video') {
      const div = doc.createElement('div'); div.textContent = 'Video Player · Select an MP4, WEBM or YouTube URL in Inspector'; div.style.cssText = 'display:grid;place-items:center;min-height:160px;background:#0f172a;color:white;border-radius:14px;margin:16px 0;padding:20px;text-align:center;'; node = div;
    } else if (item.kind === 'pdf' && item.url && safeStudioMediaUrl(item.url)) {
      const box = doc.createElement('section');
      box.style.cssText = 'padding:12px;border:1px solid #cbd5e1;background:white;border-radius:14px;margin:16px 0;';
      const caption = doc.createElement('strong'); caption.textContent = item.text || 'PDF Reader';
      caption.style.cssText = 'display:block;margin:4px 6px 12px;color:#0b3979;';
      const pdf = doc.createElement('iframe');
      pdf.title = item.text || 'PDF document reader';
      pdf.src = safeStudioMediaUrl(item.url)!;
      pdf.setAttribute('sandbox', '');
      pdf.setAttribute('referrerpolicy', 'no-referrer');
      pdf.loading = 'lazy';
      pdf.style.cssText = 'display:block;width:100%;height:570px;max-height:72vh;border:0;background:#f8fafc;';
      const link = doc.createElement('a'); link.href = safeStudioMediaUrl(item.url)!;
      link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.textContent = 'Open PDF in a new tab';
      link.style.cssText = 'display:block;margin:10px 6px;color:#0b3979;font-size:13px;';
      box.append(caption,pdf,link); node = box;
    } else if (item.kind === 'pdf') {
      const box = doc.createElement('section');
      box.textContent = 'PDF Reader · Add an HTTPS PDF document URL in Inspector';
      box.style.cssText = 'padding:45px 25px;border:2px dashed #93c5fd;border-radius:14px;background:#eff6ff;color:#0b3979;margin:16px 0;text-align:center;';
      node = box;
    } else if (item.kind === 'quote') {
      const quote = doc.createElement('blockquote');
      quote.style.cssText = 'border-left:4px solid #0b3979;padding:18px 22px;background:#f0f7ff;border-radius:8px;margin:20px 0;';
      const words = doc.createElement('p'); words.textContent = item.text; words.style.cssText = 'font-size:20px;line-height:1.6;font-style:italic;color:#1e3a5f;';
      const attribution = doc.createElement('cite'); attribution.textContent = item.subtitle || 'Attribution'; attribution.style.cssText = 'display:block;margin-top:10px;font-size:13px;color:#475569;';
      quote.append(words, attribution); node = quote;
    } else if (item.kind === 'faq') {
      const details = doc.createElement('details');
      details.style.cssText = 'margin:14px 0;padding:16px 18px;border:1px solid #bfdbfe;background:#f8fafc;border-radius:12px;';
      const summary = doc.createElement('summary'); summary.textContent = item.text; summary.style.cssText = 'font-weight:700;color:#0f3b75;cursor:pointer;';
      const answer = doc.createElement('p'); answer.textContent = item.subtitle || 'Write your answer here.'; answer.style.cssText = 'margin-top:12px;line-height:1.7;color:#475569;';
      details.append(summary, answer); node = details;
    } else if (item.kind === 'callout') {
      const aside = doc.createElement('aside');
      aside.style.cssText = 'padding:18px 20px;margin:16px 0;border-left:4px solid #0d9488;background:#f0fdfa;border-radius:12px;';
      const heading = doc.createElement('strong'); heading.textContent = item.text; heading.style.cssText = 'display:block;color:#115e59;font-size:17px;';
      const description = doc.createElement('p'); description.textContent = item.subtitle || 'Add your important notice.'; description.style.cssText = 'margin-top:8px;line-height:1.7;color:#134e4a;';
      aside.append(heading, description); node = aside;
    } else if (item.kind === 'stat') {
      const card = doc.createElement('section');
      card.style.cssText = 'padding:22px;margin:16px 0;border:1px solid #cbd5e1;background:#fff;border-radius:16px;text-align:center;';
      const value = doc.createElement('strong'); value.textContent = item.text; value.style.cssText = 'display:block;color:#0b3979;font-size:38px;font-weight:800;';
      const caption = doc.createElement('p'); caption.textContent = item.subtitle || 'Statistic description'; caption.style.cssText = 'margin-top:8px;color:#475569;font-size:14px;';
      card.append(value, caption); node = card;
    } else if (item.kind === 'hero') {
      const hero = doc.createElement('section'); hero.style.cssText = 'margin:16px 0;padding:50px 28px;background:linear-gradient(130deg,#0b3979,#0e7490);border-radius:22px;color:white;text-align:center;';
      const title = doc.createElement('h2'); title.textContent = item.text; title.style.cssText = 'font-size:clamp(26px,4vw,48px);font-weight:800;color:white;';
      const subtitle = doc.createElement('p'); subtitle.textContent = item.subtitle || 'Add your main message.'; subtitle.style.cssText = 'margin:15px auto 0;max-width:650px;line-height:1.7;color:white;';
      hero.append(title,subtitle); node = hero;
    } else if (item.kind === 'steps') {
      const section = doc.createElement('section'); section.style.cssText = 'padding:24px;margin:16px 0;border:1px solid #dbeafe;border-radius:16px;background:#f8fafc;';
      const title = doc.createElement('h2'); title.textContent = item.text; title.style.cssText = 'color:#0b3979;font-size:24px;margin-bottom:16px;';
      section.appendChild(title);
      (item.subtitle || 'Step 1: Learn\nStep 2: Practice\nStep 3: Review')
        .split('\n').filter(Boolean).slice(0,12).forEach((line,index) => {
          const paragraph = doc.createElement('p'); paragraph.textContent = (index+1) + '. ' + line.trim();
          paragraph.style.cssText = 'margin:12px 0;padding:12px 16px;border-radius:10px;background:white;border-left:3px solid #0d9488;color:#334155;';
          section.appendChild(paragraph);
        });
      node = section;
    } else {
      const section = doc.createElement('section'); section.textContent = item.text; section.style.cssText = 'padding:20px;background:#f1f5f9;border:1px solid #dbe5f0;border-radius:16px;margin:16px 0;'; node = section;
    }
    if (['image','video','pdf'].includes(item.kind)) applyStudioMediaLayout(node, item.mediaLayout);
    applyStudioComponentDesign(node, item.design);
    node.dataset.builderComponentId = item.id;
    attachStudioResponsiveLayout(node, item.id, item.responsive);
    ensureStudioEffectsStyles(doc);
    applyStudioEffects(node, item.effects);
    parent.appendChild(node);
  };

  useEffect(() => {
    if (!ready) return;
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    ensureStudioEffectsStyles(doc);
    const previous = doc.querySelector('style[data-studio-theme]');
    previous?.remove();
    if (themeName === 'original' && !effectivePalette) return;
    const themeStyle = doc.createElement('style');
    themeStyle.setAttribute('data-studio-theme', effectivePalette ? (customPalette ? 'custom' : 'global') : themeName);
    // Predefined palettes only, and entirely inside the temporary Preview iframe.
    themeStyle.textContent = effectivePalette ? studioCustomPaletteCss(effectivePalette) : studioPresetThemeCss(themeName);
    doc.head.appendChild(themeStyle);
    return () => { themeStyle.remove(); };
  }, [ready, themeName, pageId, srcDoc, effectivePalette?.primary, effectivePalette?.accent, effectivePalette?.surface, !!customPalette]);

  useEffect(() => {
    if (!ready) return;
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    Object.values({ ...(draft.pages[pageId] || {}), ...pendingOverrides.current }).forEach(item => {
      if (!safeSelector(item.selector)) return;
      const element = doc.querySelector(item.selector) as HTMLElement | null;
      if (!element || (protectedElement(element) && !(designOnly && protectedDesignTarget(element)))) return;
      if (item.textEditable && textLeaf(element)) element.textContent = (item.text || '').slice(0, 2000);
      const s = item.style;
      element.style.color = s.color;
      // `original` means no background override: retain gradients, transparency and inherited design.
      if (/^#[0-9a-f]{6}$/i.test(s.backgroundColor)) element.style.backgroundColor = s.backgroundColor;
      element.style.fontSize = Math.min(72, Math.max(8, s.fontSize)) + 'px';
      element.style.fontWeight = s.fontWeight; element.style.textAlign = s.textAlign;
      renderTypography(element, s);
      element.style.marginTop = s.marginTop + 'px'; element.style.marginBottom = s.marginBottom + 'px';
      element.style.padding = s.padding + 'px'; element.style.borderRadius = s.borderRadius + 'px';
      element.style.marginLeft = s.marginLeft + 'px';
      applyElementSizing(element, s);
      applyStudioMove(element, s.moveX || 0, s.moveY || 0);
      applyStudioVisibility(element, !!s.hidden);
      applyStudioEffects(element, s.effects);
    });
    // Reconcile editor-owned nodes only, leaving original website markup intact.
    doc.querySelectorAll('style[data-studio-responsive-layout]').forEach(node => node.remove());
    doc.querySelectorAll('[data-builder-component-id]').forEach(node => node.remove());
    let current = true;
    const items = draft.addedComponents?.[pageId] || [];
    [...items.filter(item => !item.parentContainerId), ...items.filter(item => !!item.parentContainerId)].forEach(item => {
      const client = supabase;
      if (item.mediaPath && client && user?.id) {
        void client.storage.from('visual-studio-media').createSignedUrl(item.mediaPath, 3600)
          .then(({ data }) => { if (current) addDomNode(doc, item, data?.signedUrl); })
          .catch(() => { if (current) addDomNode(doc, item); });
      } else addDomNode(doc, item);
    });
    return () => { current = false; };
  }, [ready, draft, pageId, user?.id, designOnly]);

  useEffect(() => {
    if (!ready) return;
    const doc = iframe.current?.contentDocument;
    const view = doc?.defaultView;
    if (!doc || !view) return;
    let overlay: HTMLDivElement | null = null;
    let active: HTMLElement | null = null;
    const draw = () => {
      if (!overlay || !active) return;
      const rect = active.getBoundingClientRect();
      overlay.style.left = rect.left + 'px'; overlay.style.top = rect.top + 'px';
      overlay.style.width = Math.max(1, rect.width) + 'px'; overlay.style.height = Math.max(1, rect.height) + 'px';
    };
    let suppressNextClick = false;
    const moveSelectedDown = (event: PointerEvent) => {
      if (!designOnly || canvasToolRef.current !== 'move' || event.button !== 0) return;
      const clicked = event.target as HTMLElement | null;
      if (!clicked || typeof clicked.closest !== 'function' || clicked.closest('[data-visual-editor-ui]')) return;
      const selectors = multiSelectorsRef.current;
      let nodes: HTMLElement[] = [];
      if (selectors.length) {
        const selectedNodes = selectors.map(selector => doc.querySelector<HTMLElement>(selector)).filter((node): node is HTMLElement => !!node && isVisualMoveTarget(node));
        if (!selectedNodes.some(node => node === clicked || node.contains(clicked))) return;
        nodes = selectedNodes;
      } else {
        const activeTarget = targetRef.current;
        if (!activeTarget || !(activeTarget === clicked || activeTarget.contains(clicked))) return;
        if (!isVisualMoveTarget(activeTarget)) { setNotice('Only static visual sections can be moved; functional controls stay fixed.'); return; }
        nodes = [activeTarget];
      }
      if (!nodes.length) return;
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      const startX = event.clientX, startY = event.clientY;
      const starts = nodes.map(element => {
        const selector = selectorFor(element);
        const existing = pendingOverrides.current[selector] || currentDraft.current.pages[pageId]?.[selector];
        const selectedNow = selectedRef.current?.selector === selector ? styleRef.current : existing?.style;
        return { element, selector, x: selectedNow?.moveX || 0, y: selectedNow?.moveY || 0 };
      });
      let dx = 0, dy = 0, didMove = false;
      const move = (pointer: PointerEvent) => {
        dx = pointer.clientX - startX; dy = pointer.clientY - startY;
        if (Math.abs(dx) + Math.abs(dy) > 2) didMove = true;
        starts.forEach(item => applyStudioMove(item.element, item.x + dx, item.y + dy));
        draw(); pointer.preventDefault();
      };
      const finish = () => {
        doc.removeEventListener('pointermove', move); doc.removeEventListener('pointerup', finish); doc.removeEventListener('pointercancel', finish);
        if (!didMove) return;
        suppressNextClick = true; view.setTimeout(() => { suppressNextClick = false; }, 0);
        if (starts.length === 1 && selectedRef.current?.selector === starts[0].selector) {
          setStyle(current => ({ ...current, moveX: starts[0].x + dx, moveY: starts[0].y + dy }));
        } else {
          starts.forEach(item => writeVisualOverrideRef.current(item.element, { moveX: item.x + dx, moveY: item.y + dy }));
          markDirty();
        }
        setNotice(starts.length === 1 ? 'Selected element moved and dropped in Preview. Save Cloud Draft to keep it.' : starts.length + ' selected elements moved together. Save Cloud Draft to keep the layout.');
      };
      doc.addEventListener('pointermove', move); doc.addEventListener('pointerup', finish); doc.addEventListener('pointercancel', finish);
    };

    const selectElement = (event: MouseEvent) => {
      if (suppressNextClick) { suppressNextClick = false; event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation(); return; }
      const clicked = event.target as HTMLElement | null;
      if (!clicked || typeof clicked.closest !== 'function' || clicked.closest('[data-visual-editor-ui]')) return;
      if (canvasToolRef.current === 'frame') { event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation(); return; }
      if (canvasToolRef.current === 'text') {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        if (designOnly && clicked.closest('form,button,a,input,textarea,select,[role=button],[data-visual-editor-protected]')) {
          setNotice('Protected page safe mode: add Text only in a neutral section, not inside a form or functional control.'); setCanvasTool('select'); return;
        }
        insertComponentRef.current('text', clicked); setCanvasTool('select'); return;
      }
      if (canvasToolRef.current === 'delete') {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        if (designOnly) {
          const owned = clicked.closest<HTMLElement>('[data-builder-component-id]');
          if (owned?.dataset.builderComponentId) deleteComponentRef.current(owned.dataset.builderComponentId);
          else {
            const candidate = clicked.closest<HTMLElement>('h1,h2,h3,h4,h5,h6,p,li,span,strong,em,img,section,article,aside,figure,div');
            if (candidate && isVisualDeleteTarget(candidate)) deleteVisualElementRef.current(candidate);
            else setNotice('Only static visual elements can be hidden in Draft. Forms, buttons, links and functional controls are protected.');
          }
        } else {
          const owned = clicked.closest<HTMLElement>('[data-builder-component-id]');
          if (owned?.dataset.builderComponentId) deleteComponentRef.current(owned.dataset.builderComponentId);
          else setNotice('Original website elements and functional app controls are protected. Delete only Studio-owned components.');
        }
        return;
      }
      if(rectangleRef.current){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();return;}
      if (designOnly && multiRef.current && canvasToolRef.current !== 'move') {
        const candidate = clicked.closest<HTMLElement>('h1,h2,h3,h4,h5,h6,p,li,span,strong,em,img,section,article,aside,figure,div');
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        if (!candidate || !isVisualMoveTarget(candidate)) { setNotice('Area selection supports static visual elements only; functional controls are protected.'); return; }
        const selector = selectorFor(candidate);
        if (selector.length >= 1024 || !safeSelector(selector)) return;
        setMultiSelectors(current => current.includes(selector) ? current.filter(value => value !== selector) : [...current, selector].slice(0,1000));
        setNotice('Area selection: click static elements to add or remove them from the selection.');
        return;
      }
      if(!designOnly && (multiRef.current || event.ctrlKey || event.metaKey || event.shiftKey)){
        const candidate=clicked.closest<HTMLElement>('button,a,h1,h2,h3,h4,h5,h6,p,li,span,strong,em,img,label,section,article,header,footer,main,aside,nav,figure,div');
        event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
        if(!candidate||!studioMultiEligible(candidate))return;
        const target=candidate.closest<HTMLElement>('button,a')||candidate;
        if(!studioMultiEligible(target))return;
        const selector=selectorFor(target);if(selector.length>=1024||!safeSelector(selector))return;
        if(targetRef.current)targetRef.current.style.outline=originalOutlineRef.current;
        targetRef.current=null;active=null;overlay?.remove();overlay=null;setSelected(null);setManagedComponentId(null);
        setBulkOpen(true);setMultiMode(true);setInspectorOpen(true);
        setMultiSelectors(prev=>{
          if(event.shiftKey){
            const siblings=Array.from(target.parentElement?.children||[]).filter(studioMultiEligible).map(selectorFor).filter(s=>s.length<1024&&safeSelector(s));
            return Array.from(new Set([...prev,...siblings])).slice(0,1000);
          }
          return prev.includes(selector)?prev.filter(s=>s!==selector):[...prev,selector].slice(0,1000);
        });return;
      }
      const added = clicked.closest<HTMLElement>('[data-builder-component-id]');
      if (added) {
        // FAQ summaries retain their native expand/collapse interaction.
        if (!clicked.closest('summary')) { event.preventDefault(); event.stopPropagation(); }
        if (targetRef.current) targetRef.current.style.outline = originalOutlineRef.current;
        targetRef.current = null;
        setSelected(null);
        setManagedComponentId(added.dataset.builderComponentId || null);
        setInspectorOpen(true);
        return;
      }
      setManagedComponentId(null);
      // Never execute navigation, form submission or destructive controls while editing.
      // On protected pages these controls are appearance-only: no text/behavior edits.
      const operationalControl = clicked.closest('button,a,input,select,textarea,form,[role=button]');
      if (operationalControl) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      }
      const candidate = clicked.closest<HTMLElement>('h1,h2,h3,h4,h5,h6,p,li,span,strong,em,button,a,img,input,select,textarea,label,form,section,article,header,footer,main,aside,nav,figure,div');
      if (!candidate || !(selectable(candidate) || (designOnly && protectedDesignTarget(candidate))) || candidate === doc.body || candidate.id === 'root') return;
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      if (targetRef.current) targetRef.current.style.outline = originalOutlineRef.current;
      active = candidate; targetRef.current = candidate;
      originalOutlineRef.current = candidate.style.outline;
      originalStyleRef.current = candidate.getAttribute('style');
      candidate.style.outline = '2px solid #f59e0b';
      const computed = view.getComputedStyle(candidate);
      const rect = candidate.getBoundingClientRect();
      const editable = !designOnly && textLeaf(candidate);
      const selector = selectorFor(candidate);
      if (!initialBackground.current[selector]) initialBackground.current[selector] = {
        value: candidate.style.getPropertyValue('background-color'),
        priority: candidate.style.getPropertyPriority('background-color'),
      };
      const existing = pendingOverrides.current[selector] || currentDraft.current.pages[pageId]?.[selector];
      const nextSelected: Selected = { tag: candidate.tagName.toLowerCase(), text: editable ? existing?.text ?? candidate.textContent ?? '' : '', selector, width: rect.width, height: rect.height, textEditable: editable };
      setSelected(nextSelected);
      setBackgroundSwatch(hex(computed.backgroundColor, '#ffffff'));
      const nextStyle = visualStyleFromElement(candidate, existing);
      selectionBaseline.current = JSON.stringify({ text: nextSelected.text, style: nextStyle });
      setStyle(nextStyle);
      setInspectorOpen(true);
      if (!overlay) {
        overlay = doc.createElement('div'); overlay.dataset.visualEditorUi = 'resize-overlay';
        overlay.style.cssText = 'position:fixed;z-index:2147483000;pointer-events:none;border:1px solid #0ea5e9;box-sizing:border-box;';
        const handles = [
          { direction: 'nw', position: 'left:-6px;top:-6px;', cursor: 'nwse-resize' },
          { direction: 'n', position: 'left:50%;top:-6px;transform:translateX(-50%);', cursor: 'ns-resize' },
          { direction: 'ne', position: 'right:-6px;top:-6px;', cursor: 'nesw-resize' },
          { direction: 'e', position: 'right:-6px;top:50%;transform:translateY(-50%);', cursor: 'ew-resize' },
          { direction: 'se', position: 'right:-6px;bottom:-6px;', cursor: 'nwse-resize' },
          { direction: 's', position: 'left:50%;bottom:-6px;transform:translateX(-50%);', cursor: 'ns-resize' },
          { direction: 'sw', position: 'left:-6px;bottom:-6px;', cursor: 'nesw-resize' },
          { direction: 'w', position: 'left:-6px;top:50%;transform:translateY(-50%);', cursor: 'ew-resize' },
        ] as const;
        handles.forEach(({ direction, position, cursor }) => {
          const handle = doc.createElement('button'); handle.type = 'button'; handle.dataset.visualEditorUi = 'resize-handle';
          handle.dataset.resizeDirection = direction;
          handle.setAttribute('aria-label', 'Resize selected element from ' + direction);
          handle.style.cssText = 'position:absolute;'+position+'width:12px;height:12px;border:2px solid white;border-radius:4px;background:#0284c7;box-shadow:0 1px 5px #0f172a66;cursor:'+cursor+';pointer-events:auto;touch-action:none;padding:0;';
          overlay!.appendChild(handle);
          handle.addEventListener('pointerdown', pointer => {
            pointer.preventDefault(); pointer.stopPropagation(); pointer.stopImmediatePropagation();
            if (!active) return;
            const direction = handle.dataset.resizeDirection || 'se';
            const rectStart = active.getBoundingClientRect(), startX = pointer.clientX, startY = pointer.clientY;
            const activeStyle = styleRef.current;
            const startMarginLeft = activeStyle.marginLeft, startMarginTop = activeStyle.marginTop;
            let width = rectStart.width, height = rectStart.height;
            let marginLeft = startMarginLeft, marginTop = startMarginTop;
            const move = (e: PointerEvent) => {
              const dx = e.clientX - startX, dy = e.clientY - startY;
              const minWidth = Math.max(40, activeStyle.minWidth || 40), maxWidth = activeStyle.maxWidth || 2400;
              const minHeight = Math.max(24, activeStyle.minHeight || 24), maxHeight = activeStyle.maxHeight || 1600;
              width = Math.max(minWidth, Math.min(maxWidth, rectStart.width + (direction.includes('e') ? dx : direction.includes('w') ? -dx : 0)));
              height = Math.max(minHeight, Math.min(maxHeight, rectStart.height + (direction.includes('s') ? dy : direction.includes('n') ? -dy : 0)));
              if (direction.includes('w')) marginLeft = startMarginLeft + (rectStart.width - width);
              if (direction.includes('n')) marginTop = startMarginTop + (rectStart.height - height);
              active!.style.boxSizing = 'border-box'; active!.style.width = width + 'px'; active!.style.height = height + 'px';
              active!.style.marginLeft = marginLeft + 'px'; active!.style.marginTop = marginTop + 'px'; draw();
            };
            const finish = () => {
              view.removeEventListener('pointermove', move); view.removeEventListener('pointerup', finish); view.removeEventListener('pointercancel', finish);
              const rect = active?.getBoundingClientRect();
              const finalWidth = Math.round(rect?.width || width), finalHeight = Math.round(rect?.height || height);
              setStyle(s => ({ ...s, width: finalWidth, height: finalHeight, marginLeft, marginTop }));
              setSelected(s => s ? { ...s, width: finalWidth, height: finalHeight } : s);
              setNotice('Resize applied in Preview. Save Cloud Draft to keep it.');
            };
            view.addEventListener('pointermove', move); view.addEventListener('pointerup', finish); view.addEventListener('pointercancel', finish);
          });
        });
        doc.body.appendChild(overlay);
      }
      draw();
    };
    let framePreview: HTMLDivElement | null = null;
    let frameStart: { x: number; y: number; parent: HTMLElement } | null = null;
    const clearFrame = () => { framePreview?.remove(); framePreview = null; frameStart = null; };
    const frameDown = (event: PointerEvent) => {
      if (canvasToolRef.current !== 'frame' || event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function' || target.closest('[data-visual-editor-ui],form,[data-visual-editor-protected],[data-builder-component-id]')) return;
      if (designOnly && target.closest('button,a,input,textarea,select,[role=button]')) { setNotice('Protected page safe mode: draw Frames in a neutral section, away from functional controls.'); return; }
      const parent = target.closest<HTMLElement>('main,section,article') || doc.querySelector<HTMLElement>('main');
      if (!parent || parent.closest('form,[data-visual-editor-protected],[data-visual-editor-ui],[data-builder-component-id]')) return;
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      clearFrame(); frameStart = { x: event.clientX, y: event.clientY, parent };
      framePreview = doc.createElement('div'); framePreview.dataset.visualEditorUi = 'frame-draw-preview';
      framePreview.style.cssText = 'position:fixed;z-index:2147483002;pointer-events:none;border:2px dashed #195ca5;background:rgba(112,167,218,.18);box-shadow:0 0 0 1px #fff inset;'; doc.body.appendChild(framePreview);
    };
    const frameMove = (event: PointerEvent) => {
      if (!frameStart || !framePreview) return;
      event.preventDefault();
      Object.assign(framePreview.style, { left: Math.min(frameStart.x,event.clientX)+'px', top: Math.min(frameStart.y,event.clientY)+'px', width: Math.abs(event.clientX-frameStart.x)+'px', height: Math.abs(event.clientY-frameStart.y)+'px' });
    };
    const frameUp = (event: PointerEvent) => {
      if (!frameStart) return;
      const initial = frameStart, width = Math.abs(event.clientX-initial.x), height = Math.abs(event.clientY-initial.y);
      clearFrame(); event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      if (width < 60 || height < 48) { setNotice('Frame बनाने के लिए कम-से-कम 60 × 48 px का क्षेत्र खींचें।'); return; }
      createFrameRef.current(initial.parent, width, height);
    };
    let rectangle:HTMLDivElement|null=null, start:{x:number;y:number;append:boolean}|null=null;
    const clearRectangle=()=>{rectangle?.remove();rectangle=null;start=null;};
    const rectangleDown=(event:PointerEvent)=>{
      const target = event.target as HTMLElement | null;
      if(!rectangleRef.current||event.button!==0||!target?.closest||target.closest('[data-visual-editor-ui]'))return;
      if(designOnly&&target.closest('button,a,input,textarea,select,[role=button],form,[data-visual-editor-protected]')){setNotice('Start Area Select on a neutral part of the page, not on a functional control.');return;}
      event.preventDefault();event.stopImmediatePropagation();
      if(targetRef.current)targetRef.current.style.outline=originalOutlineRef.current;
      targetRef.current=null;active=null;overlay?.remove();overlay=null;setSelected(null);setManagedComponentId(null);
      clearRectangle();start={x:event.clientX,y:event.clientY,append:event.ctrlKey||event.metaKey||event.shiftKey};
      rectangle=doc.createElement('div');rectangle.dataset.visualEditorUi='rectangle-selection';
      rectangle.style.cssText='position:fixed;z-index:2147483001;pointer-events:none;border:2px dashed #0d9488;background:rgba(13,148,136,.12);box-sizing:border-box;';
      doc.body.appendChild(rectangle);
    };
    const rectangleMove=(event:PointerEvent)=>{
      if(!start||!rectangle)return;
      event.preventDefault();
      Object.assign(rectangle.style,{left:Math.min(start.x,event.clientX)+'px',top:Math.min(start.y,event.clientY)+'px',width:Math.abs(event.clientX-start.x)+'px',height:Math.abs(event.clientY-start.y)+'px'});
    };
    const rectangleUp=(event:PointerEvent)=>{
      if(!start)return;const initial=start;clearRectangle();event.preventDefault();event.stopImmediatePropagation();
      const left=Math.min(initial.x,event.clientX),right=Math.max(initial.x,event.clientX),top=Math.min(initial.y,event.clientY),bottom=Math.max(initial.y,event.clientY);
      if(right-left<5||bottom-top<5)return;
      const nodes=Array.from(doc.querySelectorAll<HTMLElement>('main *,header *,nav *,footer *')).filter(node=>designOnly?isVisualMoveTarget(node):studioMultiEligible(node)).filter(node=>{
        const rect=node.getBoundingClientRect();return rect.width>0&&rect.height>0&&rect.left>=left&&rect.right<=right&&rect.top>=top&&rect.bottom<=bottom;
      });
      const set=new Set(nodes);
      const outer=nodes.filter(node=>{let parent=node.parentElement;while(parent){if(set.has(parent))return false;parent=parent.parentElement;}return true;});
      setMultiTargets(outer,initial.append);
      if(designOnly){setMultiMode(true);setCanvasTool('select');setInspectorOpen(true);}
      setNotice('Rectangle selected '+Math.min(outer.length,1000)+' visible elements.');
    };
    doc.addEventListener('pointerdown',moveSelectedDown,true);
    doc.addEventListener('pointerdown',frameDown,true);doc.addEventListener('pointermove',frameMove,true);doc.addEventListener('pointerup',frameUp,true);doc.addEventListener('pointercancel',clearFrame,true);
    doc.addEventListener('pointerdown',rectangleDown,true);doc.addEventListener('pointermove',rectangleMove,true);doc.addEventListener('pointerup',rectangleUp,true);doc.addEventListener('pointercancel',clearRectangle,true);
    doc.addEventListener('click', selectElement, true);
    view.addEventListener('scroll', draw, true); view.addEventListener('resize', draw);
    return () => {
      clearFrame();doc.removeEventListener('pointerdown',moveSelectedDown,true);doc.removeEventListener('pointerdown',frameDown,true);doc.removeEventListener('pointermove',frameMove,true);doc.removeEventListener('pointerup',frameUp,true);doc.removeEventListener('pointercancel',clearFrame,true);
      clearRectangle();doc.removeEventListener('pointerdown',rectangleDown,true);doc.removeEventListener('pointermove',rectangleMove,true);doc.removeEventListener('pointerup',rectangleUp,true);doc.removeEventListener('pointercancel',clearRectangle,true);
      doc.removeEventListener('click', selectElement, true); view.removeEventListener('scroll', draw, true); view.removeEventListener('resize', draw);
      if (targetRef.current) targetRef.current.style.outline = originalOutlineRef.current;
      overlay?.remove(); targetRef.current = null;
    };
  }, [ready, src, srcDoc, pageId, designOnly]);

  useEffect(() => {
    if (!ready || !selected) return;
    const element = targetRef.current;
    if (!element || (protectedElement(element) && !(designOnly && protectedDesignTarget(element)))) return;
    if (selected.textEditable) element.textContent = selected.text.slice(0, 2000);
    element.style.color = style.color;
    // Selection must never paint a transparent or gradient frame black (or any other colour).
    if (/^#[0-9a-f]{6}$/i.test(style.backgroundColor)) element.style.backgroundColor = style.backgroundColor;
    element.style.fontSize = style.fontSize + 'px'; element.style.fontWeight = style.fontWeight;
    renderTypography(element, style);
    element.style.textAlign = style.textAlign; element.style.marginTop = style.marginTop + 'px';
    element.style.marginBottom = style.marginBottom + 'px'; element.style.padding = style.padding + 'px';
    element.style.borderRadius = style.borderRadius + 'px'; element.style.marginLeft = style.marginLeft + 'px';
    applyElementSizing(element, style);
    applyStudioMove(element, style.moveX || 0, style.moveY || 0);
    applyStudioVisibility(element, !!style.hidden);
    ensureStudioEffectsStyles(element.ownerDocument);
    applyStudioEffects(element, style.effects);
    const rect = element.getBoundingClientRect();
    const overlay = element.ownerDocument.querySelector<HTMLElement>('[data-visual-editor-ui="resize-overlay"]');
    if (overlay) {
      overlay.style.left = rect.left + 'px';
      overlay.style.top = rect.top + 'px';
      overlay.style.width = Math.max(1, rect.width) + 'px';
      overlay.style.height = Math.max(1, rect.height) + 'px';
    }
    setSelected(current => {
      if (!current || (Math.abs(current.width - rect.width) < 0.5 && Math.abs(current.height - rect.height) < 0.5)) return current;
      return { ...current, width: rect.width, height: rect.height };
    });
  }, [ready, selected?.text, style, designOnly]);

  const applySmartPreset = (preset: StudioDesignPreset) => {
    if (!selected) { setNotice('First select any text, card, button or section.'); return; }
    const next: Partial<StyleDraft> = preset === 'clean'
      ? { padding: 12, borderRadius: 6, backgroundColor: '#ffffff', color: '#0f172a', fontWeight: '400' }
      : preset === 'rounded'
        ? { padding: 24, borderRadius: 22, backgroundColor: '#eff6ff', color: '#0b3979', fontWeight: '600' }
        : preset === 'glass'
          ? { padding: 24, borderRadius: 18, backgroundColor: '#f1f5f9', color: '#334155', fontWeight: '500' }
          : { padding: 20, borderRadius: 10, backgroundColor: '#0b3979', color: '#ffffff', fontWeight: '800' };
    setStyle(current => ({ ...current, ...next }));
    setNotice('Smart design preset applied in Preview. Save Cloud Draft to keep it.');
  };
  const pageComponents = draft.addedComponents?.[pageId] || [];
  const managedComponent = pageComponents.find(item => item.id === managedComponentId);
  const componentDesign = managedComponent?.design || {};
  const changeComponentDesign = (patch: Partial<StudioComponentDesign>) => {
    if (!managedComponent || managedComponent.locked || designOnly) return;
    updateComponent(managedComponent.id, {design:{...componentDesign,...patch}});
  };
  const activeDevice: StudioDevice = mobile ? 'mobile' : tablet ? 'tablet' : 'desktop';
  const responsiveRule = managedComponent?.responsive?.[activeDevice] || {};
  const updateResponsiveRule = (patch: StudioResponsiveRule) => {
    if (!managedComponent || managedComponent.locked || designOnly) return;
    updateComponent(managedComponent.id, { responsive: { ...managedComponent.responsive, [activeDevice]: { ...responsiveRule, ...patch } } });
  };
  const resetResponsiveRule = () => {
    if (!managedComponent || managedComponent.locked || designOnly) return;
    const next = { ...managedComponent.responsive };
    delete next[activeDevice];
    updateComponent(managedComponent.id, { responsive: next });
  };
  const isComponentLocked = (item: Added | undefined) => !!(item?.locked || (item?.parentContainerId && pageComponents.find(parent => parent.id === item.parentContainerId)?.locked));
  const managedSiblings = managedComponent ? pageComponents.filter(item => (item.parentContainerId || item.parentSelector) === (managedComponent.parentContainerId || managedComponent.parentSelector)) : [];
  const managedSiblingIndex = managedSiblings.findIndex(item => item.id === managedComponentId);
  const batchItems = pageComponents.filter(item => batchIds.includes(item.id));
  const toggleBatch = (item: Added) => {
    const ids = item.groupId ? pageComponents.filter(other => other.groupId === item.groupId).map(other => other.id) : [item.id];
    setBatchIds(current => ids.every(id => current.includes(id)) ? current.filter(id => !ids.includes(id)) : Array.from(new Set([...current, ...ids])));
  };
  useEffect(() => {
    if (!ready || !managedComponentId || designOnly) { setSectionTargets([]); return; }
    const doc = iframe.current?.contentDocument;
    const targets = Array.from(doc?.querySelectorAll<HTMLElement>('main, section, article') || [])
      .filter(node => !node.closest('form,[data-visual-editor-protected],[data-builder-component-id],[data-visual-editor-ui]'))
      .map((node, index) => {
        const heading = node.querySelector('h1,h2,h3,h4')?.textContent?.trim().slice(0, 65);
        return { selector: selectorFor(node), label: (index + 1) + '. ' + node.tagName.toLowerCase() + (heading ? ' · ' + heading : '') };
      }).filter(item => safeSelector(item.selector)).slice(0, 100);
    setSectionTargets(targets);
    setComponentDestination(managedComponent?.parentSelector || '');
  }, [ready, managedComponentId, managedComponent?.parentSelector, designOnly]);
  const replaceComponents = (next: Added[], message: string) => {
    if (user && isAdmin && !cloudReady) { setNotice('Cloud Draft लोड होने के बाद edit करें।'); return; }
    setComponentUndo(prev => ({ ...prev, [pageId]: [...(prev[pageId] || []), pageComponents].slice(-30) }));
    setComponentRedo(prev => ({ ...prev, [pageId]: [] }));
    setDraft(prev => ({ ...prev, addedComponents: { ...(prev.addedComponents || {}), [pageId]: next } }));
    markDirty();
    setNotice(message + ' · Save Cloud Draft to keep changes.');
  };
  replaceComponentsRef.current = replaceComponents;
  const createFrame = (parent: HTMLElement, width: number, height: number) => {
    const parentSelector = selectorFor(parent);
    if (!safeSelector(parentSelector) || parent.closest('form,[data-visual-editor-protected],[data-visual-editor-ui],[data-builder-component-id]')) { setNotice('इस जगह Frame नहीं बनाया जा सकता। किसी सुरक्षित page section में प्रयास करें।'); return; }
    const item: Added = { id: 'builder-' + crypto.randomUUID(), kind: 'container', text: 'New Frame', subtitle: '', parentSelector,
      design: { width: Math.round(Math.max(60,Math.min(2400,width))), height: Math.round(Math.max(48,Math.min(1600,height))), minWidth: 60, minHeight: 48, background: '#edf3fa', borderColor: '#70a7da', borderWidth: 1, radius: 14, padding: 12, shadow: 'soft' } };
    const existing = currentDraft.current.addedComponents?.[pageId] || [];
    replaceComponentsRef.current([...existing,item], 'Frame created');
    setManagedComponentId(item.id); setInspectorOpen(true); setCanvasTool('select');
  };
  createFrameRef.current = createFrame;
  const groupBatch = () => {
    if (batchItems.length < 2 || batchItems.some(item => item.locked || item.groupId)) return;
    if (new Set(batchItems.map(item => item.parentContainerId || item.parentSelector)).size !== 1) { setNotice('Group components within the same section.'); return; }
    const groupId = 'group-' + crypto.randomUUID();
    replaceComponents(pageComponents.map(item => batchIds.includes(item.id) ? { ...item, groupId } : item), 'Editor selection group created');
  };
  const ungroupBatch = () => {
    const groups = new Set(batchItems.filter(item => item.groupId).map(item => item.groupId));
    if (pageComponents.some(item => item.groupId && groups.has(item.groupId) && item.locked)) { setNotice('Unlock all group members before ungrouping.'); return; }
    replaceComponents(pageComponents.map(item => item.groupId && groups.has(item.groupId) ? { ...item, groupId: undefined } : item), 'Editor selection group removed');
  };
  const lockBatch = (locked: boolean) => {
    if (!batchItems.length) return;
    replaceComponents(pageComponents.map(item => batchIds.includes(item.id) ? { ...item, locked } : item), locked ? 'Selected components locked' : 'Selected components unlocked');
  };
  const undoComponents = () => {
    const history = componentUndo[pageId] || [];
    if (!history.length) return;
    setComponentUndo(prev => ({ ...prev, [pageId]: history.slice(0, -1) }));
    setComponentRedo(prev => ({ ...prev, [pageId]: [...(prev[pageId] || []), pageComponents].slice(-30) }));
    setDraft(prev => ({ ...prev, addedComponents: { ...(prev.addedComponents || {}), [pageId]: history[history.length - 1] } }));
    setManagedComponentId(null);
    markDirty();
    setNotice('Undo applied to added components.');
  };
  const redoComponents = () => {
    const future = componentRedo[pageId] || [];
    if (!future.length) return;
    setComponentRedo(prev => ({ ...prev, [pageId]: future.slice(0, -1) }));
    setComponentUndo(prev => ({ ...prev, [pageId]: [...(prev[pageId] || []), pageComponents].slice(-30) }));
    setDraft(prev => ({ ...prev, addedComponents: { ...(prev.addedComponents || {}), [pageId]: future[future.length - 1] } }));
    setManagedComponentId(null);
    markDirty();
    setNotice('Redo applied to added components.');
  };
  const reorderOwnedComponents = (sourceId: string, targetId: string) => {
    if (!sourceId || sourceId === targetId) return;
    const sourceIndex = pageComponents.findIndex(item => item.id === sourceId);
    const targetIndex = pageComponents.findIndex(item => item.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0 || isComponentLocked(pageComponents[sourceIndex]) || isComponentLocked(pageComponents[targetIndex])) return;
    if (designOnly && [pageComponents[sourceIndex], pageComponents[targetIndex]].some(item => !['text','container'].includes(item.kind))) {
      setNotice('Protected page safe mode: only Studio Text and Frame components can be moved.'); return;
    }
    if ((pageComponents[sourceIndex].parentContainerId || pageComponents[sourceIndex].parentSelector) !== (pageComponents[targetIndex].parentContainerId || pageComponents[targetIndex].parentSelector)) {
      setNotice('Drag & Drop ordering works within the same website section. Use the page editor to choose another section.');
      return;
    }
    const next = [...pageComponents];
    const [moving] = next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, moving);
    replaceComponents(next, 'Studio components reordered with Drag & Drop');
  };
  const selectOwnedComponent = (id: string) => {
    const doc = iframe.current?.contentDocument;
    const element = Array.from(doc?.querySelectorAll<HTMLElement>('[data-builder-component-id]') || [])
      .find(node => node.dataset.builderComponentId === id);
    element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (targetRef.current) targetRef.current.style.outline = originalOutlineRef.current;
    targetRef.current = null;
    setSelected(null);
    setManagedComponentId(id);
    setInspectorOpen(true);
    setNotice('Studio-owned component selected in Explorer. Drag rows to reorder within one section.');
  };
  const updateComponent = (id: string, patch: Partial<Pick<Added, 'text' | 'subtitle' | 'url' | 'effects' | 'mediaPath' | 'altText' | 'mediaLayout' | 'responsive' | 'design'>>) => {
    const item = pageComponents.find(component => component.id === id);
    if (!item || isComponentLocked(item) || (designOnly && !['text','container'].includes(item.kind))) return;
    replaceComponents(pageComponents.map(item => item.id === id ? { ...item, ...patch } : item), 'Component updated');
  };
  const moveToSection = (id: string, destination: string) => {
    if (designOnly || !safeSelector(destination)) return;
    const doc = iframe.current?.contentDocument;
    const parent = doc?.querySelector(destination);
    if (!parent || !parent.matches('main,section,article') || parent.closest('form,[data-visual-editor-protected],[data-builder-component-id],[data-visual-editor-ui]')) {
      setNotice('Choose a safe public-page section.'); return;
    }
    const item = pageComponents.find(component => component.id === id);
    if (!item || isComponentLocked(item) || item.groupId || (!item.parentContainerId && item.parentSelector === destination)) return;
    if (item.kind === 'container' && pageComponents.some(child => child.parentContainerId === id && child.locked)) { setNotice('Unlock container children before moving it.'); return; }
    replaceComponents(pageComponents.map(component => component.id === id ? { ...component, parentSelector: destination, parentContainerId: undefined } : component.parentContainerId === id ? { ...component, parentSelector: destination } : component), 'Component moved to selected section');
  };
  const moveIntoContainer = (id: string, containerId: string) => {
    const item = pageComponents.find(component => component.id === id);
    const container = pageComponents.find(component => component.id === containerId);
    const oldContainer = pageComponents.find(component => component.id === item?.parentContainerId);
    if (!item || (designOnly && item.kind !== 'text') || item.kind === 'container' || item.locked || item.groupId || oldContainer?.locked) return;
    if (containerId && (!container || container.kind !== 'container' || container.locked || container.parentContainerId)) return;
    if (item.parentContainerId === (containerId || undefined)) return;
    replaceComponents(pageComponents.map(component => component.id === id ? { ...component, parentContainerId: containerId || undefined, parentSelector: container?.parentSelector || item.parentSelector } : component), containerId ? 'Component moved inside layout container' : 'Component returned to its page section');
  };
  const duplicateComponent = (id: string) => {
    const index = pageComponents.findIndex(item => item.id === id);
    if (index < 0 || isComponentLocked(pageComponents[index]) || (designOnly && !['text','container'].includes(pageComponents[index].kind))) return;
    const copy = { ...pageComponents[index], groupId: undefined, id: 'builder-' + crypto.randomUUID() };
    replaceComponents([...pageComponents.slice(0,index+1), copy, ...pageComponents.slice(index+1)], 'Component duplicated');
    setManagedComponentId(copy.id);
  };
  const deleteComponent = (id: string) => {
    const item = pageComponents.find(component => component.id === id);
    if (!item) return;
    if (designOnly && !['text','container'].includes(item.kind)) { setNotice('Protected page safe mode: only Studio Text and Frame components can be deleted.'); return; }
    if (isComponentLocked(item)) { setNotice('Unlock this component before deleting it.'); return; }
    if (pageComponents.some(item => item.parentContainerId === id)) { setNotice('Move all children out before deleting this container.'); return; }
    replaceComponents(pageComponents.filter(item => item.id !== id), 'Component deleted');
    setBatchIds(current => current.filter(value => value !== id)); setManagedComponentId(null);
  };
  deleteComponentRef.current = deleteComponent;
  const writeVisualOverride = (element: HTMLElement, patch: Partial<StyleDraft>) => {
    const selector = selectorFor(element);
    if (!safeSelector(selector) || (designOnly && !isVisualMoveTarget(element))) return;
    const existing = pendingOverrides.current[selector] || currentDraft.current.pages[pageId]?.[selector];
    const nextStyle = { ...visualStyleFromElement(element, existing), ...patch };
    pendingOverrides.current[selector] = {
      selector, text: existing?.text || '', textEditable: !!existing?.textEditable, style: nextStyle,
    };
    applyStudioMove(element, nextStyle.moveX || 0, nextStyle.moveY || 0);
    applyStudioVisibility(element, !!nextStyle.hidden);
  };
  writeVisualOverrideRef.current = writeVisualOverride;

  const deleteVisualTargets = (targets: HTMLElement[]) => {
    const elements = Array.from(new Set(targets)).filter(isVisualDeleteTarget);
    if (!elements.length) { setNotice('No safe static visual elements are selected. Functional controls cannot be deleted.'); return; }
    const snapshots: VisualDeleteSnapshot[] = elements.map(element => {
      const selector = selectorFor(element);
      return {
        selector,
        previous: pendingOverrides.current[selector] || currentDraft.current.pages[pageId]?.[selector],
        display: element.style.getPropertyValue('display'),
        displayPriority: element.style.getPropertyPriority('display'),
      };
    });
    setVisualDeleteUndo(current => [...current, snapshots].slice(-30));
    elements.forEach(element => writeVisualOverride(element, { hidden: true }));
    markDirty();
    if (targetRef.current) targetRef.current.style.outline = originalOutlineRef.current;
    targetRef.current = null; setSelected(null); setStyle(defaults);
    setMultiSelectors([]); setMultiMode(false); setRectangleMode(false);
    setManagedComponentId(null); setCanvasTool('select');
    setNotice(elements.length === 1 ? 'Selected visual element hidden in Draft. Use Undo Delete to restore it.' : elements.length + ' visual elements hidden in Draft. Use Undo Delete to restore them.');
  };

  const deleteSelectedVisualElement = (element?: HTMLElement) => {
    const target = element || targetRef.current;
    if (!target || !isVisualDeleteTarget(target)) { setNotice('Select a static visual element first. Functional controls are protected.'); return; }
    deleteVisualTargets([target]);
  };
  deleteVisualElementRef.current = element => deleteSelectedVisualElement(element);

  const deleteSelectedVisualGroup = () => {
    const doc = iframe.current?.contentDocument;
    const elements = multiSelectors.map(selector => doc?.querySelector<HTMLElement>(selector)).filter((node): node is HTMLElement => !!node && isVisualDeleteTarget(node));
    deleteVisualTargets(elements);
  };

  const undoVisualDelete = () => {
    const snapshots = visualDeleteUndo[visualDeleteUndo.length - 1];
    const doc = iframe.current?.contentDocument;
    if (!snapshots || !doc) return;
    snapshots.forEach(snapshot => {
      const element = doc.querySelector<HTMLElement>(snapshot.selector);
      if (!element) return;
      if (snapshot.previous) {
        pendingOverrides.current[snapshot.selector] = snapshot.previous;
        applyStudioMove(element, snapshot.previous.style.moveX || 0, snapshot.previous.style.moveY || 0);
        applyStudioVisibility(element, !!snapshot.previous.style.hidden);
      } else {
        delete pendingOverrides.current[snapshot.selector];
        applyStudioMove(element, 0, 0);
        if (snapshot.display) element.style.setProperty('display', snapshot.display, snapshot.displayPriority);
        else element.style.removeProperty('display');
      }
    });
    setVisualDeleteUndo(current => current.slice(0, -1));
    markDirty();
    setNotice('Last Draft deletion restored in Preview. Save Cloud Draft to keep the restored layout.');
  };

  const deleteSelectedOwned = () => {
    if (designOnly && !managedComponentId && !batchIds.length) {
      if (multiSelectors.length) { deleteSelectedVisualGroup(); return; }
      if (selected) { deleteSelectedVisualElement(); return; }
      setNotice('Select a static visual element or use Area Select first.'); return;
    }
    const ids = managedComponentId ? [managedComponentId] : batchIds;
    if (!ids.length) { setNotice(selected ? 'Original website elements are protected; only Studio-owned components can be deleted.' : 'Select a Studio component first.'); return; }
    const selectedItems = pageComponents.filter(item => ids.includes(item.id));
    if (selectedItems.length !== ids.length) { setNotice('Only Studio-owned components can be deleted.'); return; }
    if (designOnly && selectedItems.some(item => !['text','container'].includes(item.kind))) { setNotice('Protected page safe mode: only Studio Text and Frame components can be deleted.'); return; }
    if (selectedItems.some(item => isComponentLocked(item))) { setNotice('Unlock selected components before deleting them.'); return; }
    const blocked = pageComponents.some(item => item.parentContainerId && ids.includes(item.parentContainerId) && !ids.includes(item.id));
    if (blocked) { setNotice('Selected Frame has child components. Move or select its children before deleting the Frame.'); return; }
    replaceComponents(pageComponents.filter(item => !ids.includes(item.id)), selectedItems.length === 1 ? 'Component deleted' : selectedItems.length + ' components deleted');
    setBatchIds(current => current.filter(value => !ids.includes(value))); setManagedComponentId(null); setCanvasTool('select');
  };
  const moveComponent = (id: string, offset: -1 | 1) => {
    const index = pageComponents.findIndex(item => item.id === id);
    if (index < 0) return;
    const parentKey = pageComponents[index].parentContainerId || pageComponents[index].parentSelector;
    const siblings = pageComponents.map((item, i) => ({ item, i })).filter(({item}) => (item.parentContainerId || item.parentSelector) === parentKey);
    const siblingIndex = siblings.findIndex(entry => entry.i === index);
    const other = siblings[siblingIndex + offset]?.i;
    if (other === undefined || isComponentLocked(pageComponents[index]) || isComponentLocked(pageComponents[other])) return;
    const next = [...pageComponents];
    [next[index], next[other]] = [next[other], next[index]];
    replaceComponents(next, 'Component reordered');
  };

  // Direct canvas reordering is restricted to Studio-owned nodes in the SAME parent.
  // Never mutate, drag, extract or rewrite native login/test/admin application markup.
  useEffect(() => {
    if (!ready) return;
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    const nodes = Array.from(doc.querySelectorAll<HTMLElement>('[data-builder-component-id]'));
    nodes.forEach(node => {
      const item = pageComponents.find(entry => entry.id === node.dataset.builderComponentId);
      const locked = item?.locked;
      const safeOnProtectedPage = !designOnly || (item && ['text','container'].includes(item.kind));
      node.draggable = canvasTool === 'move' && !!safeOnProtectedPage && !locked;
      node.title = locked ? 'Locked Studio Component' : canvasTool === 'move' && safeOnProtectedPage ? 'Drag to reorder within this section' : 'Select Move tool to drag this Studio Component';
    });
    let movingId: string | null = null;
    const dragStart = (event: DragEvent) => {
      if (canvasToolRef.current !== 'move') { event.preventDefault(); return; }
      const target = event.target;
      const owned = target && 'closest' in target ? (target as HTMLElement).closest<HTMLElement>('[data-builder-component-id]') : null;
      const item = pageComponents.find(entry => entry.id === owned?.dataset.builderComponentId);
      if (!owned?.dataset.builderComponentId || !item || item.locked || (designOnly && !['text','container'].includes(item.kind))) return;
      movingId = owned.dataset.builderComponentId;
      event.dataTransfer?.setData('text/plain', movingId);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    };
    const dragOver = (event: DragEvent) => {
      if (!movingId) return;
      const target = event.target;
      const dest = target && 'closest' in target ? (target as HTMLElement).closest<HTMLElement>('[data-builder-component-id]') : null;
      if (!dest || dest.dataset.builderComponentId === movingId) return;
      const from = pageComponents.find(item => item.id === movingId);
      const to = pageComponents.find(item => item.id === dest.dataset.builderComponentId);
      if (!from || !to || (designOnly && (![from,to].every(item => ['text','container'].includes(item.kind)))) || (from.parentContainerId || from.parentSelector) !== (to.parentContainerId || to.parentSelector)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    };
    const drop = (event: DragEvent) => {
      if (!movingId) return;
      const target = event.target;
      const dest = target && 'closest' in target ? (target as HTMLElement).closest<HTMLElement>('[data-builder-component-id]') : null;
      const source = movingId;
      movingId = null;
      if (!dest?.dataset.builderComponentId || source === dest.dataset.builderComponentId) return;
      const from = pageComponents.find(item => item.id === source);
      const to = pageComponents.find(item => item.id === dest.dataset.builderComponentId);
      if (!from || !to || (designOnly && (![from,to].every(item => ['text','container'].includes(item.kind)))) || (from.parentContainerId || from.parentSelector) !== (to.parentContainerId || to.parentSelector)) return;
      event.preventDefault();
      event.stopPropagation();
      reorderOwnedComponents(source, dest.dataset.builderComponentId);
    };
    const dragEnd = () => { movingId = null; };
    doc.addEventListener('dragstart', dragStart, true);
    doc.addEventListener('dragover', dragOver, true);
    doc.addEventListener('drop', drop, true);
    doc.addEventListener('dragend', dragEnd, true);
    return () => {
      doc.removeEventListener('dragstart', dragStart, true);
      doc.removeEventListener('dragover', dragOver, true);
      doc.removeEventListener('drop', drop, true);
      doc.removeEventListener('dragend', dragEnd, true);
      nodes.forEach(node => { node.removeAttribute('draggable'); node.removeAttribute('title'); });
    };
  }, [ready, pageId, pageComponents, canvasTool, designOnly]);

  const insertComponent = (kind: Kind, asset?: Media, insertionTarget?: HTMLElement) => {
    if (designOnly && kind !== 'text') { setNotice('Protected page safe mode: only static Text can be added from Components. Use Frame to create a layout container.'); return; }
    if (designOnly && insertionTarget?.closest('form,button,a,input,textarea,select,[role=button],[data-visual-editor-protected]')) { setNotice('Protected page safe mode: add Text only in a neutral section, not inside a form or functional control.'); return; }
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    const selectedElement = insertionTarget || targetRef.current;
    const parent = (selectedElement?.closest('main,section,article') as HTMLElement | null) || doc.querySelector('main') || (doc.body.firstElementChild as HTMLElement | null);
    if (!parent) { setNotice('इस page पर सुरक्षित insertion point नहीं मिला।'); return; }
    const parentSelector = selectorFor(parent as HTMLElement);
    if (!safeSelector(parentSelector)) { setNotice('इस page पर सुरक्षित insertion point नहीं मिला।'); return; }
    const item: Added = {
      id: 'builder-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
      kind,
      text: kind === 'heading' ? 'New section heading' :
        kind === 'text' ? 'Write your content here.' :
        kind === 'button' ? 'Button label' :
        kind === 'card' ? 'New content card' :
        kind === 'columns' ? 'First column content' :
        kind === 'video' ? 'Video lesson' :
        kind === 'pdf' ? 'PDF learning resource' :
        kind === 'hero' ? 'Welcome to our learning portal' :
        kind === 'steps' ? 'Learning Roadmap' :
        kind === 'quote' ? 'Learning opens new possibilities.' :
        kind === 'faq' ? 'What will I learn?' :
        kind === 'callout' ? 'Important announcement' :
        kind === 'stat' ? '100+' :
        kind === 'list' ? 'Key points' :
        kind === 'table' ? 'Study table' :
        kind === 'progress' ? 'Learning progress' :
        kind === 'featuregrid' ? 'Learning resources' :
        kind === 'resource' ? 'Recommended reading' : kind === 'container' ? 'Layout section' : asset?.name || 'New component',
      subtitle: kind === 'quote' ? 'Your source or attribution' :
        kind === 'faq' ? 'Write the answer here.' :
        kind === 'callout' ? 'Add the important details here.' :
        kind === 'stat' ? 'Courses and resources' :
        kind === 'hero' ? 'Explore our latest courses and lessons.' :
        kind === 'steps' ? 'Choose a lesson\\nPractice new skills\\nReview progress' :
        kind === 'list' ? 'First key point\nSecond key point\nThird key point' :
        kind === 'table' ? 'Topic | Details\nLesson 1 | Introduction\nLesson 2 | Practice' :
        kind === 'progress' ? '50\nIllustrative progress' :
        kind === 'featuregrid' ? 'Notes | Read chapter notes\nTests | Practice questions\nRevision | Review key facts' :
        kind === 'resource' ? 'Open the recommended learning material.' : undefined,
      parentSelector, ...(asset ? { mediaPath: asset.path, altText: mediaAlt || asset.altText || asset.name } : {}),
    };
    replaceComponents([...pageComponents, item], 'Component inserted');
    setManagedComponentId(item.id);
    setInspectorOpen(true);
    setComponentsOpen(false); setMediaOpen(false);
  };
  insertComponentRef.current = (kind, target) => insertComponent(kind, undefined, target);

  const extractSelectedStaticContent = () => {
    const element = targetRef.current;
    if (!element || !selected || designOnly || !selected.textEditable || !/^(H[1-6]|P|LI|SPAN|STRONG|EM)$/.test(element.tagName) || !textLeaf(element) || protectedElement(element)) {
      setNotice('Only static public-page text can be extracted. Protected forms, inputs and app behavior are excluded.');
      return;
    }
    const parent = element.closest<HTMLElement>('main,section,article');
    if (!parent || parent === element) {
      setNotice('No safe section found to extract this text into a Studio Component.');
      return;
    }
    const parentSelector = selectorFor(parent);
    if (!safeSelector(parentSelector)) {
      setNotice('No safe editable section found for this content.');
      return;
    }
    const content = (element.textContent || '').trim().slice(0, 2000);
    if (!content) {
      setNotice('Select a heading or text paragraph with visible content to extract.');
      return;
    }
    const kind: Kind = /^H[1-6]$/.test(element.tagName) ? 'heading' : 'text';
    const extracted: Added = {
      id: 'builder-' + crypto.randomUUID(),
      kind,
      text: content,
      parentSelector,
    };
    replaceComponents([...pageComponents, extracted], 'Static text extracted as an editable Studio Component; original page element preserved');
    element.style.outline = originalOutlineRef.current;
    targetRef.current = null;
    setSelected(null);
    setManagedComponentId(extracted.id);
    setInspectorOpen(true);
    setExplorerOpen(false);
  };

  const loadMedia = async () => {
    const client = supabase;
    if (!client || !user || !isAdmin) return;
    setMediaLoading(true); setMediaError('');
    try {
      const { data, error } = await client.storage.from('visual-studio-media').list(user.id, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } });
      if (error) throw error;
      const assets = await Promise.all((data || []).filter(item => item.name && !item.name.startsWith('.')).map(async (item): Promise<Media | null> => {
        const path = user.id + '/' + item.name;
        const { data: signed, error: signedError } = await client.storage.from('visual-studio-media').createSignedUrl(path, 3600);
        if (signedError || !signed?.signedUrl) return null;
        const mime = item.metadata?.mimetype || '';
        const metadata = item.metadata as Record<string, unknown> | undefined;
        const altText = typeof metadata?.altText === 'string' ? metadata.altText : '';
        return { name: typeof metadata?.originalName === 'string' ? metadata.originalName : item.name, altText, path, type: mime.startsWith('video/') ? 'video' as const : 'image' as const, url: signed.signedUrl };
      }));
      setMedia(assets.filter((item): item is Media => Boolean(item)));
    } catch (error) { setMediaError(error instanceof Error ? error.message : 'Media Library load नहीं हो सकी।'); }
    finally { setMediaLoading(false); }
  };

  const uploadMedia = async (file: File) => {
    const client = supabase;
    if (!client || !user || !isAdmin) { setMediaError('केवल सत्यापित Admin Media Upload कर सकता है।'); return; }
    const allowed = ['image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm'];
    if (!allowed.includes(file.type)) { setMediaError('केवल JPG, PNG, WEBP, GIF, AVIF, MP4 और WEBM फाइलें स्वीकार हैं।'); return; }
    if (file.size > 50 * 1024 * 1024) { setMediaError('फाइल का आकार 50 MB से कम होना चाहिए।'); return; }
    setMediaBusy(true); setMediaError('');
    try {
      const extension = file.name.split('.').pop()?.toLowerCase() || 'bin';
      const path = user.id + '/' + crypto.randomUUID() + '.' + extension;
      const { error } = await client.storage.from('visual-studio-media').upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false, metadata: { altText: mediaAlt.trim().slice(0, 300), originalName: file.name.slice(0, 180) } });
      if (error) throw error;
      setMediaAlt(''); await loadMedia();
    } catch (error) { setMediaError(error instanceof Error ? error.message : 'Upload विफल रहा।'); }
    finally { setMediaBusy(false); }
  };

  const refreshElementExplorer = () => {
    const doc = iframe.current?.contentDocument;
    if (!doc) { setExplorerItems([]); return; }
    const nodes = Array.from(doc.querySelectorAll<HTMLElement>(
      'main,header,footer,nav,aside,section,article,figure,form,label,div,h1,h2,h3,h4,h5,h6,p,button,a,img,input,select,textarea'
    ));
    const elements = nodes.filter(node => node !== doc.body && node.id !== 'root' &&
      !node.closest('[data-visual-editor-ui],[data-builder-component-id]')).slice(0, 1200);
    const elementSet = new Set(elements);
    const parents = new Map<HTMLElement, HTMLElement | null>();
    const childParents = new Set<HTMLElement>();
    for (const node of elements) {
      let parent = node.parentElement;
      while (parent && !elementSet.has(parent)) parent = parent.parentElement;
      parents.set(node, parent);
      if (parent) childParents.add(parent);
    }
    setExplorerItems(elements.map(node => {
      const name = node.tagName.toLowerCase();
      const id = node.id ? '#' + node.id.slice(0, 40) : '';
      const classes = typeof node.className === 'string'
        ? node.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(value => '.' + value.slice(0, 25)).join('')
        : '';
      const parent = parents.get(node) || null;
      let depth = 0;
      for (let cursor = parent; cursor; cursor = parents.get(cursor) || null) depth++;
      return { selector: selectorFor(node), tag: name, label: (name + id + classes).slice(0, 95), readOnly: !(selectable(node) || (designOnly && protectedDesignTarget(node))), parent: parent ? selectorFor(parent) : null, depth, hasChildren: childParents.has(node) };
    }));
  };
  useEffect(() => {
    if (ready && explorerOpen) refreshElementExplorer();
  }, [ready, explorerOpen, pageId, draft.addedComponents, designOnly]);

  const layerQuery = explorerSearch.trim().toLowerCase();
  const visibleLayers = explorerItems.filter(item =>
    (!layerQuery || (item.label + ' ' + item.selector).toLowerCase().includes(layerQuery)) &&
    (layerFilter !== 'editable' || !item.readOnly) &&
    (layerFilter !== 'sections' || ['main','header','footer','nav','aside','section','article'].includes(item.tag)) &&
    (layerQuery || layerFilter !== 'all' || !collapsedLayers.some(selector => item.selector.startsWith(selector + ' > ')))
  );
  const selectExplorerElement = (item: ExplorerItem) => {
    if (item.readOnly || !safeSelector(item.selector)) {
      setNotice('Protected page control: visible in Explorer, but credentials and functional actions are not editable.');
      return;
    }
    const element = iframe.current?.contentDocument?.querySelector(item.selector);
    if (!element) return;
    element.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // Use the editor's existing, guarded selection handler: never execute page actions.
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  };

  useEffect(() => {
    if (!ready || !selected || !safeSelector(selected.selector)) return;
    const signature = JSON.stringify({ text: selected.text, style });
    if (signature === selectionBaseline.current) return;
    const previous = selectionBaseline.current ? JSON.parse(selectionBaseline.current) as ElementEdit : null;
    if (previous) setElementHistory(history => ({
      ...history,
      [selected.selector]: { undo: [...(history[selected.selector]?.undo || []), previous].slice(-40), redo: [] },
    }));
    selectionBaseline.current = signature;
    pendingOverrides.current[selected.selector] = { selector: selected.selector, text: selected.textEditable ? selected.text.slice(0, 2000) : '', textEditable: selected.textEditable, style: { ...style } };
    markDirty();
  }, [ready, selected?.selector, selected?.text, style]);

  const selectedHistory = selected ? elementHistory[selected.selector] : undefined;
  const applyElementHistory = (direction: 'undo' | 'redo') => {
    if (!selected || !selectedHistory) return;
    const steps = selectedHistory[direction];
    if (!steps.length) return;
    const snapshot = steps[steps.length - 1];
    const current: ElementEdit = { text: selected.text, style: { ...style } };
    const opposite = direction === 'undo' ? 'redo' : 'undo';
    setElementHistory(history => ({ ...history, [selected.selector]: {
      ...selectedHistory, [direction]: steps.slice(0, -1),
      [opposite]: [...selectedHistory[opposite], current].slice(-40),
    } }));
    if (snapshot.style.backgroundColor === 'original' && targetRef.current) {
      const original = initialBackground.current[selected.selector];
      if (original?.value) targetRef.current.style.setProperty('background-color', original.value, original.priority);
      else targetRef.current.style.removeProperty('background-color');
    }
    selectionBaseline.current = JSON.stringify(snapshot);
    pendingOverrides.current[selected.selector] = {
      selector: selected.selector, text: selected.textEditable ? snapshot.text.slice(0, 2000) : '',
      textEditable: selected.textEditable, style: { ...snapshot.style },
    };
    setSelected(value => value ? { ...value, text: snapshot.text } : value);
    setStyle({ ...snapshot.style });
    markDirty();
    setNotice((direction === 'undo' ? 'Undo' : 'Redo') + ' applied to selected element. Save Draft to keep it.');
  };

  const saveCloudDraft = async () => {
    if (!supabase || !user || !isAdmin) { setStatus('Draft save करने के लिए Admin authentication आवश्यक है।'); return; }
    if (!cloudReady || savingRef.current) return;
    if (!dirty) { setStatus('No unsaved changes.'); return; }
    const revision = revisionRef.current;
    attemptedRevision.current = revision;
    const overrides = { ...pendingOverrides.current };
    const pageDraft = currentDraft.current;
    const saveGlobalPalette = globalPaletteRevision.current > 0 && globalPaletteRevision.current <= revision;
    const saveSharedBulk = bulkSharedRevision.current > 0 && bulkSharedRevision.current <= revision;
    const saveGlobalColours=globalColourRevision.current>0&&globalColourRevision.current<=revision;
    savingRef.current = true;
    setSaving(true); setStatus('Supabase Draft सेव हो रहा है…');
    try {
      const history = await getActiveWebsiteConfigVersions();
      const latest = history.find(item => item.status === 'draft') || history.find(item => item.status === 'published');
      const base: WebsiteConfig = latest?.config || { hero: {}, header: {}, sections: {}, palette: 'navy' };
      const existingVisual = (base.visualEditor || {}) as Draft;
      const next: Draft = {
        ...existingVisual,
        version: 1,
        pages: { ...(existingVisual.pages || {}), [pageId]: { ...(existingVisual.pages?.[pageId] || {}), ...overrides } },
        addedComponents: { ...(existingVisual.addedComponents || {}), [pageId]: (pageDraft.addedComponents?.[pageId] || []).map(item => ({ ...item, url: item.url ? safeStudioMediaUrl(item.url) || undefined : undefined })) },
        customPages: existingVisual.customPages || pageDraft.customPages || [],
        themes: { ...(existingVisual.themes || {}), [pageId]: pageDraft.themes?.[pageId] || 'original' },
        customPalettes: { ...(existingVisual.customPalettes || {}), [pageId]: pageDraft.customPalettes?.[pageId] || null },
        multiRules:{...existingVisual.multiRules,[pageId]:pageDraft.multiRules?.[pageId]||{}},
        bulkRules:{...existingVisual.bulkRules,[pageId]:pageDraft.bulkRules?.[pageId]||{}},
        globalColourReplacements:saveGlobalColours?pageDraft.globalColourReplacements||[]:existingVisual.globalColourReplacements||[],
        sharedBulkRules:saveSharedBulk?pageDraft.sharedBulkRules||{}:existingVisual.sharedBulkRules||{},
        globalPalette: saveGlobalPalette ? safeStudioPalette(pageDraft.globalPalette) : safeStudioPalette(existingVisual.globalPalette),
      };
      const savedId = await saveWebsiteConfigDraft({ ...base, visualEditor: next });
      onDraftSaved?.(savedId);
      // Preserve edits made while the request was in flight.
      for (const [key, value] of Object.entries(overrides)) {
        if (pendingOverrides.current[key] === value) delete pendingOverrides.current[key];
      }
      if (globalPaletteRevision.current <= revision) globalPaletteRevision.current = 0;
      if(bulkSharedRevision.current<=revision)bulkSharedRevision.current=0;
      if(globalColourRevision.current<=revision)globalColourRevision.current=0;
      setSavedRevision(revision);
      setDraft(current => ({ ...current, pages: { ...current.pages, [pageId]: { ...next.pages[pageId], ...pendingOverrides.current } } }));
      const refreshed = await getActiveWebsiteConfigVersions();
      const saved = refreshed.find(item => item.status === 'draft');
      setStatus(saved ? 'Cloud Draft saved · Version ' + saved.version_number : 'Cloud Draft saved');
      setNotice('Supabase में Draft सुरक्षित हुआ। Live website publish नहीं हुई।');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Cloud Draft सेव नहीं हुआ'); }
    finally { savingRef.current = false; setSaving(false); }
  };

  useEffect(() => {
    if (!autoSave || !dirty || !cloudReady || !user || !isAdmin || saving || attemptedRevision.current === dirtyRevision) return;
    const timeout = window.setTimeout(() => { void saveCloudDraft(); }, 8000);
    return () => window.clearTimeout(timeout);
  }, [autoSave, dirty, dirtyRevision, cloudReady, user, isAdmin, saving]);

  const restoreOriginalBackground = () => {
    const element = targetRef.current;
    if (!element) return;
    const original = element.ownerDocument.createElement('div');
    if (originalStyleRef.current) original.setAttribute('style', originalStyleRef.current);
    const background = original.style.getPropertyValue('background-color');
    if (background) element.style.setProperty('background-color', background, original.style.getPropertyPriority('background-color'));
    else element.style.removeProperty('background-color');
    setStyle(current => ({ ...current, backgroundColor: 'original' }));
    setNotice('Original background restored in Preview. Save Cloud Draft to keep it.');
  };

  const resetSelected = () => {
    const element = targetRef.current;
    if (!element) return;
    if (originalStyleRef.current === null) element.removeAttribute('style');
    else element.setAttribute('style', originalStyleRef.current);
    element.style.outline = originalOutlineRef.current;
    // Reset is a preview-only operation; discard pending edits for this element.
    if (selected && pendingOverrides.current[selected.selector]) { delete pendingOverrides.current[selected.selector]; markDirty(); }
    if (selected) setElementHistory(history => { const next = { ...history }; delete next[selected.selector]; return next; });
    selectionBaseline.current = '';
    targetRef.current = null; setSelected(null); setStyle(defaults);
    setNotice('चयनित element का मूल style केवल Preview में लौटाया गया।');
  };

  useEffect(() => { if (mediaOpen) void loadMedia(); }, [mediaOpen, user?.id, isAdmin]);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.altKey) return;
      const key = event.key.toLowerCase();
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"]'));
      if (!typing && !event.ctrlKey && !event.metaKey) {
        if (key === 'v') { setCanvasTool('select'); return; }
        if (key === 'f' && !designOnly) { setCanvasTool('frame'); setNotice('Frame tool active · drag on the Preview to draw a frame.'); return; }
        if (key === 't' && !designOnly) { setCanvasTool('text'); setNotice('Text tool active · click a safe section in Preview.'); return; }
        if (key === 'm' && !designOnly) { setCanvasTool('move'); setNotice('Move tool active · drag Studio-owned components within the same section.'); return; }
        if (key === 'delete' || key === 'backspace') { if (managedComponentId || batchIds.length || selected || multiSelectorsRef.current.length) { event.preventDefault(); deleteSelectedOwned(); } return; }
      }
      if (!(event.ctrlKey || event.metaKey)) return;
      if (key === 's') {
        event.preventDefault();
        if (!saving && cloudReady && isAdmin) void saveCloudDraft();
      } else if (!typing && (key === 'z' || key === 'y')) {
        if (key === 'y' || event.shiftKey) {
          if (selected && selectedHistory?.redo.length) { event.preventDefault(); applyElementHistory('redo'); }
          else if (!selected && (componentRedo[pageId] || []).length) { event.preventDefault(); redoComponents(); }
        } else if (selected && selectedHistory?.undo.length) { event.preventDefault(); applyElementHistory('undo'); }
        else if (!selected && (componentUndo[pageId] || []).length) { event.preventDefault(); undoComponents(); }
      }
    };
    const doc = ready ? iframe.current?.contentDocument : null;
    window.addEventListener('keydown', shortcut);
    doc?.addEventListener('keydown', shortcut);
    return () => { window.removeEventListener('keydown', shortcut); doc?.removeEventListener('keydown', shortcut); };
  });

  const filteredPalette = palette.filter(item =>
    (componentCategory === 'All' || componentCategories[item.kind] === componentCategory) &&
    (item.label + ' ' + item.hint).toLowerCase().includes(componentQuery.trim().toLowerCase()));
  const tools = <>
        <div hidden={toolsHidden} ref={toolbarRootRef} data-testid="studio-editor-controls" style={floatingTools ? { left: toolbarPos.x, top: toolbarPos.y } : undefined} className={floatingTools ? "fixed z-[99990] w-max max-w-[min(720px,calc(100vw-24px))] max-h-[calc(100vh-24px)] overflow-y-auto rounded-xl border border-slate-200 bg-white/95 p-2 shadow-[0_18px_48px_rgba(15,23,42,.24)] backdrop-blur" : "ksol-studio-tools min-w-0 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2"}>
          <div className="mb-1 flex items-center justify-between gap-3 border-b border-slate-100 px-1 pb-1">
            <button data-testid="studio-toolbar-grip" type="button" aria-label="Move toolbar" onPointerDown={event => { if (floatingTools) startFloatingDrag(event, 'toolbar'); }} className="flex touch-none items-center gap-2 rounded-md px-2 py-1 text-[11px] font-extrabold text-slate-800 hover:bg-slate-100"><Move className="h-3.5 w-3.5"/>Editor Tools</button>
            <span className="max-w-[200px] truncate text-[10px] font-semibold text-sky-800" title={status}>{status}</span>
          </div>
        <div data-visual-editor-ui="toolbar" className="flex min-w-0 flex-wrap items-center gap-1.5 rounded-lg bg-transparent p-1">
          <button type="button" aria-pressed={canvasTool==='select'} onClick={() => { setCanvasTool('select'); setNotice('Select tool active · click any editable element in Preview.'); }} className={'inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold '+(canvasTool==='select'?'bg-gradient-to-b from-[#70a7da] to-[#195ca5] text-white shadow-[0_3px_0_#103b70]':'bg-slate-100 text-slate-700')}><MousePointerClick className="h-3.5 w-3.5"/>Select</button>
          <button type="button" title="Draw a static Frame in the Preview; protected pages save as draft-only design." aria-pressed={canvasTool==='frame'} onClick={() => { setCanvasTool(canvasTool==='frame'?'select':'frame'); setNotice(canvasTool==='frame'?'Select tool active.':'Frame tool active · drag on the Preview to draw a new layout frame.'); }} className={'inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold '+(canvasTool==='frame'?'bg-gradient-to-b from-[#70a7da] to-[#195ca5] text-white shadow-[0_3px_0_#103b70]':'bg-slate-100 text-slate-700')+' disabled:opacity-40'}><Square className="h-3.5 w-3.5"/>Frame</button>
          <button type="button" title="Insert static Text; protected pages cannot add functional controls." aria-pressed={canvasTool==='text'} onClick={() => { setCanvasTool(canvasTool==='text'?'select':'text'); setNotice(canvasTool==='text'?'Select tool active.':'Text tool active · click a safe section in Preview to insert a text block.'); }} className={'inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold '+(canvasTool==='text'?'bg-gradient-to-b from-[#70a7da] to-[#195ca5] text-white shadow-[0_3px_0_#103b70]':'bg-slate-100 text-slate-700')+' disabled:opacity-40'}><Type className="h-3.5 w-3.5"/>Text</button>
          <button type="button" title={designOnly ? 'Drag the selected static element or selected area and drop it in a new position in the Draft.' : 'Move Studio-owned components within the same section.'} aria-pressed={canvasTool==='move'} onClick={() => { const next = canvasTool==='move'?'select':'move'; setCanvasTool(next); if(designOnly){setRectangleMode(false);setNotice(next==='move'?'Move tool active · drag the selected static element or selected area, then release to drop.':'Select tool active.');} else setNotice(next==='move'?'Move tool active · drag Studio-owned components to reorder within the same section.':'Select tool active.'); }} className={'inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold '+(canvasTool==='move'?'bg-gradient-to-b from-[#70a7da] to-[#195ca5] text-white shadow-[0_3px_0_#103b70]':'bg-slate-100 text-slate-700')+' disabled:opacity-40'}><Move className="h-3.5 w-3.5"/>Move</button>
          {designOnly && <button type="button" data-testid="studio-area-select" aria-pressed={rectangleMode} title="Drag a rectangle over static page elements to select an area." onClick={() => { const next=!rectangleMode; setRectangleMode(next); setMultiMode(next); if(!next)setMultiSelectors([]); setCanvasTool('select'); setNotice(next?'Area Select active · drag a rectangle around the static elements you want to select.':'Area selection cleared.'); }} className={'inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold '+(rectangleMode?'bg-teal-700 text-white':'bg-teal-50 text-teal-800')}><Square className="h-3.5 w-3.5"/>Area Select</button>}
          <button type="button" title={designOnly ? 'Hide the selected static element or selected area in this Draft; Undo Delete restores it.' : 'Delete only Studio-owned components; original app controls stay protected.'} aria-pressed={canvasTool==='delete'} onClick={() => { if (designOnly && (managedComponentId || batchItems.length)) deleteSelectedOwned(); else if (designOnly && multiSelectors.length) deleteSelectedVisualGroup(); else if (designOnly && selected) deleteSelectedVisualElement(); else if (managedComponentId || batchItems.length) deleteSelectedOwned(); else { setCanvasTool(canvasTool==='delete'?'select':'delete'); setNotice(canvasTool==='delete'?'Select tool active.':designOnly?'Delete mode active · click a static visual element to hide it in Draft.':'Delete mode active · click a Studio-owned component to remove it.'); } }} className={'inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2.5 text-xs font-bold '+(canvasTool==='delete'?'bg-rose-700 text-white':'bg-rose-50 text-rose-700')+' disabled:opacity-40'}><Trash2 className="h-3.5 w-3.5"/>Delete</button>
          <button type="button" aria-expanded={bulkOpen} onClick={()=>{if(bulkOpen){setMultiMode(false);setMultiSelectors([]);}setBulkOpen(v=>!v);setComponentsOpen(false);setMediaOpen(false);setThemesOpen(false);setSmartToolsOpen(false);setExplorerOpen(false);}} className="rounded-lg bg-teal-700 px-3 py-2.5 text-xs font-bold text-white">Bulk Design</button>
          <button type="button" aria-expanded={componentsOpen} onClick={() => { setComponentsOpen(value => !value); setMediaOpen(false); setThemesOpen(false); setSmartToolsOpen(false); setExplorerOpen(false); }} className="inline-flex items-center gap-1 rounded-lg bg-sky-900 px-3 py-2.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5"/>Components <span className="rounded bg-white/15 px-1">{palette.length}</span></button>
          <button type="button" onClick={() => { setMediaOpen(value => !value); setComponentsOpen(false); setThemesOpen(false); setSmartToolsOpen(false); setExplorerOpen(false); }} className={'inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold ' + (mediaOpen ? 'bg-violet-100 text-violet-900' : 'bg-slate-100 text-slate-700')}><ImageIcon className="h-3.5 w-3.5"/>Media</button>
          <button type="button" onClick={() => { setInspectorOpen(value => !value); setComponentsOpen(false); }} aria-pressed={inspectorOpen} className={'inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold ' + (inspectorOpen ? 'bg-sky-100 text-sky-900' : 'bg-slate-100 text-slate-700')}><Settings2 className="h-3.5 w-3.5"/>{inspectorOpen ? 'Hide Properties' : 'Show Properties'}</button>
          <button type="button" aria-expanded={explorerOpen} onClick={() => { setExplorerOpen(value => !value); setComponentsOpen(false); setMediaOpen(false); setThemesOpen(false); setSmartToolsOpen(false); }} className={'inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold ' + (explorerOpen ? 'bg-sky-100 text-sky-900' : 'bg-slate-100 text-slate-700')}><ListTree className="h-3.5 w-3.5"/>Element Explorer</button>
          <button type="button" onClick={() => { setThemesOpen(value => !value); setComponentsOpen(false); setMediaOpen(false); setSmartToolsOpen(false); setExplorerOpen(false); }} aria-expanded={themesOpen} className={'inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold ' + (themesOpen ? 'bg-orange-100 text-orange-900' : 'bg-slate-100 text-slate-700')}><Palette className="h-3.5 w-3.5"/>Themes</button>
          <button type="button" onClick={() => { setSmartToolsOpen(v => !v); setThemesOpen(false); setMediaOpen(false); setComponentsOpen(false); setExplorerOpen(false); setInspectorOpen(true); }} aria-expanded={smartToolsOpen} className={'rounded-lg px-3 py-2.5 text-xs font-bold ' + (smartToolsOpen ? 'bg-violet-100 text-violet-900' : 'bg-slate-100 text-slate-700')}>✨ Smart Tools</button>
          {designOnly && <button type="button" data-testid="studio-undo-visual-delete" disabled={!visualDeleteUndo.length} onClick={undoVisualDelete} className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-2 text-[10px] font-bold text-amber-900 disabled:opacity-40">Undo Delete</button>}
          <button type="button" aria-label="Undo added component" title="Undo added component" disabled={!(componentUndo[pageId] || []).length} onClick={undoComponents} className="rounded-lg border px-2 py-2 text-slate-700 disabled:opacity-40">↶</button>
          <button type="button" aria-label="Redo added component" title="Redo added component" disabled={!(componentRedo[pageId] || []).length} onClick={redoComponents} className="rounded-lg border px-2 py-2 text-slate-700 disabled:opacity-40">↷</button>
        </div>
        {designOnly && multiMode && <section data-testid="studio-safe-area-selection" className="rounded-xl border border-teal-200 bg-teal-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs font-extrabold text-teal-900">Area Selection · {multiSelectors.length} selected</strong><button type="button" onClick={() => {setMultiSelectors([]);setMultiMode(false);setRectangleMode(false);}} className="rounded border border-teal-200 bg-white px-2 py-1 text-[10px]">Clear selection</button></div>
          <p className="mt-1 text-[10px] text-teal-900">Move selected elements together with Move & Drop. Delete hides only static visual elements in this Draft; functional controls remain protected.</p>
          <div className="mt-2 flex gap-2"><button type="button" disabled={!multiSelectors.length} onClick={() => {setCanvasTool('move');setRectangleMode(false);setNotice('Move tool active · drag any selected item to move the selected area together.');}} className="flex-1 rounded-lg bg-gradient-to-b from-[#70a7da] to-[#195ca5] px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Move selected</button><button type="button" disabled={!multiSelectors.length} onClick={deleteSelectedVisualGroup} className="flex-1 rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Delete selected</button></div>
        </section>}
        {bulkOpen && <section data-testid="studio-bulk-design" className="min-w-0 space-y-2 rounded-xl border border-teal-200 bg-white p-2">
          <div className="flex items-center justify-between gap-2 border-b border-teal-100 pb-1"><strong className="text-xs text-teal-900">Quick Selection & Bulk Design</strong><button type="button" aria-label="Close Bulk Design" onClick={()=>{setBulkOpen(false);setMultiMode(false);setMultiSelectors([]);}}>×</button></div>
          {!designOnly&&<div className="flex gap-1"><button type="button" aria-pressed={!multiMode} onClick={()=>setMultiMode(false)} className="flex-1 rounded border p-2 text-xs">Quick groups</button><button type="button" aria-pressed={multiMode} onClick={()=>setMultiMode(true)} className="flex-1 rounded border p-2 text-xs">Multi-select</button></div>}
          {multiMode&&!designOnly?<div className="space-y-2" data-testid="studio-multi-select">
            <button type="button" aria-pressed={rectangleMode} onClick={()=>setRectangleMode(v=>!v)} className="w-full rounded border border-teal-500 p-2 text-xs font-bold">{rectangleMode?'Rectangle mode ON · drag on canvas':'Rectangle selection'}</button>
            <p className="text-xs font-bold text-teal-800">{multiSelectors.length} elements selected</p><p className="text-[10px] text-slate-500">Click or Ctrl/Cmd-click to toggle; Shift-click adds siblings. Style changes only.</p>
            <div className="flex flex-wrap gap-1">{(['parent','children','similar'] as const).map(kind=><button type="button" key={kind} onClick={()=>multiExpand(kind)} disabled={!multiSelectors.length&&!selected} className="rounded border px-2 py-1 text-xs disabled:opacity-40">Select {kind}</button>)}<button type="button" onClick={()=>setMultiSelectors([])} className="rounded border px-2 py-1 text-xs">Clear selection</button></div>
            {([{key:'backgroundColor',label:'Background colour',fallback:'#ffffff'},{key:'color',label:'Text colour',fallback:'#18263b'}] as const).map(field=><label key={field.key} className="block text-xs">{field.label}<input aria-label={'Multi '+field.key} disabled={!multiSelectors.length} type="color" defaultValue={field.fallback} onChange={e=>changeMulti({[field.key]:e.target.value})} className="ml-2 h-7 w-9"/></label>)}
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2">{([{key:'fontSize',label:'Font size',min:8,max:72},{key:'borderRadius',label:'Corner radius',min:0,max:48},{key:'padding',label:'Padding',min:0,max:40},{key:'gap',label:'Flex/grid gap',min:0,max:64},{key:'marginTop',label:'Top margin',min:0,max:120},{key:'marginBottom',label:'Bottom margin',min:0,max:120}] as const).map(field=><label key={field.key} className="flex min-w-0 flex-col gap-1 text-[11px]">{field.label}<input aria-label={'Multi '+field.key} disabled={!multiSelectors.length} type="number" min={field.min} max={field.max} placeholder="Mixed" onChange={e=>changeMulti({[field.key]:e.target.value===''?undefined:Math.max(field.min,Math.min(field.max,Number(e.target.value)))})} className="w-full min-w-0 rounded border px-1.5 py-1 text-xs"/></label>)}</div>
            <div className="flex flex-wrap gap-1">{(['left','center','right','justify'] as const).map(value=><button type="button" key={value} disabled={!multiSelectors.length} onClick={()=>changeMulti({textAlign:value})} className="rounded border px-2 py-1 text-xs disabled:opacity-40">Align {value}</button>)}</div>
            <details className="rounded border p-2"><summary className="cursor-pointer text-xs font-bold">Format Painter & Style Presets</summary>
              <div className="mt-2 space-y-2"><div className="flex gap-1"><button type="button" disabled={!multiSelectors.length} onClick={copyBulkAppearance} className="rounded border px-2 py-1.5 text-xs disabled:opacity-40">Copy appearance</button><button type="button" disabled={!painterStyle||!multiSelectors.length} onClick={()=>painterStyle&&changeMulti(painterStyle)} className="rounded bg-teal-700 p-2 text-xs text-white disabled:opacity-40">Paste appearance</button></div>
              <p className="text-[10px] text-slate-500">{painterStyle?'Style copied. Select targets and paste.':'Copy the last selected element; no content or behavior is copied.'}</p>
              <div className="flex gap-1"><input aria-label="Style preset name" placeholder="Preset name" value={presetName} maxLength={50} onChange={e=>setPresetName(e.target.value)} className="min-w-0 flex-1 rounded border p-1.5 text-xs"/><button type="button" disabled={!painterStyle||!presetName.trim()} onClick={saveBulkPreset} className="rounded border px-2 py-1 text-xs disabled:opacity-40">Save preset</button></div>
              <select aria-label="Saved bulk style preset" value={presetChoice} onChange={e=>setPresetChoice(e.target.value)} className="w-full rounded border p-1.5 text-xs"><option value="">Choose saved preset</option>{bulkPresets.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}</select>
              <div className="flex gap-1"><button type="button" disabled={!presetChoice||!multiSelectors.length} onClick={()=>{const item=bulkPresets.find(item=>item.name===presetChoice);if(item)changeMulti(item.style);}} className="rounded border px-2 py-1 text-xs disabled:opacity-40">Apply preset</button><button type="button" disabled={!presetChoice} onClick={removeBulkPreset} className="rounded border px-2 py-1 text-xs disabled:opacity-40">Delete preset</button></div>
              <p className="text-[10px] text-slate-500">Up to 20 presets, saved in this browser. Applied changes use Cloud Draft.</p></div>
            </details>
            <details className="rounded border p-2"><summary className="cursor-pointer text-xs font-bold">Find & Replace Colour</summary>
              <div className="mt-2 space-y-2">
                <label className="block text-xs">Property<select aria-label="Replace colour property" value={replaceProperty} onChange={e=>setReplaceProperty(e.target.value as typeof replaceProperty)} className="w-full rounded border p-1"><option value="color">Text colour</option><option value="backgroundColor">Background colour</option></select></label>
                <label className="block text-xs">Scope<select aria-label="Replace colour scope" value={replaceScope} onChange={e=>setReplaceScope(e.target.value as typeof replaceScope)} className="w-full rounded border p-1"><option value="page">Current page</option><option value="selection">Selected elements</option><option value="website">All editable public pages</option></select></label>
                <div className="flex gap-2"><label className="flex-1 text-xs">Find<input aria-label="Find colour" type="color" value={findColour} onChange={e=>setFindColour(e.target.value)} className="block h-7 w-full"/></label><label className="flex-1 text-xs">Replace<input aria-label="Replacement colour" type="color" value={replaceColour} onChange={e=>setReplaceColour(e.target.value)} className="block h-7 w-full"/></label></div>
                <div className="flex gap-1"><button type="button" onClick={scanColour} className="rounded border px-2 py-1.5 text-xs">Find matches</button><button type="button" disabled={!replaceScanned||(replaceScope!=='website'&&!replaceMatches.length)||findColour===replaceColour} onClick={applyColourReplacement} className="rounded bg-teal-700 p-2 text-xs text-white disabled:opacity-40">Replace matches</button></div>
                {replaceScanned&&<p className="text-xs text-teal-800">{replaceMatches.length} matching elements{replaceScope==='website'?' on this preview; other pages not yet counted':''}</p>}
                {replaceScope==='website'&&<p className="text-[10px] text-amber-800">Global rules match exact solid colours on each editable page (up to 4,000 eligible elements per page); no protected-page content, images or gradients. Review draft before publishing.</p>}
                {!!globalColourRules.length&&<div className="space-y-1"><strong className="text-xs">Global colour rules ({globalColourRules.length}/20)</strong>{globalColourRules.map((rule,index)=><div key={rule.property+rule.from} className="flex items-center gap-1 text-[10px]"><span className="flex-1">{rule.property} {rule.from} → {rule.to}</span><button type="button" aria-label={'Remove global colour rule '+(index+1)} onClick={()=>updateGlobalColours(globalColourRules.filter((_,i)=>i!==index))} className="rounded border p-1">Remove</button></div>)}</div>}
                <button type="button" disabled={!globalColourUndo.length} onClick={()=>{const previous=globalColourUndo[globalColourUndo.length-1];if(previous){writeGlobalColours(previous);setGlobalColourUndo(prev=>prev.slice(0,-1));}}} className="rounded border px-2 py-1 text-xs disabled:opacity-40">Undo global replacement</button>
                <p className="text-[10px] text-slate-500">Exact computed colour. Preview counts only visible eligible elements; global rules also match eligible hidden elements.</p>
              </div>
            </details>
            <div className="flex flex-wrap gap-1"><button type="button" disabled={!multiUndo.length} onClick={()=>multiHistory(false)} className="rounded border px-2 py-1.5 text-xs disabled:opacity-40">Undo selection edit</button><button type="button" disabled={!multiRedo.length} onClick={()=>multiHistory(true)} className="rounded border px-2 py-1.5 text-xs disabled:opacity-40">Redo selection edit</button><button type="button" disabled={!multiSelectors.length} onClick={()=>changeMulti(null)} className="rounded border px-2 py-1.5 text-xs disabled:opacity-40">Reset selected styles</button></div>
          </div>:<>
          <select aria-label="Bulk selection group" value={bulkGroup} onChange={e=>setBulkGroup(e.target.value as StudioBulkGroup)} className="w-full rounded border p-2 text-xs">
          {(Object.keys(STUDIO_BULK_GROUPS) as StudioBulkGroup[]).filter(group=>!designOnly||STUDIO_SHARED_GROUPS.includes(group)).map(group=><option key={group} value={group}>{({header:'Entire Header',navigation:'Navigation Background',navButtons:'All Navigation Buttons',footer:'Entire Footer',headings:'All Headings',paragraphs:'All Paragraphs',text:'All Text',buttons:'All Buttons & Links',sections:'All Sections',images:'All Images'})[group]}</option>)}
          </select>
          {!STUDIO_SHARED_GROUPS.includes(bulkGroup)&&!designOnly&&<label className="block text-xs">Style scope<select aria-label="Bulk style scope" value={bulkScope} onChange={e=>setBulkScope(e.target.value as 'page'|'website')} className="w-full rounded border p-2"><option value="page">Current page</option><option value="website">All editable public pages</option></select></label>}
          <p className="text-[11px] text-teal-800">{bulkCount} matching elements on preview · {STUDIO_SHARED_GROUPS.includes(bulkGroup)?'Shared website chrome':bulkIsShared?'All editable public pages · local overrides retained':'Current page only'} · visual styling only</p>
          {([{key:'backgroundColor',label:'Background colour',fallback:'#ffffff'},{key:'color',label:'Text colour',fallback:'#18263b'}] as const).map(field=><div key={field.key} className="flex items-center gap-2 text-xs"><label className="flex-1">{field.label}<input aria-label={'Bulk '+field.key} type="color" value={bulkStyle[field.key]||field.fallback} onChange={e=>changeBulkStyle({...bulkStyle,[field.key]:e.target.value})} className="ml-2 h-7 w-9"/></label><button type="button" onClick={()=>changeBulkStyle({...bulkStyle,[field.key]:undefined})} className="rounded border px-2 py-1">Clear</button></div>)}
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2">{([{key:'fontSize',label:'Font size',min:8,max:72},{key:'borderRadius',label:'Corner radius',min:0,max:48},{key:'padding',label:'Padding',min:0,max:40},{key:'gap',label:'Flex/grid gap',min:0,max:64},{key:'marginTop',label:'Top margin',min:0,max:120},{key:'marginBottom',label:'Bottom margin',min:0,max:120}] as const).map(field=><label key={field.key} className="flex min-w-0 flex-col gap-1 text-[11px]">{field.label}<input aria-label={'Bulk '+field.key} type="number" min={field.min} max={field.max} placeholder="Default" value={bulkStyle[field.key]??''} onChange={e=>changeBulkStyle({...bulkStyle,[field.key]:e.target.value===''?undefined:Math.max(field.min,Math.min(field.max,Number(e.target.value)))})} className="w-full min-w-0 rounded border px-1.5 py-1 text-xs"/></label>)}</div>
          <label className="block text-xs">Font family<select aria-label="Bulk font family" value={bulkStyle.fontFamily||''} onChange={e=>changeBulkStyle({...bulkStyle,fontFamily:(e.target.value||undefined) as StudioBulkStyle['fontFamily']})} className="w-full rounded border p-2"><option value="">Default</option>{Object.keys(STUDIO_FONT_FAMILIES).map(key=><option key={key} value={key}>{key}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-1.5"><label className="flex min-w-0 flex-col gap-1 text-[11px]">Line height<input aria-label="Bulk line height" type="number" min={1} max={2.5} step={0.1} placeholder="Default" value={bulkStyle.lineHeight??''} onChange={e=>changeBulkStyle({...bulkStyle,lineHeight:e.target.value===''?undefined:Math.max(1,Math.min(2.5,Number(e.target.value)))})} className="w-full min-w-0 rounded border px-1.5 py-1 text-xs"/></label>
          <label className="flex min-w-0 flex-col gap-1 text-[11px]">Letter spacing<input aria-label="Bulk letter spacing" type="number" min={-1} max={5} step={0.1} placeholder="Default" value={bulkStyle.letterSpacing??''} onChange={e=>changeBulkStyle({...bulkStyle,letterSpacing:e.target.value===''?undefined:Math.max(-1,Math.min(5,Number(e.target.value)))})} className="w-full min-w-0 rounded border px-1.5 py-1 text-xs"/></label></div>
          <label className="block text-xs">Text alignment<select aria-label="Bulk text alignment" value={bulkStyle.textAlign||''} onChange={e=>changeBulkStyle({...bulkStyle,textAlign:(e.target.value||undefined) as StudioBulkStyle['textAlign']})} className="w-full rounded border p-2"><option value="">Default</option>{['left','center','right','justify'].map(value=><option key={value}>{value}</option>)}</select></label>
          <label className="block text-xs">Font weight<select aria-label="Bulk font weight" value={bulkStyle.fontWeight||''} onChange={e=>changeBulkStyle({...bulkStyle,fontWeight:(e.target.value||undefined) as StudioBulkStyle['fontWeight']})} className="mt-1 w-full rounded border p-2"><option value="">Default</option>{['400','500','600','700','800'].map(weight=><option key={weight}>{weight}</option>)}</select></label>
          <div className="flex flex-wrap gap-1"><button type="button" disabled={!bulkUndo.length} onClick={()=>bulkHistory(false)} className="rounded border px-2 py-1.5 text-xs disabled:opacity-40">Undo bulk</button><button type="button" disabled={!bulkRedo.length} onClick={()=>bulkHistory(true)} className="rounded border px-2 py-1.5 text-xs disabled:opacity-40">Redo bulk</button><button type="button" onClick={()=>changeBulkStyle(undefined)} className="rounded border px-2 py-1.5 text-xs">Reset group</button></div>
          </>}
        </section>}
        {(componentsOpen || mediaOpen || themesOpen || smartToolsOpen || explorerOpen) && <div data-testid="studio-tool-panels" className="grid min-w-0 max-h-[min(55vh,480px)] gap-3 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
        {explorerOpen && <section data-visual-editor-ui="explorer-panel" data-testid="studio-element-explorer" className="min-w-0 rounded-xl border border-sky-200 bg-white p-3 shadow-sm sm:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <strong className="flex items-center gap-2 text-xs text-slate-900"><ListTree className="h-4 w-4"/>Element Explorer · {pageLabel}</strong>
            <div className="flex items-center gap-2">
              <button type="button" onClick={refreshElementExplorer} className="rounded-lg border border-slate-200 px-2 py-1 text-[11px]">Refresh</button>
              <button type="button" aria-label="Close Element Explorer" onClick={() => setExplorerOpen(false)} className="rounded-lg border border-slate-200 px-2 py-1 text-[11px]">×</button>
            </div>
          </div>
          <p className="mb-2 text-[11px] text-slate-500">Select visible design elements. Protected login, assessment and admin controls appear read-only. Only editor-owned components can be reordered.</p>
          <input aria-label="Search page elements" value={explorerSearch} onChange={event => { setExplorerSearch(event.target.value); setLayerLimit(80); }} placeholder="Search tag, id or class…" className="mb-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"/>
          <div className="mb-2 flex flex-wrap items-center gap-1">
            <select aria-label="Filter layers" value={layerFilter} onChange={event => { setLayerFilter(event.target.value as typeof layerFilter); setLayerLimit(80); }} className="min-w-0 rounded border p-1.5 text-[11px]">
              <option value="all">All layers</option><option value="editable">Editable only</option><option value="sections">Sections only</option>
            </select>
            <button type="button" onClick={() => setCollapsedLayers([])} className="rounded border px-2 py-1.5 text-[10px]">Expand all</button>
            <button type="button" onClick={() => setCollapsedLayers(explorerItems.filter(item => item.hasChildren).map(item => item.selector))} className="rounded border px-2 py-1.5 text-[10px]">Collapse all</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <h4 className="mb-2 text-xs font-extrabold text-slate-800">Page Elements ({visibleLayers.length}/{explorerItems.length})</h4>
              <div data-testid="studio-explorer-elements" className="max-h-[250px] space-y-1 overflow-y-auto rounded-lg border border-slate-100 p-1">
                {visibleLayers.slice(0, layerLimit).map(item =>
                  <div key={item.selector} data-testid="studio-layer-row" className={'flex min-w-0 items-center gap-1 rounded-md ' + (selected?.selector === item.selector ? 'bg-sky-100 ring-1 ring-sky-300' : '')} style={{ paddingLeft: Math.min(item.depth, 5) * 7 }}>
                    {item.hasChildren ? <button type="button" aria-label={(collapsedLayers.includes(item.selector) ? 'Expand ' : 'Collapse ') + item.label} aria-expanded={!collapsedLayers.includes(item.selector)} onClick={() => setCollapsedLayers(current => current.includes(item.selector) ? current.filter(value => value !== item.selector) : [...current, item.selector])} className="w-5 shrink-0 rounded border text-xs text-slate-600">{collapsedLayers.includes(item.selector) ? '+' : '−'}</button> : <span className="w-5 shrink-0"/>}
                    <button type="button" onClick={() => selectExplorerElement(item)} disabled={item.readOnly} aria-label={'Select ' + item.label} aria-pressed={selected?.selector === item.selector} title={item.selector} className="flex min-w-0 flex-1 items-center gap-1 rounded-md px-1 py-2 text-left text-[11px] hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-60">
                      <span className="min-w-0 flex-1 truncate font-mono text-slate-700">{item.label}</span>{item.readOnly && <span className="shrink-0 text-[9px] text-slate-500">Locked</span>}
                    </button>
                  </div>)}
                {visibleLayers.length === 0 && <p className="p-3 text-xs text-slate-500">No matching page elements.</p>}
                {visibleLayers.length > layerLimit && <button type="button" onClick={() => setLayerLimit(v => v + 80)} className="w-full rounded border p-2 text-xs font-bold text-sky-900">Show more layers</button>}
              </div>
            </div>
            <div className="min-w-0">
              <h4 className="mb-2 text-xs font-extrabold text-slate-800">Studio Components ({pageComponents.length})</h4>
              <div className="mb-2 flex flex-wrap gap-1">
                <span className="w-full text-[10px] text-slate-600">{batchItems.length} selected · groups are editor selection sets</span>
                <button type="button" onClick={() => setBatchIds(pageComponents.map(item => item.id))} className="rounded border px-2 py-1 text-[10px]">Select all components</button>
                <button type="button" onClick={() => setBatchIds([])} className="rounded border px-2 py-1 text-[10px]">Clear selection</button>
                <button type="button" disabled={batchItems.length < 2 || batchItems.some(item => item.locked || item.groupId)} onClick={groupBatch} className="rounded border px-2 py-1 text-[10px] disabled:opacity-40">Group selection</button>
                <button type="button" disabled={!batchItems.some(item => item.groupId)} onClick={ungroupBatch} className="rounded border px-2 py-1 text-[10px] disabled:opacity-40">Ungroup selection</button>
                <button type="button" disabled={!batchItems.length} onClick={() => lockBatch(true)} className="rounded border px-2 py-1 text-[10px] disabled:opacity-40">Lock selected</button>
                <button type="button" disabled={!batchItems.length} onClick={() => lockBatch(false)} className="rounded border px-2 py-1 text-[10px] disabled:opacity-40">Unlock selected</button>
              </div>
              <div data-testid="studio-explorer-owned" className="max-h-[250px] space-y-1 overflow-y-auto rounded-lg border border-slate-100 p-1">
                {pageComponents.map(item =>
                  <div key={item.id} data-testid="studio-explorer-owned-row" draggable={!item.locked} onDragStart={event => { event.dataTransfer.setData('text/plain', item.id); event.dataTransfer.effectAllowed = 'move'; }} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }} onDrop={event => { event.preventDefault(); reorderOwnedComponents(event.dataTransfer.getData('text/plain'), item.id); }} className={'flex min-w-0 cursor-grab items-center gap-2 rounded-lg border p-2 ' + (managedComponentId === item.id ? 'border-sky-400 bg-sky-50' : 'border-slate-100 bg-slate-50')}>
                    <input type="checkbox" aria-label={'Select component ' + item.id} checked={batchIds.includes(item.id)} onChange={() => toggleBatch(item)} className="shrink-0"/>
                    <GripVertical className="h-4 w-4 shrink-0 text-slate-400"/>
                    {item.locked && <span className="text-[9px] font-bold text-slate-500">Locked</span>}{item.groupId && <span title={item.groupId} className="text-[9px] text-sky-700">Group</span>}
                    <button type="button" aria-label={'Edit studio component ' + item.kind} onClick={() => selectOwnedComponent(item.id)} className="min-w-0 flex-1 truncate text-left text-[11px] font-bold text-slate-700">{item.kind} · {item.text.slice(0, 36)}</button>
                  </div>)}
                {pageComponents.length === 0 && <p className="p-3 text-xs text-slate-500">Add a Component to enable Drag & Drop ordering.</p>}
              </div>
            </div>
          </div>
          <p className="mt-2 text-[10px] text-slate-500">Drag studio-owned rows to reorder within the same section. Preview changes remain Draft-only.</p>
        </section>}
        {smartToolsOpen && <section data-visual-editor-ui="smart-tools-panel" 
          className="min-w-0 rounded-xl border border-violet-200 bg-white p-3 shadow-sm">
          <div  className="mb-3 flex  items-center justify-between border-b pb-2">
            <strong className="text-xs text-slate-900">✨ Smart Design Tools</strong>
            <button type="button" onClick={() => setSmartToolsOpen(false)} className="rounded border px-2 py-1 text-xs">×</button>
          </div>
          <p className="mb-2 text-[10px] text-slate-500">Select a website element, then apply a preset or copy a design.</p>
          <div className="grid grid-cols-2 gap-2">
            {STUDIO_DESIGN_PRESETS.map(preset => <button key={preset.value} type="button"
              onClick={() => applySmartPreset(preset.value)} disabled={!selected}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-left disabled:opacity-50">
              <span className="block text-xs font-bold text-slate-800">{preset.label}</span>
              <span className="text-[10px] text-slate-500">{preset.hint}</span>
            </button>)}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1">
            <button type="button" disabled={!selected} onClick={() => { setCopiedStyle({ ...style, effects: safeStudioEffect(style.effects) }); setNotice('Style copied. Select a different element to paste.'); }}
              className="rounded-lg border p-2 text-[10px] font-bold disabled:opacity-50">Copy Style</button>
            <button type="button" disabled={!selected || !copiedStyle} onClick={() => { if(copiedStyle) setStyle({ ...copiedStyle }); setNotice('Style pasted in Preview. Save Cloud Draft to keep it.'); }}
              className="rounded-lg border p-2 text-[10px] font-bold disabled:opacity-50">Paste Style</button>
            <button type="button" disabled={!selected} onClick={() => setStyle(current => ({ ...current, color: contrastTextForHex(current.backgroundColor) }))}
              className="rounded-lg border border-violet-200 bg-violet-50 p-2 text-[10px] font-bold disabled:opacity-50">Auto Contrast</button>
          </div>
        </section>}
        {themesOpen && <section data-visual-editor-ui="themes-panel" data-testid="studio-themes-panel"
          className="ksol-studio-theme-panel min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_12px_28px_rgba(16,45,84,.12)]">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div><strong className="text-xs font-extrabold text-slate-900">Visual Theme Presets</strong><p className="mt-1 text-[10px] text-slate-500">Selected page preview only · Save Cloud Draft to retain</p></div>
            <button type="button" aria-label="Close theme presets" onClick={() => setThemesOpen(false)} className="rounded-lg border border-slate-300 bg-gradient-to-b from-white to-slate-100 px-2 py-1 text-xs font-bold text-slate-700 shadow-sm">×</button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.entries(STUDIO_THEMES) as [StudioTheme, typeof STUDIO_THEMES[StudioTheme]][])
              .sort(([left], [right]) => left === 'metallic' ? -1 : right === 'metallic' ? 1 : left === 'original' ? -1 : right === 'original' ? 1 : 0)
              .map(([id, preset]) => {
                const selected = !customPalette && themeName === id;
                const metallic = preset.variant === 'metallic-3d';
                return <button type="button" key={id} aria-label={preset.label} aria-pressed={selected} data-theme-preset={id}
                  title={metallic ? 'KSOL Metallic Navy 3D · Bevelled blue and silver finish' : preset.label}
                  onClick={() => chooseTheme(id)}
                  className={'flex min-w-0 items-center gap-3 rounded-xl border p-2.5 text-left text-xs transition duration-150 hover:-translate-y-0.5 ' +
                    (metallic ? 'ksol-studio-theme-metallic border-sky-300 ' : 'border-slate-200 bg-white hover:border-slate-400 hover:shadow-md ') +
                    (selected ? 'ring-2 ring-sky-500 ring-offset-1 ' : '')}
                  style={metallic ? {
                    background: 'linear-gradient(145deg,#ffffff 0%,#edf3fa 35%,#c7dcf1 100%)',
                    borderColor: '#70a7da',
                    boxShadow: 'inset 0 1px 2px #fff,0 3px 0 #6b8fb4,0 7px 13px rgba(16,45,84,.18)',
                  } : undefined}>
                  <span className="flex shrink-0 overflow-hidden rounded-lg border border-white/80 shadow-[inset_0_1px_2px_rgba(255,255,255,.9),0_2px_5px_rgba(15,23,42,.18)]">
                    <i className="h-8 w-5" style={{ background: preset.primary }}/>
                    <i className="h-8 w-5" style={{ background: preset.accent }}/>
                    <i className="h-8 w-5" style={{ background: preset.surface }}/>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold text-slate-800">{preset.label}</span>
                    {metallic && <span aria-hidden="true" className="mt-1 inline-flex rounded-full border border-sky-400 bg-gradient-to-r from-[#102d54] to-[#195ca5] px-2 py-0.5 text-[8px] font-black tracking-[.12em] text-white shadow-sm">METALLIC 3D</span>}
                  </span>
                  {selected && <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-sky-300 bg-gradient-to-b from-white to-sky-100 text-sm font-black text-sky-800 shadow-sm">✓</span>}
                </button>;
              })}
          </div>
          {!designOnly && <div className="mt-3 space-y-2 rounded-xl border border-sky-200 bg-gradient-to-br from-white to-[#edf3fa] p-3 shadow-inner" data-testid="studio-custom-palette">
            <p className="text-xs font-extrabold text-slate-900">Custom page colours</p>
            <p className="text-[10px] text-slate-500">Adjust headings, accent borders and the page surface. Applies to this page only.</p>
            {(['primary','accent','surface'] as const).map(key => <label key={key} className="flex items-center justify-between gap-2 text-xs capitalize">{key}<span className="font-mono text-[10px]">{paletteInput[key]}</span><input type="color" aria-label={'Palette ' + key} value={paletteInput[key]} onChange={event => setPaletteInput(current => ({ ...current, [key]: event.target.value }))}/></label>)}
            <div className="flex flex-wrap gap-1"><button type="button" onClick={() => applyCustomPalette(paletteInput)} className="rounded-lg border border-sky-400 bg-gradient-to-b from-[#70a7da] to-[#195ca5] px-3 py-2 text-xs font-bold text-white shadow-[0_3px_0_#103b70,0_5px_10px_rgba(16,45,84,.16)]">Apply custom colours</button><button type="button" disabled={!customPalette} onClick={() => applyCustomPalette(null)} className="rounded-lg border border-slate-300 bg-gradient-to-b from-white to-slate-100 px-3 py-2 text-xs font-bold text-slate-700 shadow-sm disabled:opacity-40">Clear custom colours</button></div>
          </div>}
          {!designOnly && <div data-testid="studio-global-palette" className="mt-3 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 shadow-inner">
            <p className="text-xs font-extrabold text-slate-900">Global website colours</p>
            <p className="text-[10px] text-slate-600">Default for editable pages using Original Site with no custom page palette. Local presets and custom colours take priority. Protected pages are excluded.</p>
            {(['primary','accent','surface'] as const).map(key => <label key={key} className="flex items-center justify-between gap-2 text-xs capitalize">{key}<span className="font-mono text-[10px]">{globalInput[key]}</span><input type="color" aria-label={'Global palette ' + key} value={globalInput[key]} onChange={event => setGlobalInput(current => ({ ...current, [key]: event.target.value }))}/></label>)}
            <div className="flex flex-wrap gap-1"><button type="button" onClick={() => applyGlobalPalette(globalInput)} className="rounded-lg border border-emerald-700 bg-gradient-to-b from-emerald-700 to-emerald-900 px-3 py-2 text-xs font-bold text-white shadow-[0_3px_0_#064e3b,0_5px_10px_rgba(16,45,84,.14)]">Apply global colours</button><button type="button" disabled={!globalPalette} onClick={() => applyGlobalPalette(null)} className="rounded-lg border border-slate-300 bg-gradient-to-b from-white to-slate-100 px-3 py-2 text-xs font-bold text-slate-700 shadow-sm disabled:opacity-40">Clear global colours</button></div>
            <p className="text-[10px] font-semibold text-slate-600">{customPalette || themeName !== 'original' ? 'Current page overrides global colours.' : globalPalette ? 'Current page inherits global colours.' : 'No global palette set.'}</p>
          </div>}
          <p className="mt-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-[10px] font-semibold text-blue-900">Theme and palette changes affect the Preview only. Save Cloud Draft to keep them; Publish remains a separate confirmed action.</p>
        </section>}
        {componentsOpen && <div data-visual-editor-ui="components-menu"  className="min-w-0 max-h-[min(55vh,500px)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div  className="mb-1 flex items-center justify-between border-b border-slate-100 px-1 pb-2 "><span className="text-[11px] font-extrabold text-slate-800">Add Component to Page</span><button onClick={() => setComponentsOpen(false)} className="rounded px-2 py-1 text-xs text-slate-500">×</button></div>
          <label className="mb-2 flex items-center gap-2 rounded-lg border border-slate-200 px-2"><Search className="h-3.5 w-3.5 text-slate-500"/><input aria-label="Search components" value={componentQuery} onChange={event => setComponentQuery(event.target.value)} placeholder="Search components…" className="w-full bg-transparent p-2 text-xs outline-none"/></label>
          <label className="mb-2 block text-[10px] font-bold text-slate-700">Component category
            <select aria-label="Component category" value={componentCategory} onChange={event => setComponentCategory(event.target.value as ComponentCategory | 'All')} className="mt-1 w-full rounded border bg-white p-2 text-xs">
              {(['All','Content','Layout','Media','Interactive'] as const).map(category => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <p className="mb-2 text-[10px] text-slate-500">{filteredPalette.length} of {palette.length} components</p>
          {!filteredPalette.length && <p className="rounded bg-slate-50 p-3 text-xs text-slate-500">No matching components. Change the search or category.</p>}
          {designOnly && <p className="mb-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] font-semibold text-amber-900">Protected page safe mode: only static Text and Frame are available. Functional widgets and app controls remain locked.</p>}
          {filteredPalette.map(item => { const Icon = item.icon; const allowed = !designOnly || item.kind === 'text'; return <button key={item.kind} type="button" disabled={!allowed} title={!allowed ? 'Protected page: only static Text can be inserted.' : undefined} onClick={() => insertComponent(item.kind)} className="flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-35"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-800"><Icon className="h-4 w-4"/></span><span className="min-w-0 flex-1"><span className="block text-xs font-bold text-slate-800">{item.label}</span><span className="block text-[10px] text-slate-500">{item.hint}</span></span>{allowed ? <Plus className="h-3.5 w-3.5 text-slate-400"/> : <span className="text-[9px] font-bold text-slate-400">LOCKED</span>}</button>; })}
        </div>}
        {mediaOpen && <section data-visual-editor-ui="media-panel"  className="min-w-0 max-h-[min(55vh,500px)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div  className="mb-3 flex items-center justify-between "><div><h3 className="text-sm font-extrabold text-slate-900">Media Library</h3><p className="text-[10px] text-slate-500">Admin-only · Supabase Storage · Max 50 MB</p></div><button onClick={() => setMediaOpen(false)} className="rounded-lg border px-2 py-1 text-xs">Close ×</button></div>
          <input value={mediaAlt} onChange={event => setMediaAlt(event.target.value)} placeholder="Alt text / accessible description" className="mb-2 w-full rounded-lg border p-2 text-[11px]"/>
          <label className="block cursor-pointer rounded-lg border border-dashed border-violet-300 bg-violet-50 p-3 text-center text-[11px] font-bold text-violet-900">{mediaBusy ? 'Uploading…' : 'Upload Image / Video'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm" disabled={mediaBusy || !isAdmin} className="hidden" onChange={event => { const file = event.target.files?.[0]; if (file) void uploadMedia(file); event.currentTarget.value = ''; }}/></label>
          {mediaError && <p role="alert" className="mt-2 rounded-lg bg-rose-50 p-2 text-[10px] text-rose-700">{mediaError}</p>}
          <div className="mt-2 grid gap-2">
            <input aria-label="Search media library" value={mediaSearch} onChange={event => setMediaSearch(event.target.value)} placeholder="Search name or description" className="w-full rounded border p-2 text-xs"/>
            <select aria-label="Media type filter" value={mediaType} onChange={event => setMediaType(event.target.value as typeof mediaType)} className="w-full rounded border p-2 text-xs"><option value="all">All media</option><option value="image">Images</option><option value="video">Videos</option></select>
            <p className="text-[10px] text-slate-500">{filteredMedia.length} of {media.length} recent assets</p>
          </div>
          {mediaLoading ? <p className="py-4 text-center text-xs text-slate-500">Loading media…</p> : filteredMedia.length === 0 ? <p className="py-4 text-center text-xs text-slate-400">{media.length ? 'No matching media.' : 'No media uploaded yet.'}</p> : <div className="mt-3 grid grid-cols-2 gap-2">{filteredMedia.map(asset => <div key={asset.path} className="overflow-hidden rounded-lg border border-slate-200 bg-white"><div className="grid h-20 place-items-center bg-slate-100">{asset.type === 'image' ? <img src={asset.url} alt={asset.name} className="h-full w-full object-cover"/> : <Video className="h-7 w-7 text-slate-500"/>}</div><p className="truncate px-2 pt-1 text-[9px] text-slate-600">{asset.name}</p><button type="button" disabled={designOnly} title={designOnly ? 'Media insertion is disabled on protected pages.' : undefined} onClick={() => insertComponent(asset.type === 'video' ? 'video' : 'image', asset)} className="m-1 w-[calc(100%-8px)] rounded-md bg-sky-900 p-1.5 text-[10px] font-bold text-white disabled:opacity-40">Insert into page</button>{managedComponent && !managedComponent.locked && managedComponent.kind === asset.type && !designOnly && <button type="button" disabled={!user || !isAdmin} onClick={() => { updateComponent(managedComponent.id, { mediaPath: asset.path, altText: mediaAlt || asset.altText || asset.name, url: undefined }); setMediaOpen(false); }} className="m-1 w-[calc(100%-8px)] rounded border border-sky-200 p-1.5 text-[10px] font-bold text-sky-900 disabled:opacity-40">Replace selected media</button>}</div>)}</div>}
          <button onClick={() => void loadMedia()} disabled={mediaLoading} className="mt-3 w-full rounded-lg border p-2 text-[10px] font-bold text-slate-600">Refresh Library</button>
        </section>}        </div>}
        </div>
        {inspectorOpen && <aside ref={inspectorRootRef} data-visual-editor-ui="inspector-panel" data-testid="studio-floating-inspector" style={floatingTools ? { left: inspectorPos.x, top: inspectorPos.y, width: inspectorSize.width, height: inspectorSize.height } : undefined} className={floatingTools ? "fixed z-[99997] flex max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_55px_rgba(15,23,42,.25)]" : "ksol-studio-inspector relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
            <button data-testid="studio-inspector-grip" type="button" aria-label="Move Properties Inspector" onPointerDown={event => { if (floatingTools) startFloatingDrag(event, 'inspector'); }} className="flex touch-none items-center gap-2 rounded-lg px-2 py-1 text-left text-slate-900 hover:bg-slate-100">
              <Move className="h-4 w-4 text-slate-500"/><span className="text-sm font-extrabold">Properties Inspector</span>
            </button>
            <button type="button" aria-label="Close Inspector" onClick={() => setInspectorOpen(false)} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">×</button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
            <p className="mb-3 text-[11px] text-slate-500">{floatingTools ? 'Drag the title to move · resize from bottom-right' : 'Select a page element to edit its properties.'}</p>
          {managedComponent && <div data-testid="managed-component-editor" className="mb-3 space-y-2 rounded-xl border border-violet-200 bg-violet-50/40 p-3">
            <p className="text-xs font-bold text-violet-900">Edit Added Component · {managedComponent.kind}</p>
            <button type="button" onClick={() => replaceComponents(pageComponents.map(item => item.id === managedComponent.id ? { ...item, locked: !item.locked } : item), managedComponent.locked ? 'Component unlocked' : 'Component locked')} className="rounded border bg-white p-2 text-xs font-bold">{managedComponent.locked ? 'Unlock component' : 'Lock component'}</button>
            <fieldset disabled={isComponentLocked(managedComponent)} className="min-w-0 space-y-2 disabled:opacity-60">
            <label className="block text-[10px] font-semibold text-slate-600">Title / Text<textarea aria-label="Component title" rows={2} maxLength={2000} value={managedComponent.text} onChange={event => updateComponent(managedComponent.id, { text: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-xs"/></label>
            <label className="block text-[10px] font-semibold text-slate-600">Subtitle / Answer / Attribution<textarea aria-label="Component subtitle" rows={2} maxLength={2000} value={managedComponent.subtitle || ''} onChange={event => updateComponent(managedComponent.id, { subtitle: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-xs"/></label>
            {['list','table','progress','featuregrid'].includes(managedComponent.kind) && <p className="rounded bg-sky-50 p-2 text-[10px] text-sky-900">{managedComponent.kind === 'table' ? 'Subtitle: one row per line; separate cells with |. First row is the header.' : managedComponent.kind === 'featuregrid' ? 'Subtitle: one card per line, title | description.' : managedComponent.kind === 'progress' ? 'Subtitle: first line is a manual percentage (0–100), following lines are a caption. Not connected to student data.' : 'Subtitle: one bullet point per line.'}</p>}
            <div data-testid="component-effects" className="space-y-2 rounded-lg border border-violet-200 bg-white p-2">
              <p className="text-[10px] font-extrabold text-violet-900">Component Animation & Filters</p>
              <label className="block text-[10px] font-bold">Animation
                <select aria-label="Component animation" value={safeStudioEffect(managedComponent.effects).animation}
                  onChange={event => updateComponent(managedComponent.id, { effects: { ...safeStudioEffect(managedComponent.effects), animation: event.target.value as StudioEffect['animation'] } })}
                  className="mt-1 w-full rounded border p-2 text-xs">
                  {STUDIO_ANIMATIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
              <label className="block text-[10px] font-bold">Filter
                <select aria-label="Component filter" value={safeStudioEffect(managedComponent.effects).filter}
                  onChange={event => updateComponent(managedComponent.id, { effects: { ...safeStudioEffect(managedComponent.effects), filter: event.target.value as StudioEffect['filter'] } })}
                  className="mt-1 w-full rounded border p-2 text-xs">
                  {STUDIO_FILTERS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
              <label className="block text-[10px] font-bold">Hover Effect
                <select aria-label="Component hover" value={safeStudioEffect(managedComponent.effects).hover}
                  onChange={event => updateComponent(managedComponent.id, { effects: { ...safeStudioEffect(managedComponent.effects), hover: event.target.value as StudioEffect['hover'] } })}
                  className="mt-1 w-full rounded border p-2 text-xs">
                  {STUDIO_HOVERS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
            </div>
            {['image', 'video', 'pdf', 'resource'].includes(managedComponent.kind) && <label className="block text-[10px] font-semibold text-slate-600">
              {managedComponent.kind === 'image' ? 'Public HTTPS image URL' : managedComponent.kind === 'resource' ? 'Resource HTTPS URL' : managedComponent.kind === 'pdf' ? 'PDF document HTTPS URL' : 'Video MP4/WEBM/YouTube HTTPS URL'}
              <input aria-label="Component media URL" type="url" placeholder="https://..." maxLength={2048}
                value={managedComponent.url || ''} onChange={event => updateComponent(managedComponent.id, { url: event.target.value, ...(['image','video'].includes(managedComponent.kind) ? { mediaPath: undefined } : {}) })}
                className="mt-1 w-full rounded-lg border bg-white p-2 text-xs"/>
              {managedComponent.url && !safeStudioMediaUrl(managedComponent.url) &&
                <span role="alert" className="mt-1 block text-[10px] text-rose-700">Only HTTPS media URLs are allowed.</span>}
              {managedComponent.kind === 'pdf' && <span className="mt-1 block text-[10px] text-slate-500">PDF via external HTTPS link. Private PDF upload is not enabled in this Preview.</span>}
            </label>}
            <details data-testid="studio-component-sizing" open className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/40 p-2">
              <summary className="cursor-pointer text-xs font-extrabold text-sky-900">Size & Constraints · px</summary>
              <p className="text-[10px] text-slate-500">Set fixed size or minimum / maximum bounds. Blank values keep the natural size.</p>
              <div className="grid grid-cols-2 gap-2">
                {([{key:'width',label:'Width',max:2400},{key:'height',label:'Height',max:1600},{key:'minWidth',label:'Min width',max:2400},{key:'maxWidth',label:'Max width',max:2400},{key:'minHeight',label:'Min height',max:1600},{key:'maxHeight',label:'Max height',max:1600}] as const).map(field => <label key={field.key} className="min-w-0 text-[10px] font-semibold text-slate-600">{field.label}<input aria-label={'Component '+field.label} type="number" min="0" max={field.max} value={componentDesign[field.key] ?? ''} placeholder="Auto" onChange={event => { const value = event.target.value === '' ? undefined : Math.max(0,Math.min(field.max,Number(event.target.value)||0)); const next: Partial<StudioComponentDesign> = { [field.key]: value }; if (field.key === 'minWidth' && value !== undefined && componentDesign.maxWidth !== undefined && value > componentDesign.maxWidth) next.maxWidth = value; if (field.key === 'maxWidth' && value !== undefined && componentDesign.minWidth !== undefined && componentDesign.minWidth > value) next.minWidth = value; if (field.key === 'minHeight' && value !== undefined && componentDesign.maxHeight !== undefined && value > componentDesign.maxHeight) next.maxHeight = value; if (field.key === 'maxHeight' && value !== undefined && componentDesign.minHeight !== undefined && componentDesign.minHeight > value) next.minHeight = value; changeComponentDesign(next); }} className="mt-1 w-full rounded border bg-white p-1.5 text-xs"/></label>)}
              </div>
              <button type="button" onClick={() => changeComponentDesign({width:undefined,height:undefined,minWidth:undefined,maxWidth:undefined,minHeight:undefined,maxHeight:undefined})} className="w-full rounded border bg-white p-1.5 text-[10px] font-bold">Reset size constraints</button>
            </details>
            {!designOnly && <details data-testid="studio-component-design" className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
              <summary className="cursor-pointer text-xs font-bold text-slate-900">Appearance · Background, Border & Shadow</summary>
              <p className="text-[10px] text-slate-500">Unset values retain the original component appearance. Responsive settings take priority for padding.</p>
              {([{key:'background',label:'Background',fallback:'#ffffff'},{key:'gradientEnd',label:'Gradient end',fallback:'#dbeafe'},{key:'foreground',label:'Text colour',fallback:'#0f172a'},{key:'borderColor',label:'Border colour',fallback:'#cbd5e1'}] as const).map(field => <div key={field.key} className="flex items-center gap-2 text-[11px]"><label className="flex-1">{field.label}<input aria-label={'Design '+field.key} type="color" value={componentDesign[field.key] || field.fallback} onChange={event => changeComponentDesign({[field.key]:event.target.value,...(field.key==='gradientEnd'&&!componentDesign.background?{background:'#ffffff'}:{})})} className="ml-2 h-6 w-8"/></label><button type="button" onClick={()=>changeComponentDesign({[field.key]:undefined})} disabled={componentDesign[field.key]===undefined} className="rounded border px-2 py-1 text-[10px] disabled:opacity-40">Clear</button></div>)}
              {([{key:'gradientAngle',label:'Gradient angle (°)',min:0,max:360},{key:'borderWidth',label:'Border width (px)',min:0,max:12},{key:'radius',label:'Corner radius (px)',min:0,max:64},{key:'padding',label:'Padding (px)',min:0,max:80},{key:'marginTop',label:'Top spacing (px)',min:0,max:120},{key:'marginBottom',label:'Bottom spacing (px)',min:0,max:120},{key:'opacity',label:'Opacity (%)',min:20,max:100}] as const).map(field => <label key={field.key} className="flex items-center justify-between gap-2 text-[11px]">{field.label}<input aria-label={'Design '+field.key} type="number" min={field.min} max={field.max} placeholder="Default" value={componentDesign[field.key]??''} onChange={event=>changeComponentDesign({[field.key]:event.target.value===''?undefined:Math.max(field.min,Math.min(field.max,Number(event.target.value)))})} className="w-20 rounded border p-1.5 text-xs"/></label>)}
              {([{key:'borderStyle',label:'Border style',options:['solid','dashed','dotted']},{key:'shadow',label:'Shadow',options:['none','soft','medium','strong']}] as const).map(field=><label key={field.key} className="block text-[11px]">{field.label}<select aria-label={'Design '+field.key} value={componentDesign[field.key]||''} onChange={event=>changeComponentDesign({[field.key]:event.target.value||undefined} as Partial<StudioComponentDesign>)} className="mt-1 w-full rounded border p-2 text-xs"><option value="">Default</option>{field.options.map(value=><option key={value} value={value}>{value}</option>)}</select></label>)}
              <button type="button" onClick={()=>updateComponent(managedComponent.id,{design:undefined})} className="w-full rounded border p-2 text-xs">Reset appearance</button>
            </details>}
            {!designOnly && <div data-testid="studio-responsive-layout" className="space-y-2 rounded-lg border border-sky-200 bg-white p-2">
              <p className="text-xs font-bold text-sky-900">Responsive layout · {activeDevice}</p>
              <p className="text-[10px] text-slate-500">Switch Desktop, Tablet or Mobile above to edit its own settings. Unset values use the component default.</p>
              {([{key:'width',label:'Width (%)',min:20,max:100},{key:'padding',label:'Padding (px)',min:0,max:80},{key:'gap',label:'Gap (px)',min:0,max:48}] as const).map(field => <label key={field.key} className="flex items-center justify-between gap-2 text-[11px]">{field.label}<input aria-label={'Responsive ' + field.key} type="number" min={field.min} max={field.max} placeholder="Auto" value={responsiveRule[field.key] ?? ''} onChange={event => updateResponsiveRule({ [field.key]: event.target.value === '' ? undefined : Math.max(field.min, Math.min(field.max, Number(event.target.value))) })} className="w-20 rounded border p-1.5 text-xs"/></label>)}
              <label className="block text-[11px]">Alignment<select aria-label="Responsive alignment" value={responsiveRule.align || ''} onChange={event => updateResponsiveRule({align:(event.target.value || undefined) as StudioResponsiveRule['align']})} className="mt-1 w-full rounded border p-2 text-xs"><option value="">Default</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
              <label className="block text-[11px]">Component position<select aria-label="Responsive component position" value={responsiveRule.position || ''} onChange={event => updateResponsiveRule({position:(event.target.value || undefined) as StudioResponsiveRule['position']})} className="mt-1 w-full rounded border p-2 text-xs"><option value="">Default</option><option value="start">Left</option><option value="center">Center</option><option value="end">Right</option></select></label>
              {['columns','container'].includes(managedComponent.kind) && <div data-testid="studio-flex-layout" className="space-y-2 rounded border border-slate-200 bg-slate-50 p-2">
                <p className="text-[11px] font-bold">Flexbox layout · {activeDevice}</p>
                {([{key:'direction',label:'Flex direction',options:['row','column']},{key:'justify',label:'Flex justify',options:['start','center','end','space-between']},{key:'crossAlign',label:'Flex cross alignment',options:['start','center','end','stretch']},{key:'wrap',label:'Flex wrapping',options:['wrap','nowrap']}] as const).map(field => <label key={field.key} className="block text-[11px]">{field.label}<select aria-label={field.label} value={responsiveRule[field.key] || ''} onChange={event => updateResponsiveRule({[field.key]:event.target.value || undefined} as StudioResponsiveRule)} className="mt-1 w-full rounded border p-2 text-xs"><option value="">Default</option>{field.options.map(value => <option key={value} value={value}>{value}</option>)}</select></label>)}
                <p className="text-[10px] text-slate-500">{managedComponent.kind === 'container' ? 'Move other Studio components into this container using their Inspector.' : 'Edit the two column contents using Title and Subtitle above.'}</p>
              </div>}
              {managedComponent.kind === 'featuregrid' && <label className="block text-[11px]">Grid columns<select aria-label="Responsive grid columns" value={responsiveRule.columns ?? ''} onChange={event => updateResponsiveRule({columns:event.target.value ? Number(event.target.value) : undefined})} className="mt-1 w-full rounded border p-2 text-xs"><option value="">Auto fit</option>{[1,2,3,4].map(count => <option key={count} value={count}>{count}</option>)}</select></label>}
              <label className="flex items-center gap-2 text-[11px]"><input type="checkbox" checked={!!responsiveRule.hidden} onChange={event => updateResponsiveRule({hidden:event.target.checked})}/> Hide on {activeDevice}</label>
              <button type="button" onClick={resetResponsiveRule} className="w-full rounded border p-2 text-xs">Reset device layout</button>
            </div>}
            {['image','video','pdf'].includes(managedComponent.kind) && <div data-testid="studio-media-layout" className="space-y-2 rounded-lg border bg-white p-2">
              <p className="text-xs font-bold">Responsive media sizing</p>
              {managedComponent.mediaPath && <p className="text-[10px] text-slate-600">Private library asset. Public delivery is not enabled; use a public HTTPS URL for publishing.</p>}
              {managedComponent.kind === 'image' && <label className="block text-[10px]">Image alt text<input aria-label="Image alt text" value={managedComponent.altText || ''} maxLength={300} onChange={event => updateComponent(managedComponent.id, { altText: event.target.value })} className="mt-1 w-full rounded border p-2 text-xs"/></label>}
              <label className="block text-[10px]">Width · {managedComponent.mediaLayout?.widthPercent ?? 100}%<input aria-label="Media width" type="range" min="20" max="100" step="5" value={managedComponent.mediaLayout?.widthPercent ?? 100} onChange={event => updateComponent(managedComponent.id, { mediaLayout: { ...managedComponent.mediaLayout, widthPercent: Number(event.target.value) } })} className="w-full"/></label>
              <label className="block text-[10px]">Maximum height · {managedComponent.mediaLayout?.maxHeight ?? 420}px<input aria-label="Media max height" type="range" min="100" max="900" step="20" value={managedComponent.mediaLayout?.maxHeight ?? 420} onChange={event => updateComponent(managedComponent.id, { mediaLayout: { ...managedComponent.mediaLayout, maxHeight: Number(event.target.value) } })} className="w-full"/></label>
              {managedComponent.kind !== 'pdf' && <label className="block text-[10px]">Fit<select aria-label="Media fit" value={managedComponent.mediaLayout?.fit || 'contain'} onChange={event => updateComponent(managedComponent.id, { mediaLayout: { ...managedComponent.mediaLayout, fit: event.target.value as StudioMediaLayout['fit'] } })} className="mt-1 w-full rounded border p-2 text-xs"><option value="contain">Contain</option><option value="cover">Cover</option></select></label>}
              <button type="button" onClick={() => updateComponent(managedComponent.id, { mediaLayout: undefined })} className="w-full rounded border p-2 text-xs">Reset media sizing</button>
            </div>}
            {!designOnly && managedComponent.kind !== 'container' && <label className="block rounded-lg border bg-white p-2 text-xs font-bold">Layout container
              <select data-testid="studio-parent-container" aria-label="Layout container" disabled={!!managedComponent.groupId || !!pageComponents.find(item => item.id === managedComponent.parentContainerId)?.locked} value={managedComponent.parentContainerId || ''} onChange={event => moveIntoContainer(managedComponent.id,event.target.value)} className="mt-1 w-full rounded border p-2 text-xs">
                <option value="">Outside container</option>
                {pageComponents.filter(item => item.kind === 'container' && !item.parentContainerId).map(item => <option key={item.id} value={item.id} disabled={!!item.locked}>{item.text}</option>)}
              </select>
            </label>}
            {managedComponent.kind === 'container' && <p className="rounded border bg-white p-2 text-xs">{pageComponents.filter(item => item.parentContainerId === managedComponent.id).length} nested components · Move children out before deleting.</p>}
            {!designOnly && <div className="space-y-2 rounded-lg border bg-white p-2">
              <label className="block text-[10px] font-bold text-slate-700">Move to another section
                <select aria-label="Component destination section" value={componentDestination || managedComponent.parentSelector} onChange={event => setComponentDestination(event.target.value)} className="mt-1 w-full rounded border p-2 text-xs">
                  <option value="">Choose a section</option>
                  {managedComponent.parentSelector && !sectionTargets.some(target => target.selector === managedComponent.parentSelector) && <option value={managedComponent.parentSelector}>Current section</option>}
                  {sectionTargets.map(target => <option key={target.selector} value={target.selector}>{target.label}</option>)}
                </select>
              </label>
              <button type="button" disabled={!!managedComponent.groupId || !componentDestination || (componentDestination === managedComponent.parentSelector && !managedComponent.parentContainerId)} onClick={() => moveToSection(managedComponent.id, componentDestination)} className="w-full rounded border border-sky-300 bg-sky-50 p-2 text-xs font-bold text-sky-900 disabled:opacity-40">Move to selected section</button>
              <p className="text-[10px] text-slate-500">Only Studio-owned components can move between safe public-page sections. Undo restores the previous section.</p>
            </div>}
            <div className="grid grid-cols-4 gap-1">
              <button type="button" aria-label="Move component up" title="Move up" disabled={managedSiblingIndex <= 0} onClick={() => moveComponent(managedComponent.id,-1)} className="rounded border bg-white p-2 disabled:opacity-40"><ChevronUp className="mx-auto h-4 w-4"/></button>
              <button type="button" aria-label="Move component down" title="Move down" disabled={managedSiblingIndex >= managedSiblings.length - 1} onClick={() => moveComponent(managedComponent.id,1)} className="rounded border bg-white p-2 disabled:opacity-40"><ChevronDown className="mx-auto h-4 w-4"/></button>
              <button type="button" aria-label="Duplicate component" title="Duplicate" onClick={() => duplicateComponent(managedComponent.id)} className="rounded border bg-white p-2"><Copy className="mx-auto h-4 w-4"/></button>
              <button type="button" aria-label="Delete component" title="Delete" disabled={pageComponents.some(item => item.parentContainerId === managedComponent.id)} onClick={() => deleteComponent(managedComponent.id)} className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700"><Trash2 className="mx-auto h-4 w-4"/></button>
            </div>
            </fieldset>
            <button type="button" onClick={() => void saveCloudDraft()} disabled={saving || !cloudReady || !isAdmin} className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save Cloud Draft'}</button>
          </div>}
          {selected ? <div className="space-y-2">
            <div className="flex gap-1">
              <button type="button" disabled={!selectedHistory?.undo.length} onClick={() => applyElementHistory('undo')} className="flex-1 rounded border bg-white p-2 text-[11px] font-bold disabled:opacity-40">Undo element edit</button>
              <button type="button" disabled={!selectedHistory?.redo.length} onClick={() => applyElementHistory('redo')} className="flex-1 rounded border bg-white p-2 text-[11px] font-bold disabled:opacity-40">Redo element edit</button>
            </div>
            <p className="rounded-lg bg-sky-50 p-2 text-[10px] font-bold text-sky-900">{selected.tag.toUpperCase()} · {Math.round(selected.width)} × {Math.round(selected.height)} px</p>
            <div data-testid="studio-source-inspector" className="rounded-lg border border-slate-200 bg-slate-50 p-2">
              <p className="text-[10px] font-bold text-slate-700">Source selector · read-only</p>
              <code className="mt-1 block break-all text-[10px] text-slate-500">{selected.selector}</code>
              <button type="button" onClick={() => { if (navigator.clipboard) void navigator.clipboard.writeText(selected.selector).then(() => setNotice('Selector copied to clipboard.')).catch(() => setNotice('Clipboard access unavailable.')); }} className="mt-2 rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-sky-800">Copy Selector</button>
            </div>
            {designOnly && <p data-testid="protected-visual-edit-note" className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] font-semibold text-amber-900">Visual-only Draft: static elements can be moved or hidden and restored. Authentication, data, forms, buttons, links and functional actions are never deleted or changed.</p>}
            {designOnly && ['form','label','input','textarea','select'].includes(selected.tag) && <p data-testid="protected-design-note" className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] font-semibold text-amber-900">Visual-only design: form data, answers, credentials and actions cannot be edited. Changes on protected routes are not published to functional app pages.</p>}
            {selected.textEditable && !designOnly && /^(h[1-6]|p|li|span|strong|em)$/.test(selected.tag) && <button type="button" data-testid="studio-extract-static-text" onClick={extractSelectedStaticContent} className="w-full rounded-lg border border-violet-200 bg-violet-50 px-3 py-2.5 text-xs font-bold text-violet-900">Extract as Editable Component</button>}
            {selected.textEditable && <label className="block text-[10px] font-semibold text-slate-600">Text / Content<textarea rows={3} value={selected.text} onChange={event => setSelected(current => current ? { ...current, text: event.target.value } : current)} className="mt-1 w-full rounded-lg border p-2 text-xs"/></label>}
            <label className="block text-[10px] font-semibold text-slate-600">Text Colour<input type="color" value={style.color} onChange={event => setStyle(current => ({ ...current, color: event.target.value }))} className="mt-1 h-8 w-full"/></label>
            <label className="block text-[10px] font-semibold text-slate-600">Background · {style.backgroundColor === 'original' ? 'Original (unchanged)' : 'Custom colour'}<input aria-label="Background colour" type="color" value={style.backgroundColor === 'original' ? backgroundSwatch : style.backgroundColor} onChange={event => setStyle(current => ({ ...current, backgroundColor: event.target.value }))} className="mt-1 h-8 w-full"/></label>
            <button type="button" disabled={style.backgroundColor === 'original'} onClick={restoreOriginalBackground} className="w-full rounded-lg border border-sky-200 bg-sky-50 p-2 text-[10px] font-bold text-sky-900 disabled:opacity-50">Keep Original Background</button>
            <label className="block text-[10px] font-semibold text-slate-600">Font family
              <select aria-label="Font family" value={style.fontFamily || ''} onChange={event => setStyle(current => ({ ...current, fontFamily: (event.target.value || undefined) as StudioTypography['fontFamily'] }))} className="mt-1 w-full rounded border p-2 text-xs">
                <option value="">Original font</option>{Object.keys(STUDIO_FONT_FAMILIES).map(key => <option key={key} value={key}>{({system:'System sans-serif',arial:'Arial',serif:'Georgia serif',hindi:'Hindi / Devanagari',mono:'Monospace'} as Record<string,string>)[key]}</option>)}
              </select>
            </label>
            <label className="block text-[10px] font-semibold text-slate-600">Font weight<select aria-label="Font weight" value={style.fontWeight} onChange={event => setStyle(current => ({ ...current, fontWeight: event.target.value }))} className="mt-1 w-full rounded border p-2 text-xs">{Array.from(new Set([style.fontWeight,'300','400','500','600','700','800','900'])).map(weight => <option key={weight} value={weight}>{weight}</option>)}</select></label>
            <label className="block text-[10px] font-semibold text-slate-600">Line height · {style.lineHeight ?? 'Original'}<input aria-label="Line height" type="range" min="1" max="2.5" step="0.1" value={style.lineHeight ?? 1.5} onChange={event => setStyle(current => ({ ...current, lineHeight: Number(event.target.value) }))} className="mt-1 w-full"/></label>
            <label className="block text-[10px] font-semibold text-slate-600">Letter spacing · {style.letterSpacing ?? 'Original'}<input aria-label="Letter spacing" type="range" min="-1" max="5" step="0.25" value={style.letterSpacing ?? 0} onChange={event => setStyle(current => ({ ...current, letterSpacing: Number(event.target.value) }))} className="mt-1 w-full"/></label>
            <label className="block text-[10px] font-semibold text-slate-600">Font style<select aria-label="Font style" value={style.fontStyle || ''} onChange={event => setStyle(current => ({ ...current, fontStyle: (event.target.value || undefined) as StudioTypography['fontStyle'] }))} className="mt-1 w-full rounded border p-2 text-xs"><option value="">Original</option><option value="normal">Normal</option><option value="italic">Italic</option></select></label>
            <button type="button" onClick={() => setStyle(current => ({ ...current, fontFamily: undefined, lineHeight: undefined, letterSpacing: undefined, fontStyle: undefined }))} className="w-full rounded border p-2 text-[10px] font-bold">Reset typography</button>
            <label className="block text-[10px] font-semibold text-slate-600">Font Size · {style.fontSize}px<input type="range" min="8" max="72" value={style.fontSize} onChange={event => setStyle(current => ({ ...current, fontSize: Number(event.target.value) }))} className="mt-1 w-full"/></label>
            <details data-testid="studio-element-sizing" open className="rounded-lg border border-sky-200 bg-sky-50/40 p-2">
              <summary className="cursor-pointer text-[11px] font-extrabold text-sky-900">Size & Constraints · px</summary>
              <p className="mt-1 text-[9px] text-slate-500">0 / blank = Auto or unset. Resize from all eight canvas handles.</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {([{key:'width',label:'Width',max:2400},{key:'height',label:'Height',max:1600},{key:'minWidth',label:'Min width',max:2400},{key:'maxWidth',label:'Max width',max:2400},{key:'minHeight',label:'Min height',max:1600},{key:'maxHeight',label:'Max height',max:1600}] as const).map(field => <label key={field.key} className="min-w-0 text-[10px] font-semibold text-slate-600">{field.label}<input aria-label={'Element '+field.label} type="number" min="0" max={field.max} step="1" value={style[field.key] || ''} placeholder="Auto" onChange={event => { const value = event.target.value === '' ? 0 : Math.max(0,Math.min(field.max,Number(event.target.value)||0)); setStyle(current => { const next = { ...current, [field.key]: value }; if (field.key === 'minWidth' && next.maxWidth > 0 && value > next.maxWidth) next.maxWidth = value; if (field.key === 'maxWidth' && value > 0 && next.minWidth > value) next.minWidth = value; if (field.key === 'minHeight' && next.maxHeight > 0 && value > next.maxHeight) next.maxHeight = value; if (field.key === 'maxHeight' && value > 0 && next.minHeight > value) next.minHeight = value; return next; }); }} className="mt-1 w-full rounded border bg-white px-2 py-1.5 text-xs"/></label>)}
              </div>
              <button type="button" onClick={() => setStyle(current => ({ ...current, width:0,height:0,minWidth:0,maxWidth:0,minHeight:0,maxHeight:0 }))} className="mt-2 w-full rounded border border-slate-300 bg-white p-1.5 text-[10px] font-bold">Reset size constraints</button>
            </details>
            <label className="block text-[10px] font-semibold text-slate-600">Padding · {style.padding}px<input type="range" min="0" max="80" value={style.padding} onChange={event => setStyle(current => ({ ...current, padding: Number(event.target.value) }))} className="mt-1 w-full"/></label>
            <label className="block text-[10px] font-semibold text-slate-600">Top Spacing · {style.marginTop}px<input type="range" min="0" max="120" value={style.marginTop} onChange={event => setStyle(current => ({ ...current, marginTop: Number(event.target.value) }))} className="mt-1 w-full"/></label>
            <label className="block text-[10px] font-semibold text-slate-600">Bottom Spacing · {style.marginBottom}px<input type="range" min="0" max="120" value={style.marginBottom} onChange={event => setStyle(current => ({ ...current, marginBottom: Number(event.target.value) }))} className="mt-1 w-full"/></label>
            <label className="block text-[10px] font-semibold text-slate-600">Corner Radius · {style.borderRadius}px<input type="range" min="0" max="48" value={style.borderRadius} onChange={event => setStyle(current => ({ ...current, borderRadius: Number(event.target.value) }))} className="mt-1 w-full"/></label>
            <label className="block text-[10px] font-semibold text-slate-600">Text Alignment<select value={style.textAlign} onChange={event => setStyle(current => ({ ...current, textAlign: event.target.value as StyleDraft['textAlign'] }))} className="mt-1 w-full rounded-lg border p-2 text-xs"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option><option value="justify">Justify</option></select></label>
            <div data-testid="effects-inspector" className="space-y-2 rounded-lg border border-violet-200 bg-violet-50/40 p-2">
              <p className="text-[11px] font-extrabold text-violet-900">Animations · Filters · Hover Effects</p>
              <label className="block text-[10px] font-bold text-slate-600">Entrance Animation
                <select aria-label="Entrance Animation" value={safeStudioEffect(style.effects).animation} onChange={event => setStyle(current => ({ ...current, effects: { ...safeStudioEffect(current.effects), animation: event.target.value as StudioEffect['animation'] } }))} className="mt-1 w-full rounded border p-2 text-xs">
                  {STUDIO_ANIMATIONS.map(item => <option value={item.value} key={item.value}>{item.label}</option>)}
                </select>
              </label>
              <label className="block text-[10px] font-bold text-slate-600">Visual Filter
                <select aria-label="Visual Filter" value={safeStudioEffect(style.effects).filter} onChange={event => setStyle(current => ({ ...current, effects: { ...safeStudioEffect(current.effects), filter: event.target.value as StudioEffect['filter'] } }))} className="mt-1 w-full rounded border p-2 text-xs">
                  {STUDIO_FILTERS.map(item => <option value={item.value} key={item.value}>{item.label}</option>)}
                </select>
              </label>
              <label className="block text-[10px] font-bold text-slate-600">Hover Animation
                <select aria-label="Hover Animation" value={safeStudioEffect(style.effects).hover} onChange={event => setStyle(current => ({ ...current, effects: { ...safeStudioEffect(current.effects), hover: event.target.value as StudioEffect['hover'] } }))} className="mt-1 w-full rounded border p-2 text-xs">
                  {STUDIO_HOVERS.map(item => <option value={item.value} key={item.value}>{item.label}</option>)}
                </select>
              </label>
              <span className="text-[10px] text-slate-500">Effects respect reduced-motion preferences. Preview first, then Save Cloud Draft.</span>
            </div>
            <div className="flex gap-2 pt-1"><button onClick={resetSelected} className="flex-1 rounded-lg border p-2 text-[10px] font-bold">Reset</button><button onClick={() => void saveCloudDraft()} disabled={saving || !cloudReady || !isAdmin} className="flex-1 rounded-lg bg-emerald-700 p-2 text-[10px] font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save Cloud Draft'}</button></div>
          </div> : !managedComponent && <div className="space-y-3"><div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4"><p className="text-sm font-bold text-slate-800">कोई Element चयनित नहीं है</p><p className="mt-2 text-xs leading-5 text-slate-600">Preview में किसी Text, Button, Card, Image या Section पर क्लिक करें। चुने हुए Element की Properties यहाँ दिखाई देंगी।</p><p className="mt-2 text-[11px] text-slate-500">नया Component जोड़ने के लिए ऊपर Components खोलें।</p></div>{(draft.addedComponents?.[pageId]?.length || 0) > 0 && <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3"><p className="mb-2 text-xs text-emerald-900">इस पेज पर {draft.addedComponents?.[pageId]?.length || 0} Added Component मौजूद हैं।</p><button type="button" onClick={() => void saveCloudDraft()} disabled={saving || !cloudReady || !isAdmin} className="w-full rounded-lg bg-emerald-700 p-2.5 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save Current Draft'}</button><p className="mt-2 text-[11px] text-emerald-900">केवल Draft सेव होगा; Live वेबसाइट publish नहीं होगी।</p></div>}</div>}
          <p className="mt-2 text-[9px] leading-4 text-slate-500">{notice || 'Changes appear immediately in this Preview. Cloud Draft save never publishes the Live website.'}</p>
          </div>
          {floatingTools && <button type="button" data-testid="studio-inspector-resize" aria-label="Resize Properties Inspector" onPointerDown={startInspectorResize} className="absolute bottom-0 right-0 z-10 grid h-7 w-7 touch-none cursor-nwse-resize place-items-center rounded-tl-lg bg-sky-100 text-sky-800" title="Drag to resize inspector"><MoveDiagonal2 className="h-4 w-4"/></button>}
        </aside>}
      </>;

  return <div className="min-w-0 space-y-2">
    <style>{`
      .ksol-studio-dock { display: grid; gap: 8px; grid-template-columns: minmax(0,1fr); }
      .ksol-studio-tools { grid-row: 1; max-height: 50vh; }
      .ksol-studio-inspector { max-height: 65vh; }
      [data-testid="studio-editor-controls"] [data-testid="studio-element-explorer"] { min-width: 0; overflow-wrap: anywhere; }
      .ksol-studio-tools [data-testid="studio-tool-panels"] { grid-template-columns: minmax(0,1fr); max-height: none; padding: 4px; }
      .ksol-studio-tools [data-visual-editor-ui="toolbar"] > button { flex: 1 1 auto; justify-content: flex-start; }
      @media(min-width: 1100px) {
        .ksol-studio-dock { grid-template-columns: minmax(180px, 220px) minmax(0, 1fr) minmax(245px, 300px); align-items: stretch; }
        .ksol-studio-dock[data-inspector-open="false"] { grid-template-columns: minmax(180px,220px) minmax(0,1fr); }
        .ksol-studio-dock[data-tools-hidden="true"] { grid-template-columns: 0 minmax(0,1fr) minmax(245px,300px); }
        .ksol-studio-dock[data-tools-hidden="true"][data-inspector-open="false"] { grid-template-columns: 0 minmax(0,1fr); }
        .ksol-studio-tools { grid-row: 1; grid-column: 1; max-height: var(--studio-height); }
        .ksol-studio-dock [data-testid="studio-editor-workspace"] { grid-row: 1; grid-column: 2; }
        .ksol-studio-inspector { grid-row: 1; grid-column: 3; max-height: var(--studio-height); }
      }
    `}</style>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2">
      <span className="text-xs font-semibold text-slate-600">{pageLabel} · {mobile ? 'Mobile 390px' : tablet ? 'Tablet 768px' : 'Desktop'} · {status}</span>
      <div className="flex flex-wrap gap-2">
        <div role="group" aria-label="Canvas zoom" className="flex items-center gap-1 rounded-lg border px-1">
          <button type="button" aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(v => Math.max(50, v - 10))} className="px-2 py-1 font-bold disabled:opacity-40">−</button>
          <button type="button" aria-label="Reset zoom to fit" onClick={() => setZoom(100)} className="min-w-[65px] px-2 py-1 text-xs font-bold">{zoom === 100 ? 'Fit' : zoom + '%'}</button>
          <button type="button" aria-label="Zoom in" disabled={zoom >= 200} onClick={() => setZoom(v => Math.min(200, v + 10))} className="px-2 py-1 font-bold disabled:opacity-40">+</button>
        </div>
        <button type="button" aria-pressed={toolsHidden} onClick={() => setToolsHidden(v => !v)} className="rounded-lg border px-3 py-2 text-xs font-bold text-sky-900">{toolsHidden ? 'Show Tools' : 'Hide Tools'}</button>
        {toolsHidden && <button type="button" onClick={() => setInspectorOpen(v => !v)} className="rounded-lg border px-3 py-2 text-xs font-bold text-sky-900">{inspectorOpen ? 'Hide Inspector' : 'Show Inspector'}</button>}
        <button type="button" aria-pressed={floatingTools} onClick={() => setFloatingTools(v => !v)} className="rounded-lg border px-3 py-2 text-xs font-bold text-sky-900">{floatingTools ? 'Dock Tools' : 'Floating Tools'}</button>
        <span role="status" data-testid="studio-dirty-status" className={'self-center text-xs font-bold ' + (dirty ? 'text-amber-800' : 'text-emerald-700')}>{saving ? 'Saving draft…' : dirty ? 'Unsaved changes' : 'No unsaved changes'}</span>
        {user && isAdmin && <label className="flex items-center gap-1 rounded border px-2 text-xs"><input type="checkbox" checked={autoSave} onChange={event => setAutoSave(event.target.checked)}/> Auto Save Draft</label>}
        <button type="button" onClick={() => void saveCloudDraft()} disabled={saving || !cloudReady || !isAdmin || !dirty} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save Workspace Draft'}</button>
      </div>
    </div>
    <div className={floatingTools ? 'min-w-0' : 'ksol-studio-dock'} data-inspector-open={inspectorOpen} data-tools-hidden={toolsHidden} style={{ '--studio-height': fullScreen ? 'max(400px, calc(100dvh - 170px))' : 'max(480px, calc(100dvh - 235px))' } as React.CSSProperties}>
      <div ref={workspaceRef} data-testid="studio-editor-workspace" className="min-w-0 overflow-auto rounded-xl bg-slate-200 p-1" style={{ height: 'var(--studio-height)' }}>
        <div className="relative mx-auto overflow-hidden rounded-lg bg-white" style={{ width: viewportWidth * canvasScale, height: canvasHeight * zoom / 100 }}>
          <iframe ref={iframe} title={'Interactive website editor · ' + pageLabel} src={src} srcDoc={srcDoc} onLoad={() => setReady(true)} className="absolute left-0 top-0 border-0" style={{ width: viewportWidth, height: canvasHeight / fitScale, transform: 'scale(' + canvasScale + ')', transformOrigin: 'top left' }} />
        </div>
      </div>
      {floatingTools ? createPortal(tools, document.body) : tools}
    </div>
  </div>;
};
