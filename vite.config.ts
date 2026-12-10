import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';

import { publicInfoPages, learningLinks } from './src/data/publicInfo';

const seoPages = [
  ...publicInfoPages.map(p=>({slug:p.slug,title:p.title.en.replace(/&/g,'&amp;')+' | Krishan Sir',description:'Public information and learning support from Krishan Sir Online Learning.'})),
  { slug: 'student-dashboard', title: 'Student Dashboard | Krishan Sir', description: 'Student account and dashboard access.' },
  { slug: 'classes', title: 'Classes 6–12 | Krishan Sir', description: 'Explore class-wise learning resources and study support for Classes 6 to 12, aligned with HBSE and CBSE learning needs.' },
  { slug: 'all-exams', title: 'All Competitive Exams & Preparation | Krishan Sir', description: 'Explore exam-wise preparation pathways and learning resources for UGC NET, HTET, CTET, UPSC, HPSC and teacher recruitment.' },
  { slug: 'online-tests', title: 'Online Tests & MCQ Practice | Krishan Sir', description: 'Attempt online tests and bilingual MCQ practice for school Social Science and related subjects.' },
  { slug: 'study-materials', title: 'Study Materials & Notes | Krishan Sir', description: 'Find chapter-wise study materials, notes and learning resources for Classes 6–12.' },
  { slug: 'results', title: 'Student Results Portal | Krishan Sir', description: 'Visit the student examination results portal. Verified result information will be published when an authorized source is connected.' },
  { slug: 'current-affairs', title: 'Current Affairs & General Awareness | Krishan Sir', description: 'Read educational current affairs and general awareness updates for students and competitive exam learners.' },
  { slug: 'about', title: 'About Krishan Sir | Teacher Profile', description: 'Learn about Krishan Kumar, TGT Social Science, and the Krishan Sir Online Learning Portal.' },
  { slug: 'support', title: 'Support Centre | Krishan Sir', description: 'Contact Krishan Sir for academic doubts, technical help and examination support.' },
  { slug: 'teacher', title: 'Teacher Management | Krishan Sir', description: 'Teacher registration, secure login and dashboard inside Krishan Sir Online Learning.' },
  { slug: 'teacher-registration', title: 'Teacher Registration | Krishan Sir', description: 'Teacher registration with qualifications and class/subject requests, subject to activation and approval.' },
  { slug: 'teacher-login', title: 'Teacher Login | Krishan Sir', description: 'Secure teacher login on Krishan Sir Online Learning.' },
  { slug: 'teacher-dashboard', title: 'Teacher Dashboard | Krishan Sir', description: 'Private teacher profile, approval status and class/subject assignments.' },
  { slug: 'admin', title: 'Admin Control Center | Krishan Sir', description: 'Restricted administration portal for authorized website administrators.' },
];

// Keep account routes out of public search discovery. The teacher entry is not a public learning page.
const privateSeoSlugs = new Set(['admin', 'teacher', 'teacher-login', 'teacher-dashboard', 'teacher-registration', 'student-dashboard']);
const publicSeoPages = seoPages.filter(page => !privateSeoSlugs.has(page.slug));

