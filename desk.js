/* מסה | MASSA — האתר במחשב (מסך רחב).
   A: פאנל צר עם השלבים (אותם מסכים של הטלפון). B: אזור רחב עם משטח ההדפסה והמודל.
   סטודנט חדש (לא מחובר ובלי קובץ) רואה דף פתיחה: גוררים קובץ על המשטח.
   פועל רק באתר האמיתי (live.js) ורק במסך של 1100 פיקסלים ומעלה. */
(function(){
if(!window.MASSA_LIVE||!window.MASSA_HOOK)return;
const H=window.MASSA_HOOK,S=H.S,esc=H.esc,mq=matchMedia('(min-width:1100px)');
const UNIT=m=>(window.MASSAEngine&&MASSAEngine.UNIT_MM[m.units])||1;
const isUser=()=>!!(window.__massaUser&&window.__massaUser());
let on=false,root,A,B,phone,stage,vkey=null;

const css=`
body.desk{background:#F3F5F6;margin:0}
body.desk .wrap{display:none}
#dk{display:none}
body.desk #dk{display:grid;grid-template-rows:64px minmax(0,1fr);height:100vh;color:#1B2530;font-family:Heebo,system-ui,sans-serif}
.dk-top{display:flex;align-items:center;gap:28px;padding:0 28px;background:#fff;border-bottom:1.5px solid #1B2530}
.dk-logo{font-weight:800;font-size:20px;letter-spacing:-.2px;background:none;border:0;color:inherit;cursor:pointer;font-family:inherit;padding:0}
.dk-logo small{font-weight:500;font-size:13px;color:#5b6673;margin-inline-start:8px}
.dk-nav{display:flex;gap:4px;flex:1}
.dk-nav button,.dk-acc{font:inherit;font-size:15px;background:none;border:0;border-radius:8px;padding:8px 12px;color:#3d4753;cursor:pointer}
.dk-nav button[aria-current="page"]{color:#1B2530;font-weight:700;box-shadow:inset 0 -2px 0 #F26B38;border-radius:0}
.dk-nav button:hover,.dk-acc:hover{background:#EEF1F3}
.dk-main{display:grid;grid-template-columns:420px minmax(0,1fr);min-height:0}
#dk[data-mode="hero"] .dk-main{grid-template-columns:minmax(0,1fr)}
#dk[data-mode="hero"] #dkA{display:none}
#dkA{border-inline-end:1.5px solid #1B2530;background:#fff;min-height:0;display:flex}
#dkA .phone{max-width:none;width:100%;background:none;border-radius:0;padding:0;margin:0}
#dkA .screen{height:100%;max-height:none;min-height:0;border-radius:0}
#dkA .sbar,#dkA .nav,#dkA .top .ib[data-go="menu"]{display:none}
#dkA .top .logo{visibility:hidden}
#dkA .top:not(:has(.ib[data-back])){display:none}
#dkB{position:relative;min-width:0;min-height:0;display:flex;flex-direction:column}
.dk-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:32px;position:relative}
.dk-view{position:absolute;inset:0}
.dk-cap{display:flex;gap:18px;align-items:center;padding:12px 24px;border-top:1px solid #D5DBE0;background:#fff;font-size:14px;color:#3d4753;min-height:24px}
.dk-cap b{color:#1B2530}
.dk-fit{padding:3px 10px;border-radius:999px;font-size:13px;font-weight:700}
.dk-fit.ok{background:#E3F4EA;color:#0F6E3E}.dk-fit.no{background:#FFF1E8;color:#9A3A12}
/* משטח ההדפסה */
.plate{position:relative;width:min(560px,86%);aspect-ratio:1;max-height:72vh}
.plate-in{position:absolute;inset:0;border-radius:18px;background-color:#2D3237;background-image:linear-gradient(#454C53 1px,transparent 1px),linear-gradient(90deg,#454C53 1px,transparent 1px);background-size:10% 10%;background-position:-1px -1px;transform:perspective(1200px) rotateX(38deg);transform-origin:50% 60%;transition:transform .35s cubic-bezier(.2,.7,.2,1),box-shadow .2s}
.plate-dz{position:absolute;inset:18% 16%;border:2px dashed #F26B38;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#FCD8C6;text-align:center;font-size:16px;transform:perspective(1200px) rotateX(38deg);transform-origin:50% 60%;transition:transform .35s cubic-bezier(.2,.7,.2,1),background .2s;cursor:pointer;font-family:inherit;background:transparent}
.plate-dz b{font-size:20px;color:#fff;font-weight:700}
.plate-dz small{color:#BFC7CE;font-size:13px}
.plate-dz:focus-visible{outline:3px solid #2F6FED;outline-offset:4px}
#dk.drag .plate-in,#dk.drag .plate-dz{transform:perspective(1200px) rotateX(18deg)}
#dk.drag .plate-dz{background:rgba(242,107,56,.14);border-style:solid}
.dim{position:absolute;color:#2F6FED;font-size:13px;font-weight:700;display:flex;align-items:center;gap:8px;white-space:nowrap}
.dim i{flex:1;height:0;border-top:1.5px solid #2F6FED;position:relative;min-width:40px}
.dim i::before,.dim i::after{content:"";position:absolute;top:-6px;width:0;height:11px;border-inline-start:1.5px solid #2F6FED}
.dim i::before{inset-inline-start:0}.dim i::after{inset-inline-end:0}
.dim.w{inset-inline:6%;bottom:-6%}
.plate-st{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#fff;text-align:center;padding:0 18%}
.plate-st .bar{width:70%;height:6px;border-radius:3px;background:#454C53;overflow:hidden}
.plate-st .bar span{display:block;height:100%;background:#F26B38;transition:width .2s}
.plate-st .err{background:#fff;color:#1B2530;border-radius:12px;padding:14px 16px;font-size:14px;line-height:1.5}
/* דף פתיחה */
.hero{display:grid;grid-template-columns:minmax(320px,0.9fr) minmax(0,1.3fr);align-items:center;gap:40px;height:100%;padding:0 6vw;min-height:0}
.hero-tx{max-width:500px}
.hero h1{font-size:clamp(40px,4.2vw,60px);line-height:1.05;font-weight:800;letter-spacing:-1px;margin:0 0 18px}
.hero p.lead{font-size:19px;line-height:1.6;color:#3d4753;margin:0 0 26px;max-width:42ch}
.hero .cta{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:34px}
.btn-o{font:inherit;font-size:17px;font-weight:700;background:#F26B38;color:#fff;border:0;border-radius:12px;padding:14px 22px;cursor:pointer}
.btn-o:hover{background:#E05A28}
.btn-l{font:inherit;font-size:15px;background:none;border:0;color:#1B2530;text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:8px 4px}
.facts{list-style:none;margin:0;padding:0;border-top:1px solid #D5DBE0}
.facts li{display:grid;grid-template-columns:132px minmax(0,1fr);gap:12px;padding:12px 0;border-bottom:1px solid #D5DBE0;font-size:15px;line-height:1.5}
.facts li b{font-weight:700}
.facts li span{color:#3d4753}
.hero-pl{display:flex;align-items:center;justify-content:center;min-height:0;height:100%}
body.desk .btn-o:focus-visible,body.desk .btn-l:focus-visible,body.desk .dk-nav button:focus-visible,body.desk .dk-acc:focus-visible,body.desk .dk-logo:focus-visible{outline:3px solid #2F6FED;outline-offset:2px}
@media (prefers-reduced-motion:reduce){.plate-in,.plate-dz{transition:none}}
`;

function plateHTML(){const a=S.a;let st='';
 if(a.err)st=`<div class="plate-st"><div class="err" role="alert"><b>${esc(a.err.t)}</b><br>${a.err.m}<div style="margin-top:10px"><button class="btn-l" data-dkpick="1">בחירת קובץ אחר</button></div></div></div>`;
 else if(a.file&&(a.up<100||a.parsing||!a.model))st=`<div class="plate-st" aria-live="polite"><b style="font-size:18px">${esc(a.file)}</b><div class="bar"><span style="width:${a.up<100?a.up:100}%"></span></div><span style="color:#BFC7CE;font-size:14px">${a.up<100?'מעלים את הקובץ…':a.server?'הקובץ יעובד אצלנו':'קוראים את המודל…'}</span></div>`;
 return `<div class="plate"><div class="plate-in"></div>${st||`<button class="plate-dz" data-dkpick="1"><b>גררו לכאן את הקובץ</b><span>או לחצו לבחירה מהמחשב</span><small>Rhino · SketchUp · Revit · STL · OBJ · 3MF</small></button>`}<div class="dim w" aria-hidden="true"><i></i>256 מ״מ<i></i></div></div>`}

function heroHTML(){return `<section class="hero"><div class="hero-tx">
 <h1>מהקובץ שלך<br>לדגם על השולחן</h1>
 <p class="lead">גוררים את המודל על משטח ההדפסה, ורואים מיד באיזה גודל הוא ייצא. אחרי ההכנה במעבדה מקבלים מחיר סופי, ורק אז משלמים.</p>
 <div class="cta"><button class="btn-o" data-dkpick="1">בחירת קובץ</button><button class="btn-l" data-tab="b_lib">אין לך קובץ? בחרו אתר מהספרייה</button></div>
 <ul class="facts">
  <li><b>קבצים</b><span>Rhino, SketchUp ו-Revit כמו שהם, או STL, OBJ ו-3MF</span></li>
  <li><b>מחיר</b><span>הערכה מיידית, ומחיר סופי לאישור לפני התשלום</span></li>
  <li><b>מדפסת</b><span>Bambu Lab X2D, משטח 25.6 × 25.6 ס״מ, PLA מאט</span></li>
  <li><b>קבלה</b><span>איסוף בטכניון, בניין סגו, או משלוח</span></li>
 </ul></div><div class="hero-pl">${plateHTML()}</div></section>`}

function bb(model,sel){const mn=[1/0,1/0,1/0],mx=[-1/0,-1/0,-1/0];(sel&&sel.length?sel:model.layers.map((_,i)=>i)).forEach(i=>{const t=model.layers[i]&&model.layers[i].tris;if(!t)return;for(let j=0;j<t.length;j+=3)for(let d=0;d<3;d++){const v=t[j+d];if(v<mn[d])mn[d]=v;if(v>mx[d])mx[d]=v}});return isFinite(mn[0])?{mn,mx}:null}

function syncB(){const a=S.a;
 if(a.model&&!a.err&&window.M3){const f=UNIT(a.model),b=bb(a.model,a.sel);if(!b){vkey=null;B.innerHTML=`<div class="dk-stage">${plateHTML()}</div>`;return}
  const key=[a.file,a.scale,(a.sel||[]).join(','),a.model.layers.length].join('|');
  const mm=[0,1,2].map(d=>(b.mx[d]-b.mn[d])*f/a.scale),fits=mm[0]<=256&&mm[1]<=256&&mm[2]<=256;
  const cap=`<b>${esc(a.file)}</b><span>1:${a.scale}</span><span>בהדפסה: ${mm.map(v=>(v/10).toFixed(1)).join(' × ')} ס״מ</span><span class="dk-fit ${fits?'ok':'no'}">${fits?'נכנס במשטח':'גדול מהמשטח, יחולק לחלקים'}</span>`;
  if(key===vkey){const c=B.querySelector('.dk-cap');if(c)c.innerHTML=cap;return}
  vkey=key;B.innerHTML=`<div class="dk-stage"><div class="dk-view" id="dkv" role="img" aria-label="המודל על משטח ההדפסה"></div></div><div class="dk-cap">${cap}</div>`;
  const ov={f,seg:[],pts:[],key:'dk|'+key,bed:{w:256*a.scale,cx:(b.mn[0]+b.mx[0])/2*f,cy:(b.mn[1]+b.mx[1])/2*f,z:b.mn[2]*f}};
  try{M3.mount(document.getElementById('dkv'),a.model,a.sel,ov)}catch(e){B.querySelector('.dk-stage').innerHTML='<p>התצוגה התלת-ממדית לא זמינה בדפדפן הזה</p>'}
  return}
 vkey=null;B.innerHTML=`<div class="dk-stage">${plateHTML()}</div>`}

function sync(){if(!on)return;const hero=!isUser()&&!S.a.file&&!S.dkLogin;root.dataset.mode=hero?'hero':'work';
 const tab=S.scr.startsWith('a_')?'a_upload':S.scr.startsWith('b_')?'b_lib':S.scr;
 root.querySelectorAll('.dk-nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false'));
 const acc=root.querySelector('.dk-acc');acc.textContent=isUser()?'החשבון שלי':'כניסה';
 if(hero){vkey=null;B.innerHTML=heroHTML()}else syncB()}

function take(f){const inp=document.getElementById('fin');if(!inp||!f)return;const dt=new DataTransfer();dt.items.add(f);inp.files=dt.files;
 if(isUser()){S.hist=[];S.scr='a_upload'}inp.dispatchEvent(new Event('change',{bubbles:true}))}

function build(){const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
 root=document.createElement('div');root.id='dk';root.setAttribute('dir','rtl');
 root.innerHTML=`<input type="file" id="fin" hidden accept=".3dm,.skp,.rvt,.stl,.obj,.3mf"><header class="dk-top"><button class="dk-logo" data-tab="home">מסה | MASSA<small>הדפסת דגמים לסטודנטים לאדריכלות</small></button>
 <nav class="dk-nav" aria-label="ניווט ראשי"><button data-tab="home">בית</button><button data-tab="a_upload">הזמנה חדשה</button><button data-tab="b_lib">ספריית אתרים</button><button data-tab="orders">ההזמנות שלי</button></nav>
 <button class="dk-acc" data-go="menu">כניסה</button></header><main class="dk-main"><aside id="dkA" aria-label="שלבי ההזמנה"></aside><section id="dkB" aria-label="המודל ומשטח ההדפסה"></section></main>`;
 document.body.prepend(root);A=root.querySelector('#dkA');B=root.querySelector('#dkB');phone=document.querySelector('.phone');stage=document.querySelector('.stage');
 root.addEventListener('click',e=>{const n=e.target.closest('[data-tab],[data-go]');if(n&&!isUser()){S.dkLogin=!(n.dataset.tab==='home');}},true);
 root.addEventListener('click',e=>{const t=e.target.closest('[data-dkpick]');if(!t)return;e.preventDefault();e.stopPropagation();const i=document.getElementById('fin');i.value='';i.click()},true);
 let depth=0;
 window.addEventListener('dragenter',e=>{if(!on||!e.dataTransfer||![...e.dataTransfer.types].includes('Files'))return;depth++;root.classList.add('drag')});
 window.addEventListener('dragleave',()=>{if(!on)return;depth=Math.max(0,depth-1);if(!depth)root.classList.remove('drag')});
 window.addEventListener('dragover',e=>{if(on&&e.dataTransfer&&[...e.dataTransfer.types].includes('Files'))e.preventDefault()});
 window.addEventListener('drop',e=>{if(!on)return;e.preventDefault();depth=0;root.classList.remove('drag');const f=e.dataTransfer&&e.dataTransfer.files[0];if(f)take(f)});
 document.addEventListener('change',e=>{if(on&&e.target.id==='fin'&&e.target.closest('#dk')&&isUser()&&!S.scr.startsWith('a_')){S.hist=[];S.scr='a_upload'}},true);
}

function enable(v){if(v===on)return;on=v;if(v&&!root)build();document.body.classList.toggle('desk',v);
 if(v)A.appendChild(phone);else if(phone&&stage)stage.prepend(phone);vkey=null;H.get('render')()}

const _r=H.get('render');H.set('render',function(){_r();sync()});
mq.addEventListener('change',e=>enable(e.matches));enable(mq.matches);
})();
