/* מסה | MASSA: ספריית אתרים. בוחרים מקום במפה של חיפה, והאתר בונה ממנו מודל סביבה סגור להדפסה.
   מפה ומבנים: OpenFreeMap / OpenStreetMap. טופוגרפיה: AWS Terrain Tiles. חיפוש: Photon. */
(function(){
const H=window.MASSA_HOOK,G=window.MASSASite;if(!H||!G)return;
const S=H.S,SC=H.SC,esc=H.esc,fmtN=n=>Math.round(n).toLocaleString('he-IL'),FLOOR=3.2;
const TJ='https://tiles.openfreemap.org/planet',STYLE='https://tiles.openfreemap.org/styles/positron',DEM='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/',GEO='https://photon.komoot.io/api/',ML='https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.0/dist/maplibre-gl',RTL='https://cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js';
const PLACES=[['עיר תחתית',35.0003,32.8190],['ואדי סאליב',35.0036,32.8140],['הדר',34.9985,32.8085],['כרמל מרכזי',34.9862,32.8035],['נווה שאנן',35.0180,32.7880],['בת גלים',34.9790,32.8330],['הטכניון',35.0225,32.7770]];
const BOX=[34.94,32.74,35.09,32.86];
const T=S.site={lng:34.9985,lat:32.8085,bearing:0,scale:1000,mm:240,topo:true,name:'הדר',B:null,busy:'',err:'',sel:null,ver:0,floors:null,q:'',hits:null};
const half=()=>T.mm*T.scale/2000,sizeM=()=>T.mm*T.scale/1000;
const cm=v=>(Math.round(v*10)/10)+'';

/* ---------- מפה ---------- */
let map=null,mapEl=null,frameEl=null,loading=null;
function lib(){if(window.maplibregl)return Promise.resolve();if(loading)return loading;return loading=new Promise((ok,no)=>{const c=document.createElement('link');c.rel='stylesheet';c.href=ML+'.css';document.head.appendChild(c);const s=document.createElement('script');s.src=ML+'.js';s.onload=ok;s.onerror=()=>{loading=null;no(new Error('map'))};document.head.appendChild(s)})}
const css=document.createElement('style');css.textContent=`
.smap,.smap.maplibregl-map{position:absolute;inset:0;overflow:hidden;font-family:Heebo,sans-serif}.smap .maplibregl-ctrl-attrib{font-size:11px;background:rgba(251,249,247,.85)}.smap .maplibregl-ctrl-group{border-radius:12px;box-shadow:0 0 0 1px #E1DAD3}.smap .maplibregl-canvas{outline:0}
.sfr{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;border:2px solid #F26B38;box-shadow:0 0 0 4000px rgba(243,239,235,.62);z-index:1}
.sfr b{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:10px;background:#1F1C1A;color:#fff;font:500 13px Heebo,sans-serif;border-radius:980px;padding:5px 13px;white-space:nowrap}
.smsg{position:absolute;inset:0;display:grid;place-items:center;text-align:center;color:#6E6761;font-size:15px;padding:24px;z-index:3}
.smob{position:relative;height:330px;border-radius:14px;overflow:hidden;border:1px solid #E1DAD3;margin-bottom:12px}
.sfind{position:relative;margin:4px 0 10px}.sfind input{width:100%;box-sizing:border-box;font:inherit;font-size:15px;border:1px solid #D9D2CB;border-radius:12px;padding:11px 14px;background:#fff;color:#1F1C1A}.sfind input:focus{outline:2px solid #1F1C1A;outline-offset:-1px}
.shits{position:absolute;inset-inline:0;top:calc(100% + 4px);background:#fff;border:1px solid #E1DAD3;border-radius:12px;box-shadow:0 14px 34px rgba(31,28,26,.14);z-index:9;overflow:hidden}.shits button{display:block;width:100%;text-align:start;font:inherit;font-size:14px;color:#1F1C1A;background:none;border:0;padding:10px 14px;cursor:pointer}.shits button:hover,.shits button:focus{background:#F3EFEB}.shits small{color:#6E6761}
.sq{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px;margin:0 0 18px}.srow2{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:11px 0;border-top:1px solid #E6DFD8}.srow2>span:first-child{color:#6E6761;font-size:14px}.sseg{display:flex;gap:16px}.sseg .lnk,.sq .lnk{padding:0;min-height:0}.sseg .on,.sq .on{font-weight:700;text-decoration-thickness:2px}
.sres{font-size:16px;font-weight:500;margin:14px 0 0;line-height:1.5}.sres small{display:block;font-weight:400;font-size:13px;color:#6E6761}
.scard{border:1px solid #E1DAD3;border-radius:14px;background:#fff;padding:13px 15px;margin:12px 0}.scard b{font-weight:500;font-size:15px}.scard p{margin:3px 0 0;font-size:13px;color:#6E6761;line-height:1.5}
.sstep{display:flex;align-items:center;justify-content:space-between;margin-top:10px}.sstep>span{display:flex;align-items:center;gap:14px;font-size:15px}.sstep button.r{width:34px;height:34px;border-radius:50%;border:1px solid #D9D2CB;background:#fff;color:#1F1C1A;font:400 19px/1 Heebo,sans-serif;cursor:pointer}.sstep button.r:hover{border-color:#1F1C1A}
.stog{display:flex;width:100%;align-items:center;justify-content:space-between;font:inherit;font-size:15px;color:#1F1C1A;background:none;border:0;border-top:1px solid #E6DFD8;padding:13px 0;cursor:pointer}.stog i{width:40px;height:24px;border-radius:99px;background:#D9D2CB;position:relative;transition:background .18s}.stog i::after{content:'';position:absolute;top:3px;right:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .18s}.stog[aria-pressed=true] i{background:#1F1C1A}.stog[aria-pressed=true] i::after{transform:translateX(-16px)}
.ssrc{font-size:12px;color:#6E6761;margin-top:16px;line-height:1.5}.ssrc a{color:inherit}
@media(prefers-reduced-motion:reduce){.stog i,.stog i::after{transition:none}}`;document.head.appendChild(css);

const mpp=()=>{const c=map.getCenter();return 40075016.686*Math.cos(c.lat*Math.PI/180)/(512*Math.pow(2,map.getZoom()))};
function fitZoom(anim){if(!map)return;const c=map.getContainer(),px=Math.min(c.clientWidth,c.clientHeight)*.66,z=Math.log2(40075016.686*Math.cos(T.lat*Math.PI/180)*px/(512*sizeM()));map[anim?'easeTo':'jumpTo']({center:[T.lng,T.lat],zoom:z,duration:450})}
function drawFrame(){if(!map||!frameEl)return;const px=sizeM()/mpp();frameEl.style.width=frameEl.style.height=px+'px';frameEl.innerHTML=`<b dir="rtl">${fmtN(sizeM())} × ${fmtN(sizeM())} מ׳</b>`}
function skin(){try{const st=map.getStyle();st.layers.forEach(l=>{if(l.type==='background')map.setPaintProperty(l.id,'background-color','#F6F3EF');if(l.type==='fill'&&/water/.test(l.id))map.setPaintProperty(l.id,'fill-color','#D5DFE3');if(l.type==='fill'&&/building/.test(l.id)){map.setPaintProperty(l.id,'fill-color','#D3CAC1');map.setPaintProperty(l.id,'fill-outline-color','#B9AEA4')}
  if(l.type==='symbol'&&l.layout&&l.layout['text-field']&&/name/.test(JSON.stringify(l.layout['text-field'])))map.setLayoutProperty(l.id,'text-field',['coalesce',['get','name:he'],['get','name'],''])})}catch(e){console.warn(e)}}
function mountMap(box){if(!box)return;
 if(!mapEl){mapEl=document.createElement('div');mapEl.className='smap';mapEl.setAttribute('role','application');mapEl.setAttribute('aria-label','מפת חיפה. גוררים את המפה מתחת למסגרת')}
 if(mapEl.parentNode!==box){box.innerHTML='';box.appendChild(mapEl);if(map){map.resize();drawFrame()}}
 if(map||mapEl.dataset.wait)return;mapEl.dataset.wait='1';mapEl.innerHTML='<div class="smsg">טוענים את המפה…</div>';
 lib().then(()=>{mapEl.innerHTML='';try{if(maplibregl.getRTLTextPluginStatus&&maplibregl.getRTLTextPluginStatus()==='unavailable')maplibregl.setRTLTextPlugin(RTL,true).catch(()=>{})}catch(_){}
  map=new maplibregl.Map({container:mapEl,style:STYLE,center:[T.lng,T.lat],zoom:15,bearing:T.bearing,minZoom:11.5,maxZoom:19,maxBounds:[[BOX[0]-.12,BOX[1]-.1],[BOX[2]+.12,BOX[3]+.1]],pitchWithRotate:false,touchPitch:false,maxPitch:0,attributionControl:false});
  map.addControl(new maplibregl.AttributionControl({compact:false}),'bottom-left');map.addControl(new maplibregl.NavigationControl({visualizePitch:false}),'top-left');
  frameEl=document.createElement('div');frameEl.className='sfr';map.getCanvasContainer().appendChild(frameEl);map.resize();fitZoom();drawFrame();
  map.on('style.load',skin);map.on('move',drawFrame);map.on('resize',drawFrame);
  map.on('moveend',e=>{const c=map.getCenter();const mv=Math.hypot(c.lng-T.lng,c.lat-T.lat)>1e-7||Math.abs(map.getBearing()-T.bearing)>.01;T.lng=c.lng;T.lat=c.lat;T.bearing=map.getBearing();if(mv){T.B=null;if(e.originalEvent){T.name=near();T.q='';const i=document.getElementById('sq');if(i&&document.activeElement!==i)i.value=''}line()}});
  delete mapEl.dataset.wait}).catch(()=>{delete mapEl.dataset.wait;mapEl.innerHTML='<div class="smsg"><span>המפה לא נטענה.<br><button class="lnk" data-smap="1">לנסות שוב</button></span></div>'})}
function near(){let b=null,d=.0075;PLACES.forEach(p=>{const q=Math.hypot((p[1]-T.lng)*.84,p[2]-T.lat);if(q<d){d=q;b=p[0]}});return b||'חיפה'}
function line(){const e=document.getElementById('sname');if(e)e.textContent=T.name;document.querySelectorAll('[data-splace]').forEach(b=>b.classList.toggle('on',b.textContent===T.name));cap()}
function moveTo(lng,lat,name){T.lng=lng;T.lat=lat;T.name=name;T.B=null;T.hits=null;if(map){fitZoom(true)}}

/* ---------- חיפוש כתובת ---------- */
let qt=0,qn=0;
function search(v){clearTimeout(qt);T.q=v;const n=++qn;if(v.trim().length<3){T.hits=null;hits();return}
 qt=setTimeout(async()=>{try{const r=await fetch(GEO+'?limit=5&bbox='+BOX.join(',')+'&q='+encodeURIComponent(v.trim()));if(!r.ok)throw 0;const j=await r.json();if(n!==qn)return;
  T.hits=(j.features||[]).map(f=>{const p=f.properties,st=[p.street,p.housenumber].filter(Boolean).join(' ');return {t:p.name||st||'',s:[p.name&&st,p.district||p.locality,p.city].filter(Boolean).join(', '),c:f.geometry.coordinates}}).filter(h=>h.t);}catch(_){if(n!==qn)return;T.hits='err'}hits()},450)}
function hits(){const b=document.getElementById('shits');if(!b)return;b.hidden=!T.hits;b.innerHTML=!T.hits?'':T.hits==='err'?'<button disabled>החיפוש לא זמין כרגע. אפשר לגרור את המפה.</button>':T.hits.length?T.hits.map((h,i)=>`<button data-shit="${i}">${esc(h.t)}${h.s?` <small>· ${esc(h.s)}</small>`:''}</button>`).join(''):'<button disabled>לא נמצאה כתובת כזו בחיפה</button>'}

/* ---------- בניית המודל ---------- */
const cache={};let tpl=null;
async function tile(t){const k=t.join('/');if(cache[k])return cache[k];if(!tpl){const r=await fetch(TJ);if(!r.ok)throw new Error('tiles');tpl=(await r.json()).tiles[0]}
 const r=await fetch(tpl.replace('{z}',t[0]).replace('{x}',t[1]).replace('{y}',t[2]));if(r.status===404||r.status===204)return cache[k]=[];if(!r.ok)throw new Error('tiles');let u=new Uint8Array(await r.arrayBuffer());if(u[0]===31&&u[1]===139)u=fflate.gunzipSync(u);return cache[k]=u.length?G.readTile(u,'building'):[]}
async function dem(fr){const z=13,L=G.tilesFor(fr,half()*1.15,z),x0=Math.min(...L.map(t=>t[1])),x1=Math.max(...L.map(t=>t[1])),y0=Math.min(...L.map(t=>t[2])),y1=Math.max(...L.map(t=>t[2])),w=(x1-x0+1)*256,h=(y1-y0+1)*256,c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});
 await Promise.all(L.map(t=>new Promise((ok,no)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>{g.drawImage(i,(t[1]-x0)*256,(t[2]-y0)*256);ok()};i.onerror=()=>no(new Error('dem'));i.src=DEM+t.join('/')+'.png'})));
 const d=g.getImageData(0,0,w,h).data,H_=new Float32Array(w*h);for(let i=0;i<H_.length;i++)H_[i]=Math.max(0,d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768);return G.heightGrid(H_,z,x0,y0,w,h)}
