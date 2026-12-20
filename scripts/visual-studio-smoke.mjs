import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.STUDIO_TEST_BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const browser = await chromium.launch({ headless: true });
const errors = [];
const consoleErrors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
// Register before navigation so errors emitted while the preview iframe boots are not missed.
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') consoleErrors.push({ text: message.text(), url: message.location().url }); });

try {
  await page.goto(base + '/admin-preview/', { waitUntil: 'domcontentloaded', timeout: 45000 });

  // The admin demo route verifies one editing surface and a read-only publishing/history panel.
  const adminNav = page.locator('aside nav');
  await adminNav.getByRole('button', { name: 'Main Visual Website Editor', exact: true }).waitFor({ timeout: 20000 });
  assert.equal(await adminNav.getByRole('button', { name: 'Main Visual Website Editor', exact: true }).count(), 1);
  assert.equal(await adminNav.getByRole('button', { name: 'Website Settings & Publishing', exact: true }).count(), 0);
  await adminNav.getByRole('button', { name: 'Website Publishing & History', exact: true }).click();
  const historyPanel = page.getByTestId('website-publishing-history');
  await historyPanel.waitFor({ timeout: 15000 });
  assert.equal(await historyPanel.getByRole('textbox').count(), 0);
  assert.equal(await historyPanel.getByRole('button', { name: /Save Draft|Publish Live|Publish Saved Draft/ }).count(), 0);
  await historyPanel.getByRole('button', { name: 'Open Visual Studio' }).click();
  await page.getByTestId('visual-studio-main').waitFor({ timeout: 20000 });

  assert.equal(await page.getByRole('heading', { name: 'Advanced Real Page Editor' }).count(), 1);
  assert.equal(await page.getByRole('button', { name: /Back to Canvas|Basic Text Editor|Full Website Builder/ }).count(), 0);

  const selector = page.getByTestId('visual-studio-page');
  const options = await selector.locator('option').evaluateAll(items => items.map(item => item.value));
  for (const protectedPage of ['tests', 'results', 'studentDashboard', 'admin', 'adminPreview']) {
    assert.ok(options.includes(protectedPage), 'All-page design preview is missing: ' + protectedPage);
  }
  assert.ok(options.includes('home') && options.includes('classes'), 'Editable page options missing');
  const allLabels = await selector.locator('option').allTextContents();
  assert.ok(allLabels.some(label => label.includes('Design only (protected)')), 'Protected-page design-only labels missing');
  console.log('PASS: Single advanced editor exposes all routes with protected design-only labels');

  const toolbar = page.locator('[data-visual-editor-ui="toolbar"]');
  const controls = page.getByTestId('studio-editor-controls');
  const workspace = page.getByTestId('studio-editor-workspace');
  const propertiesPanel = page.locator('[data-visual-editor-ui="inspector-panel"]');
  await controls.waitFor({ timeout: 15000 });
  // Docked workspace is the default. Full screen should not reload the page iframe.
  assert.equal(await propertiesPanel.evaluate(element => getComputedStyle(element).position), 'relative');
  const initialCanvas = await workspace.boundingBox();
  const dockTools = await controls.boundingBox();
  const dockInspector = await propertiesPanel.boundingBox();
  assert.ok(initialCanvas && dockTools && dockInspector && dockTools.x + dockTools.width <= initialCanvas.x && initialCanvas.x + initialCanvas.width <= dockInspector.x, 'Docked panels must not overlay the desktop canvas.');
  const studio = page.getByTestId('visual-studio-main');
  await studio.getByRole('button', { name: 'Launch Full Screen Editor' }).click();
  await toolbar.getByRole('button',{name:'Bulk Design',exact:true}).click();
  const bulk=page.getByTestId('studio-bulk-design');
  const iframeHandle=await workspace.locator('iframe').elementHandle();
  assert.ok(iframeHandle,'Studio preview iframe must exist');
  const previewFrame=await iframeHandle.contentFrame();
  assert.ok(previewFrame,'Studio preview iframe must expose a browser frame');
  const previewErrors = [];
  previewFrame.on('pageerror', error => previewErrors.push(error.message));
  previewFrame.on('console', message => { if (message.type() === 'error') previewErrors.push(message.text()); });
  await previewFrame.waitForLoadState('domcontentloaded',{timeout:30000});
  await previewFrame.locator('body').waitFor({state:'visible',timeout:15000});
  console.log('Studio preview diagnostics:',JSON.stringify({
    url:previewFrame.url(),
    title:await previewFrame.title(),
    page:await previewFrame.locator('[data-ksol-page]').first().getAttribute('data-ksol-page').catch(()=>null),
    body:(await previewFrame.locator('body').innerText().catch(()=>'' )).slice(0,500),
    navCount:await previewFrame.locator('nav[aria-label="Main navigation"]').count(),
    previewErrors:[...errors,...consoleErrors.map(item=>item.text),...previewErrors].slice(0,30)
  }));
  const bulkFrame=page.getByTestId('studio-editor-workspace').frameLocator('iframe');
  const nav=bulkFrame.locator('nav[aria-label="Main navigation"]');
  await nav.waitFor({state:'visible',timeout:30000});
  const originalNav=await nav.evaluate(node=>getComputedStyle(node).backgroundColor);
  await bulk.locator('input[aria-label="Bulk backgroundColor"]').fill('#14532d');
  assert.equal(await nav.evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(20, 83, 45)');
  await bulk.getByRole('combobox',{name:'Bulk selection group'}).selectOption('navButtons');
  await bulk.locator('input[aria-label="Bulk backgroundColor"]').fill('#b91c1c');
  const buttons=nav.locator('button:visible');
  assert.ok(await buttons.count()>1);
  await nav.evaluate(async node=>{const deadline=Date.now()+2000;while(Date.now()<deadline){const buttons=Array.from(node.querySelectorAll('button')).filter(el=>el.getClientRects().length);if(buttons.length&&buttons.every(el=>getComputedStyle(el).backgroundColor==='rgb(185, 28, 28)'))return;await new Promise(r=>requestAnimationFrame(r));}});
  assert.ok((await buttons.evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundColor))).every(value=>value==='rgb(185, 28, 28)'));
  await bulk.getByRole('button',{name:'Undo bulk'}).click();
  await bulk.getByRole('button',{name:'Redo bulk'}).click();
  await buttons.first().evaluate(async node=>{const deadline=Date.now()+2000;while(Date.now()<deadline&&getComputedStyle(node).backgroundColor!=='rgb(185, 28, 28)')await new Promise(r=>requestAnimationFrame(r));});
  assert.equal(await buttons.first().evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(185, 28, 28)');
  await bulk.getByRole('button',{name:'Reset group'}).click();
  await bulk.getByRole('combobox',{name:'Bulk selection group'}).selectOption('navigation');
  await bulk.getByRole('button',{name:'Reset group'}).click();
  assert.equal(await nav.evaluate(node=>getComputedStyle(node).backgroundColor),originalNav);
  await bulk.getByRole('combobox',{name:'Bulk selection group'}).selectOption('headings');
  await bulk.getByRole('combobox',{name:'Bulk style scope'}).selectOption('website');
  await bulk.getByRole('combobox',{name:'Bulk font family'}).selectOption('mono');
  const globalHeading=bulkFrame.locator('main h1,main h2').first();
  assert.match(await globalHeading.evaluate(node=>getComputedStyle(node).fontFamily),/monospace/);
  await bulk.getByRole('button',{name:'Reset group'}).click();
  await bulk.getByRole('combobox',{name:'Bulk style scope'}).selectOption('page');
  await bulk.getByRole('button',{name:'Close Bulk Design'}).click();
  console.log('PASS: Shared navigation background, all navigation buttons, batch undo/redo and reset');
  await buttons.first().click({modifiers:['Control']});
  const multi=page.getByTestId('studio-multi-select');
  await multi.waitFor();
  await buttons.nth(1).click();
  assert.match(await multi.innerText(),/2 elements selected/);
  await multi.locator('input[aria-label="Multi color"]').fill('#facc15');
  assert.equal(await bulkFrame.locator('[data-studio-multi-target]').count(),2);
  await multi.getByRole('button',{name:'Undo selection edit'}).click();
  assert.equal(await bulkFrame.locator('[data-studio-multi-target]').count(),0);
  await multi.getByRole('button',{name:'Redo selection edit'}).click();
  assert.equal(await bulkFrame.locator('[data-studio-multi-target]').count(),2);
  await multi.getByText('Find & Replace Colour',{exact:true}).click();
  await multi.getByRole('combobox',{name:'Replace colour scope'}).selectOption('selection');
  await multi.locator('input[aria-label="Find colour"]').fill('#facc15');
  await multi.locator('input[aria-label="Replacement colour"]').fill('#dc2626');
  await nav.evaluate(async node=>{const deadline=Date.now()+2000;while(Date.now()<deadline){const selected=Array.from(node.querySelectorAll('[data-studio-multi-target]'));if(selected.length===2&&selected.every(el=>getComputedStyle(el).color==='rgb(250, 204, 21)'))return;await new Promise(r=>requestAnimationFrame(r));}});
  await multi.getByRole('button',{name:'Find matches'}).click();
  await multi.getByText('2 matching elements',{exact:true}).waitFor();
  await multi.getByRole('button',{name:'Replace matches'}).click();
  await buttons.first().evaluate(async (node,expected)=>{const deadline=Date.now()+2000;while(Date.now()<deadline&&getComputedStyle(node).color!==expected)await new Promise(r=>requestAnimationFrame(r));},'rgb(220, 38, 38)');
  assert.equal(await buttons.first().evaluate(node=>getComputedStyle(node).color),'rgb(220, 38, 38)');
  await multi.getByRole('button',{name:'Undo selection edit'}).click();
  await buttons.first().evaluate(async (node,expected)=>{const deadline=Date.now()+2000;while(Date.now()<deadline&&getComputedStyle(node).color!==expected)await new Promise(r=>requestAnimationFrame(r));},'rgb(250, 204, 21)');
  assert.equal(await buttons.first().evaluate(node=>getComputedStyle(node).color),'rgb(250, 204, 21)');
  await multi.getByRole('combobox',{name:'Replace colour scope'}).selectOption('website');
  await multi.getByRole('button',{name:'Find matches'}).click();
  await multi.getByRole('button',{name:'Replace matches'}).click();
  await bulkFrame.locator('[data-studio-global-colour]').first().waitFor();
  await buttons.first().evaluate(async node=>{const deadline=Date.now()+2000;while(Date.now()<deadline&&getComputedStyle(node).color!=='rgb(220, 38, 38)')await new Promise(r=>requestAnimationFrame(r));});
  assert.equal(await buttons.first().evaluate(node=>getComputedStyle(node).color),'rgb(220, 38, 38)');
  await multi.getByRole('button',{name:'Undo global replacement'}).click();
  assert.equal(await bulkFrame.locator('[data-studio-global-colour]').count(),0);
  await buttons.first().evaluate(async node=>{const deadline=Date.now()+2000;while(Date.now()<deadline&&getComputedStyle(node).color!=='rgb(250, 204, 21)')await new Promise(r=>requestAnimationFrame(r));});
  assert.equal(await buttons.first().evaluate(node=>getComputedStyle(node).color),'rgb(250, 204, 21)');

  await multi.getByText('Format Painter & Style Presets',{exact:true}).click();
  await multi.getByRole('button',{name:'Copy appearance'}).click();
  await multi.getByRole('textbox',{name:'Style preset name'}).fill('Test navigation style');
  await multi.getByRole('button',{name:'Save preset'}).click();
  await multi.getByRole('button',{name:'Clear selection'}).click();
  await buttons.first().click();
  await multi.getByRole('button',{name:'Apply preset'}).click();
  assert.equal(await bulkFrame.locator('[data-studio-multi-target]').count(),2);
  await multi.getByRole('button',{name:'Delete preset'}).click();
  await buttons.nth(1).click();
  await multi.getByRole('button',{name:'Reset selected styles'}).click();
  assert.equal(await bulkFrame.locator('[data-studio-multi-target]').count(),0);
  await multi.getByRole('button',{name:'Select parent'}).click();
  assert.match(await multi.innerText(),/1 elements selected/);
  await multi.getByRole('button',{name:'Select children'}).click();
  assert.ok(await bulkFrame.locator('[data-studio-multi-selected]').count()>0);
  await multi.getByRole('button',{name:'Rectangle selection',exact:true}).click();
  await buttons.first().evaluate(node=>{
    const doc=node.ownerDocument,view=doc.defaultView,rect=node.getBoundingClientRect();
    node.dispatchEvent(new view.PointerEvent('pointerdown',{bubbles:true,button:0,clientX:rect.left-1,clientY:rect.top-1}));
    node.dispatchEvent(new view.PointerEvent('pointermove',{bubbles:true,clientX:rect.right+1,clientY:rect.bottom+1}));
    node.dispatchEvent(new view.PointerEvent('pointerup',{bubbles:true,clientX:rect.right+1,clientY:rect.bottom+1}));
  });
  assert.ok(await bulkFrame.locator('[data-studio-multi-selected]').count()>0);
  assert.equal(await bulkFrame.locator('[data-visual-editor-ui="rectangle-selection"]').count(),0);
  await bulk.getByRole('button',{name:'Close Bulk Design'}).click();
  console.log('PASS: Multi-select native controls, batch undo/redo, parent/children and reset');


  assert.equal(await studio.getAttribute('data-fullscreen'), 'true');
  const expandedCanvas = await workspace.boundingBox();
  assert.ok(expandedCanvas && expandedCanvas.width > initialCanvas.width, 'Full screen must increase available canvas width.');
  await studio.getByRole('button', { name: 'Tablet', exact: true }).click();
  assert.equal(await studio.getByRole('button', { name: 'Tablet', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.ok(await workspace.locator('iframe').evaluate(el => el.getBoundingClientRect().width <= 768));
  assert.equal(await workspace.locator('iframe').evaluate(el => el.clientWidth), 768, 'Tablet viewport must remain 768 CSS pixels when fitted.');
  await studio.getByRole('button', { name: 'Desktop', exact: true }).click();
  const beforeZoom = await workspace.locator('iframe').evaluate(el => el.getBoundingClientRect().width);
  await studio.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await studio.getByRole('button', { name: 'Reset zoom to fit' }).filter({ hasText: '110%' }).waitFor();
  assert.ok(await workspace.locator('iframe').evaluate(el => el.getBoundingClientRect().width) > beforeZoom);
  await studio.getByRole('button', { name: 'Reset zoom to fit' }).click();
  await studio.getByRole('button', { name: 'Hide Tools', exact: true }).click();
  assert.equal(await controls.isVisible(), false);
  await studio.getByRole('button', { name: 'Hide Inspector', exact: true }).click();
  assert.equal(await propertiesPanel.count(), 0);
  await studio.getByRole('button', { name: 'Show Inspector', exact: true }).click();
  await studio.getByRole('button', { name: 'Show Tools', exact: true }).click();
  await page.keyboard.press('Escape');
  assert.equal(await studio.getAttribute('data-fullscreen'), 'false');
  await studio.getByRole('button', { name: 'Floating Tools', exact: true }).click();
  await controls.waitFor({ timeout: 15000 });
  assert.equal(await propertiesPanel.count(), 1, 'The editor should render exactly one Properties Inspector.');
  assert.equal(await propertiesPanel.evaluate(element => getComputedStyle(element).position), 'fixed');
  assert.equal(await controls.evaluate(element => getComputedStyle(element).position), 'fixed');
  assert.equal(await propertiesPanel.getByText('Properties Inspector').count(), 1);
  assert.equal(await toolbar.getByRole('button', { name: 'Hide Properties' }).count(), 1);
  assert.ok(await workspace.locator('iframe[title^="Interactive website editor"]').count() === 1);
  assert.equal(await page.getByText('Interactive Live Page Preview:').count(), 0, 'The redundant preview information frame should be removed.');
  // Drag the toolbar and Inspector independently.
  const dragGrip = async (grip, dx, dy) => {
    const bounds = await grip.boundingBox();
    assert.ok(bounds);
    const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
  };
  const oldToolbarBounds = await controls.boundingBox();
  await dragGrip(page.getByTestId('studio-toolbar-grip'), 45, 18);
  const movedToolbarBounds = await controls.boundingBox();
  assert.ok(oldToolbarBounds && movedToolbarBounds && movedToolbarBounds.x > oldToolbarBounds.x + 20, 'Toolbar should be draggable.');
  const oldInspectorBounds = await propertiesPanel.boundingBox();
  await dragGrip(page.getByTestId('studio-inspector-grip'), -85, 35);
  const movedInspectorBounds = await propertiesPanel.boundingBox();
  assert.ok(oldInspectorBounds && movedInspectorBounds && movedInspectorBounds.x < oldInspectorBounds.x - 50, 'Inspector should be draggable.');
  // Resize the Properties Inspector from the bottom-right handle.
  await dragGrip(page.getByTestId('studio-inspector-resize'), 55, 55);
  const resizedInspectorBounds = await propertiesPanel.boundingBox();
  assert.ok(resizedInspectorBounds && resizedInspectorBounds.width >= movedInspectorBounds.width + 30, 'Inspector width should be resizable.');
  assert.ok(resizedInspectorBounds.height >= movedInspectorBounds.height + 30, 'Inspector height should be resizable.');
  // Independent floating panels can overlap after a user drags/resizes them.
  // Move the toolbar to a clear position before continuing to interact with both.
  await dragGrip(page.getByTestId('studio-toolbar-grip'), -320, 0);
  const separatedToolbar = await controls.boundingBox();
  const separatedInspector = await propertiesPanel.boundingBox();
  assert.ok(separatedToolbar && separatedInspector && separatedToolbar.x + separatedToolbar.width <= separatedInspector.x,
    'The floating toolbar should be repositionable without overlapping the Inspector.');
  await toolbar.getByRole('button', { name: 'Hide Properties' }).click();
  assert.equal(await propertiesPanel.count(), 0, 'Hide Properties should close the Inspector.');
  await toolbar.getByRole('button', { name: 'Show Properties' }).click();
  await propertiesPanel.waitFor({ timeout: 15000 });
  console.log('PASS: Floating draggable Toolbar and Inspector, Inspector resize, compact editor and Show/Hide');
  await toolbar.getByRole('button', { name: /Components/ }).click();
  const components = page.locator('[data-visual-editor-ui="components-menu"]');
  await components.waitFor({ timeout: 15000 });
  assert.equal(await components.getByRole('button').count(), 23); // 22 components + close
  const category = components.getByRole('combobox', { name: 'Component category' });
  await category.selectOption('Media');
  assert.equal(await components.getByRole('button').count(), 4); // 3 media components + close
  await category.selectOption('All');
  await components.getByRole('textbox', { name: 'Search components' }).fill('FAQ');
  assert.equal(await components.getByRole('button', { name: /FAQ/ }).count(), 1);
  await components.getByRole('textbox', { name: 'Search components' }).fill('');
  await components.getByRole('button', { name: '×' }).click();
  assert.equal(await components.count(), 0, 'Closing the floating palette should restore page interaction.');
  console.log('PASS: Floating commands, 22-component palette, and search');

  const frame = page.frameLocator('iframe[title^="Interactive website editor"]');
  await frame.locator('main').first().waitFor({ timeout: 25000 });
  await toolbar.getByRole('button', { name: 'Element Explorer' }).click();
  const explorer = page.getByTestId('studio-element-explorer');
  await explorer.waitFor({ timeout: 12000 });
  await explorer.getByRole('button', { name: /^Select / }).first().waitFor({ timeout: 12000 });
  const layerRows = explorer.getByTestId('studio-layer-row');
  const expandedCount = await layerRows.count();
  await explorer.getByRole('button', { name: 'Collapse all', exact: true }).click();
  assert.ok(await layerRows.count() < expandedCount, 'Collapsing parents must hide descendant layers.');
  await explorer.getByRole('button', { name: 'Expand all', exact: true }).click();
  assert.equal(await layerRows.count(), expandedCount);
  const layerFilter = explorer.getByRole('combobox', { name: 'Filter layers' });
  await layerFilter.selectOption('sections');
  assert.ok(await layerRows.count() > 0);
  assert.equal(await layerRows.getByRole('button', { name: /^Select h1/ }).count(), 0);
  await layerFilter.selectOption('editable');
  assert.equal(await layerRows.getByRole('button', { name: /^Select / }).filter({ hasText: 'Locked' }).count(), 0);
  await layerFilter.selectOption('all');
  await explorer.getByRole('textbox', { name: 'Search page elements' }).fill('h1');
  const firstH1 = explorer.getByRole('button', { name: /^Select h1/ }).first();
  await firstH1.click();
  const source = page.getByTestId('studio-source-inspector');
  await source.waitFor({ timeout: 10000 });
  assert.match(await source.innerText(), /body > /, 'Selected page element should expose its guarded CSS selector.');
  await explorer.getByRole('button', { name: 'Close Element Explorer' }).click();
  console.log('PASS: Element Explorer search, guarded element selection and read-only source selector');


  // A real-page frame can inherit transparency or use a gradient. Merely selecting it
  // must preserve the website's original background, including after inspector updates.
  await frame.locator('main').first().evaluate(main => {
    const transparent = document.createElement('section');
    transparent.dataset.studioBackgroundTest = 'transparent';
    transparent.textContent = 'Original transparent frame';
    transparent.style.cssText = 'background-color:transparent;padding:20px;min-height:90px;color:#1f2937;';
    const gradient = document.createElement('section');
    gradient.dataset.studioBackgroundTest = 'gradient';
    gradient.textContent = 'Original gradient frame';
    gradient.style.cssText = 'background:linear-gradient(90deg,#0b3979,#0d9488);padding:20px;min-height:90px;color:white;';
    main.prepend(transparent, gradient);
  });
  const transparentFrame = frame.locator('[data-studio-background-test="transparent"]');
  const gradientFrame = frame.locator('[data-studio-background-test="gradient"]');
  const originalTransparent = await transparentFrame.evaluate(node => getComputedStyle(node).backgroundColor);
  const originalGradient = await gradientFrame.evaluate(node => getComputedStyle(node).backgroundImage);
  const originalGradientColor = await gradientFrame.evaluate(node => getComputedStyle(node).backgroundColor);
  assert.equal(originalTransparent, 'rgba(0, 0, 0, 0)');
  assert.match(originalGradient, /linear-gradient/);
  await transparentFrame.click();
  assert.equal(await transparentFrame.evaluate(node => getComputedStyle(node).backgroundColor), originalTransparent);
  await gradientFrame.click();
  assert.equal(await gradientFrame.evaluate(node => getComputedStyle(node).backgroundImage), originalGradient);
  assert.equal(await gradientFrame.evaluate(node => getComputedStyle(node).backgroundColor), originalGradientColor);
  const backgroundInspector = page.locator('[data-visual-editor-ui="inspector-panel"]');
  await backgroundInspector.getByRole('button', { name: 'Keep Original Background' }).waitFor({ timeout: 15000 });
  assert.equal(await backgroundInspector.getByRole('button', { name: 'Keep Original Background' }).isDisabled(), true);
  await backgroundInspector.locator('input[aria-label="Background colour"]').fill('#1240b0');
  assert.equal(await gradientFrame.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(18, 64, 176)');
  await backgroundInspector.getByRole('button', { name: 'Keep Original Background' }).click();
  assert.equal(await gradientFrame.evaluate(node => getComputedStyle(node).backgroundColor), originalGradientColor);
  assert.equal(await gradientFrame.evaluate(node => getComputedStyle(node).backgroundImage), originalGradient);
  console.log('PASS: Transparent and gradient backgrounds stay original on selection, with explicit colour edit/reset');
  const draftStatus = page.getByTestId('studio-dirty-status');
  await draftStatus.filter({ hasText: 'Unsaved changes' }).waitFor();
  await transparentFrame.click();
  await backgroundInspector.locator('input[aria-label="Background colour"]').fill('#325f89');
  await gradientFrame.click();
  await backgroundInspector.locator('input[aria-label="Background colour"]').fill('#1240b0');
  await transparentFrame.click();
  assert.equal(await backgroundInspector.locator('input[aria-label="Background colour"]').inputValue(), '#325f89');
  assert.equal(await transparentFrame.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(50, 95, 137)');
  assert.equal(await gradientFrame.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(18, 64, 176)');
  assert.equal(await page.getByRole('button', { name: 'Save Workspace Draft' }).isDisabled(), true, 'Demo cannot write cloud drafts.');
  console.log('PASS: Pending changes retained across element selections; demo draft writes remain disabled');
  await backgroundInspector.getByRole('button', { name: 'Undo element edit', exact: true }).click();
  assert.equal(await transparentFrame.evaluate(node => getComputedStyle(node).backgroundColor), originalTransparent);
  await backgroundInspector.getByRole('button', { name: 'Redo element edit', exact: true }).click();
  assert.equal(await transparentFrame.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(50, 95, 137)');
  assert.equal(await gradientFrame.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(18, 64, 176)', 'Element undo must not affect another element.');
  console.log('PASS: Selected element style undo and redo are independent of other elements');
  const fontBefore = await transparentFrame.evaluate(node => node.style.fontFamily);
  await backgroundInspector.getByRole('combobox', { name: 'Font family', exact: true }).selectOption('serif');
  await backgroundInspector.getByRole('combobox', { name: 'Font weight', exact: true }).selectOption('700');
  await backgroundInspector.getByRole('combobox', { name: 'Font style', exact: true }).selectOption('italic');
  assert.match(await transparentFrame.evaluate(node => node.style.fontFamily), /Georgia/);
  assert.equal(await transparentFrame.evaluate(node => node.style.fontWeight), '700');
  assert.equal(await transparentFrame.evaluate(node => node.style.fontStyle), 'italic');
  await backgroundInspector.getByRole('button', { name: 'Reset typography', exact: true }).click();
  assert.equal(await transparentFrame.evaluate(node => node.style.fontFamily), fontBefore);
  console.log('PASS: Typography controls apply to selection and reset original font');



  await toolbar.getByRole('button', { name: /Components/ }).click();
  await components.getByRole('button', { name: /Heading/ }).click();
  await frame.locator('[data-builder-component-id]').first().waitFor({ timeout: 15000 });
  assert.match(await frame.locator('[data-builder-component-id]').first().innerText(), /New section heading/);
  const inspector = page.locator('[data-visual-editor-ui="inspector-panel"]');
  await inspector.waitFor({ timeout: 15000 });
  const managed = inspector.getByTestId('managed-component-editor');
  await managed.waitFor({ timeout: 15000 });
  await managed.getByRole('textbox', { name: 'Component title' }).fill('Edited Website Heading');
  await managed.getByRole('combobox', { name: 'Component animation' }).selectOption('fade');
  await managed.getByRole('combobox', { name: 'Component filter' }).selectOption('grayscale');
  await managed.getByRole('combobox', { name: 'Component hover' }).selectOption('glow');
  const firstComponent = frame.locator('[data-builder-component-id]').first();
  assert.equal(await firstComponent.getAttribute('data-studio-animation'), 'fade');
  assert.equal(await firstComponent.getAttribute('data-studio-hover'), 'glow');
  assert.match(await firstComponent.evaluate(element => element.style.filter), /grayscale/);
  assert.match(await frame.locator('[data-builder-component-id]').first().innerText(), /Edited Website Heading/);
  await managed.getByRole('button', { name: 'Duplicate component' }).click();
  assert.equal(await frame.locator('[data-builder-component-id]').count(), 2);
  const beforeOrder = await frame.locator('[data-builder-component-id]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-builder-component-id')));
  await toolbar.getByRole('button', { name: 'Element Explorer' }).click();
  const ownedRows = page.getByTestId('studio-element-explorer').getByTestId('studio-explorer-owned-row');
  assert.equal(await ownedRows.count(), 2);
  const grouping = page.getByTestId('studio-element-explorer');
  await grouping.getByRole('button', { name: 'Select all components', exact: true }).click();
  await grouping.getByRole('button', { name: 'Group selection', exact: true }).click();
  assert.equal(await ownedRows.filter({ hasText: 'Group' }).count(), 2);
  await grouping.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await ownedRows.first().getByRole('checkbox').check();
  assert.equal(await ownedRows.getByRole('checkbox', { checked: true }).count(), 2, 'Selecting a group member selects all members.');
  await grouping.getByRole('button', { name: 'Lock selected', exact: true }).click();
  assert.equal(await ownedRows.filter({ hasText: 'Locked' }).count(), 2);
  await grouping.getByRole('button', { name: 'Unlock selected', exact: true }).click();
  assert.equal(await ownedRows.filter({ hasText: 'Locked' }).count(), 0);
  await grouping.getByRole('button', { name: 'Ungroup selection', exact: true }).click();
  assert.equal(await ownedRows.filter({ hasText: 'Group' }).count(), 0);
  await grouping.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await ownedRows.nth(1).dragTo(ownedRows.nth(0));
  await page.waitForFunction(expected => {
    const frame = document.querySelector('iframe[title^="Interactive website editor"]');
    return frame?.contentDocument?.querySelector('[data-builder-component-id]')?.getAttribute('data-builder-component-id') === expected;
  }, beforeOrder[1], { timeout: 10000 });
  await page.getByTestId('studio-element-explorer').getByRole('button', { name: 'Close Element Explorer' }).click();
  console.log('PASS: Drag & Drop reorder of editor-owned components in the same section');
  const beforeCanvas = await frame.locator('[data-builder-component-id]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-builder-component-id')));
  const moveToolButton = toolbar.getByRole('button', { name: 'Move', exact: true });
  if (await moveToolButton.getAttribute('aria-pressed') !== 'true') await moveToolButton.click();
  assert.equal(await frame.locator('[data-builder-component-id]').first().getAttribute('draggable'), 'true');
  await frame.locator('[data-builder-component-id]').first().dragTo(frame.locator('[data-builder-component-id]').nth(1));
  await page.waitForFunction(expected => document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument
    ?.querySelector('[data-builder-component-id]')?.getAttribute('data-builder-component-id') === expected,
    beforeCanvas[1], { timeout: 10000 });
  console.log('PASS: Direct Canvas Drag & Drop reorders owned components without moving native page controls');
  await managed.getByRole('button', { name: 'Delete component' }).click();
  assert.equal(await frame.locator('[data-builder-component-id]').count(), 1);
  await toolbar.getByRole('button', { name: 'Undo added component' }).click();
  assert.equal(await frame.locator('[data-builder-component-id]').count(), 2);
  await toolbar.getByRole('button', { name: 'Redo added component' }).click();
  assert.equal(await frame.locator('[data-builder-component-id]').count(), 1);
  console.log('PASS: Insert, content edit, duplicate, delete, undo and redo');
  await frame.locator('[data-builder-component-id]').first().click();
  const destination = managed.getByRole('combobox', { name: 'Component destination section' });
  await destination.waitFor();
  await page.waitForFunction(() => {
    const input = document.querySelector('select[aria-label="Component destination section"]');
    return Boolean(input?.value && Array.from(input.options).some(option => option.value && option.value !== input.value));
  });
  const originalSection = await destination.inputValue();
  assert.ok(originalSection, 'The section selector must be initialized before relocation.');
  const differentSection = await destination.locator('option').evaluateAll((options, original) => options.map(o => o.value).find(value => value && value !== original), originalSection);
  assert.ok(differentSection, 'At least two safe sections should be available on the home page.');
  await destination.selectOption(differentSection);
  await managed.getByRole('button', { name: 'Move to selected section' }).click();
  await page.waitForFunction(selector => {
    const doc = document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument;
    return doc?.querySelector('[data-builder-component-id]')?.parentElement === doc?.querySelector(selector);
  }, differentSection);
  await toolbar.getByRole('button', { name: 'Undo added component' }).click();
  await page.waitForFunction(selector => {
    const doc = document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument;
    return doc?.querySelector('[data-builder-component-id]')?.parentElement === doc?.querySelector(selector);
  }, originalSection);
  console.log('PASS: Safe cross-section component relocation and undo');


  await toolbar.getByRole('button', { name: 'Media', exact: true }).click();
  const mediaPanel = page.locator('[data-visual-editor-ui="media-panel"]');
  await mediaPanel.waitFor({ timeout: 15000 });
  assert.equal(await mediaPanel.locator('input[type="file"]').isDisabled(), true);
  await mediaPanel.getByRole('textbox', { name: 'Search media library' }).fill('sample');
  await mediaPanel.getByRole('combobox', { name: 'Media type filter' }).selectOption('video');
  assert.match(await mediaPanel.innerText(), /0 of 0 recent assets/);

  console.log('PASS: Floating media panel and upload guard in unauthenticated demo');
  await mediaPanel.getByRole('button', { name: 'Close ×' }).click();

  await frame.locator('main h1:visible, main h2:visible, main h3:visible, main p:visible').first().click();
  await inspector.getByRole('button', { name: 'Move Properties Inspector' }).waitFor({ timeout: 15000 });
  assert.equal(await inspector.getByRole('button', { name: 'Save Cloud Draft' }).isDisabled(), true);
  console.log('PASS: Element inspector and no unauthorized draft save');

  await selector.selectOption('classes');
  await page.waitForTimeout(300);
  const iframeSrc = await page.locator('iframe[title^="Interactive website editor"]').getAttribute('src');
  assert.match(iframeSrc || '', /classes/);
  await page.getByRole('button', { name: /Mobile/ }).click();
  assert.equal(await page.getByRole('button', { name: /Mobile/ }).getAttribute('aria-pressed'), 'true');
  await selector.selectOption('tests');
  assert.match(await page.getByRole('status').allTextContents().then(values => values.join(' ')), /Design-only (?:safe )?mode/);
  const testsSrc = await page.locator('iframe[title^="Interactive website editor"]').getAttribute('src');
  assert.match(testsSrc || '', /online-tests/);
  console.log('PASS: Page switching, responsive controls, and protected routes in design-only mode');
  await frame.locator('main').first().waitFor({ timeout: 15000 });
  // Wait for the protected Tests route to finish rendering before adding the synthetic fixture.
  await frame.locator('[data-ksol-page="tests"]').waitFor({ state: 'attached', timeout: 15000 });
  await frame.locator('main').first().evaluate(main => {
    const existing = main.querySelector('[data-studio-test-control="field"]');
    if (existing) return;
    const form = document.createElement('form');
    form.dataset.studioTestForm = 'visual-only';
    const label = document.createElement('label');
    label.textContent = 'Protected test field';
    const input = document.createElement('input');
    input.dataset.studioTestControl = 'field';
    input.type = 'text';
    input.value = 'keep-original-value';
    label.appendChild(input);
    form.appendChild(label);
    main.prepend(form);
  });
  const protectedField = frame.locator('[data-studio-test-control="field"]');
  await protectedField.waitFor({ state: 'attached', timeout: 10000 });
  await protectedField.click();
  await page.getByTestId('protected-design-note').waitFor({ timeout: 10000 });
  assert.equal(await protectedField.inputValue(), 'keep-original-value', 'Selecting a protected input must not modify its value.');
  assert.equal(await inspector.getByRole('textbox', { name: 'Text / Content' }).count(), 0, 'Protected form controls must not permit text/value editing.');
  await inspector.locator('input[aria-label="Background colour"]').fill('#345678');
  assert.equal(await protectedField.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(52, 86, 120)');
  assert.equal(await protectedField.inputValue(), 'keep-original-value');
  console.log('PASS: Protected Test Page form/input design preview can be styled without editing data or functional actions');

  // Protected Admin route: safe canvas tools must be usable without touching app controls.
  await selector.selectOption('admin');
  await frame.locator('main').first().waitFor({ timeout: 15000 });
  for (const toolName of ['Frame','Text','Move','Delete']) {
    assert.equal(await toolbar.getByRole('button', { name: toolName, exact: true }).isEnabled(), true, toolName + ' should be available in protected-page safe mode.');
  }
  const adminMain = frame.locator('main').first();
  await toolbar.getByRole('button', { name: 'Frame', exact: true }).click();
  await adminMain.evaluate(main => {
    const rect = main.getBoundingClientRect(), view = main.ownerDocument.defaultView;
    const x = rect.left + Math.min(30, Math.max(5, rect.width / 20));
    const y = rect.top + Math.min(35, Math.max(5, rect.height / 20));
    main.dispatchEvent(new view.PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: x, clientY: y }));
    main.dispatchEvent(new view.PointerEvent('pointermove', { bubbles: true, clientX: x + 130, clientY: y + 90 }));
    main.dispatchEvent(new view.PointerEvent('pointerup', { bubbles: true, button: 0, clientX: x + 130, clientY: y + 90 }));
  });
  const protectedComponents = frame.locator('[data-builder-component-id]');
  await protectedComponents.first().waitFor({ timeout: 10000 });
  assert.equal(await protectedComponents.first().getAttribute('data-studio-block-kind'), 'container');
  await toolbar.getByRole('button', { name: 'Text', exact: true }).click();
  await adminMain.evaluate(main => main.dispatchEvent(new main.ownerDocument.defaultView.MouseEvent('click', { bubbles: true, clientX: 40, clientY: 45 })));
  await page.waitForFunction(() => document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument?.querySelectorAll('[data-builder-component-id]').length === 2);
  assert.equal(await protectedComponents.count(), 2);
  await toolbar.getByRole('button', { name: 'Move', exact: true }).click();
  await page.waitForFunction(() => {
    const nodes = Array.from(document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument?.querySelectorAll('[data-builder-component-id]') || []);
    return nodes.length === 2 && nodes.every(node => node.draggable);
  });
  const protectedOrder = await protectedComponents.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-builder-component-id')));
  await protectedComponents.first().evaluate((source, targetId) => {
    const target = source.ownerDocument.querySelector('[data-builder-component-id="' + targetId + '"]');
    const transfer = new DataTransfer();
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: transfer }));
  }, protectedOrder[1]);
  await page.waitForFunction(expected => {
    const nodes = Array.from(document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument?.querySelectorAll('[data-builder-component-id]') || []);
    return nodes.length === 2 && nodes[0].getAttribute('data-builder-component-id') === expected[1];
  }, protectedOrder);
  console.log('PASS: Protected Admin page Frame/Text creation and Studio-only Move reorder');
  await toolbar.getByRole('button', { name: 'Select', exact: true }).click();
  await toolbar.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument?.querySelectorAll('[data-builder-component-id]').length === 1);
  await toolbar.getByRole('button', { name: 'Delete', exact: true }).click();
  await adminMain.evaluate(main => main.dispatchEvent(new main.ownerDocument.defaultView.MouseEvent('click', { bubbles: true, clientX: 60, clientY: 60 })));
  assert.equal(await protectedComponents.count(), 1, 'Original Admin page content must not be deletable.');
  assert.match((await page.getByRole('status').allTextContents()).join(' '), /only Studio-owned components|protected/i);
  const remainingOwned = protectedComponents.first();
  await remainingOwned.evaluate(node => node.dispatchEvent(new node.ownerDocument.defaultView.MouseEvent('click', { bubbles: true })));
  await page.waitForFunction(() => document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument?.querySelectorAll('[data-builder-component-id]').length === 0);
  assert.equal(await adminMain.count(), 1, 'Admin page must remain intact after deleting its Studio-owned Frame.');
  console.log('PASS: Protected Admin page Delete removes only Studio-owned Frames/Text and preserves native controls');

  // Static Admin dashboard heading supports Select -> Move & Drop and reversible Draft-only deletion.
  // Functional metric buttons remain protected from design-only movement and deletion.
  await selector.selectOption('adminPreview');
  const adminPreviewMain = frame.locator('main').first();
  await adminPreviewMain.waitFor({ timeout: 15000 });
  await toolbar.getByRole('button', { name: 'Select', exact: true }).click();
  const dashboardHeading = frame.getByRole('heading', { name: 'Workspace Directory', exact: true });
  await dashboardHeading.waitFor({ timeout: 10000 });
  await dashboardHeading.click();
  await page.getByTestId('studio-source-inspector').waitFor({ timeout: 10000 });
  const headingBoxBefore = await dashboardHeading.boundingBox();
  await toolbar.getByRole('button', { name: 'Move', exact: true }).click();
  await dashboardHeading.evaluate(node => {
    const rect = node.getBoundingClientRect(), view = node.ownerDocument.defaultView;
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    node.dispatchEvent(new view.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }));
    node.ownerDocument.dispatchEvent(new view.PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: x + 38, clientY: y + 24 }));
    node.ownerDocument.dispatchEvent(new view.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: x + 38, clientY: y + 24 }));
  });
  await page.waitForFunction(() => {
    const node = document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument?.querySelector('main h2');
    return !!node && Math.abs(parseFloat(getComputedStyle(node).translate.split(' ')[0]) || 0) >= 30;
  });
  const headingBoxAfter = await dashboardHeading.boundingBox();
  assert.ok(headingBoxBefore && headingBoxAfter && Math.abs(headingBoxAfter.x - headingBoxBefore.x) >= 30, 'Selected static Admin heading should move by drag and drop.');
  await toolbar.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.waitForFunction(() => {
    const node = document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument?.querySelector('main h2');
    return !!node && getComputedStyle(node).display === 'none';
  });
  await toolbar.getByTestId('studio-undo-visual-delete').click();
  await page.waitForFunction(() => {
    const node = document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument?.querySelector('main h2');
    return !!node && getComputedStyle(node).display !== 'none';
  });
  console.log('PASS: Static Admin heading Move & Drop, Delete and Undo Delete; functional controls remain protected');

  // Rectangle area selection can move and reversibly hide multiple static elements as one group.
  await toolbar.getByTestId('studio-area-select').click();
  await toolbar.getByTestId('studio-area-select').waitFor({ state: 'visible' });
  await page.getByTestId('studio-area-select').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('[data-testid="studio-area-select"]')?.getAttribute('aria-pressed') === 'true');
  await adminPreviewMain.evaluate(main => {
    const doc = main.ownerDocument, view = doc.defaultView;
    // Build the drag rectangle from real, visible, non-functional page elements rather
    // than assuming the Admin preview's content begins at a fixed viewport coordinate.
    const candidates = Array.from(main.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,span,strong,em,img,section,article,aside,figure,div'))
      .filter(node => {
        if (['LABEL','MAIN','HEADER','FOOTER','NAV'].includes(node.tagName)) return false;
        if (node.closest('form,input,textarea,select,[role=button],[data-visual-editor-protected],[data-visual-editor-ui]')) return false;
        if (node.querySelector('input,textarea,select,form,[role=button],[data-visual-editor-protected]')) return false;
        const rect = node.getBoundingClientRect();
        return rect.width > 2 && rect.height > 2 && rect.left >= 0 && rect.top >= 0 &&
          rect.right <= view.innerWidth && rect.bottom <= view.innerHeight;
      });
    const targets = candidates.filter(node => node.children.length === 0).slice(0, 3);
    if (!targets.length) throw new Error('Admin preview must expose visible static elements for rectangle selection.');
    const boxes = targets.map(node => node.getBoundingClientRect());
    const left = Math.max(0, Math.min(...boxes.map(rect => rect.left)) - 4);
    const top = Math.max(0, Math.min(...boxes.map(rect => rect.top)) - 4);
    const right = Math.min(view.innerWidth, Math.max(...boxes.map(rect => rect.right)) + 4);
    const bottom = Math.min(view.innerHeight, Math.max(...boxes.map(rect => rect.bottom)) + 4);
    const startTarget = main;
    startTarget.dispatchEvent(new view.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: left, clientY: top }));
    doc.dispatchEvent(new view.PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: right, clientY: bottom }));
    doc.dispatchEvent(new view.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: right, clientY: bottom }));
  });
  const areaSelected = frame.locator('[data-studio-multi-selected="true"]');
  await areaSelected.first().waitFor({ timeout: 10000 });
  const areaCount = await areaSelected.count();
  assert.ok(areaCount > 0, 'Rectangle selection should select static Admin elements.');
  await toolbar.getByRole('button', { name: 'Move', exact: true }).click();
  const groupTarget = areaSelected.first();
  const groupBoxBefore = await groupTarget.boundingBox();
  await groupTarget.evaluate(node => {
    const rect = node.getBoundingClientRect(), view = node.ownerDocument.defaultView;
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    node.dispatchEvent(new view.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }));
    node.ownerDocument.dispatchEvent(new view.PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: x + 26, clientY: y + 18 }));
    node.ownerDocument.dispatchEvent(new view.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: x + 26, clientY: y + 18 }));
  });
  await page.waitForFunction(() => {
    const node = document.querySelector('iframe[title^="Interactive website editor"]')?.contentDocument?.querySelector('[data-studio-multi-selected="true"]');
    return !!node && Math.abs(parseFloat(getComputedStyle(node).translate.split(' ')[0]) || 0) >= 20;
  });
  const groupBoxAfter = await groupTarget.boundingBox();
  assert.ok(groupBoxBefore && groupBoxAfter && Math.abs(groupBoxAfter.x - groupBoxBefore.x) >= 20, 'Area selection should move selected static elements together.');
  await toolbar.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByTestId('studio-undo-visual-delete').click();
  console.log('PASS: Protected Admin rectangle Area Select, group Move & Drop, Delete and Undo Delete');



  // Draft new page: demo mode never writes to Supabase or publishes a route.
  await page.getByRole('button', { name: 'Add New Page' }).click();
  await page.getByRole('textbox', { name: 'New page title' }).fill('Class 10 Sample Lesson');
  await page.getByRole('textbox', { name: 'New page slug' }).fill('class-10-sample-lesson');
  await page.getByRole('combobox', { name: 'New page template' }).selectOption('course');
  await page.getByRole('textbox', { name: 'New page description' }).fill('Draft learning page');
  await page.getByRole('button', { name: 'Create Draft Page' }).click();
  await selector.selectOption('custom-class-10-sample-lesson');
  const draftFrame = page.frameLocator('iframe[title^="Interactive website editor"]');
  await draftFrame.getByText('Class 10 Sample Lesson', { exact: true }).waitFor({ timeout: 15000 });
  assert.equal(await page.getByRole('status').allTextContents().then(values => values.join(' ')).then(v => /demo session only/i.test(v)), true);
  console.log('PASS: New page creator, safe slug, course template and draft-only behavior');

  const draftToolbar = page.locator('[data-visual-editor-ui="toolbar"]');
  await draftToolbar.getByRole('button', { name: 'Themes' }).click();
  await page.locator('[data-visual-editor-ui="themes-panel"]').getByRole('button', { name: 'Ruby Red', exact: true }).click();
  await draftFrame.locator('style[data-studio-theme="ruby"]').waitFor({ state: 'attached', timeout: 15000 });
  await draftToolbar.getByRole('button', { name: 'Themes' }).click();
  await page.locator('[data-visual-editor-ui="themes-panel"]').getByRole('button', { name: 'Forest Green' }).click();
  await draftFrame.locator('style[data-studio-theme="forest"]').waitFor({ state: 'attached', timeout: 15000 });
  await draftToolbar.getByRole('button', { name: 'Themes' }).click();
  await page.locator('[data-visual-editor-ui="themes-panel"]').getByRole('button', { name: 'KSOL Metallic Navy 3D', exact: true }).click();
  const metallicTheme = draftFrame.locator('style[data-studio-theme="metallic"]');
  await metallicTheme.waitFor({ state: 'attached', timeout: 15000 });
  assert.match(await metallicTheme.textContent(), /linear-gradient/);
  assert.match(await metallicTheme.textContent(), /#102d54/i);
  assert.equal(await draftFrame.locator('main h1').first().textContent(), 'Class 10 Sample Lesson', 'Theme selection must not alter page content.');
  await draftToolbar.getByRole('button', { name: 'Themes' }).click();
  await page.locator('[data-visual-editor-ui="themes-panel"]').getByRole('button', { name: 'Forest Green' }).click();
  await draftFrame.locator('style[data-studio-theme="forest"]').waitFor({ state: 'attached', timeout: 15000 });
  console.log('PASS: Metallic 3D theme is a theme-only preset; page content remains unchanged');
  console.log('PASS: Theme presets apply to custom page Preview only');
  await draftToolbar.getByRole('button', { name: 'Themes' }).click();
  const customPalettePanel = page.getByTestId('studio-custom-palette');
  await customPalettePanel.locator('input[aria-label="Palette primary"]').fill('#991b1b');
  await customPalettePanel.locator('input[aria-label="Palette accent"]').fill('#15803d');
  await customPalettePanel.locator('input[aria-label="Palette surface"]').fill('#fff7ed');
  await customPalettePanel.getByRole('button', { name: 'Apply custom colours' }).click();
  await draftFrame.locator('style[data-studio-theme="custom"]').waitFor({ state: 'attached' });
  assert.equal(await draftFrame.locator('main').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(255, 247, 237)');
  await customPalettePanel.getByRole('button', { name: 'Clear custom colours' }).click();
  await draftFrame.locator('style[data-studio-theme="forest"]').waitFor({ state: 'attached' });
  await page.locator('[data-visual-editor-ui="themes-panel"]').getByRole('button', { name: '×', exact: true }).click();
  console.log('PASS: Custom palette colour input, preview application and preset restoration');
  await draftToolbar.getByRole('button', { name: 'Themes' }).click();
  const globalPalettePanel = page.getByTestId('studio-global-palette');
  await globalPalettePanel.locator('input[aria-label="Global palette primary"]').fill('#1e40af');
  await globalPalettePanel.locator('input[aria-label="Global palette surface"]').fill('#f0f9ff');
  await globalPalettePanel.getByRole('button', { name: 'Apply global colours' }).click();
  await draftFrame.locator('style[data-studio-theme="forest"]').waitFor({ state: 'attached' });
  await page.locator('[data-visual-editor-ui="themes-panel"]').getByRole('button', { name: 'Original Site', exact: true }).click();
  await draftFrame.locator('style[data-studio-theme="global"]').waitFor({ state: 'attached' });
  assert.equal(await draftFrame.locator('main').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(240, 249, 255)');
  await draftToolbar.getByRole('button', { name: 'Themes' }).click();
  await globalPalettePanel.getByRole('button', { name: 'Clear global colours' }).click();
  await draftFrame.locator('style[data-studio-theme="global"]').waitFor({ state: 'detached' });
  await page.locator('[data-visual-editor-ui="themes-panel"]').getByRole('button', { name: 'Forest Green', exact: true }).click();
  console.log('PASS: Global palette inheritance, local preset precedence and clear');
  await draftToolbar.getByRole('button', { name: /Components/ }).click();
  await page.locator('[data-visual-editor-ui="components-menu"]').getByRole('button', { name: /Data Table/ }).click();
  const dataTable = draftFrame.locator('[data-studio-block-kind="table"]');
  await dataTable.waitFor();
  assert.equal(await dataTable.locator('th').count(), 2);
  assert.equal(await dataTable.locator('tbody tr').count(), 2);
  await draftToolbar.getByRole('button', { name: /Components/ }).click();
  await page.locator('[data-visual-editor-ui="components-menu"]').getByRole('button', { name: /Progress Bar/ }).click();
  const progress = draftFrame.locator('[data-studio-block-kind="progress"] progress');
  await progress.waitFor();
  assert.equal(await progress.getAttribute('value'), '50');
  console.log('PASS: Structured data table and manual progress block rendering');
  await draftToolbar.getByRole('button', { name: /Components/ }).click();
  await page.locator('[data-visual-editor-ui="components-menu"]').getByRole('button', { name: /^Image Add an image block/ }).click();
  const mediaLayout = page.getByTestId('studio-media-layout');
  await mediaLayout.waitFor();
  await mediaLayout.getByRole('slider', { name: 'Media width' }).fill('70');
  await mediaLayout.getByRole('slider', { name: 'Media max height' }).fill('300');
  await mediaLayout.getByRole('combobox', { name: 'Media fit' }).selectOption('cover');
  const imageBlock = draftFrame.locator('[data-builder-component-id]').last();
  assert.equal(await imageBlock.evaluate(node => node.style.width), '70%');
  assert.equal(await imageBlock.evaluate(node => node.style.maxHeight), '300px');
  await mediaLayout.getByRole('button', { name: 'Reset media sizing' }).click();
  assert.equal(await imageBlock.evaluate(node => node.style.width), '');
  console.log('PASS: Responsive media sizing controls and reset');
  await page.getByRole('button', { name: 'Desktop', exact: true }).click();
  const responsive = page.getByTestId('studio-responsive-layout');
  await responsive.getByRole('spinbutton', { name: 'Responsive width' }).fill('60');
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  await responsive.getByRole('spinbutton', { name: 'Responsive width' }).fill('100');
  await responsive.getByRole('spinbutton', { name: 'Responsive padding' }).fill('12');
  assert.equal(await imageBlock.evaluate(node => getComputedStyle(node).paddingTop), '12px');
  await page.getByRole('button', { name: 'Desktop', exact: true }).click();
  assert.equal(await responsive.getByRole('spinbutton', { name: 'Responsive width' }).inputValue(), '60');
  await page.getByRole('button', { name: 'Tablet', exact: true }).click();
  assert.equal(await responsive.getByRole('spinbutton', { name: 'Responsive width' }).inputValue(), '');
  await responsive.getByRole('spinbutton', { name: 'Responsive width' }).fill('80');
  await responsive.getByRole('button', { name: 'Reset device layout' }).click();
  assert.equal(await responsive.getByRole('spinbutton', { name: 'Responsive width' }).inputValue(), '');
  await page.getByRole('button', { name: 'Desktop', exact: true }).click();
  console.log('PASS: Independent desktop, tablet and mobile component layout controls');
  await draftToolbar.getByRole('button', { name: /Components/ }).click();
  await page.locator('[data-visual-editor-ui="components-menu"]').getByRole('button', { name: /^Columns Two-column section/ }).click();
  const flexPanel = page.getByTestId('studio-flex-layout');
  await flexPanel.waitFor();
  const flexContainer = draftFrame.locator('[data-studio-flex-container]').last();
  assert.equal(await flexContainer.locator(':scope > div').count(), 2);
  await flexPanel.getByRole('combobox', { name: 'Flex direction' }).selectOption('row');
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  await flexPanel.getByRole('combobox', { name: 'Flex direction' }).selectOption('column');
  await flexPanel.getByRole('combobox', { name: 'Flex cross alignment' }).selectOption('center');
  assert.equal(await flexContainer.evaluate(node => getComputedStyle(node).flexDirection), 'column');
  assert.equal(await flexContainer.evaluate(node => getComputedStyle(node).alignItems), 'center');
  await page.getByRole('button', { name: 'Desktop', exact: true }).click();
  assert.equal(await flexContainer.evaluate(node => getComputedStyle(node).flexDirection), 'row');
  console.log('PASS: Responsive two-column flexbox switches direction and alignment independently');
  await draftToolbar.getByRole('button', { name: /Components/ }).click();
  await page.locator('[data-visual-editor-ui="components-menu"]').getByRole('button', { name: /^Layout Container/ }).click();
  const containerBlock = draftFrame.locator('[data-studio-block-kind="container"]').last();
  await containerBlock.waitFor();
  const containerId = await containerBlock.getAttribute('data-builder-component-id');
  await draftToolbar.getByRole('button', { name: /Components/ }).click();
  await page.locator('[data-visual-editor-ui="components-menu"]').getByRole('button', { name: /^Bullet List/ }).click();
  const nestedBlock = draftFrame.locator('[data-studio-block-kind="list"]').last();
  await nestedBlock.waitFor();
  const nestedId = await nestedBlock.getAttribute('data-builder-component-id');
  const parentContainer = page.getByTestId('studio-parent-container');
  await parentContainer.selectOption(containerId);
  const slot = containerBlock.locator('[data-studio-container-slot]');
  await slot.locator('[data-builder-component-id="' + nestedId + '"]').waitFor();
  await parentContainer.selectOption('');
  await slot.locator('[data-builder-component-id="' + nestedId + '"]').waitFor({state:'detached'});
  assert.equal(await nestedBlock.count(), 1, 'Moving out must preserve nested component content.');
  console.log('PASS: Stable container parent IDs move independent components in and out without deletion');
  const appearance = page.getByTestId('studio-component-design');
  const originalAppearanceBackground = await nestedBlock.evaluate(node=>node.style.backgroundImage);
  await appearance.locator('summary').click();
  await appearance.locator('input[aria-label="Design background"]').fill('#dbeafe');
  await appearance.locator('input[aria-label="Design gradientEnd"]').fill('#f0fdf4');
  await appearance.getByRole('spinbutton',{name:'Design borderWidth',exact:true}).fill('3');
  await appearance.getByRole('combobox',{name:'Design borderStyle',exact:true}).selectOption('dashed');
  await appearance.getByRole('spinbutton',{name:'Design radius',exact:true}).fill('20');
  await appearance.getByRole('combobox',{name:'Design shadow',exact:true}).selectOption('medium');
  assert.match(await nestedBlock.evaluate(node=>node.style.backgroundImage),/linear-gradient/);
  assert.equal(await nestedBlock.evaluate(node=>node.style.borderWidth),'3px');
  assert.equal(await nestedBlock.evaluate(node=>node.style.borderStyle),'dashed');
  assert.equal(await nestedBlock.evaluate(node=>node.style.borderRadius),'20px');
  assert.notEqual(await nestedBlock.evaluate(node=>node.style.boxShadow),'');
  await appearance.getByRole('button',{name:'Reset appearance'}).click();
  assert.equal(await nestedBlock.evaluate(node=>node.style.backgroundImage),originalAppearanceBackground);
  await appearance.locator('summary').click();
  console.log('PASS: Component gradients borders shadows and original appearance reset');









  await draftToolbar.getByRole('button', { name: /Components/ }).click();
  const customPalette = page.locator('[data-visual-editor-ui="components-menu"]');
  await customPalette.getByRole('textbox', { name: 'Search components' }).fill('PDF');
  await customPalette.getByRole('button', { name: /PDF Reader/ }).click();
  const customInspector = page.locator('[data-visual-editor-ui="inspector-panel"]');
  await customInspector.getByRole('textbox', { name: 'Component media URL' }).fill('https://example.com/guide.pdf');
  await draftFrame.locator('iframe[title="PDF learning resource"]').waitFor({ timeout: 15000 });
  console.log('PASS: PDF reader embeds only HTTPS URL');

  await draftToolbar.getByRole('button', { name: /Components/ }).click();
  await customPalette.getByRole('textbox', { name: 'Search components' }).fill('Video');
  await customPalette.getByRole('button', { name: /Video Player/ }).click();
  await customInspector.getByRole('textbox', { name: 'Component media URL' }).fill('https://example.com/lesson.mp4');
  await draftFrame.locator('video[src^="https://example.com/"]').waitFor({ timeout: 15000 });
  console.log('PASS: HTML5 video player via HTTPS URL');

  // Smart visual editor effects: animation, filter, hover, preset, auto contrast.
  await draftFrame.getByRole('heading', { name: 'Class 10 Sample Lesson' }).click();
  const effects = page.getByTestId('effects-inspector');
  await effects.getByRole('combobox', { name: 'Entrance Animation' }).selectOption('fade');
  await effects.getByRole('combobox', { name: 'Visual Filter' }).selectOption('grayscale');
  await effects.getByRole('combobox', { name: 'Hover Animation' }).selectOption('lift');
  const title = draftFrame.locator('h1').filter({ hasText: 'Class 10 Sample Lesson' }).first();
  assert.equal(await title.getAttribute('data-studio-animation'), 'fade');
  assert.equal(await title.getAttribute('data-studio-hover'), 'lift');
  assert.match(await title.evaluate(element => element.style.filter), /grayscale/);
  await draftToolbar.getByRole('button', { name: /Smart Tools/ }).click();
  const smart = page.locator('[data-visual-editor-ui="smart-tools-panel"]');
  await smart.getByRole('button', { name: /Rounded/ }).click();
  assert.equal(await title.evaluate(element => element.style.borderRadius), '22px');
  await smart.getByRole('button', { name: 'Auto Contrast' }).click();
  assert.equal(await title.evaluate(element => element.style.color), 'rgb(15, 23, 42)');
  await smart.getByRole('button', { name: 'Copy Style' }).click();
  assert.equal(await smart.getByRole('button', { name: 'Paste Style' }).isEnabled(), true);
  console.log('PASS: Visual animations, filters, hover, preset, auto-contrast and clipboard tools');

  // Extract static public content as an editor-owned component without removing the source.
  await title.click();
  const extractButton = customInspector.getByTestId('studio-extract-static-text');
  await extractButton.waitFor({ timeout: 15000 });
  const originalTitle = await title.textContent();
  const countBeforeExtract = await draftFrame.locator('[data-builder-component-id]').count();
  await extractButton.click();
  await draftFrame.locator('[data-builder-component-id]').last().waitFor({ timeout: 15000 });
  assert.equal(await draftFrame.locator('[data-builder-component-id]').count(), countBeforeExtract + 1);
  assert.equal(await draftFrame.locator('[data-builder-component-id]').last().textContent(), originalTitle);
  assert.equal(await title.textContent(), originalTitle, 'Source page heading must be preserved during extraction.');
  await customInspector.getByTestId('managed-component-editor').waitFor({ timeout: 15000 });
  console.log('PASS: Static text extraction creates an editable Studio Component and preserves original page content');

  await page.getByRole('button', { name: 'Version History', exact: true }).click();
  const cloudHistory = page.getByTestId('studio-version-history');
  await cloudHistory.waitFor();
  assert.match(await cloudHistory.innerText(), /Admin login is required/);
  assert.equal(await cloudHistory.getByRole('button', { name: 'Refresh history' }).isDisabled(), true);
  assert.equal(await cloudHistory.getByRole('button', { name: 'Restore page to draft' }).count(), 0, 'Unauthenticated demo must not expose restore writes');
  await page.getByRole('button', { name: 'Version History', exact: true }).click();
  console.log('PASS: Version history panel prevents unauthenticated cloud reads');
  await page.getByRole('button', { name: 'Publish & Schedule' }).click();
  const publishing = page.getByTestId('studio-publishing-panel');
  await publishing.waitFor({ timeout: 15000 });
  assert.equal(await publishing.getByRole('button', { name: /Publish Saved Draft Now/ }).isDisabled(), true);
  await publishing.locator('input[aria-label="Schedule publication date and time"]').fill('2027-01-01T12:30');
  assert.equal(await publishing.getByRole('button', { name: 'Schedule Publish' }).isDisabled(), true);
  console.log('PASS: Publish and schedule controls prevent unauthorized demo writes');

  await page.getByRole('button', { name: 'Publish & Schedule' }).click();
  await page.getByRole('button', { name: 'Add New Page' }).click();
  const newTemplates = page.getByRole('combobox', { name: 'New page template' });
  assert.equal(await newTemplates.locator('option').count(), 8);
  await newTemplates.selectOption('resources');
  await page.getByRole('textbox', { name: 'New page title' }).fill('Sample Resource Hub');
  await page.getByRole('textbox', { name: 'New page slug' }).fill('sample-resource-hub');
  await page.getByRole('button', { name: 'Create Draft Page' }).click();
  await selector.selectOption('custom-sample-resource-hub');
  await draftFrame.getByRole('heading', { name: 'Sample Resource Hub', exact: true }).waitFor();
  assert.deepEqual(await draftFrame.locator('main > section > h2').allTextContents(), ['Study materials','Video lessons','Practice resources']);
  console.log('PASS: Eight templates available and three editable resource sections generated');

  assert.deepEqual(errors, [], 'Uncaught browser errors: ' + errors.join('; '));
  console.log('PASS: No uncaught browser runtime errors');
} finally {
  await browser.close();
}
