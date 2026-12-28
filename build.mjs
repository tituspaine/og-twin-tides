// Generate the Worker from this directory with node build.mjs.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const files={'/':['index.html','text/html; charset=utf-8'],'/install.js':['install.js','text/javascript'],'/sw.js':['sw.js','text/javascript'],'/app.webmanifest':['app.webmanifest','application/manifest+json'],'/icon.svg':['icon.svg','image/svg+xml'],'/icon-192.png':['icon-192.png','image/png'],'/icon-512.png':['icon-512.png','image/png']};
const data={};
for(const [url,[file,type]] of Object.entries(files)){
  const bin=type==='image/png';
  data[url]=[type,readFileSync(file,bin?'base64':'utf8'),bin];
}

// This is a public, read-only source release. Only explicitly listed files are
// exported. Neither Git metadata from this checkout nor local settings ship.
import {mkdtempSync,rmSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const folder=mkdtempSync(join(tmpdir(),'og-release-'));
const git=(...args)=>execFileSync('git',args,{cwd:folder});
const title=JSON.parse(readFileSync('app.webmanifest','utf8')).name;
const project=JSON.parse(readFileSync('wrangler.jsonc','utf8')).name;
const release=['index.html','icon.svg','icon-192.png','icon-512.png','app.webmanifest','sw.js','install.js','test.mjs','build.mjs','wrangler.jsonc','.gitignore','LICENSE','NOTICE','README.md'];
try{
  git('init','-q','-b','main');
  for(const file of release)copyFileSync(file,join(folder,file));
  git('add','--',...release);
  git('-c','user.name=OG Games','-c','user.email=og-games@localhost','-c','commit.gpgsign=false','commit','-qm','Open-source release of '+title);
  const rev=git('rev-parse','HEAD').toString().trim();
  git('bundle','create','source.bundle','main','HEAD');
  data['/source.bundle']=['application/octet-stream',readFileSync(join(folder,'source.bundle'),'base64'),true];
  data['/source.zip']=['application/zip',git('archive','--format=zip','--prefix='+project+'/','HEAD').toString('base64'),true];
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  for(const file of release)if(!file.endsWith('.png'))data['/source/'+file]=['text/plain;charset=utf-8',readFileSync(file,'utf8'),false];
  data['/source/']=['text/html;charset=utf-8',`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>${escape(title)} · Source</title>
<style>body{background:#0b0c0f;color:white;font:16px/1.6 system-ui;max-width:800px;width:91%;margin:4vh auto}h1{font-size:clamp(32px,7vw,68px);line-height:1.05;letter-spacing:-.05em}a{color:#baff45;text-underline-offset:5px}pre{padding:16px;border:1px solid #303438;background:#15171b;border-radius:12px;overflow:auto}p{color:#c5c7cf}nav,header{display:flex;gap:14px;align-items:center;flex-wrap:wrap}nav a{background:#baff45;color:black;font-weight:bold;border-radius:9px;padding:12px 18px;text-decoration:none}nav a+a{background:#252830;color:white}header img{width:46px;border-radius:12px}.files{line-height:2.4;overflow-wrap:anywhere}</style>
<header><img src="/icon-192.png" alt=""><b>OG Games</b> / <a href="/">Play ${escape(title)}</a></header>
<h1>${escape(title)} source</h1><p>© 2026 Orendrix Group LLC · Apache 2.0<br>Creative direction by Titus Paine. Code and procedural art made with OpenAI Codex.</p>
<nav><a href="/source.zip" download>Download ZIP</a><a href="/source.bundle" download>Git repository</a></nav>
<h2>Make your own version</h2><p>Unzip the source and open index.html in your browser. For the Git version, download the bundle and run the following commands in its folder.</p>
<pre>git clone source.bundle ${project}
cd ${project}
node --test test.mjs</pre>
<p>Git commit ${rev.slice(0,12)} · <a href="/source/README.md">Build instructions</a> · <a href="/source/LICENSE">License</a></p><p class="files">${release.filter(f=>!f.endsWith('.png')).map(f=>'<a href="/source/'+f+'">'+f+'</a>').join('   ')}</p>
<details><summary>Game code</summary><pre>${escape(data['/'][1])}</pre></details></html>`,false];
}finally{rmSync(folder,{recursive:true,force:true})}


const inline=[...data['/'][1].matchAll(/<script>([\s\S]*?)<\/script>/gi)];
if(!inline.length)throw Error('Check script hashes.');
const hashes=inline.map(m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'").join(' ');
const policy="default-src 'self'; script-src 'self' "+hashes+"; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
const headers={'Content-Security-Policy':policy,'Permissions-Policy':'camera=(),microphone=(),geolocation=(),payment=()','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-cache','X-Frame-Options':'DENY'};
async function serve(request){
  const path=new URL(request.url).pathname;
  if(!['HEAD','GET'].includes(request.method))return new Response(null,{status:405});
  const key=path==='/index.html'?'/':path;
  if(!Object.hasOwn(data,key))return new Response('Not found',{status:404});
  const [type,raw,bin]=data[key];
  const body=bin?Uint8Array.from(atob(raw),ch=>ch.charCodeAt(0)):raw;
  return new Response(request.method==='HEAD'?null:body,{headers:{...headers,'Content-Type':type}});
}
writeFileSync('worker.mjs','const data='+JSON.stringify(data)+';\nconst headers='+JSON.stringify(headers)+';\nexport default {fetch:'+serve.toString()+'};\n');