const tri=(o,h)=>THREE.ShapeUtils.triangulateShape(o.map(p=>new THREE.Vector2(p[0],p[1])),h.map(r=>r.map(p=>new THREE.Vector2(p[0],p[1]))));
async function load(){if(T.busy)return;T.busy='מביאים את המבנים…';T.err='';H.get('render')();
 try{const fr=G.frame(T.lng,T.lat,T.bearing),L=G.tilesFor(fr,half(),14),feats=await Promise.all(L.map(t=>tile(t).then(f=>({t,feats:f}))));
  T.B=G.buildings(feats,fr,half(),T.scale);T.fr=fr;T.sel=null;
  const k=T.B.filter(b=>b.known).map(b=>b.height/FLOOR).sort((a,b)=>a-b);T.floors=k.length>=3?Math.max(1,Math.round(k[k.length>>1])):3;T.guess=T.floors;
  T.B.forEach(b=>{b.fl=null;b.off=false});T.hAt=null;T.demErr=false;
  if(T.topo||true){T.busy='מביאים את הטופוגרפיה…';H.get('render')();try{T.hAt=await dem(fr)}catch(e){T.demErr=true;T.topo=false}}
  T.busy='';T.ver++;T.an=null;if(!T.B.length){T.err='אין כאן מבנים במפה. כדאי להזיז את המסגרת.';H.get('render')();return}
  H.go('b_model')}catch(e){console.error(e);T.busy='';T.err='המידע לא הגיע מהמפה. כדאי לבדוק את החיבור ולנסות שוב.';H.get('render')()}}
