/* מסה | MASSA: ספריית אתרים. בוחרים מקום בארץ, והאתר בונה ממנו מודל סביבה סגור להדפסה.
   מפה ומבנים: OpenFreeMap / OpenStreetMap. טופוגרפיה: AWS Terrain Tiles. חיפוש: Photon.
   גובה מדוד או קומות לפי מבנה: עיריית תל אביב-יפו ועיריית באר שבע (מידע פתוח). קומות בשאר הארץ: גזטיר הנכסים של מפ״י. */
(function(){
const H=window.MASSA_HOOK,G=window.MASSASite;if(!H||!G)return;
const S=H.S,SC=H.SC,esc=H.esc,fmtN=n=>Math.round(n).toLocaleString('he-IL'),FLOOR=3; /* גובה קומה ממוצע, הערכה. לא בשימוש כשיש גובה מדוד */
const REG='https://www.over.org.il/api/buildings/floors/'; /* קומות לפי מגרש: גזטיר הנכסים של מפ״י, דרך גרסאות לעם */
const TJ='https://tiles.openfreemap.org/planet',STYLE='https://tiles.openfreemap.org/styles/positron',DEM='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/',GEO='https://photon.komoot.io/api/',ML='https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.0/dist/maplibre-gl',RTL='https://cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js';
const REV='https://photon.komoot.io/reverse';
/* מידע עירוני לפי מבנה. רק עיריות שפרסמו אותו ברישיון שמתיר שימוש חופשי */
const TLV={box:[34.735,32.025,34.86,32.15],url:'https://gisn.tel-aviv.gov.il/arcgis/rest/services/IView2/MapServer/513/query',name:'עיריית תל אביב-יפו',link:'https://opendatasource.tel-aviv.gov.il/'},
 BR7={box:[34.74,31.2,34.83,31.29],url:'https://data.gov.il/dataset/f3f8a529-8336-4eb1-8c33-b7d0933bc9fb/resource/676cfeb1-d257-4870-9d93-26c1aeced98b/download/buildings.csv',name:'עיריית באר שבע',link:'https://data.gov.il/dataset/f3f8a529-8336-4eb1-8c33-b7d0933bc9fb'};
const BOX=[34.2,29.45,35.95,33.4];
const T=S.site={all:2,wf:{n:'',w:'',h:'',s:''},we:null,we2:'',wo:false,lng:34.9985,lat:32.8085,bearing:0,scale:1000,w:240,h:240,topo:true,road:true,name:'הדר',B:null,busy:'',err:'',sel:null,ver:0,floors:null,q:'',hits:null};
const PLATE=240,MAXM=2500,MINM=30,hx=()=>T.w/2,hy=()=>T.h/2,mmOf=v=>v*1000/T.scale,cells=()=>[Math.max(1,Math.ceil(mmOf(T.w)/PLATE-1e-6)),Math.max(1,Math.ceil(mmOf(T.h)/PLATE-1e-6))],partsN=()=>cells()[0]*cells()[1],partsT=()=>partsN()>1?`יחולק ל-${partsN()} חלקים`:MASSAEngine.towerFit(mmOf(T.w),mmOf(T.h),2,60)?'מודפס בחלק אחד':'מודפס בחלק אחד בצבע אחד. בכמה צבעים יחולק, או קטן יותר';
const cm=v=>(Math.round(v*10)/10)+'';

/* ---------- מפה ---------- */
let map=null,mapEl=null,frameEl=null,loading=null;
function lib(){if(window.maplibregl)return Promise.resolve();if(loading)return loading;return loading=new Promise((ok,no)=>{const c=document.createElement('link');c.rel='stylesheet';c.href=ML+'.css';document.head.appendChild(c);const s=document.createElement('script');s.src=ML+'.js';s.onload=ok;s.onerror=()=>{loading=null;no(new Error('map'))};document.head.appendChild(s)})}
const css=document.createElement('style');css.textContent=`
.smap,.smap.maplibregl-map{position:absolute;inset:0;overflow:hidden;font-family:Heebo,sans-serif}.smap .maplibregl-ctrl-attrib{font-size:11px;background:rgba(251,249,247,.85)}.smap .maplibregl-ctrl-group{border-radius:12px;box-shadow:0 0 0 1px #E1DAD3}.smap .maplibregl-canvas{outline:0}
.sfr{position:absolute;left:50%;top:50%;pointer-events:none;outline:2px solid #F26B38;box-shadow:0 0 0 4000px rgba(243,239,235,.62);z-index:1}
.sfr u{position:absolute;pointer-events:auto;touch-action:none;text-decoration:none}.sfr u::after{content:'';position:absolute;left:50%;top:50%;width:13px;height:13px;margin:-6.5px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px #F26B38,0 2px 6px rgba(31,28,26,.25);transition:transform .15s}.sfr u:hover::after,.sfr u:focus-visible::after{transform:scale(1.3)}.sfr u:focus-visible{outline:0}.sfr u.h-n,.sfr u.h-s{left:14px;right:14px;height:26px;cursor:ns-resize}.sfr u.h-e,.sfr u.h-w{top:14px;bottom:14px;width:26px;cursor:ew-resize}.sfr u.h-n{top:-13px}.sfr u.h-s{bottom:-13px}.sfr u.h-e{right:-13px}.sfr u.h-w{left:-13px}.sfr u.h-ne,.sfr u.h-nw,.sfr u.h-se,.sfr u.h-sw{width:30px;height:30px}.sfr u.h-ne,.sfr u.h-sw{cursor:nesw-resize}.sfr u.h-nw,.sfr u.h-se{cursor:nwse-resize}.sfr u.h-ne{top:-15px;right:-15px}.sfr u.h-nw{top:-15px;left:-15px}.sfr u.h-se{bottom:-15px;right:-15px}.sfr u.h-sw{bottom:-15px;left:-15px}.sfr s{position:absolute;background:repeating-linear-gradient(var(--a),#F26B38 0 7px,transparent 7px 13px);opacity:.75}
.sfr.tiny u{display:none}.sfr.tiny{min-width:0}.sfr b{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:10px;background:#1F1C1A;color:#fff;font:500 13px Heebo,sans-serif;border-radius:980px;padding:5px 13px;white-space:nowrap}
.smsg{position:absolute;inset:0;display:grid;place-items:center;text-align:center;color:#6E6761;font-size:15px;padding:24px;z-index:3}
.smob{position:relative;height:330px;border-radius:14px;overflow:hidden;border:1px solid #E1DAD3;margin-bottom:12px}
.sact{display:flex;align-items:center;gap:18px;margin-top:14px}.sok{font:inherit;font-size:14px;font-weight:500;border:1px solid #1F1C1A;border-radius:999px;background:none;color:#1F1C1A;padding:8px 17px;cursor:pointer}.sok:hover{background:#1F1C1A;color:#fff}.sfind{position:relative;margin:14px 0 10px}.sfind input{width:100%;box-sizing:border-box;font:inherit;font-size:15px;border:1px solid #D9D2CB;border-radius:12px;padding:11px 14px;background:#fff;color:#1F1C1A}.sfind input:focus{outline:2px solid #1F1C1A;outline-offset:-1px}
.shits{position:absolute;inset-inline:0;top:calc(100% + 4px);background:#fff;border:1px solid #E1DAD3;border-radius:12px;box-shadow:0 14px 34px rgba(31,28,26,.14);z-index:9;overflow:hidden}.shits button{display:block;width:100%;text-align:start;font:inherit;font-size:14px;color:#1F1C1A;background:none;border:0;padding:10px 14px;cursor:pointer}.shits button:hover,.shits button:focus{background:#F3EFEB}.shits small{color:#6E6761}
.sq{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px;margin:0 0 18px}.srow2{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:11px 0;border-top:1px solid #E6DFD8}.srow2>span:first-child{color:#6E6761;font-size:14px}.sseg{display:flex;gap:16px}.sseg .lnk,.sq .lnk{padding:0;min-height:0}.sseg .on,.sq .on{font-weight:700;text-decoration-thickness:2px}
.sres{font-size:16px;font-weight:500;margin:14px 0 0;line-height:1.5}.sres small{display:block;font-weight:400;font-size:13px;color:#6E6761}
.scard{border:1px solid #E1DAD3;border-radius:14px;background:#fff;padding:13px 15px;margin:12px 0}.scard b{font-weight:500;font-size:15px}.scard p{margin:3px 0 0;font-size:13px;color:#6E6761;line-height:1.5}
.sstep{display:flex;align-items:center;justify-content:space-between;margin-top:10px}.sstep>span{display:flex;align-items:center;gap:14px;font-size:15px}.sstep button.r{width:34px;height:34px;border-radius:50%;border:1px solid #D9D2CB;background:#fff;color:#1F1C1A;font:400 19px/1 Heebo,sans-serif;cursor:pointer}.sstep button.r:hover{border-color:#1F1C1A}
.stog{display:flex;width:100%;align-items:center;justify-content:space-between;font:inherit;font-size:15px;color:#1F1C1A;background:none;border:0;border-top:1px solid #E6DFD8;padding:13px 0;cursor:pointer}.stog i{width:40px;height:24px;border-radius:99px;background:#D9D2CB;position:relative;transition:background .18s}.stog i::after{content:'';position:absolute;top:3px;right:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .18s}.stog[aria-pressed=true] i{background:#1F1C1A}.stog[aria-pressed=true] i::after{transform:translateX(-16px)}
.scard.on{border-color:#1F1C1A}.sall{border-top:1px solid #E6DFD8;margin-top:14px;padding-top:10px;font-size:14px;color:#6E6761}.sall .sstep{margin-top:8px;color:#1F1C1A}.shm{display:flex;align-items:center;justify-content:space-between;font-size:14px;color:#6E6761;margin-top:12px}.shm input{width:64px;font:inherit;font-size:15px;color:#1F1C1A;text-align:center;border:1px solid #D9D2CB;border-radius:10px;padding:6px 8px;background:#fff}.swo{margin-top:12px;padding:0;min-height:0}.scard p.swn{margin:12px 0 0}.swin{border-top:1px solid #E6DFD8;margin-top:14px;padding-top:12px}.swin svg{display:block;width:100%;height:auto;margin:10px auto 2px;overflow:visible}.swin svg path:focus-visible{outline:none;stroke:rgba(31,28,26,.25)}.scard .swf{text-align:center;color:#1F1C1A;margin:4px 0 10px}.swg{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}.swg label{font-size:13px;color:#6E6761}.swg input{display:block;width:100%;box-sizing:border-box;margin-top:4px;font:inherit;font-size:15px;color:#1F1C1A;border:1px solid #D9D2CB;border-radius:10px;padding:8px 10px;background:#fff}.swin .sact,.scard .sact{flex-wrap:wrap}.stog span{text-align:right}.stog small{display:block;font-size:13px;color:#6E6761;margin-top:1px}.ssrc{font-size:13px;color:#6E6761;border-top:1px solid #E6DFD8;padding:13px 0;line-height:1.5}.ssrc summary{cursor:pointer}.ssrc dl{display:grid;grid-template-columns:auto 1fr;gap:5px 14px;margin:10px 0 0}.ssrc dt,.ssrc dd{margin:0}.ssrc dd{color:#1F1C1A}.ssrc a{color:inherit}.sleg{display:inline-flex;align-items:center;gap:8px}.sleg i{width:13px;height:13px;border-radius:4px;box-shadow:inset 0 0 0 1px rgba(31,28,26,.28)}.scr{color:inherit;margin-inline-start:auto;font-size:12px}
@media(prefers-reduced-motion:reduce){.stog i,.stog i::after{transition:none}}`;document.head.appendChild(css);

const mpp=()=>{const c=map.getCenter();return 40075016.686*Math.cos(c.lat*Math.PI/180)/(512*Math.pow(2,map.getZoom()))};
function fitZoom(anim){if(!map)return;const c=map.getContainer(),k=Math.min(c.clientWidth*.7/T.w,c.clientHeight*.68/T.h),z=Math.log2(40075016.686*Math.cos(T.lat*Math.PI/180)*k/512);map[anim?'easeTo':'jumpTo']({center:[T.lng,T.lat],zoom:Math.min(19,z),duration:420})}
let drag=null;
function drawFrame(){if(!map||!frameEl)return;const m=mpp(),d=drag||{l:0,r:0,t:0,b:0},W=T.w/m,H_=T.h/m,L=-W/2+d.l,Rr=W/2+d.r,Tp=-H_/2+d.t,Bt=H_/2+d.b,w=Rr-L,h=Bt-Tp;frameEl.style.cssText=`margin:${Tp}px 0 0 ${L}px;width:${w}px;height:${h}px`;
 const wm=w*m,hm=h*m,nx=Math.max(1,Math.ceil(mmOf(wm)/PLATE-1e-6)),ny=Math.max(1,Math.ceil(mmOf(hm)/PLATE-1e-6));let g='';for(let i=1;i<nx;i++)g+=`<s style="--a:0deg;left:${i/nx*100}%;top:0;bottom:0;width:1.5px"></s>`;for(let i=1;i<ny;i++)g+=`<s style="--a:90deg;top:${i/ny*100}%;left:0;right:0;height:1.5px"></s>`;
 frameEl.classList.toggle('tiny',Math.min(w,h)<64&&!drag);frameEl.querySelector('i').innerHTML=g;frameEl.querySelector('b').textContent=`${fmtN(wm)} × ${fmtN(hm)} מ׳`}
function handles(){frameEl.innerHTML='<i></i>'+[['n','הגבול העליון'],['s','הגבול התחתון'],['e','הגבול הימני'],['w','הגבול השמאלי'],['ne','הפינה הימנית העליונה'],['nw','הפינה השמאלית העליונה'],['se','הפינה הימנית התחתונה'],['sw','הפינה השמאלית התחתונה']].map(h=>`<u class="h-${h[0]}" data-h="${h[0]}" tabindex="0" role="slider" aria-valuetext="" aria-label="${h[1]}. חיצים מזיזים אותו"></u>`).join('')+'<b dir="rtl"></b>';
 const stop=e=>{e.stopPropagation()};['mousedown','touchstart','wheel','dblclick'].forEach(n=>frameEl.querySelectorAll('u').forEach(u=>u.addEventListener(n,n==='wheel'?()=>{}:stop,{passive:true})));
 /* the border clicks onto whole plates, so a frame a hair too wide does not cost another part */
 const lim=(k,dx,dy,snap)=>{const m=mpp(),d={l:0,r:0,t:0,b:0},cl=(v,cur)=>{let z=Math.max(MINM,Math.min(MAXM,cur+v*m));const P=PLATE*T.scale/1000,n=Math.round(z/P);if(snap&&n>=1&&n*P<=MAXM&&Math.abs(z-n*P)/m<8)z=n*P;return (z-cur)/m};if(k.includes('e'))d.r=cl(dx,T.w);if(k.includes('w'))d.l=-cl(-dx,T.w);if(k.includes('s'))d.b=cl(dy,T.h);if(k.includes('n'))d.t=-cl(-dy,T.h);return d};
 const done=()=>{const d=drag,m=mpp();drag=null;if(!d||!(d.l||d.r||d.t||d.b)){drawFrame();return}const c=map.project(map.getCenter()),q=map.unproject([c.x+(d.l+d.r)/2,c.y+(d.t+d.b)/2]);const r1=(v,o,ch)=>ch?Math.floor(v*10+.01)/10:o;T.w=r1(T.w+(d.r-d.l)*m,T.w,d.l||d.r);T.h=r1(T.h+(d.b-d.t)*m,T.h,d.t||d.b);T.lng=q.lng;T.lat=q.lat;T.B=null;fitZoom(false);H.get('render')()};
 frameEl.querySelectorAll('u').forEach(u=>{let s0=null;u.addEventListener('pointerdown',e=>{if(e.button)return;e.stopPropagation();e.preventDefault();s0=[e.clientX,e.clientY];u.setPointerCapture(e.pointerId)});
  u.addEventListener('pointermove',e=>{if(!s0)return;e.stopPropagation();drag=lim(u.dataset.h,e.clientX-s0[0],e.clientY-s0[1],true);drawFrame()});
  ['pointerup','pointercancel'].forEach(n=>u.addEventListener(n,e=>{if(!s0)return;s0=null;done()}));
  u.addEventListener('keydown',e=>{const v={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!v)return;e.preventDefault();e.stopPropagation();const p=10/mpp(),k=u.dataset.h;drag=lim(k,v[0]*p,v[1]*p);done();const n=frameEl.querySelector(`[data-h=${k}]`);n&&n.focus()})})}
function skin(){try{const st=map.getStyle();st.layers.forEach(l=>{if(l.type==='background')map.setPaintProperty(l.id,'background-color','#F6F3EF');if(l.type==='fill'&&/water/.test(l.id))map.setPaintProperty(l.id,'fill-color','#D5DFE3');if(l.type==='fill'&&/building/.test(l.id)){map.setPaintProperty(l.id,'fill-color','#D3CAC1');map.setPaintProperty(l.id,'fill-outline-color','#B9AEA4')}
  if(l.type==='symbol'&&l.layout&&l.layout['text-field']&&/name/.test(JSON.stringify(l.layout['text-field'])))map.setLayoutProperty(l.id,'text-field',['coalesce',['get','name:he'],['get','name'],''])})}catch(e){console.warn(e)}}
function mountMap(box){if(!box)return;
 if(!mapEl){mapEl=document.createElement('div');mapEl.className='smap';mapEl.setAttribute('role','application');mapEl.setAttribute('aria-label','מפת ישראל. גוררים את המפה מתחת למסגרת')}
 if(mapEl.parentNode!==box){box.innerHTML='';box.appendChild(mapEl);if(map){map.resize();fitZoom();drawFrame()}}
 if(map||mapEl.dataset.wait)return;mapEl.dataset.wait='1';mapEl.innerHTML='<div class="smsg">טוענים את המפה…</div>';
 lib().then(()=>{mapEl.innerHTML='';try{if(maplibregl.getRTLTextPluginStatus&&maplibregl.getRTLTextPluginStatus()==='unavailable')maplibregl.setRTLTextPlugin(RTL,true).catch(()=>{})}catch(_){}
  map=new maplibregl.Map({container:mapEl,style:STYLE,center:[T.lng,T.lat],zoom:15,bearing:T.bearing,minZoom:6.6,maxZoom:19,maxBounds:[[BOX[0]-.9,BOX[1]-.4],[BOX[2]+.9,BOX[3]+.4]],pitchWithRotate:false,touchPitch:false,maxPitch:0,attributionControl:false});
  map.addControl(new maplibregl.AttributionControl({compact:false}),'bottom-left');map.addControl(new maplibregl.NavigationControl({visualizePitch:false}),'top-left');
  frameEl=document.createElement('div');frameEl.className='sfr';handles();map.getCanvasContainer().appendChild(frameEl);map.resize();fitZoom();drawFrame();
  map.on('style.load',skin);map.on('move',drawFrame);map.on('resize',()=>{fitZoom();drawFrame()});
  map.on('moveend',e=>{const c=map.getCenter();const mv=Math.hypot(c.lng-T.lng,c.lat-T.lat)>1e-7||Math.abs(map.getBearing()-T.bearing)>.01;T.lng=c.lng;T.lat=c.lat;T.bearing=map.getBearing();if(mv){T.B=null;if(e.originalEvent){near();T.q='';const i=document.getElementById('sq');if(i&&document.activeElement!==i)i.value=''}line()}});
  delete mapEl.dataset.wait}).catch(()=>{delete mapEl.dataset.wait;mapEl.innerHTML='<div class="smsg"><span>המפה לא נטענה.<br><button class="lnk" data-smap="1">לנסות שוב</button></span></div>'})}
/* שם המקום, כדי שלהזמנה יהיה שם כשגוררים את המפה */
let nt=0,nn=0;function near(){T.name='המקום שנבחר';const n=++nn;clearTimeout(nt);nt=setTimeout(async()=>{try{const r=await fetch(`${REV}?lang=default&lon=${T.lng.toFixed(5)}&lat=${T.lat.toFixed(5)}`);if(!r.ok)return;const f=(await r.json()).features[0],p=f&&f.properties;if(n!==nn||!p)return;const c=p.city||p.locality||p.county||p.name||'',d=p.district&&p.district!==c?p.district:'';T.name=[d,c].filter(Boolean).join(', ')||T.name;cap()}catch(_){/* השם לא חובה */}},500)}
function line(){cap()}
function moveTo(lng,lat,name){nn++;T.lng=lng;T.lat=lat;T.name=name;T.B=null;T.hits=null;if(map){fitZoom(true)}}

/* ---------- חיפוש כתובת ---------- */
let qt=0,qn=0;
function search(v){clearTimeout(qt);T.q=v;const n=++qn;if(v.trim().length<3){T.hits=null;hits();return}
 qt=setTimeout(async()=>{try{const r=await fetch(GEO+'?limit=7&lang=default&bbox='+BOX.join(',')+'&q='+encodeURIComponent(v.trim()));if(!r.ok)throw 0;const j=await r.json();if(n!==qn)return;
  T.hits=(j.features||[]).map(f=>{const p=f.properties,st=[p.street,p.housenumber].filter(Boolean).join(' ');return {cc:p.countrycode,t:p.name||st||'',s:[p.name&&st,p.district||p.locality,p.city].filter((x,i,L)=>x&&x!==p.name&&L.indexOf(x)===i).join(', '),c:f.geometry.coordinates,z:['city','county'].includes(p.type)}}).filter(h=>h.t&&['IL','PS'].includes(h.cc)).filter((h,i,L)=>L.findIndex(x=>x.t===h.t&&x.s===h.s)===i).slice(0,5);}catch(_){if(n!==qn)return;T.hits='err'}hits()},450)}
function hits(){const b=document.getElementById('shits');if(!b)return;b.hidden=!T.hits;b.innerHTML=!T.hits?'':T.hits==='err'?'<button disabled>החיפוש לא זמין כרגע. אפשר לגרור את המפה.</button>':T.hits.length?T.hits.map((h,i)=>`<button data-shit="${i}">${esc(h.t)}${h.s?` <small>· ${esc(h.s)}</small>`:''}</button>`).join(''):'<button disabled>לא נמצא מקום כזה. אפשר לנסות שם רחוב ועיר.</button>'}

/* ---------- בניית המודל ---------- */
const cache={};let tpl=null;
async function tile(t){const k=t.join('/');if(cache[k])return cache[k];if(!tpl){const r=await fetch(TJ);if(!r.ok)throw new Error('tiles');tpl=(await r.json()).tiles[0]}
 const r=await fetch(tpl.replace('{z}',t[0]).replace('{x}',t[1]).replace('{y}',t[2]));if(r.status===404||r.status===204)return cache[k]={b:[],r:[]};if(!r.ok)throw new Error('tiles');let u=new Uint8Array(await r.arrayBuffer());if(u[0]===31&&u[1]===139)u=fflate.gunzipSync(u);return cache[k]=u.length?{b:G.readTile(u,'building'),r:G.readTile(u,'transportation',2)}:{b:[],r:[]}}
const regC={};
async function register(fr){const L=G.tilesFor(fr,hx()+30,15,hy()+30),R=await Promise.all(L.map(async t=>{const k=t.join('/');if(regC[k])return regC[k];const ac=new AbortController(),to=setTimeout(()=>ac.abort(),20000);try{const r=await fetch(REG+k+'.geojson',{signal:ac.signal,credentials:'omit'});if(!r.ok)throw new Error('register '+r.status);return regC[k]=(await r.json()).features||[]}finally{clearTimeout(to)}}));return [].concat(...R)}
async function cityLoad(){T.cityErr=false;T.cityN=0;T.city=null;const q=[[-hx(),-hy()],[hx(),-hy()],[hx(),hy()],[-hx(),hy()]].map(p=>T.fr.from(p[0],p[1])),b=[Math.min(...q.map(p=>p[0])),Math.min(...q.map(p=>p[1])),Math.max(...q.map(p=>p[0])),Math.max(...q.map(p=>p[1]))],hit=c=>b[0]<c.box[2]&&b[2]>c.box[0]&&b[1]<c.box[3]&&b[3]>c.box[1];
 T.B.forEach(x=>x.city=null);const C=hit(TLV)?TLV:hit(BR7)?BR7:null;if(!C)return;const ac=new AbortController(),to=setTimeout(()=>ac.abort(),25000);
 try{let P=[],D=[];if(C===TLV){for(let o=0;o<12000;o+=2000){const r=await fetch(`${C.url}?f=geojson&inSR=4326&outSR=4326&geometryType=esriGeometryEnvelope&geometry=${b.map(v=>v.toFixed(6)).join()}&spatialRel=esriSpatialRelIntersects&outFields=ms_komot,gova_simplex_2019,dsm_mean,t_sug_mivne&geometryPrecision=7&orderByFields=oid_mivne&resultOffset=${o}&resultRecordCount=2000`,{signal:ac.signal,credentials:'omit'});if(!r.ok)throw new Error('tlv '+r.status);const f=(await r.json()).features;if(!f)throw new Error('tlv');
    f.forEach(x=>{const p=x.properties,g=x.geometry;if(!g||/ארעי|אוטובוס|בבנייה/.test(p.t_sug_mivne||''))return;const top=+p.gova_simplex_2019||0,n=+p.ms_komot||0;let h=+p.dsm_mean||0; /* הממוצע של פני הגג. הגובה המרבי כולל חדר מדרגות ומתקנים, וגוש שטוח בגובה הזה יוצא גבוה מדי */
     if(h<2&&!n)return;const odd=n>0&&(h<2.2*n||h>6.5*n+3);if(odd)h=0;(g.type==='Polygon'?[g.coordinates]:g.coordinates).forEach(c=>P.push({r:c[0],h:h>=2?Math.round(h*10)/10:0,f:n,odd,m:Math.round((+p.dsm_mean||0)*10)/10,top:Math.round(top*10)/10}))});if(f.length<2000)break}}
  else{if(!C.rows){const r=await fetch(C.url,{signal:ac.signal,credentials:'omit'});if(!r.ok)throw new Error('br7 '+r.status);const L=(await r.text()).split(/\r?\n/),H_=L[0].split(','),k=['floors','lat','lon'].map(n=>H_.length-H_.indexOf(n));if(H_.indexOf('floors')<0)throw new Error('br7');C.rows=L.slice(1).map(l=>{const c=l.split(','),n=c.length;return {f:+c[n-k[0]]||0,p:[+c[n-k[2]],+c[n-k[1]]],h:0}}).filter(d=>d.f>0&&d.p[0])}
   D=C.rows.filter(d=>d.p[0]>b[0]&&d.p[0]<b[2]&&d.p[1]>b[1]&&d.p[1]<b[3])}
  T.cityN=G.city(T.B,P,D,T.fr);T.city=C}catch(e){console.warn(e);T.cityErr=C.name}finally{clearTimeout(to)}}
async function regLoad(){T.regErr=false;let f=[];try{f=await register(T.fr)}catch(e){console.warn(e);T.regErr=true}G.floors(T.B,f,T.fr);guess();recall()}
/* מבנה בלי נתון מקבל בינתיים את החציון של המבנים הסמוכים, ותמיד מסומן לאימות */
function guess(){const ok=T.B.filter(b=>['city','reg','osm'].includes(src0(b)));T.B.forEach(b=>{if(b.small){b.g=1;return}const n=ok.map(x=>[Math.hypot(x.c[0]-b.c[0],x.c[1]-b.c[1]),val0(x)]).filter(x=>x[0]<150).sort((x,y)=>x[0]-y[0]).slice(0,5).map(x=>x[1]).sort((x,y)=>x-y);b.gN=n.length;b.g=n.length?n[n.length>>1]:3})}
/* בים התיכון ובאילת אין צורך בעומק המים. בעמק הירדן, בכנרת ובים המלח הקרקע עצמה מתחת לגובה פני הים */
async function dem(fr){const z=13,LOW=T.lng>35.17&&T.lat>29.75?-500:0,L=G.tilesFor(fr,hx()*1.1+20,z,hy()*1.1+20),x0=Math.min(...L.map(t=>t[1])),x1=Math.max(...L.map(t=>t[1])),y0=Math.min(...L.map(t=>t[2])),y1=Math.max(...L.map(t=>t[2])),w=(x1-x0+1)*256,h=(y1-y0+1)*256,c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});
 await Promise.all(L.map(t=>new Promise((ok,no)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>{g.drawImage(i,(t[1]-x0)*256,(t[2]-y0)*256);ok()};i.onerror=()=>no(new Error('dem'));i.src=DEM+t.join('/')+'.png'})));
 const d=g.getImageData(0,0,w,h).data,H_=new Float32Array(w*h);for(let i=0;i<H_.length;i++)H_[i]=Math.max(LOW,d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768);return G.heightGrid(H_,z,x0,y0,w,h)}
