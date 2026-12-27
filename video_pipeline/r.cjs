// 画面を描いて取り出す。node r.cjs <page> meta <out.json> ／ still <秒,秒> <'x_%.jpg'>（-1 はサムネイル）／ <始コマ> <終コマ> <out.mp4>
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),{spawn}=require('child_process');
const [page,a,b,o,scale]=process.argv.slice(2),M={html:'text/html',json:'application/json',png:'image/png',jpg:'image/jpeg',webp:'image/webp',js:'text/javascript'};
(async()=>{const s=http.createServer((q,r)=>{const f='.'+decodeURIComponent(q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;return r.end()}r.setHeader('content-type',M[f.split('.').pop()]||'application/octet-stream');r.end(d)})}).listen(0);
const br=await chromium.launch(),p=await br.newPage({viewport:{width:1080,height:1080}});p.on('pageerror',e=>{console.log('ERR',e.message);process.exit(1)});p.on('console',m=>{const t=m.text();if(!/GL Driver/.test(t))console.log(t);if(/^ERR/.test(t))process.exit(1)});await p.goto(`http://localhost:${s.address().port}/${page}`);await p.waitForFunction('window.ok',null,{timeout:30000});
const [w,h]=await p.evaluate(()=>[W,H]);await p.setViewportSize({width:w,height:h});
if(a==='still'){for(const t of b.split(',')){await p.evaluate(t=>render(t),+t);await p.screenshot({path:o.replace('%',t),type:o.endsWith('jpg')?'jpeg':'png',...(o.endsWith('jpg')?{quality:88}:{})})}}
else if(a==='meta'){const m=await p.evaluate(()=>({SFX,SECS,T:TL.T,seed:TL.seed||0,shots:SHOTS.map(s=>[s.n,s.s,s.e]),WARN:window.WARN||[]}));fs.writeFileSync(b,JSON.stringify(m));m.WARN.forEach(x=>console.log('注意',x))}
else{const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','medium','-crf',scale||'18','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709:in_range=pc:out_range=tv','-threads','1',o],{stdio:['pipe','inherit','inherit']});const t0=Date.now(),B=6;let n=0;
 for(let i=+a;i<+b;i+=B){const L=await p.evaluate(async([i,e])=>{const O=[];for(;i<e;i++){render(i/30);O.push(X.canvas.toDataURL('image/jpeg',.95).slice(23))}return O},[i,Math.min(+b,i+B)]);for(const d of L){n++;if(!ff.stdin.write(Buffer.from(d,'base64')))await new Promise(r=>ff.stdin.once('drain',r))}}
 ff.stdin.end();await new Promise(r=>ff.on('close',r));console.log(o,n,'コマ',((Date.now()-t0)/n).toFixed(0)+'ms/コマ')}
await br.close();s.close()})()