const flOf=b=>b.fl!==null?b.fl:b.known?Math.max(1,Math.round(b.height/FLOOR)):T.floors,hOf=b=>b.fl!==null||!b.known?flOf(b)*FLOOR:b.height;
function build(){const key=[T.ver,T.topo].join();if(T.gk!==key){T.g=G.ground(T.fr,half(),T.topo&&T.hAt?T.hAt:null,3*T.scale/1000);T.gk=key;T.B.forEach(b=>b.k=null)}
 T.B.forEach(b=>{const k=hOf(b);if(b.k!==k){b.tris=G.block(b,k,T.g.at,tri);b.k=k}});return T.B.filter(b=>!b.off)}
const join=L=>{const o=new Float32Array(L.reduce((s,t)=>s+t.length,0));let i=0;L.forEach(t=>{o.set(t,i);i+=t.length});return o};
function model(){const B=build(),vol=t=>{let v=0;for(let i=0;i<t.length;i+=9)v+=(t[i]*(t[i+4]*t[i+8]-t[i+5]*t[i+7])-t[i+1]*(t[i+3]*t[i+8]-t[i+5]*t[i+6])+t[i+2]*(t[i+3]*t[i+7]-t[i+4]*t[i+6]))/6;return Math.abs(v)};
 const L=[['קרקע',T.g.tris],['מבנים',join(B.map(b=>b.tris))]].filter(x=>x[1].length).map(([name,tris])=>({name,tris,vol:vol(tris),objects:name==='מבנים'?B.length:1,visible:true}));return {format:'site',units:'m',layers:L}}