const tri=(o,h)=>THREE.ShapeUtils.triangulateShape(o.map(p=>new THREE.Vector2(p[0],p[1])),h.map(r=>r.map(p=>new THREE.Vector2(p[0],p[1]))));
async function load(){if(T.busy)return;T.busy='מביאים את המבנים…';T.err='';H.get('render')();
 try{const fr=G.frame(T.lng,T.lat,T.bearing),L=G.tilesFor(fr,hx(),14,hy()),raw=await Promise.all(L.map(t=>tile(t).then(f=>({t,f}))));
  T.B=G.buildings(raw.map(x=>({t:x.t,feats:x.f.b})),fr,hx(),T.scale,hy());T.R=G.roads(raw.map(x=>({t:x.t,feats:x.f.r})),fr);T.fr=fr;T.sel=null;
  T.B.forEach(b=>{b.fl=null;b.hm=null;b.win=null;b.off=false});T.busy='בודקים גבהים ומספרי קומות…';H.get('render')();await cityLoad();await regLoad();T.hAt=null;T.demErr=false;
  {T.busy='מביאים את הטופוגרפיה…';H.get('render')();try{T.hAt=await dem(fr)}catch(e){T.demErr=true;T.topo=false}}
  T.busy='';T.ver++;T.an=null;if(!T.B.length){T.err='אין כאן מבנים במפה. כדאי להזיז את המסגרת.';H.get('render')();return}
  H.go('b_model')}catch(e){console.error(e);T.busy='';T.err='המידע לא הגיע מהמפה. כדאי לבדוק את החיבור ולנסות שוב.';H.get('render')()}}
