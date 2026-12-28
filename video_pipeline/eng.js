// 動画エンジン（記事の中身は持たない）: 1枚の canvas に render(t) で描く。人物は1枚絵を WebGL でゆがめて演技させる
'use strict';
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x, lerp=(a,b,k)=>a+(b-a)*k, seg=(t,a,d)=>clamp((t-a)/d);
const eo=x=>1-Math.pow(1-clamp(x),3), sm=x=>{x=clamp(x);return x*x*(3-2*x)}, back=x=>{x=clamp(x);return x<=0?0:1+2.4*Math.pow(x-1,3)+1.4*Math.pow(x-1,2)};
const rnd=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
const NAVY='#1E3A5F',GOLD='#D4A017',PAPER='#FBF9F2',INK='#1B2430',UP='#16A34A',DOWN='#DC2626';
const CH={F:{name:'コーギー先生',c:'#D9851C',l:'#FFF6E2'},M:{name:'ミライちゃん',c:'#D4567F',l:'#FFF0F4'},D:{name:'ダイスケ先輩',c:'#2E8B45',l:'#EFF9F1'},K:{name:'クロさん',c:'#333333',l:'#ECECEC'}};
let W,H,X,TL,U={},IMG={},RIG={},SFX=[],SECS=[],MO={};
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
// ---------- 文字 ----------
const F=(s,w=800)=>`${w} ${s}px N`, FD=s=>`400 ${s}px D`;
function parse(str,mul){return String(str).split('\n').map(l=>{const r=[];let hl=false,b='';for(const ch of l){if(ch==='{'||ch==='}'){if(b)r.push([b,hl]);b='';hl=ch==='{'}else b+=ch}if(b)r.push([b,hl]);return r})}
function T(str,x,y,o={}){ // o: size,w,dela,color,hl,stroke,sw,align,lh,hs(強調の倍率),a,s(拡大),r(回転),ctx
  const c=o.ctx||X,sz=o.size||48,hs=o.hs||1,L=parse(str),lh=(o.lh||1.32)*sz,al=o.align||'center';c.save();c.translate(x,y);if(o.r)c.rotate(o.r);if(o.s!=null)c.scale(o.s,o.s);if(o.a!=null)c.globalAlpha*=o.a;
  c.textBaseline='alphabetic';c.lineJoin='round';const f=h=>o.dela?FD(sz*(h?hs:1)):F(sz*(h?hs:1),o.w||800);let mw=0;
  L.forEach((l,i)=>{let w=0;const ws=l.map(([s,h])=>{c.font=f(h);const m=c.measureText(s).width;w+=m;return m});mw=Math.max(mw,w);let px=al==='center'?-w/2:al==='right'?-w:0;const py=(i-(L.length-1)/2)*lh+sz*.36;
    for(const pass of [0,1]){let q=px;l.forEach(([s,h],k)=>{c.font=f(h);c.textAlign='left';if(pass===0&&o.stroke){c.strokeStyle=o.stroke;c.lineWidth=o.sw||sz*.2;c.strokeText(s,q,py)}if(pass===1){c.fillStyle=h&&o.hl?o.hl:o.color||INK;c.fillText(s,q,py)}q+=ws[k]})}});
  c.restore();return mw}