function est(){const k=[T.gk,T.B.map(b=>b.off?'x':hOf(b)).join()].join('|');if(T.ek!==k){const m=model();T.m=m;T.an=MASSAEngine.analyze(m,m.layers.map((_,i)=>i));T.ek=k}return MASSAEngine.estimate(T.an,T.scale,'PLA')}
const title=()=>`${T.name} 1:${T.scale}`;
function use(){const e=est(),m=T.m,a=S.a,o=[];let n=1;m.layers.forEach((l,i)=>{o.push('o '+(i?'buildings':'ground'));const t=l.tris;for(let k=0;k<t.length;k+=3)o.push('v '+t[k].toFixed(3)+' '+t[k+1].toFixed(3)+' '+t[k+2].toFixed(3));for(let k=0;k<t.length/9;k++,n+=3)o.push('f '+n+' '+(n+1)+' '+(n+2))});
 const buf=new TextEncoder().encode('# (c) OpenStreetMap contributors, ODbL. metres\n'+o.join('\n'));a.cropK=(a.cropK||0)+1;m.cropK=a.cropK;const keep=a.site&&a.site.key===T.ver?a.look:null;
 Object.assign(a,{file:T.name+' · 1:'+T.scale,size:buf.length,kind:'אתר',up:100,err:null,buf:buf.buffer,src:new Blob([buf]),server:false,parsing:false,model:m,model0:m,sel:m.layers.map((_,i)=>i),crop:null,cl:undefined,cropUI:false,crect:null,cshape:null,an:T.an,float:null,anErr:false,checked:true,shown:true,fix:null,fixed:null,fixManual:false,scale:T.scale,scaleSet:true,layersF:false,delStack:[],csel:[],clean:false,resume:null,plotMode:'whole',shape:null,rect:null,alts:[],
  site:{key:T.ver,file:T.name+' · 1:'+T.scale,name:T.name,lng:+T.lng.toFixed(6),lat:+T.lat.toFixed(6),bearing:+T.bearing.toFixed(1),scale:T.scale,mm:T.mm,topo:T.topo,buildings:build().length,guessed:T.B.filter(b=>!b.off&&!b.known&&b.fl===null).length,floors:T.floors}});
 if(e.thin>=3&&e.thinShare>.02&&H.autoFix)H.autoFix();a.bkey=null;H.go('a_color')}