const generateSeoPages = () => ({
  name: 'generate-seo-friendly-pages',
  writeBundle() {
    const indexPath = path.resolve(__dirname, 'dist/index.html');
    if (!existsSync(indexPath)) return;
    const template = readFileSync(indexPath, 'utf8');
    // Keep the original OAuth consent-screen URLs working and aligned with the new policy text.
    const escapeHtml = (value: string) => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    // A usable, public no-JavaScript alternative; normal React rendering is unchanged.
    const publicLinks = learningLinks.filter(link=>!privateSeoSlugs.has(link.slug));
    const nav = '<nav aria-label="Public learning pages"><ul style="text-align:left">'+publicLinks.map(link=>'<li><a href="/'+escapeHtml(link.slug)+(link.slug?'/':'')+'">'+escapeHtml(link.title.hi)+' / '+escapeHtml(link.title.en)+'</a></li>').join('')+'</ul></nav>';
    const withNoScript = (html:string, content:string) => html.replace(/<noscript>[\s\S]*?<\/noscript>/,()=>'<noscript>'+content+'<p>Interactive features require JavaScript. / इंटरैक्टिव सुविधाओं के लिए JavaScript आवश्यक है।</p>'+nav+'</noscript>');
    writeFileSync(indexPath,withNoScript(template,'<h1>Krishan Sir Online Learning</h1><p>निःशुल्क द्विभाषी शिक्षा, कक्षा 6–12, ऑनलाइन टेस्ट, प्रतियोगी परीक्षाएँ और अध्ययन सामग्री।</p><p lang="en">Free bilingual education, classes 6–12, online tests, competitive exams and study materials.</p>'));
    for (const [id, filename] of [['privacy','privacy-policy.html'],['terms','terms-of-service.html']] as const) {
      const info = publicInfoPages.find(p=>p.id===id);
      if (!info) throw new Error('Missing legacy policy: '+id);
      const body = (['en','hi'] as const).map(lang=>'<section lang="'+lang+'"><h1>'+escapeHtml(info.title[lang])+'</h1>'+info.sections.map(s=>'<h2>'+escapeHtml(s.title[lang])+'</h2><p>'+escapeHtml(s.text[lang])+'</p>').join('')+'</section>').join('<hr>');
      const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escapeHtml(info.title.en)+' | Krishan Sir Online</title><link rel="canonical" href="https://krishansir.online/'+info.slug+'/"><style>body{font-family:system-ui,sans-serif;line-height:1.7;margin:0;background:#f8fafc;color:#172033}main{max-width:850px;margin:auto;padding:24px}a{color:#075985}h2{font-size:1.2rem}p{overflow-wrap:anywhere}</style></head><body><main><nav><a href="/">Home</a> · <a href="/'+info.slug+'/">Interactive bilingual policy</a> · <a href="/ksol-encrypted-backup.html">Encrypted Backup</a></nav><p>Version 1.0 · Updated 2026-11-24</p>'+body+'<p>Contact: <a href="mailto:krishansir.online@gmail.com">krishansir.online@gmail.com</a></p></main></body></html>';
      writeFileSync(path.resolve(__dirname,'dist',filename),html);
    }
    // Build the sitemap from the same registry used to generate canonical pages.
    // Include only indexable, real public routes, not redirects or account pages.
    const urls = ['https://krishansir.online/', ...publicSeoPages.map(page => `https://krishansir.online/${page.slug}/`)];
    const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + [...new Set(urls)].map(url => '  <url><loc>'+escapeHtml(url)+'</loc></url>').join('\n') + '\n</urlset>\n';
    writeFileSync(path.resolve(__dirname, 'dist/sitemap.xml'), sitemap);
    // Preserve shared legacy URLs without publishing standalone duplicate pages.
    for (const [slug, target] of [['constitution','/study-materials/?section=polity'],['contact','/support/']]) {
      const directory = path.resolve(__dirname, 'dist', slug);
      mkdirSync(directory, { recursive: true });
      writeFileSync(path.join(directory,'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, follow"><link rel="canonical" href="https://krishansir.online'+target+'"><meta http-equiv="refresh" content="0;url='+target+'"><title>Page moved | KSOL</title></head><body><a href="'+target+'">Continue to the new page</a></body></html>');
    }
    for (const page of seoPages) {
      const canonical = `https://krishansir.online/${page.slug}/`;
      let html = template
        .replace(/<title>.*?<\/title>/, `<title>${page.title}</title>`)
        .replace(/<meta name="description" content=".*?" \/>/, `<meta name="description" content="${page.description}" />`)
        .replace(/<link rel="canonical" href=".*?" \/>/, `<link rel="canonical" href="${canonical}" />`)
        .replace(/<meta property="og:url" content=".*?" \/>/, `<meta property="og:url" content="${canonical}" />`)
        .replace(/<meta property="og:title" content=".*?" \/>/, `<meta property="og:title" content="${page.title}" />`)
        .replace(/<meta property="og:description" content=".*?" \/>/, `<meta property="og:description" content="${page.description}" />`);
      if (privateSeoSlugs.has(page.slug)) {
        html = html.replace(/<meta name="robots" content="[^"]*"\s*\/>/, '<meta name="robots" content="noindex, nofollow" />');
      }
      // WebSite site-name markup belongs on the homepage, not each generated route.
      html = html.replace(/<script type="application\/ld\+json">\s*\{\s*"@context":\s*"https:\/\/schema\.org",\s*"@type":\s*"WebSite",[\s\S]*?<\/script>/, '');
      if (!privateSeoSlugs.has(page.slug)) {
        const info = publicInfoPages.find(p=>p.slug===page.slug);
        const link = publicLinks.find(p=>p.slug===page.slug);
        const name = info?.title.en ?? link?.title.en ?? page.title.split(' | ')[0];
        const breadcrumb = {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
          {'@type':'ListItem',position:1,name:'Home',item:'https://krishansir.online/'},
          {'@type':'ListItem',position:2,name,item:canonical}
        ]};
        html = html.replace('</head>',()=>'<script type="application/ld+json">'+JSON.stringify(breadcrumb).replace(/</g,'\\u003c')+'</script>\n</head>');
        const body = info ? (['hi','en'] as const).map(lang=>'<section lang="'+lang+'"><h2>'+escapeHtml(info.title[lang])+'</h2>'+info.sections.map(s=>'<h3>'+escapeHtml(s.title[lang])+'</h3><p>'+escapeHtml(s.text[lang])+'</p>').join('')+'</section>').join('') : '<p lang="en">'+escapeHtml(page.description)+'</p>';
        html = withNoScript(html,'<h1>'+escapeHtml(link?.title.hi ?? info?.title.hi ?? name)+' / '+escapeHtml(name)+'</h1>'+body);
      }
      const directory = path.resolve(__dirname, 'dist', page.slug);
      mkdirSync(directory, { recursive: true });
      writeFileSync(path.join(directory, 'index.html'), html);
    }
  },
});

// Derive web-only assets from the original repository artwork. Keep original
// PNG files unchanged for sharing, archival use and result-card generation.
const optimizePublicImages = () => ({
  name: 'ksol-optimize-public-images',
  apply: 'build' as const,
  transformIndexHtml(html: string) {
    return html.replace(/(<link rel="(?:icon|apple-touch-icon)"[^>]*href="[^"]*)file_0000000037ec8208af2a0ed280e2faf8\.png/g, '$1ksol-favicon-optimized.png');
  },
  async writeBundle() {
    const {default: sharp} = await import('sharp');
    const source = path.resolve(__dirname,'public/images');
    const target = path.resolve(__dirname,'dist/images');
    mkdirSync(target,{recursive:true});
    const jobs = [
      ['file_00000000a02082119d43a7413105b3b7.png','ksol-news-background-optimized.webp',1600,82],
      ['krishan-sir.png','ksol-teacher-optimized.webp',1000,87],
      ['file_0000000037ec8208af2a0ed280e2faf8.png','ksol-logo-optimized.webp',512,88],
    ] as const;
    for (const [original,optimized,max,quality] of jobs) {
      const info = await sharp(path.join(source,original)).resize({width:max,height:max,fit:'inside',withoutEnlargement:true}).webp({quality,effort:4}).toFile(path.join(target,optimized));
      console.log('[KSOL image] '+optimized+' '+Math.round(info.size/1024)+' KB');
    }
    await sharp(path.join(source,'file_0000000037ec8208af2a0ed280e2faf8.png')).resize({width:192,height:192,fit:'inside',withoutEnlargement:true}).png({compressionLevel:9}).toFile(path.join(target,'ksol-favicon-optimized.png'));
  },
});

export default defineConfig(() => ({
  plugins: [react(), tailwindcss(), optimizePublicImages(), generateSeoPages()],
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
  server: {
    // HMR is disabled in AI Studio via DISABLE_HMR env VAR.
    // Do not modify—file watching is disabled to prevent flickering during agent edits.
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
}));