function measure(str,o){const c=X;let m=0;for(const l of parse(str)){let w=0;for(const [s,h] of l){c.font=o.dela?FD(o.size*(h?(o.hs||1):1)):F(o.size*(h?(o.hs||1):1),o.w||800);w+=c.measureText(s).width}m=Math.max(m,w)}return m}
function RR(x,y,w,h,r,fill,stroke,lw,c=X){c.beginPath();c.roundRect(x,y,w,h,Math.min(r,w/2,h/2));if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw||4;c.stroke()}}
const _sh={};function card(x,y,w,h,r=28,fill=PAPER){const k=[w|0,h|0,r,fill].join();if(!_sh[k]){const c=cv(w+100,h+110),g=c.getContext('2d');g.shadowColor='rgba(8,18,36,.42)';g.shadowBlur=34;g.shadowOffsetY=14;RR(50,45,w,h,r,fill,null,0,g);_sh[k]=c}X.drawImage(_sh[k],x-50,y-45)}
function at(fn,{x=0,y=0,s=1,r=0,a=1}={}){if(s<=0||a<=0)return;X.save();X.translate(x,y);X.rotate(r);X.scale(s,s);X.globalAlpha*=a;fn();X.restore()}
// ---------- 背景 ----------
function bg(n,t,o={}){const im=IMG[n],z=lerp(o.z0||1.04,o.z1||1.12,clamp((t-(o.t0||0))/(o.d||8))),s=Math.max(W/im.width,H/im.height)*z,w=im.width*s,h=im.height*s;
  X.drawImage(im,(W-w)*(o.x??.5)+Math.sin(t*.4)*6,(H-h)*(o.y??.5),w,h);if(o.dim){X.fillStyle=`rgba(10,20,40,${o.dim})`;X.fillRect(0,0,W,H)}}
// ---------- 声から口の形 ----------
let V=()=>H>W; // 縦長か
const VO={a:[1.3,1],i:[.5,1.06],u:[.45,.82],e:[.9,1.04],o:[1.0,.86],N:[.14,.9],cl:[.1,.95],pau:[0,1],A:[.35,1],I:[.25,1.05],U:[.2,.75],E:[.3,1],O:[.35,.85]};
function rawM(who,t){const A=MO[who];if(!A||!A.length)return[0,1];let lo=0,hi=A.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(A[m][0]<=t)lo=m;else hi=m-1}const m=A[lo];if(t<m[0]||t>m[2]+.02)return[0,1];const v=VO[m[3]]||[.4,1];if(t<m[1]){if('mbp'.includes(m[4][0]||'x'))return[.02,v[1]];return[v[0]*.55,v[1]]}return v}
function mouth(who,t){let k=0,w=0;for(let i=-2;i<=2;i++){const r=rawM(who,t+i*.022+.012);k+=r[0]/5;w+=r[1]/5}return[k,w]}
const talking=(who,t)=>{let s=0;for(const u of TL.U)if(u.who===who)s=Math.max(s,Math.min(seg(t,u.s-.08,.18),1-seg(t,u.e-.05,.25)));return s};
// ---------- 人物（1枚絵をゆがめる） ----------
let GL,PR,TX={},LOC={};
const FS=`#version 300 es
precision highp float;uniform sampler2D tex;uniform vec2 ts;uniform vec2 os;uniform float sc,pad;uniform vec2 piv,neck,hd;uniform float ang,ang2,br,lean,topy;uniform vec4 mr;uniform vec3 mk;uniform float mt[48],mb[48];uniform vec3 lid;uniform vec4 er[2];uniform float et[32],eb[32];uniform float ek;out vec4 o;
vec2 rot(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}
void main(){vec2 p=vec2(gl_FragCoord.x,os.y-gl_FragCoord.y)/sc-vec2(pad,pad);float hh=clamp((ts.y-p.y)/ts.y,0.,1.2);
p.x-=lean*hh*hh*ts.x;p.y=ts.y-(ts.y-p.y)/(1.+br*sin(clamp((ts.y-p.y)/ts.y,0.,1.)*1.57));
float w=1.-smoothstep(neck.x,neck.y,p.y);float up=smoothstep(piv.y,topy,p.y);float a=mix(ang,ang2,up*.8);p-=hd*w;p=piv+rot(p-piv,-a*w);
// 口: 列ごとに上くちびる・下くちびるの高さを持ち、上くちびるに向けて閉じる（上の線の太さは保つ）。左右の余白 mr.w 列で動きを0にならし、継ぎ目の線を出さない
vec2 q0=p;{float cx=(mr.x+mr.y)*.5,hw=(mr.y-mr.x)*.5,my=(mt[24]+mb[24])*.5,mh=max((mb[24]-mt[24])*.5,hw*.5);float wy=1.-smoothstep(1.,1.55,abs(p.x-cx)/hw),wv=1.-smoothstep(1.,1.7,abs(p.y-my)/mh);p.x=cx+(p.x-cx)/mix(1.,mk.y,wy*wv);
 if(p.x>mr.x&&p.x<mr.y){float q=(p.x-mr.x)/(mr.y-mr.x)*47.;int j=int(q);float yt=mix(mt[j],mt[min(j+1,47)],q-float(j)),yb=mix(mb[j],mb[min(j+1,47)],q-float(j)),h=yb-yt,k=mix(1.,mk.x,smoothstep(0.,mr.w,min(q,47.-q))),R=mr.z,v=p.y-yt;float wl=min(mk.z,h);
  if(h>.5&&v>0.&&v<h+R){float kh=max(k*h,wl);float l2=min(wl,kh);p.y=yt+(v<l2?v:v<kh?l2+(v-l2)/max(kh-l2,.001)*(h-l2):h+(v-kh)/(h+R-kh)*R);}}}
vec2 uv=p/ts;if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.){o=vec4(0);return;}o=texture(tex,uv);
// まぶた: 上まぶたが下りてきて目をかくす（黒目はその場に残る）
if(ek<.97)for(int i=0;i<2;i++){float x0=er[i].x,x1=er[i].y;if(p.x<=x0||p.x>=x1)continue;float q=(p.x-x0)/(x1-x0)*15.;int j=int(q);float yt=mix(et[i*16+j],et[i*16+min(j+1,15)],q-float(j)),yb=mix(eb[i*16+j],eb[i*16+min(j+1,15)],q-float(j)),h=yb-yt;if(h<2.)continue;
 float L=min(er[i].z,h),lt=yt+(h-L*.7)*(1.-ek),y=p.y;if(y<yt-1.5||y>yb+1.5)continue;vec4 ec=y<lt+L?texture(tex,vec2(p.x,yt+y-lt)/ts):o;ec=mix(vec4(lid*(1.-.10*smoothstep(yt,yb,y)),1.),ec,smoothstep(lt-1.,lt+1.5,y));float ed=smoothstep(0.,6.,min(p.x-x0,x1-p.x));o=mix(o,ec,smoothstep(yt-1.5,yt+1.,y)*(1.-smoothstep(yb-.5,yb+1.5,y))*ed);}}`;