/* ---------- מסכים ---------- */
const seg=(a,cur,attr,f)=>`<span class="sseg">${a.map(v=>`<button class="lnk ${v===cur?'on':''}" ${attr}="${v}" aria-pressed="${v===cur}">${f(v)}</button>`).join('')}</span>`;
SC.b_lib=()=>({prog:[1,6],title:'איפה האתר?',body:`<div class="sfind"><input id="sq" type="search" placeholder="כתובת או מקום בחיפה" aria-label="חיפוש כתובת או מקום בחיפה" autocomplete="off" value="${esc(T.q)}"><div class="shits" id="shits" hidden></div></div>
 <div class="sq">${PLACES.map(p=>`<button class="lnk ${T.name===p[0]?'on':''}" data-splace="${p[0]}">${p[0]}</button>`).join('')}</div>
 <div class="smob mobonly" id="smap"></div>
 <div class="srow2"><span>קנה מידה</span>${seg([500,1000,2500],T.scale,'data-sscale',v=>'1:'+v)}</div>
 <div class="srow2" style="border-bottom:1px solid #E6DFD8"><span>גודל המודל</span>${seg([120,180,240],T.mm,'data-smm',v=>v/10+' ס״מ')}</div>
 <p class="sres"><span id="sname">${esc(T.name)}</span> · ${fmtN(sizeM())} × ${fmtN(sizeM())} מ׳<small>גוררים את המפה מתחת למסגרת. לחצן ימני מסובב אותה.</small></p>
 ${T.err?`<div class="banner" role="alert">${T.err}</div>`:''}`,
 foot:`<button class="btn" data-sbuild="1" ${T.busy?'disabled':''}>${T.busy||(T.B&&T.B.length?'המשך למודל ←':'בניית המודל ←')}</button>`,side:['','','']});
