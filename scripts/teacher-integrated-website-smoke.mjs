// Browser validation of the active Teacher gateway inside the existing KSOL website.
// Synthetic/no-auth environment only: no Production or Preview data writes.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.INTEGRATED_SITE_TEST_BASE_URL||'http://127.0.0.1:4184';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1366,height:900}});
const teacherRpcRequests=[];
page.on('request',req=>{if(req.url().includes('/rpc/teacher_v2_'))teacherRpcRequests.push(req.url());});
try{
 await page.goto(base+'/teacher/',{waitUntil:'domcontentloaded'});
 assert.equal(new URL(page.url()).pathname,'/teacher/','Teacher gateway route must load inside the main website');
 const gateway=page.getByRole('region',{name:'Teacher authentication'});
 await gateway.waitFor();
 await gateway.getByRole('heading',{name:/Welcome to KSOL Faculty/}).waitFor();
 await gateway.getByRole('button',{name:'Continue with Google'}).waitFor();
 await gateway.getByRole('button',{name:'Apply for Faculty Registration'}).waitFor();
 await gateway.getByRole('button',{name:'Employee ID Verification'}).waitFor();
 await page.goto(base+'/teacher-registration/',{waitUntil:'domcontentloaded'});
 assert.equal(new URL(page.url()).pathname,'/teacher-registration/','Direct registration route is retained');
 await page.getByRole('heading',{name:/Welcome to KSOL Faculty|Join Our Faculty/}).waitFor();
 await page.goto(base+'/teacher-login/',{waitUntil:'domcontentloaded'});
 assert.equal(new URL(page.url()).pathname,'/teacher-login/','Direct login route is retained');
 await page.getByRole('button',{name:'Continue with Google'}).waitFor();
 await page.goto(base+'/teacher-dashboard/',{waitUntil:'domcontentloaded'});
 assert.equal(new URL(page.url()).pathname,'/teacher-dashboard/','Unauthenticated dashboard route remains available without granting dashboard access');
 await page.getByRole('region',{name:'Teacher authentication'}).waitFor();
 await page.getByRole('button',{name:'Continue with Google'}).waitFor();
 await page.goto(base+'/student-dashboard/',{waitUntil:'domcontentloaded'});
 await page.getByText('विद्यार्थी लॉगिन आवश्यक है').waitFor();
 await page.goto(base+'/admin/',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/Google|Sign in|लॉगिन/i}).first().waitFor({timeout:15000});
 assert.deepEqual(teacherRpcRequests,[],'Unauthenticated Teacher gateway must not access Teacher v2 backend');
 await page.setViewportSize({width:390,height:844});
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Navigation menu',exact:true}).click();
 const teacherPortalLink=page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Teacher Portal'});
 const [teacherPortalTab]=await Promise.all([page.context().waitForEvent('page'),teacherPortalLink.click()]);
 await teacherPortalTab.waitForLoadState('domcontentloaded');
 assert.equal(new URL(teacherPortalTab.url()).pathname,'/teacher-login/','Mobile Teacher portal entry opens the intended main-site login route');
 await teacherPortalTab.close();
 console.log('PASS: active Teacher gateway, registration/login/dashboard routes, unauthenticated backend isolation, student/admin routes and mobile Teacher entry (synthetic/no real backend).');
}finally{await browser.close();}