/* מאיפה מספר הקומות. reg: רישום ממשלתי, מבנה עיקרי יחיד במגרש. osm: מפה. כל השאר דורש אימות */
const cityF=b=>b.city.f?b.city.f:Math.max(1,Math.round(b.city.h/FLOOR));
const osmF=b=>b.lv||Math.max(1,Math.round(b.height/FLOOR));
function src0(b){if(b.city)return b.city.odd?'cdiff':'city';const one=b.reg&&b.regN===1&&!b.small;if(one&&b.known&&Math.abs(osmF(b)-b.reg)>1)return 'diff';if(one)return 'reg';if(b.known)return 'osm';if(b.reg&&!b.small)return 'multi';return 'none'}
function val0(b){const s=src0(b);return s==='city'||s==='cdiff'?cityF(b):s==='osm'?osmF(b):s==='none'?b.g:b.reg}
const srcOf=b=>b.fl!==null||b.hm?'me':src0(b),flOf=b=>b.fl!==null?b.fl:b.dr||val0(b),hOf=b=>b.hm?b.hm:srcOf(b)==='city'&&b.city.h?b.city.h:srcOf(b)==='osm'&&!b.lv?b.height:flOf(b)*FLOOR,real=b=>!!b.hm||srcOf(b)==='city'&&!!b.city.h||srcOf(b)==='osm'&&!b.lv,open_=b=>!b.off&&['diff','cdiff','multi','none'].includes(srcOf(b)),opens=()=>T.B.filter(open_);
const SRC={me:'אישור ידני',city:'מידע עירוני',reg:'רישום ממשלתי',osm:'מפה פתוחה'};
const F=n=>n>1?n+' קומות':'קומה אחת';
function why(b){const s=srcOf(b);return s==='me'?(b.hm?'הגובה הוזן ידנית':'מספר הקומות אושר ידנית'):s==='city'?`לפי ${T.city?T.city.name:'העירייה'}${b.city.h?`. זה הגובה הממוצע של הגג${b.city.top-b.city.h>1?`, והנקודה הגבוהה ב-${cm(b.city.top)} מ׳`:''}`:''}`:s==='cdiff'?`בעירייה רשומות ${F(b.city.f)}, אבל הגובה שנמדד הוא ${cm(b.city.m)} מ׳. ייתכן שהבניין השתנה`:s==='reg'?'לפי הרישום הממשלתי':s==='osm'?'לפי מפת OpenStreetMap':s==='diff'?`ברישום הממשלתי ${F(b.reg)}, ובמפה ${F(osmF(b))}`:s==='multi'?`במגרש כמה מבנים, ולגבוה בהם ${F(b.reg)}`:b.small?'מבנה קטן בלי נתון':b.gN?'אין נתון. המספר משוער לפי המבנים הסמוכים':'אין נתון, גם לא על המבנים הסמוכים. 3 קומות הן ברירת מחדל בלבד'}
/* מבנה שנחתך בגבול בין שני אריחי מפה מגיע בשני חלקים חופפים (grp): סופרים ועורכים אותו כמבנה אחד */
const mates=b=>T.B.filter(x=>x.grp===b.grp),cnt=L=>new Set(L.map(b=>b.grp)).size;
function setF(b,n){mates(b).forEach(x=>{x.fl=n;x.hm=null;keep(x)})}
function setH(b,h){mates(b).forEach(x=>{x.hm=h;if(x.fl===null)x.fl=flOf(x);keep(x)})}
function next(from){const o=opens();if(!o.length){T.sel=null;return}const c=from?from.c:[0,0];T.sel=o.reduce((a,b)=>Math.hypot(b.c[0]-c[0],b.c[1]-c[1])<Math.hypot(a.c[0]-c[0],a.c[1]-c[1])?b:a).id}
/* אישורים נשמרים לפי מקום, כדי ששינוי במסגרת או בקנה המידה לא ימחק אותם */
const mem=[];function keep(b){const q=T.fr.from(b.c[0],b.c[1]);const i=mem.findIndex(m=>Math.hypot(m[0]-q[0],m[1]-q[1])<2e-6);if(i>=0)mem.splice(i,1);mem.push([q[0],q[1],b.fl,b.hm])}
function recall(){mem.forEach(m=>{const c=T.fr.to(m[0],m[1]),b=T.B.find(b=>G.inRing(c,b.o));if(b){b.fl=m[2];b.hm=m[3]||null}});winBind()}
const street=b=>{const q=T.fr.from(b.c[0],b.c[1]);return 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+q[1].toFixed(6)+','+q[0].toFixed(6)},gmap=(lng,lat)=>'https://www.google.com/maps/search/?api=1&query='+lat.toFixed(6)+','+lng.toFixed(6);
/* ---------- חלונות ----------
   אין בארץ מקור פתוח של חלונות, ולכן הם מגיעים רק ממה שסופרים ומודדים: חזית, כמה בקומה, מידות ואדן. מה שלא מולא נשאר קיר חלק */