SC.b_model=()=>{if(!T.B)return SC.b_lib();const B=build(),e=est(),un=T.B.filter(b=>!b.off&&!b.known&&b.fl===null).length,off=T.B.filter(b=>b.off).length,s=T.sel!==null?T.B[T.sel]:null;
 const step=(l,n,a)=>`<div class="sstep"><span><button class="r" data-${a}="-1" aria-label="קומה פחות" ${n<=1?'disabled':''}>−</button><b>${n>1?n+' קומות':'קומה אחת'}</b><button class="r" data-${a}="1" aria-label="קומה נוספת">+</button></span>${l}</div>`;
 return {prog:[2,6],title:title(),body:`<div class="smob mobonly" id="smod"></div>
 <p class="sres" style="margin-top:0">${fmtN(B.length)} מבנים${T.topo&&T.hAt?` · הפרש גובה ${fmtN(T.g.relief)} מ׳`:''}<small>${e.size.map(v=>cm(v/10)).join(' × ')} ס״מ · כ-${fmtN(e.grams)} גרם · כ-${e.hours} שעות</small></p>
 ${s?`<div class="scard" style="border-color:#1F1C1A"><b>המבנה שנבחר</b><p>${s.fl!==null?'הגובה נקבע ידנית':s.known?'הגובה מהמפה':'הגובה משוער'}</p>${step('<button class="lnk" data-soff="1">להסיר</button>',flOf(s),'sfl')}</div>`:`<p class="sub" style="margin:12px 0">לוחצים על מבנה כדי לשנות גובה או להסיר אותו.</p>`}
 ${un?`<div class="scard"><b>${un>1?`ל-${fmtN(un)} מבנים אין גובה במפה`:'למבנה אחד אין גובה במפה'}</b><p>מסומנים בכתום. הגובה שלהם משוער:</p>${step('',T.floors,'sall')}</div>`:''}
 ${off?`<p class="sub" style="margin:0 0 12px">${off>1?`הוסרו ${off} מבנים`:'הוסר מבנה אחד'} · <button class="lnk" data-sback="1">ביטול</button></p>`:''}
 ${T.hAt?`<button class="stog" data-stopo="1" aria-pressed="${T.topo}"><span>טופוגרפיה</span><i aria-hidden="true"></i></button>`:'<p class="sub">הטופוגרפיה לא נטענה, והקרקע שטוחה.</p>'}
 <p class="ssrc">מידע פתוח מ-<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>${T.topo&&T.hAt?' ו-Terrain Tiles':''}. מתאים למודל סביבה, ולא למדידה מדויקת.</p>`,
 foot:`<button class="btn" data-suse="1">המשך לצבע וטקסטורה ←</button>`,side:['','','']}};