function glInit(){const c=cv(16,16);GL=c.getContext('webgl2',{premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false});const g=GL,sh=(t,s)=>{const x=g.createShader(t);g.shaderSource(x,s);g.compileShader(x);if(!g.getShaderParameter(x,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(x));return x};PR=g.createProgram();
 g.attachShader(PR,sh(g.VERTEX_SHADER,`#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`));g.attachShader(PR,sh(g.FRAGMENT_SHADER,FS));g.linkProgram(PR);if(!g.getProgramParameter(PR,g.LINK_STATUS))throw Error(g.getProgramInfoLog(PR));g.useProgram(PR);
 for(const n of['ts','os','sc','pad','piv','neck','hd','ang','ang2','br','lean','topy','mr','mk','mt','mb','er','et','eb','ek','lid'])LOC[n]=g.getUniformLocation(PR,n)}
function tex(n){if(TX[n])return TX[n];const g=GL,x=g.createTexture();g.bindTexture(g.TEXTURE_2D,x);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,IMG[n]);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);return TX[n]=x}
function blink(seed,t){const P=2.7+rnd(seed)*1.3,n=Math.floor((t+seed*1.7)/P),c=(n+.35+rnd(n+seed*9)*.45)*P-seed*1.7,d=t-c,one=d=>d<0||d>.2?1:d<.07?1-d/.07:d<.1?0:(d-.1)/.1;return Math.min(one(d),rnd(n*3+seed)>.8?one(d-.26):1)}
// 口の左右の余白（口の線が無い列）の数。rig.json に pad があればそれを使う（D_smug は余白に口の線が入るので使わない）
const edge=r=>{let a=1;while(a<8&&r.mt[a]===r.mt[0]&&r.mb[a]===r.mb[0])a++;return a};
function puppet(n,o){const r=RIG[n],im=IMG[n],g=GL,s=o.sc,pad=90,ow=Math.ceil((im.width+2*pad)*s),oh=Math.ceil((im.height+pad)*s);if(g.canvas.width!==ow||g.canvas.height!==oh){g.canvas.width=ow;g.canvas.height=oh}
 g.viewport(0,0,ow,oh);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.bindTexture(g.TEXTURE_2D,tex(n));const u=LOC;g.uniform2f(u.ts,im.width,im.height);g.uniform2f(u.os,ow,oh);g.uniform1f(u.sc,s);g.uniform1f(u.pad,pad);
 g.uniform2f(u.piv,...r.piv);g.uniform2f(u.neck,...r.neck);g.uniform2f(u.hd,o.hx||0,o.hy||0);g.uniform1f(u.ang,o.a||0);g.uniform1f(u.ang2,o.a2??o.a??0);g.uniform1f(u.br,o.br||0);g.uniform1f(u.lean,o.lean||0);g.uniform1f(u.topy,r.top||60);
 g.uniform4f(u.mr,r.mr[0],r.mr[1],r.mr[2],r.pad??=edge(r));g.uniform3f(u.mk,Math.max(.02,o.mk*(r.gain||1)),o.mw||1,r.line||5);g.uniform1fv(u.mt,r.mt);g.uniform1fv(u.mb,r.mb);g.uniform4fv(u.er,r.er);g.uniform1fv(u.et,r.et);g.uniform1fv(u.eb,r.eb);g.uniform1f(u.ek,o.ek);g.uniform3f(u.lid,...r.lid);g.drawArrays(g.TRIANGLES,0,3);return{c:g.canvas,pad:pad*s,w:im.width*s,h:im.height*s}}
