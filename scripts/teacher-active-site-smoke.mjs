import assert from 'node:assert/strict';
import {chromium} from 'playwright';

// Active Teacher guest routes use the public authentication gateway.
// Synthetic configuration only: no OAuth sign-in or database write.
const base=process.env.KSOL_ACTIVE_TEACHER_TEST_BASE_URL||'http://127.0.0.1:4185';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:390,height:844}});
const failures=[];
page.on('pageerror',e=>failures.push(e.message));
try{
 await page.goto(base+'/teacher-registration/',{waitUntil:'domcontentloaded'});
 const registration=page.getByRole('region',{name:'Teacher authentication',exact:true});
 await registration.getByRole('heading',{name:'Join Our Faculty',exact:true}).waitFor();
 await registration.getByRole('button',{name:'Continue with Google',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Save profile draft',exact:true}).count(),0,'Guest registration must not expose authenticated draft controls');
 await page.goto(base+'/teacher-login/',{waitUntil:'domcontentloaded'});
 const login=page.getByRole('region',{name:'Teacher authentication',exact:true});
 await login.getByRole('heading',{name:/Welcome to KSOL Faculty/}).waitFor();
 await login.getByRole('button',{name:'Continue with Google',exact:true}).waitFor();
 await page.goto(base+'/teacher-dashboard/',{waitUntil:'domcontentloaded'});
 const dashboard=page.getByRole('region',{name:'Teacher authentication',exact:true});
 await dashboard.getByRole('button',{name:'Continue with Google',exact:true}).waitFor();
 await dashboard.getByRole('button',{name:'Apply for Faculty Registration',exact:true}).waitFor();
 assert.deepEqual(failures,[]);
 console.log('PASS: active Teacher guest registration/login/dashboard routes render the real authentication gateway safely without backend writes.');
}finally{await browser.close();}