const wins=[],mid=(b,i)=>{const a=b.o[i],c=b.o[(i+1)%b.o.length];return [(a[0]+c[0])/2,(a[1]+c[1])/2,Math.hypot(c[0]-a[0],c[1]-a[1])]};
const winKey=b=>b.win?Object.keys(b.win).map(i=>i+':'+Object.values(b.win[i]).join('/')).join(';'):'',fhOf=b=>hOf(b)/flOf(b);
function winOpt(b){if(!b.win||T.scale>500)return null;const on={};let n=0;Object.keys(b.win).forEach(i=>{const m=mid(b,+i);if(!G.winBad(m[2],fhOf(b),b.win[i],T.scale)){on[i]=b.win[i];n++}});return n?{on,floors:flOf(b),fh:fhOf(b),d:Math.min(.6*T.scale/1000,G.width(b.o)*.2)}:null}
function winSave(b,i,p){const m=mid(b,i),q=T.fr.from(m[0],m[1]),k=wins.findIndex(w=>Math.hypot(w.q[0]-q[0],w.q[1]-q[1])<4e-6);if(k>=0)wins.splice(k,1);if(p)wins.push({q,p});b.win=b.win||{};if(p)b.win[i]=p;else delete b.win[i];if(!Object.keys(b.win).length)b.win=null}
function winBind(){wins.forEach(w=>{const c=T.fr.to(w.q[0],w.q[1]);let best=null,d=1.2;T.B.forEach(b=>b.o.forEach((_,i)=>{const m=mid(b,i),e=Math.hypot(m[0]-c[0],m[1]-c[1]);if(e<d){d=e;best=[b,i]}}));if(best){const [b,i]=best;b.win=b.win||{};b.win[i]=w.p}})}
const DIR=['צפונית','צפון-מזרחית','מזרחית','דרום-מזרחית','דרומית','דרום-מערבית','מערבית','צפון-מערבית'];
function face(b,i){const a=b.o[i],c=b.o[(i+1)%b.o.length],az=Math.atan2(c[1]-a[1],-(c[0]-a[0]))*180/Math.PI+T.bearing;return DIR[Math.round(((az%360)+360)%360/45)%8]}
const rimEdge=(b,i)=>{const a=b.o[i],c=b.o[(i+1)%b.o.length],e=.02;return Math.abs(a[0]-c[0])<e&&Math.abs(Math.abs(a[0])-hx())<e||Math.abs(a[1]-c[1])<e&&Math.abs(Math.abs(a[1])-hy())<e}; /* צד שנוצר מהחיתוך של המסגרת אינו חזית */
const walls=b=>b.o.map((_,i)=>i).filter(i=>!rimEdge(b,i)&&mid(b,i)[2]>=Math.max(2,4*T.scale/1000));
function winHTML(b){const L=walls(b);if(!L.length)return '';const any=b.win&&Object.keys(b.win).length;if(T.scale>500)return `<p class="sub swn">חלונות אפשר להוסיף עד 1:500. ב-1:${fmtN(T.scale)} חלון של 1.2 מ׳ יוצא ${cm(1200/T.scale)} מ״מ, ולא רואים אותו בהדפסה.</p>`;
 if(!T.wo)return `<button class="lnk swo" data-swo="1">${any?'עריכת החלונות':'הוספת חלונות'}</button>`;
 if(!L.includes(T.we))T.we=L.reduce((a,i)=>mid(b,i)[2]>mid(b,a)[2]?i:a);const xs=b.o.map(p=>p[0]),ys=b.o.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),k=Math.min(250/(x1-x0||1),96/(y1-y0||1)),X=p=>[((p[0]-x0)*k+20).toFixed(1),((y1-p[1])*k+12).toFixed(1)],w=(x1-x0)*k+40,h=(y1-y0)*k+24;
 const cur=b.win&&b.win[T.we],f=T.wf,len=mid(b,T.we)[2];
 return `<div class="swin"><b>חלונות</b><p>לוחצים על חזית, וממלאים לפי תמונה, ביקור או תוכנית של הבניין.</p>
 <svg viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" style="max-width:${w.toFixed(0)}px" role="group" aria-label="תוכנית המבנה"><path d="M${b.o.map(p=>X(p).join()).join('L')}Z" fill="#F3EFEB"/>${b.o.map((p,i)=>{const a=X(p),c=X(b.o[(i+1)%b.o.length]),on=i===T.we,can=L.includes(i);return `<path d="M${a.join()}L${c.join()}" stroke="${on?'#F26B38':b.win&&b.win[i]?'#1F1C1A':'#B5ABA0'}" stroke-width="${on?5:b.win&&b.win[i]?4:2.5}" stroke-linecap="round"/>${can?`<path d="M${a.join()}L${c.join()}" stroke="transparent" stroke-width="22" data-swe="${i}" tabindex="0" role="button" aria-pressed="${on}" aria-label="חזית ${face(b,i)}, ${cm(mid(b,i)[2])} מטר" style="cursor:pointer"/>`:''}`}).join('')}</svg>
 <p class="swf">חזית ${face(b,T.we)} · ${cm(len)} מ׳ · ${F(flOf(b))}</p>
 <div class="swg">${[['n','חלונות בקומה'],['w','רוחב חלון, מ׳'],['h','גובה חלון, מ׳'],['s','גובה האדן, מ׳']].map(([q,t])=>`<label>${t}<input data-swi="${q}" inputmode="decimal" autocomplete="off" value="${esc(f[q])}"></label>`).join('')}</div>
 ${T.we2?`<p class="sub" role="alert" style="color:#A63D14;margin:8px 0 0">${T.we2}</p>`:''}
 <div class="sact"><button class="sok" data-sws="1">${cur?'עדכון':'הוספה לחזית'}</button>${cur&&L.length>1?'<button class="lnk" data-swa="1">לכל החזיתות</button>':''}${cur?'<button class="lnk" data-swd="1">הסרה</button>':''}<button class="lnk" data-swo="0">סגירה</button></div></div>`}
