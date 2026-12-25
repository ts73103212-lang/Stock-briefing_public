const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');const R=path.resolve(__dirname,'..');
const T={'.html':'text/html','.js':'text/javascript','.json':'application/json','.wasm':'application/wasm','.png':'image/png'};
const s=http.createServer((q,r)=>{const f=path.join(R,decodeURI(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0,async()=>{
const b=await chromium.launch(),p=await b.newPage();p.on('console',m=>console.log('>',m.text().slice(0,200)));p.on('pageerror',e=>console.log('!',e.message.slice(0,300)));await p.goto(`http://localhost:${s.address().port}/hi/up.html`);console.log(JSON.stringify(await p.evaluate(()=>init())));
const ks=process.argv[2]?process.argv.slice(2):Object.keys(JSON.parse(fs.readFileSync(R+'/hi/meta.json')));
for(const k of ks){if(fs.existsSync(`${R}/hi/out/${k}.png`))continue;const t=Date.now(),d=await p.evaluate(k=>go(k),k);fs.writeFileSync(`${R}/hi/out/${k}.png`,Buffer.from(d.split(',')[1],'base64'));console.log(k,Date.now()-t)}
await b.close();s.close()});