function cap(){const c=document.querySelector('#dkB .dk-cap');if(!c||!['b_lib','b_model'].includes(S.scr))return;c.innerHTML=`<b>${esc(T.name)}</b><span>1:${T.scale}</span><span>${fmtN(sizeM())} × ${fmtN(sizeM())} מ׳ במציאות</span><span>${T.mm/10} × ${T.mm/10} ס״מ בהדפסה</span>`}
function after(){if(S.scr!=='b_lib'&&S.scr!=='b_model')return;if(S.scr==='b_model'&&!T.B)S.scr='b_lib';const st=window.__dkStage&&window.__dkStage();
 if(window.__massaUser&&!window.__massaUser())return;
 if(S.scr==='b_lib'){const box=st||document.getElementById('smap');mountMap(box);cap();return}
 const box=st||document.getElementById('smod');if(!box)return;if(mapEl&&mapEl.parentNode===box){mapEl.remove()}
 const B=[{id:'g',tris:T.g.tris}].concat(build().map(b=>({id:b.id,tris:b.tris}))),look={g:{hex:'#E9E4DE',tex:'smooth'}},names={};T.B.forEach(b=>{look[b.id]={hex:!b.known&&b.fl===null?'#F2A583':'#FBF9F6',tex:'smooth'};names[b.id]=flOf(b)>1?flOf(b)+' קומות':'קומה אחת'});
 try{M3.mountBodies(box,B,look,T.sel!==null?[T.sel]:[],id=>{T.sel=id==='g'||id===null||id===undefined?null:id;H.get('render')()},'site'+T.ek,{cell:20*T.scale/1000,outline:true,names,keep:'site'+T.ver,fitAll:true})}catch(e){console.error(e);box.innerHTML='<div class="smsg">התצוגה התלת-ממדית לא זמינה בדפדפן הזה</div>'}cap()}
const r0=H.get('render');H.set('render',function(){r0();after()});

document.addEventListener('input',e=>{if(e.target.id==='sq')search(e.target.value)});
document.addEventListener('keydown',e=>{if(e.target.id==='sq'&&e.key==='Enter'&&Array.isArray(T.hits)&&T.hits[0]){e.preventDefault();pick(0)}});
function pick(i){const h=T.hits[i];T.q=h.t;moveTo(h.c[0],h.c[1],h.t);H.get('render')()}
document.addEventListener('click',e=>{const t=e.target.closest('[data-splace],[data-shit],[data-sscale],[data-smm],[data-sbuild],[data-smap],[data-sfl],[data-sall],[data-soff],[data-sback],[data-stopo],[data-suse]');if(!t)return;const d=t.dataset,R=()=>H.get('render')();e.stopPropagation();
 if(d.splace){const p=PLACES.find(x=>x[0]===d.splace);T.q='';moveTo(p[1],p[2],p[0]);R()}
 else if(d.shit)pick(+d.shit);
 else if(d.sscale){T.scale=+d.sscale;T.B=null;fitZoom(true);R()}
 else if(d.smm){T.mm=+d.smm;T.B=null;fitZoom(true);R()}
 else if(d.smap){mountMap(mapEl.parentNode)}
 else if(d.sbuild){T.B&&T.B.length?H.go('b_model'):load()}
 else if(d.sfl){const b=T.B[T.sel];b.fl=Math.max(1,Math.min(60,flOf(b)+ +d.sfl));R()}
 else if(d.sall){T.floors=Math.max(1,Math.min(40,T.floors+ +d.sall));R()}
 else if(d.soff){T.B[T.sel].off=true;T.sel=null;R()}
 else if(d.sback){T.B.forEach(b=>b.off=false);R()}
 else if(d.stopo){T.topo=!T.topo;R()}
 else if(d.suse)use()},true);
window.__massaSite=T;
if(S.scr==='b_lib')H.get('render')();
})();
