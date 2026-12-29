// node tools/trees.mjs http://localhost:5173 public/assets/trees  (playwright kerak)
import fs from 'fs';const {chromium}=await import(process.env.PW||'playwright');const [,,url,out]=process.argv;fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage();p.on('console',m=>console.log(m.text().slice(0,200)));p.on('pageerror',e=>console.log(e));await p.goto(url+'/tools/trees.html');await p.waitForFunction(()=>document.title==='done',null,{timeout:60000});
const o=await p.evaluate(()=>window.OUT);for(const k in o){fs.writeFileSync(out+'/'+k,typeof o[k]==='string'?Buffer.from(o[k].split(',')[1],'base64'):JSON.stringify(o[k]))}await b.close();