// 人物を1人描く。x=中心, y=足元(下端), h=高さ, o:{who,flip,pop,shake,mood,idle}
function actor(n,t,x,y,h,o={}){const who=o.who||RIG[n].who,sd='FMDK'.indexOf(who)+1,tk=talking(who,t),[mk,mw]=mouth(who,t),en=o.en??1;
 const hm=q=>(Math.sin(q*2.1+sd)*.012+Math.sin(q*1.3+sd*2)*.008)+talking(who,q)*en*(Math.sin(q*6.1+sd)*.018+Math.sin(q*9.7+sd*3)*.009);
 const beat=mk,rest=o.rest??RIG[n].rest,pk=puppet(n,{sc:h/IMG[n].height,mk:Math.max(mk*(o.big||1),rest*(1-tk)),mw,ek:o.shut?.06:Math.min(1,blink(sd,t)*(o.eye||1)),a:hm(t)+(o.tilt||0),a2:hm(t-.09)+(o.tilt||0),hx:Math.sin(t*1.7+sd)*3,hy:-beat*5*tk*en+Math.sin(t*2.3+sd)*2,br:Math.sin(t*2.4+sd)*.006+tk*beat*.006,lean:Math.sin(t*1.1+sd)*.004+tk*Math.sin(t*3.1+sd)*.005*en});
 let s=1,dy=0,dx=0,sq=1,r=0,a=1;if(o.pop!=null){const p=(t-o.pop)/.32;if(p<0)return;if(o.from==='l'||o.from==='r'){dx=(1-back(p))*(o.from==='l'?-1:1)*W*.5}else{dy=(1-back(p))*h*.45}sq=1+Math.sin(clamp(p)*Math.PI)*.05}
 if(o.jump!=null){const q=t-o.jump;if(q>0&&q<1.2)dy-=Math.abs(Math.sin(q*8.5))*h*.055*Math.exp(-q*2.6)}
 if(o.shake!=null){const q=t-o.shake;if(q>0&&q<.7)dx+=Math.sin(q*70)*10*Math.exp(-q*6)}
 X.save();X.translate(x+dx,y+dy);if(o.flip)X.scale(-1,1);X.scale(1/sq,sq);if(o.dim)X.filter=`brightness(${1-o.dim})`;X.drawImage(pk.c,0,0,pk.c.width,pk.c.height,-pk.w/2-pk.pad,-pk.h-pk.pad,pk.c.width,pk.c.height);X.restore()}
