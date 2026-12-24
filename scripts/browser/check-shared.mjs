import {launchBrowser} from './runtime.mjs';import {resolve} from 'node:path';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'./dist');
const server=createServer(async(req,res)=>{try{const u=req.url.split('?')[0],p=path.resolve(root,u==='/'||!u.includes('.')?'index.html':'.'+u);if(!p.startsWith(root+path.sep))throw Error('invalid static path');const f=await readFile(p);res.setHeader('Content-Type',p.endsWith('.js')||p.endsWith('.mjs')?'application/javascript':p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'application/octet-stream');res.end(f)}catch{res.statusCode=404;res.end('Not found')}});await new Promise(r=>server.listen(8770,'127.0.0.1',r));const browser=await launchBrowser();
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8770/plan'); await page.getByRole('button',{name:'Chingchi & shared rickshaw guidance'}).click();
 await page.getByRole('heading',{name:'Shared transport'}).waitFor();
 await page.getByLabel('Shared transport origin').fill('Lyari Machi Market');await page.getByLabel('Shared transport destination').fill('Lasbela');
 await page.getByRole('button',{name:'Confirm places & find verified routes'}).click();await page.getByText(/Verified catalogue is not configured/).waitFor();
 assert.equal(await page.getByRole('button',{name:'Start guidance'}).count(),0);
 await page.getByRole('button',{name:'Synthetic demo',exact:true}).click();await page.getByText('DEMO ONLY · Unverified sample journey').waitFor();await page.getByRole('button',{name:'Confirm places & find sample routes'}).click();await page.getByText('Example via Ranchore Line').first().waitFor();
 await page.getByRole('button',{name:'Start sample journey'}).first().click();await page.getByText(/Sample journey: step 1/).waitFor();
 for(let i=0;i<20;i++){const step=page.getByRole('button',{name:'Mark sample step complete'});if(!await step.count())break;await step.click();}
 await page.getByText('Sample journey completed').waitFor();assert.equal(await page.getByRole('button',{name:/I’m waiting|I'm waiting/}).count(),0);assert.equal(await page.getByRole('button',{name:/track vehicle/i}).count(),0);
 await page.goto('http://127.0.0.1:8770/passenger-planner');await page.getByText('Service is not configured. Real trip creation is disabled.').waitFor();
 await page.goto('http://127.0.0.1:8770/active-trip?tripId=00000000-0000-0000-0000-000000000001');await page.getByText(/Live service not configured/).waitFor();
 assert.equal(errors.length,0,JSON.stringify(errors));console.log('PASS shared transport explicit verified fail-closed, synthetic route and manual steps; no tracking/waiting controls; protected live planner/active trip no-config; no page errors');
}finally{await browser.close();server.close()}