function winRead(){const f=T.wf,v={};for(const k of ['n','w','h','s']){const x=String(f[k]).trim().replace(',','.');if(!/^\d+(\.\d+)?$/.test(x))return 'צריך למלא את ארבעת השדות במספרים';v[k]=+x}if(v.n<1||v.n>60||v.n%1)return 'מספר החלונות צריך להיות שלם, מ-1 עד 60';if(!v.w||!v.h)return 'רוחב וגובה החלון צריכים להיות גדולים מ-0';return v}
function winSay(b,i,v){const e=G.winBad(mid(b,i)[2],fhOf(b),v,T.scale);if(!e)return '';const mm=cm(e.v||0);return e.k==='w'||e.k==='h'?`ב-1:${T.scale} ${e.k==='w'?'רוחב':'גובה'} החלון יוצא ${mm} מ״מ, וצריך לפחות 1 מ״מ. קנה מידה של 1:${Math.floor(1000*(e.k==='w'?v.w:v.h)/10)*10||50} כבר יתאים.`:e.k==='gap'?`החלונות צפופים מדי: בין חלון לחלון ${e.v<=0?'לא נשאר קיר':`נשארים ${mm} מ״מ`}, וצריך לפחות 0.8 מ״מ.`:`האדן והחלון יחד גבוהים מהקומה, שגובהה ${cm(fhOf(b))} מ׳.`}
function winLoad(){const b=T.sel!==null&&T.B?T.B[T.sel]:null,c=b&&b.win&&b.win[T.we];T.we2='';if(c)T.wf={n:c.n,w:c.w,h:c.h,s:c.s}}
function build(){const key=[T.ver,T.topo,T.road].join();if(T.gk!==key){const c=Math.max(.8*T.scale/1000,Math.sqrt(T.w*T.h/160000));T.g=G.ground(T.fr,hx(),hy(),T.topo&&T.hAt?T.hAt:null,3*T.scale/1000,T.road?c:3*c,T.road?T.R:null,.6*T.scale/1000,.8*T.scale/1000);T.gk=key;T.B.forEach(b=>b.k=null)}
 T.B.forEach(b=>{const h=hOf(b),k=h+'|'+flOf(b)+'|'+winKey(b);if(b.k!==k){b.tris=G.block(b,h,T.g.at,tri,Math.max(1.5,1.6*T.scale/1000),winOpt(b));b.k=k}});return T.B.filter(b=>!b.off)}