// ---------- 吹き出し・字幕 ----------
const chunkAt=t=>{for(let j=0;j<TL.U.length;j++){const u=TL.U[j],nu=TL.U[j+1],end=Math.min(u.e+.28,nu?nu.s-.13:1e9);for(let i=0;i<u.chunks.length;i++){const c=u.chunks[i],nx=u.chunks[i+1];if(t>=c.s-.12&&t<(nx?nx.s-.12:end))return{u,c}}}return null};
function bubble(str,x,y,who,p,o={}){const c=CH[who],sz=o.size||58,L=str.split('\n').length,w=measure(str,{size:sz,hs:1.18,w:900})+96,h=L*sz*1.34+58,s=back(p);if(s<=0)return;const x0=x;x=clamp(x,w/2+34,W-w/2-34);const tx=(o.tx??0)+x0-x,ty=o.ty??h/2+60;X.save();X.translate(x,y);X.scale(s,s);
 X.lineJoin='round';for(const ps of[0,1]){X.beginPath();X.roundRect(-w/2,-h/2,w,h,Math.min(46,h/2));const dn=ty>0?1:-1,bx=clamp(tx*.55,-w/2+80,w/2-80);X.moveTo(bx-30,dn*(h/2-6));X.lineTo(tx,ty);X.lineTo(bx+30,dn*(h/2-6));if(ps===0){X.shadowColor='rgba(0,0,0,.35)';X.shadowBlur=18;X.shadowOffsetY=8;X.strokeStyle=c.c;X.lineWidth=16;X.stroke();X.shadowColor='transparent'}else{X.fillStyle=o.fill||'#fff';X.fill()}}
 T(str,0,0,{size:sz,hs:1.18,w:900,color:INK,hl:o.hl||'#D7263D',lh:1.34});X.restore()}
