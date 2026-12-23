import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createLocalEnv } from './src/local-env.mjs';
import worker from './src/worker.mjs';

const port = Number(process.env.PORT || 4173);
const env = await createLocalEnv({dbPath: process.env.PREVIEW_DB || ':memory:', enableAi: false});
const publicDir = new URL('./public/', import.meta.url);
const files = new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/quiz', ['index.html','text/html; charset=utf-8']],
  ['/quiz/', ['index.html','text/html; charset=utf-8']],
  ['/app.js', ['app.js','application/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css','text/css; charset=utf-8']],
  ['/quiz/app.js', ['app.js','application/javascript; charset=utf-8']],
  ['/quiz/styles.css', ['styles.css','text/css; charset=utf-8']],
]);
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1:' + port);
    if (url.pathname.startsWith('/api/')) {
      const options = {method:req.method,headers:req.headers};
      if (!['GET','HEAD'].includes(req.method)) {options.body = req; options.duplex='half';}
      const response = await worker.fetch(new Request(url,options),env,{waitUntil(){}});
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const file = files.get(url.pathname);
    if (!file || !['GET','HEAD'].includes(req.method)) {res.writeHead(404);res.end('Not found');return;}
    const body = await readFile(new URL(file[0],publicDir));
    res.writeHead(200,{'Content-Type':file[1],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'});
    res.end(req.method==='HEAD'?undefined:body);
  } catch(error) {
    console.error('Preview error:',error?.name||'Error');
    res.writeHead(500,{'Content-Type':'text/plain'});res.end('Preview unavailable');
  }
});
server.listen(port,'127.0.0.1',()=>console.log('Private synthetic preview: http://127.0.0.1:'+port+'/quiz/'));
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>server.close(()=>{env.DB?.close?.();process.exit(0);}));