const join=L=>{const o=new Float32Array(L.reduce((s,t)=>s+t.length,0));let i=0;L.forEach(t=>{o.set(t,i);i+=t.length});return o};
const volT=t=>{let v=0;for(let i=0;i<t.length;i+=9)v+=(t[i]*(t[i+4]*t[i+8]-t[i+5]*t[i+7])-t[i+1]*(t[i+3]*t[i+8]-t[i+5]*t[i+6])+t[i+2]*(t[i+3]*t[i+7]-t[i+4]*t[i+6]))/6;return Math.abs(v)};
function model(){const B=build();return {format:'site',units:'m',layers:[['קרקע',T.g.tris],['רחובות',T.g.road||new Float32Array(0)],['מבנים',join(B.map(b=>b.tris))]].filter(x=>x[1].length).map(([name,tris])=>({name,tris,vol:volT(tris),objects:name==='מבנים'?B.length:1,visible:true,each:name==='מבנים',one:name==='רחובות'}))}}
/* the blocks are closed by construction and walls thinner than 0.9 mm are left out, so no file check is needed: only size and volume */
function est(){build();const k=[T.gk,T.B.map(b=>b.off?'x':b.k).join()].join('|');if(T.ek!==k){let z=0,v=0;if(T.gvk!==T.gk){T.gv=volT(T.g.tris)+(T.g.road?volT(T.g.road):0);let m=0;const t=T.g.tris;for(let i=2;i<t.length;i+=3)if(t[i]>m)m=t[i];T.gz=m;T.gvk=T.gk}z=T.gz;v=T.gv;T.B.forEach(b=>{if(b.off)return;const t=b.tris;let top=0,bot=1e9;for(let i=2;i<t.length;i+=3){if(t[i]>top)top=t[i];if(t[i]<bot)bot=t[i]}z=Math.max(z,top);v+=volT(t)*Math.max(0,top-Math.max(bot+1.5,0))/(top-bot||1)});
  const S3=[T.w*1000,T.h*1000,z*1000];T.an={tris:0,size:S3,bb:{mn:[-S3[0]/2,-S3[1]/2,0],mx:[S3[0]/2,S3[1]/2,S3[2]],size:S3},vol:v*1e9,thick:[],topo:{open:0,flat:0,nonMan:0,degenerate:0,shells:1,holes:[],openSeg:new Float32Array(0),byLayer:{}}};T.ek=k}return MASSAEngine.estimate(T.an,T.scale,'PLA')}
const title=()=>`${T.name} 1:${T.scale}`;
function use(){est();const m=model(),a=S.a,o=[];let n=1;m.layers.forEach((l,i)=>{o.push('o '+({'קרקע':'ground','רחובות':'streets'}[l.name]||'buildings'));const t=l.tris;for(let k=0;k<t.length;k+=3)o.push('v '+t[k].toFixed(3)+' '+t[k+1].toFixed(3)+' '+t[k+2].toFixed(3));for(let k=0;k<t.length/9;k++,n+=3)o.push('f '+n+' '+(n+1)+' '+(n+2))});
 const buf=new TextEncoder().encode('# (c) OpenStreetMap contributors, ODbL. metres\n'+o.join('\n'));a.cropK=(a.cropK||0)+1;m.cropK=a.cropK;const keep=a.site&&a.site.key===T.ver?a.look:null;
 if(!T.an.skin)try{T.an.skin=MASSAEngine.skin(m,m.layers.map((_,i)=>i))}catch(e){console.error(e)}
 Object.assign(a,{file:T.name+' · 1:'+T.scale,size:buf.length,kind:'אתר',up:100,err:null,buf:buf.buffer,src:new Blob([buf]),server:false,parsing:false,model:m,model0:m,sel:m.layers.map((_,i)=>i),crop:null,base:null,cl:undefined,cropUI:false,crect:null,cshape:null,an:T.an,float:null,anErr:false,checked:true,shown:true,fix:null,fixed:null,fixManual:false,scale:T.scale,scaleSet:true,layersF:false,delStack:[],rot:0,rotC:null,ori:null,rotMan:false,rotKey:null,csel:[],clean:false,resume:null,plotMode:'whole',shape:null,rect:null,alts:[],shHist:{},ptSel:null,
  site:{key:T.ver,file:T.name+' · 1:'+T.scale,name:T.name,lng:+T.lng.toFixed(6),lat:+T.lat.toFixed(6),bearing:+T.bearing.toFixed(1),scale:T.scale,w:T.w,h:T.h,parts:partsN(),topo:T.topo&&!!T.hAt,roads:T.road,buildings:cnt(build()),guessed:cnt(opens())}});
 a.bkey=null;H.go('a_color')}