function telop(str,x,y,who,p,o={}){const c=CH[who],sz=o.size||60,s=lerp(.86,1,back(p));T(str,x,y,{size:sz,w:900,hs:1.16,color:'#fff',hl:'#FFE14D',stroke:{F:'#7A3F08',M:'#9B2C52',D:'#1B6B33',K:'#1d1d24'}[who],sw:sz*.28,a:seg(p,0,.4),s,lh:1.3})}
// ---------- 演出 ----------
function rays(x,y,t,o={}){X.save();X.translate(x,y);const n=o.n||46,R=Math.hypot(W,H),fr=Math.floor(t*(o.fps||8));X.fillStyle=o.color||'rgba(255,255,255,.75)';for(let i=0;i<n;i++){const a=(i+rnd(i+fr*13)*.8)/n*6.283,w=.008+rnd(i*7+fr)*.022,r0=(o.r||W*.42)*(1+rnd(i*3+fr)*.35);X.beginPath();X.moveTo(Math.cos(a)*r0,Math.sin(a)*r0);X.lineTo(Math.cos(a-w)*R,Math.sin(a-w)*R);X.lineTo(Math.cos(a+w)*R,Math.sin(a+w)*R);X.fill()}X.restore()}
function burst(x,y,p,o={}){if(p<=0||p>=1)return;const n=o.n||14,c=o.colors||['#FFD34D','#fff','#FF8FB0','#7FD0FF'];for(let i=0;i<n;i++){const a=i/n*6.283+rnd(i)*.5,d=(o.r||260)*(.5+rnd(i*5)*.6)*eo(p),z=(o.size||16)*(1-p);X.save();X.translate(x+Math.cos(a)*d,y+Math.sin(a)*d+p*p*(o.g||120));X.rotate(a+p*5);X.fillStyle=c[i%c.length];X.fillRect(-z/2,-z/2,z,z);X.restore()}}
function sweat(x,y,t,s=1){const p=(t%1.1)/1.1;X.save();X.translate(x,y+p*46*s);X.scale(s,s);X.globalAlpha*=1-sm((p-.6)/.4);X.beginPath();X.moveTo(0,-34);X.bezierCurveTo(26,4,22,30,0,30);X.bezierCurveTo(-22,30,-26,4,0,-34);X.fillStyle='#8FD3FF';X.fill();X.strokeStyle='#2B6EA8';X.lineWidth=5;X.stroke();X.restore()}
function wipe(p,o={}){if(p<=0||p>=1)return;const k=sm(p/.48),m=sm((p-.46)/.54),d=H*.35;[['#D4A017',0],[NAVY,.12]].forEach(([c,l])=>{const a=lerp(-d,W+d,clamp(m*(1+l)-l*1)),b=lerp(-d,W+d,clamp(k*(1+l)-l));X.beginPath();X.moveTo(a-d*.0,0);X.lineTo(b+d,0);X.lineTo(b,H);X.lineTo(a-d,H);X.fillStyle=c;X.fill();if(c===NAVY){X.save();X.clip();paw(W/2,H/2,Math.min(W,H)*.2*(1+.25*Math.sin(p*Math.PI)),'#fff',-.18+p*.36);X.restore()}})}
function paw(x,y,r,c,a=0){X.save();X.translate(x,y);X.rotate(a);X.fillStyle=c;X.beginPath();X.ellipse(0,r*.38,r*.62,r*.5,0,0,7);X.fill();for(const[u,v,q]of[[-.72,-.18,-.35],[-.27,-.62,-.1],[.27,-.62,.1],[.72,-.18,.35]]){X.beginPath();X.ellipse(u*r,v*r,r*.22,r*.31,q,0,7);X.fill()}X.restore()}
function name(who,x,y,p,o={}){if(p<=0)return;const c=CH[who],s=o.s||1,w=c.name.length*40+64;at(()=>{RR(-w/2,-36,w,72,14,c.c,'#fff',5);T(c.name,0,0,{size:38,w:900,color:'#fff'})},{x,y,s:s*back(p)})}
// ---------- 起動 ----------
async function boot(cfg){W=cfg.w;H=cfg.h;const m=cv(W,H);m.style.cssText='position:absolute;left:0;top:0';document.body.append(m);X=m.getContext('2d');X.imageSmoothingQuality='high';TL=await(await fetch(cfg.tl)).json();RIG=await(await fetch('rig.json')).json();TL.U.forEach(u=>{U[u.id]=u;(MO[u.who]=MO[u.who]||[]).push(...u.mora)});
 for(const[n,f]of[['N','NotoSansJP.ttf','100 900'],['D','Dela.ttf','400']]){const ff=new FontFace(n,`url(${f})`,n==='N'?{weight:'100 900'}:{});await ff.load();document.fonts.add(ff)}
 await Promise.all(cfg.imgs.map(async n=>{const i=new Image();i.src='img/'+n;await i.decode();IMG[n.replace(/\.\w+$/,'')]=i}));glInit();
 const S=cfg.shots();S.forEach((s,i)=>s.e=S[i+1]?S[i+1].s:TL.T);window.SHOTS=S;window.render=t=>{X.setTransform(1,0,0,1,0,0);X.globalAlpha=1;X.filter='none';X.clearRect(0,0,W,H);let i=S.length-1;while(i>0&&t<S[i].s)i--;const s=S[i];X.save();const z=s.cam?s.cam(t,t-s.s):null;if(z){X.translate(W*z[1],H*z[2]);X.scale(z[0],z[0]);X.translate(-W*z[1],-H*z[2])}s.draw(t,t-s.s);X.restore();if(s.over){X.save();s.over(t,t-s.s);X.restore()}if(cfg.over){X.save();cfg.over(t,s);X.restore()}
  for(const q of S){if(q.wipe&&Math.abs(t-q.s)<.27)wipe((t-q.s+.27)/.54)}};window.ok=1}
const sfx=(t,k,g=1,a)=>SFX.push({t:+t.toFixed(3),k,g,a});
