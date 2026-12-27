// 場面の書き方の見本（vで始まるhtmlは縦、hで始まるhtmlは横）
const S0=id=>U[id].s-.12, say=(t,x,y,o)=>{const q=chunkAt(t);if(q)bubble(q.c.t,x,y,q.u.who,(t-q.c.s+.06)/.22,o)};
boot({w:1080,h:1920,tl:'S_tl.json',imgs:['F_teach.webp','D_hype.webp'],shots:()=>{SECS.push([0,'fun']);sfx(.02,'whoosh',.5);sfx(S0('s2'),'impact',.5);
 const back1=c=>{X.fillStyle=c;X.fillRect(0,0,W,H)};
 return[{n:'1',s:0,draw:t=>{back1('#DDEBD8');rays(540,1100,t,{r:470});actor('D_hype',t,540,2010,1350,{en:1.6});say(t,540,430,{ty:220,size:80})}},
 {n:'2',s:S0('s2'),draw:t=>{back1('#DCE6F2');actor('F_teach',t,540,2010,1350,{pop:S0('s2')});say(t,540,430,{ty:220,size:80})}}]}});