/* ---------- מסכים ---------- */
const sizeT=()=>`${cm(mmOf(T.w)/10)} × ${cm(mmOf(T.h)/10)} ס״מ`;
SC.b_lib=()=>({prog:[1,6],title:'איפה האתר?',body:`<div class="sfind"><input id="sq" type="search" placeholder="כתובת, שכונה או עיר" aria-label="חיפוש כתובת, שכונה או עיר בישראל" autocomplete="off" value="${esc(T.q)}"><div class="shits" id="shits" hidden></div></div>
 <div class="smob mobonly" id="smap"></div>
 <p class="sub" style="margin:2px 0 20px">גוררים את המפה לאתר, ואת גבולות המסגרת לגודל הרצוי.</p>
 <div class="sc-in"><label for="sscl">קנה מידה</label><span dir="ltr" class="sc-f">1 : <input id="sscl" inputmode="numeric" aria-label="קנה מידה, המספר אחרי 1:" value="${T.scale}" autocomplete="off"></span></div>
 ${T.scErr?`<p class="sub" role="alert" style="color:#A63D14;margin:8px 2px 0">${T.scErr}</p>`:''}
 <p class="sres" id="ssize">${sizeT()}<small>${partsT()}${partsN()>1?', לפי הקווים שבמסגרת':''}</small></p>
 ${T.err?`<div class="banner" role="alert" style="margin-top:14px">${T.err}</div>`:''}`,
 foot:`<button class="btn" data-sbuild="1" ${T.busy?'disabled':''}>${T.busy||(T.B&&T.B.length?'המשך למודל ←':'בניית המודל ←')}</button>`,side:['','','']});
SC.b_model=()=>{if(!T.B)return SC.b_lib();const B=build(),e=est(),un=cnt(opens()),off=cnt(T.B.filter(b=>b.off)),s=T.sel!==null?T.B[T.sel]:null;
 const step=(l,n,a)=>`<div class="sstep"><span><button class="r" data-${a}="-1" aria-label="קומה פחות" ${n<=1?'disabled':''}>−</button><b>${n>1?n+' קומות':'קומה אחת'}</b><button class="r" data-${a}="1" aria-label="קומה נוספת">+</button></span>${l}</div>`;
 return {prog:[2,6],title:title(),body:`<div class="smob mobonly" id="smod"></div>
 <p class="sres" style="margin-top:0">${fmtN(cnt(B))} מבנים<small>${e.size.map(v=>cm(v/10)).join(' × ')} ס״מ · ${partsN()>1?partsN()+' חלקים':'חלק אחד'}</small></p>
 ${T.regErr?'<div class="banner" role="alert" style="margin:14px 0 0">הרישום הממשלתי לא ענה, ולכן חסרים מספרי קומות. <button class="lnk" data-sreg="1">לנסות שוב</button></div>':''}
 ${T.cityErr?`<div class="banner" role="alert" style="margin:14px 0 0">המידע של ${T.cityErr} לא הגיע, ולכן הגבהים לפי מספר הקומות. <button class="lnk" data-sreg="1">לנסות שוב</button></div>`:''}
 ${s?`<div class="scard on"><b>${open_(s)?'כמה קומות יש כאן?':'המבנה שנבחר'}</b><p>${why(s)}</p>${step('<button class="lnk" data-soff="1">להסיר מהמודל</button>',flOf(s),'sfl')}<label class="shm">${real(s)?'גובה':'גובה משוער'}<span><input id="shm" inputmode="decimal" autocomplete="off" value="${cm(hOf(s))}" aria-label="גובה המבנה במטרים"> מ׳</span></label><div class="sact">${open_(s)?`<button class="sok" data-sok="1">${un>1?'אישור ולמבנה הבא':'אישור'}</button>`:''}<a class="lnk" href="${street(s)}" target="_blank" rel="noopener">מבט מהרחוב ↗</a><a class="lnk" href="${gmap(...T.fr.from(s.c[0],s.c[1]))}" target="_blank" rel="noopener">מפה ↗</a></div>${open_(s)?'':winHTML(s)}</div>`:''}
 ${un?s&&open_(s)?`<p class="sub" style="margin:0">${un>1?`נשארו ${fmtN(un)} לבדיקה`:'האחרון לבדיקה'}</p>`:`<div class="scard"><b>${un>1?`${fmtN(un)} מבנים לבדיקה`:'מבנה אחד לבדיקה'}</b><p>${un>1?'לא נמצא להם מספר קומות ודאי. הם':'לא נמצא לו מספר קומות ודאי. הוא'} בכתום.</p><div class="sact"><button class="sok" data-schk="1">${un>1?'בדיקה אחד אחד':'בדיקה'}</button></div>${un>3?`<div class="sall"><span>או אותו גובה לכולם</span><span class="sstep"><span><button class="r" data-sal="-1" aria-label="קומה פחות" ${T.all<=1?'disabled':''}>−</button><b>${F(T.all)}</b><button class="r" data-sal="1" aria-label="קומה נוספת">+</button></span><button class="lnk" data-salok="1">קביעה</button></span></div>`:''}</div>${un>cnt(B)*.5?'<p class="sub" style="margin:10px 0 0">באזור הזה חסר מידע רשמי על רוב המבנים. כדאי להשוות לתצלום או לביקור במקום.</p>':''}`:`<p class="sub" style="margin:14px 0 0;color:#1E6B3F">✓ לכל המבנים יש גובה או מספר קומות</p>`}
 ${s?'':'<p class="sub" style="margin:14px 0 0">לחיצה על מבנה במודל פותחת אותו לעריכה.</p>'}
 ${off?`<p class="sub" style="margin:10px 0 0">${off>1?`הוסרו ${off} מבנים`:'הוסר מבנה אחד'} · <button class="lnk" data-sback="1">החזרה</button></p>`:''}
 <div style="margin-top:20px">${T.hAt?`<button class="stog" data-stopo="1" aria-pressed="${T.topo}"><span>טופוגרפיה<small>${T.topo?`הפרש של כ-${fmtN(T.g.relief)} מ׳`:'קרקע שטוחה'}</small></span><i aria-hidden="true"></i></button>`:'<p class="sub">הטופוגרפיה לא נטענה, והקרקע שטוחה.</p>'}
 <button class="stog" data-sroad="1" aria-pressed="${T.road}"><span>רחובות<small>רוחב משוער</small></span><i aria-hidden="true"></i></button></div>
 <details class="ssrc" id="ssrc" ${T.srcO?'open':''}><summary>מקורות המידע</summary><dl><dt>מבנים ורחובות</dt><dd><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></dd>${T.city&&T.cityN?`<dt>${T.city===TLV?'גובה מדוד':'קומות'}</dt><dd><a href="${T.city.link}" target="_blank" rel="noopener">${T.city.name}, מידע פתוח</a></dd>`:''}<dt>קומות</dt><dd><a href="https://www.over.org.il" target="_blank" rel="noopener">גזטיר הנכסים של מפ״י, דרך גרסאות לעם</a></dd><dt>טופוגרפיה</dt><dd>Terrain Tiles</dd><dt>גובה קומה</dt><dd>3 מ׳, הערכה. לא בשימוש כשהגובה מדוד</dd><dt>חלונות</dt><dd>רק מה שממלאים כאן</dd></dl></details>`,
 foot:`<button class="btn" data-suse="1">המשך לצבע וטקסטורה ←</button>`,side:['','','']}};
function cap(){const c=document.querySelector('#dkB .dk-cap');if(!c||!['b_lib','b_model'].includes(S.scr))return;c.innerHTML=S.scr==='b_lib'?`<b>${esc(T.name)}</b>`:(()=>{const n=cnt(opens()),k=cnt(T.B.filter(b=>!b.off))-n;return `<span class="sleg"><i style="background:#fff"></i>גובה או קומות ידועים · ${fmtN(k)}</span>${n?`<span class="sleg"><i style="background:#F2A583"></i>לבדיקה · ${fmtN(n)}</span>`:''}<a class="scr" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>`})()}
function after(){if(S.scr!=='b_lib'&&S.scr!=='b_model')return;if(S.scr==='b_model'&&!T.B)S.scr='b_lib';const st=window.__dkStage&&window.__dkStage();
 if(window.__massaUser&&!window.__massaUser())return;
 if(S.scr==='b_lib'){const box=st||document.getElementById('smap');mountMap(box);cap();return}
 const box=st||document.getElementById('smod');if(!box)return;if(mapEl&&mapEl.parentNode===box){mapEl.remove()}
 const B=[{id:'g',tris:T.g.tris}].concat(T.g.road?[{id:'r',tris:T.g.road}]:[]).concat(build().map(b=>({id:b.id,tris:b.tris}))),look={g:{hex:'#DDD5CC',tex:'smooth'},r:{hex:'#B5ABA0',tex:'smooth'}},names={};T.B.forEach(b=>{look[b.id]={hex:T.sel===b.id?'#F26B38':open_(b)?'#F2A583':'#FBF9F6',tex:'smooth'};names[b.id]=(real(b)?cm(hOf(b))+' מ׳':F(flOf(b)))+' · '+(SRC[srcOf(b)]||'לבדיקה')});
 try{M3.mountBodies(box,B,look,T.sel!==null?[T.sel]:[],id=>{T.sel=id===undefined?null:id;T.we=null;T.we2='';if(T.wo&&T.sel!==null&&T.B[T.sel].win){T.we=+Object.keys(T.B[T.sel].win)[0];winLoad()}H.get('render')()},'site'+T.ek,{cell:20*T.scale/1000,outline:true,accent:0x1F1C1A,skip:['g','r'],names,keep:'site'+T.ver,fitAll:true})}catch(e){console.error(e);box.innerHTML='<div class="smsg">התצוגה התלת-ממדית לא זמינה בדפדפן הזה</div>'}cap()}
const r0=H.get('render');H.set('render',function(){r0();after()});

let st=0;
function setScale(v){const n=+v;if(!v)return;if(!/^\d+$/.test(v)||n<50||n>10000){T.scErr='צריך מספר בין 50 ל-10,000';H.get('render')();return}if(n===T.scale&&!T.scErr)return;T.scErr='';T.scale=n;T.B=null;drawFrame();H.get('render')()}
document.addEventListener('input',e=>{if(e.target.id==='sq')search(e.target.value);if(e.target.id==='sscl'){clearTimeout(st);const v=e.target.value.trim();st=setTimeout(()=>setScale(v),500)}});
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.swi;if(k)T.wf[k]=e.target.value});
document.addEventListener('keydown',e=>{const d=e.target.dataset||{};if(d.swe!==undefined&&(e.key==='Enter'||e.key===' ')){e.preventDefault();T.we=+d.swe;winLoad();H.get('render')()}if((d.swi||e.target.id==='shm')&&e.key==='Enter'){e.preventDefault();if(d.swi){const q=document.querySelectorAll('[data-sws]');q.length&&[...q].find(x=>x.offsetParent).click()}else e.target.blur()}});
document.addEventListener('change',e=>{if(e.target.id==='shm'&&T.sel!==null){const v=+e.target.value.trim().replace(',','.'),b=T.B[T.sel];if(!(v>=2&&v<=300)){S.toast='גובה בין 2 ל-300 מטר';H.get('render')();return}if(Math.abs(v-hOf(b))>.04)setH(b,Math.round(v*10)/10);H.get('render')();return}if(e.target.id==='sscl'){clearTimeout(st);setScale(e.target.value.trim())}});
document.addEventListener('keydown',e=>{if(e.target.id==='sq'&&e.key==='Enter'&&Array.isArray(T.hits)&&T.hits[0]){e.preventDefault();pick(0)}});
function pick(i){const h=T.hits[i];T.q=h.t;moveTo(h.c[0],h.c[1],h.t);H.get('render')()}
document.addEventListener('click',e=>{const t=e.target.closest('[data-shit],[data-sbuild],[data-smap],[data-sfl],[data-schk],[data-sok],[data-sreg],[data-soff],[data-sback],[data-stopo],[data-sroad],[data-suse],[data-swo],[data-swe],[data-sws],[data-swd],[data-swa],[data-sal],[data-salok]');if(!t)return;const d=t.dataset,R=()=>H.get('render')();e.stopPropagation();
 if(d.shit)pick(+d.shit);
 else if(d.smap){mountMap(mapEl.parentNode)}
 else if(d.sbuild){T.B&&T.B.length?H.go('b_model'):load()}
 else if(d.sfl){const b=T.B[T.sel];const n=Math.max(1,Math.min(60,flOf(b)+ +d.sfl));if(open_(b))mates(b).forEach(x=>x.dr=n);else setF(b,n);R()}
 else if(d.schk){next(T.sel!==null?T.B[T.sel]:null);R();see()}
 else if(d.sal){T.all=Math.max(1,Math.min(60,T.all+ +d.sal));R()}
 else if(d.salok){opens().forEach(b=>{b.fl=T.all;keep(b)});T.sel=null;S.toast='נקבע לכל המבנים שלא היה להם מידע';R()}
 else if(d.sok){const b=T.B[T.sel];setF(b,flOf(b));next(b);R();see()}
 else if(d.sreg){t.textContent='בודקים…';(T.cityErr?cityLoad():Promise.resolve()).then(regLoad).then(R)}
 else if(d.swo){T.wo=d.swo==='1';T.we2='';T.we=null;if(T.wo){const b=T.B[T.sel];if(b.win)T.we=+Object.keys(b.win)[0];winLoad()}R()}
 else if(d.swe!==undefined){T.we=+d.swe;winLoad();R()}
 else if(d.sws){const b=T.B[T.sel],v=winRead();T.we2=typeof v==='string'?v:winSay(b,T.we,v);if(!T.we2)winSave(b,T.we,v);R()}
 else if(d.swd){winSave(T.B[T.sel],T.we,null);R()}
 else if(d.swa){const b=T.B[T.sel],v=winRead();if(typeof v==='string'){T.we2=v;R();return}const gp=v.n/mid(b,T.we)[2];let k=0;walls(b).forEach(i=>{const p={...v,n:Math.max(1,Math.round(gp*mid(b,i)[2]))};if(!winSay(b,i,p)){winSave(b,i,p);k++}});T.we2='';S.toast=k<walls(b).length?'נוסף לחזיתות שיש בהן מקום':'נוסף לכל החזיתות, באותה צפיפות';R()}
 else if(d.soff){const b=T.B[T.sel],w=open_(b);mates(b).forEach(x=>x.off=true);if(w)next(b);else T.sel=null;R();if(w)see()}
 else if(d.sback){T.B.forEach(b=>b.off=false);R()}
 else if(d.stopo){T.topo=!T.topo;R()}
 else if(d.sroad){T.road=!T.road;R()}
 else if(d.suse)use()},true);
window.__massaSite=T;
function see(){if(T.sel!==null&&window.M3&&M3.focusBody)M3.focusBody(T.sel)}
document.addEventListener('toggle',e=>{if(e.target.id==='ssrc')T.srcO=e.target.open},true);
if(S.scr==='b_lib')H.get('render')();
})();
