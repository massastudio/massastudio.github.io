/* מסה | MASSA — חיבור צד הסטודנטית ל-Supabase.
   הקובץ נטען אחרי הקוד הראשי של index.html, ופועל רק כשיש config.js (באתר האמיתי).
   בלי config.js (למשל באב-טיפוס) האפליקציה נשארת במצב הדגמה. */
(function(){
if(!window.MASSA_CFG||!window.supabase||!window.MASSA_HOOK)return;
const H=window.MASSA_HOOK,{S,SC,TABOF,PR,CK,esc,fmt,fmtD,svg,leftTxt,daysLeft,add,TODAY,aLines,sum,aEst,cutPlan,aParts,aExtra,aBodies,lk,reviewRows,rInfo,usedCols,usedTex,aTotals,go}=H;
const render=()=>H.get('render')();
/* חשבון הסטודנטית נשמר בנפרד מהכניסה לדף הניהול, כדי שמנהלת שמחוברת באותו דפדפן לא תיכנס אוטומטית גם לאתר */
const sb=supabase.createClient(MASSA_CFG.url,MASSA_CFG.key,{auth:{storageKey:'massa-student-auth'}});
window.MASSA_LIVE=true;
{const st=document.createElement('style');st.textContent='.jumps,.side,.disclaim,.wrap>h1,.wrap>.lead{display:none!important}.purp{display:flex;gap:8px}.pp{flex:1;font:inherit;font-size:15px;min-height:44px;border-radius:10px;border:1.5px solid #DDD5CE;background:#fff;color:#1F1C1A;cursor:pointer}.pp.on{border-color:#1F1C1A;background:#1F1C1A;color:#fff;font-weight:700}';document.head.appendChild(st)}

/* ---------- מצב ---------- */
const L={ready:false,user:null,prof:null,login:{step:'email',mode:'signup',purpose:'',note:'',email:'',name:'',phone:'',err:'',busy:false,sentAt:0},pf:{err:'',busy:false},rows:[],chan:null,busy:''};
S.orders=[];S.plots=[];S.points=0;S.path=0;S.deadline=null;S.scr='home';
TABOF.login='home';TABOF.profile='home';TABOF.quote='orders';
const PHONE_RE=/^(?:\+972|0)(?:5\d|[2-4]|[89]|7\d)\d{7}$/;
const normPhone=v=>String(v||'').replace(/[\s\-()]/g,'');
window.__massaWho=()=>({name:L.prof&&L.prof.full_name||'',email:L.user?L.user.email:''});
const needProfile=()=>!L.prof||!(L.prof.full_name||'').trim()||!(L.prof.phone||'').trim();
const firstName=()=>((L.prof&&L.prof.full_name)||'').trim().split(/\s+/)[0]||'';

/* ---------- סטטוסים ---------- */
const ST={quote:'בבדיקה ותמחור',unpaid:'הצעה סופית · ממתינה לאישור ותשלום',urgent:'בקשה דחופה · ממתינה לאישור נציג',paywait:'ממתינה לאישור התשלום',fix:'צריך לתקן את הקובץ',queued:'בתור להדפסה',prep:'בהכנה להדפסה',printing:'בהדפסה',finishing:'ניקוי והכנה לאיסוף',ready:'מוכן לאיסוף',shipped:'המשלוח בדרך',delivered:'התקבל',failed:'הייתה תקלה בהדפסה',cancelled:'בוטלה'};
const ACTIVE=['queued','prep','printing','finishing','ready','shipped','failed'];
const stLine=o=>{const r=o.db;if(r.status==='printing')return `בהדפסה ${Math.min(99,r.print_progress||0)}%`;return ST[r.status]||r.status};
function mapRow(r){
 const st=r.status,state=['quote','unpaid','paywait','urgent','fix'].includes(st)?st:ACTIVE.includes(st)?'active':'past';
 const when=r.delivered_at||r.cancelled_at;
 return {id:r.id,name:r.name,ext:(r.file_name||'').split('.').pop()||'3D',price:r.price,earn:r.earn_points,redeem:r.redeem_points>0,recv:r.recv,parts:r.parts,arr:r.ready_date||r.due_date,
  state,status:st,db:r,fixes:[r.staff_note||'הנציג ישלח לך פרטים'],meta:st==='cancelled'?`בוטלה${when?' · '+fmt(when.slice(0,10)):''}${r.cancel_note?' · '+r.cancel_note:''}`:st==='delivered'?`התקבל${when?' · '+fmt(when.slice(0,10)):''}`:''};
}
const isReady=o=>o.db&&['ready','shipped'].includes(o.db.status);

/* ---------- טעינה ---------- */
async function loadProfile(){const {data}=await sb.from('profiles').select('*').eq('id',L.user.id).maybeSingle();L.prof=data||null;
 S.points=L.prof?L.prof.points:0;S.deadline=L.prof&&L.prof.deadline||null}
async function loadOrders(){const {data,error}=await sb.from('orders').select('*').eq('student_id',L.user.id).order('created_at',{ascending:false});
 if(error)return;L.rows=data||[];S.orders=L.rows.map(mapRow);
 S.path=Math.max(S.points,L.rows.filter(r=>r.status==='delivered').reduce((s,r)=>s+(r.earn_points||0)+(r.app_rating!=null?5:0),0));
 if(S.track&&S.track.id){const o=S.orders.find(x=>x.id===S.track.id);if(o)syncTrack(o)}}
/* קישור הביט של הסטודיו, מההגדרות במערכת הניהול */
async function loadBit(){const {data,error}=await sb.from('settings').select('key,value').eq('key','bit').maybeSingle();S.bitErr=!!error;if(error){if(S.scr==='a_bit')render();return}S.bitLink=massaBitLink(data&&data.value&&data.value.link);S.bitReady=true;if(S.scr==='a_bit')render()}
/* המלאי והזמנים נקבעים במערכת הניהול */
async function loadStock(){const [c,cd,s]=await Promise.all([sb.from('colors').select('id,in_stock'),sb.from('closed_days').select('day'),sb.from('settings').select('key,value').eq('key','schedule').maybeSingle()]);
 window.MASSA_CLOSED=new Set((cd&&cd.data||[]).map(x=>x.day));(c&&c.data||[]).forEach(x=>{if(CK[x.id])CK[x.id].out=x.in_stock===false});const v=s&&s.data&&s.data.value;if(v&&H.setSched)H.setSched(+v.hours_per_day,v.lead_days==null?-1:+v.lead_days);if(S.scr==='a_color'||S.scr==='a_date')render()}
window.__massaStock=loadStock;
async function loadPricing(){loadBit();loadStock().catch(()=>{});const {data}=await sb.from('settings').select('key,value').eq('key','pricing').maybeSingle();const p=data&&data.value;if(!p)return;
 if(p.open_fee!=null)PR.open=+p.open_fee;if(p.per_gram!=null)PR.gram=+p.per_gram;if(p.per_hour!=null)PR.hour=+p.per_hour;if(p.extra_color!=null)PR.color=+p.extra_color;
 if(p.ship_haifa!=null)PR.ship.haifa=+p.ship_haifa;if(p.ship_other!=null)PR.ship.other=+p.ship_other}
function subscribe(){if(L.chan)sb.removeChannel(L.chan);
 L.chan=sb.channel('my-orders').on('postgres_changes',{event:'*',schema:'public',table:'orders',filter:'student_id=eq.'+L.user.id},async()=>{await loadOrders();await loadProfile();if(['home','orders','track','a_bit'].includes(S.scr))render()}).subscribe()}
async function onSession(sess){
 const was=L.user&&L.user.id,nid=sess?sess.user.id:null;if(nid&&L.loading===nid)return;L.user=sess?sess.user:null;
 if(!L.user){L.prof=null;S.orders=[];S.points=0;S.deadline=null;if(L.chan){sb.removeChannel(L.chan);L.chan=null}L.ready=true;S.hist=[];S.scr='login';render();return}
 if(was===L.user.id&&L.ready)return;
 L.loading=nid;try{await Promise.all([loadProfile(),loadPricing()]);await loadOrders();subscribe()}finally{L.loading=null}L.ready=true;
 if(S.scr==='login'){S.hist=[];S.scr=S.a&&S.a.file?'a_upload':'home'}render()}

/* ---------- מסכים ---------- */
SC.login=()=>{const g=L.login;
 if(g.step==='code')return {title:'הקוד מהמייל',sub:`שלחנו קוד ל-<b dir="ltr">${esc(g.email)}</b>. אם לא הגיע תוך דקה, כדאי לבדוק גם בספאם.`,body:`<form id="lgcode" novalidate>
  <div class="lbl">קוד מהמייל</div><div class="field big"><input id="lgc" inputmode="numeric" autocomplete="one-time-code" dir="ltr" maxlength="10" placeholder="12345678" aria-label="קוד מהמייל" style="letter-spacing:6px;text-align:center;font-size:22px;width:100%"></div>
  ${g.err?`<div class="banner err" role="alert">${g.err}</div>`:''}
  <button class="btn" type="submit" ${g.busy?'disabled':''}>${g.busy?'בודקים…':'כניסה'}</button></form>
  <div class="row2" style="margin-top:10px"><button class="lnk" data-lgresend="1">לא הגיע? שליחה שוב</button><button class="lnk" data-lgback="1">שינוי מייל</button></div>`};
 const note=g.note?`<div class="banner" role="status" style="margin-bottom:12px">${g.note}</div>`:'',err=g.err?`<div class="banner err" role="alert">${g.err}</div>`:'';
 const mail=`<div class="lbl">מייל</div><div class="field big"><input id="lge" type="email" dir="ltr" autocomplete="email" inputmode="email" placeholder="name@gmail.com" aria-label="מייל" value="${esc(g.email)}" style="width:100%"></div>`;
 if(g.mode==='signin')return {title:'כניסה לחשבון',sub:'נשלח לך קוד למייל. בלי סיסמה.',body:`${note}<form id="lgmail" novalidate>${mail}${err}
  <button class="btn" type="submit" style="margin-top:14px" ${g.busy?'disabled':''}>${g.busy?'שולחים…':'שליחת קוד'}</button></form>
  <p class="sub" style="margin-top:16px">עוד אין חשבון? <button class="lnk" data-lgmode="signup">הרשמה</button></p>`};
 const P=[['study','לימודים'],['work','עבודה'],['other','אחר']];
 return {title:'יצירת חשבון',sub:'שלושה פרטים, ונשלח לך קוד למייל. בלי סיסמה.',body:`${note}<form id="lgmail" novalidate>
  <div class="lbl">שם מלא</div><div class="field big"><input id="lgn" autocomplete="name" maxlength="80" aria-label="שם מלא" value="${esc(g.name)}" style="width:100%"></div>
  <div class="lbl">טלפון נייד</div><div class="field big"><input id="lgp" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" maxlength="16" placeholder="050-1234567" aria-label="טלפון נייד" value="${esc(g.phone)}" style="width:100%"></div>
  ${mail}
  <div class="lbl">המודלים בשביל <span style="font-weight:400;color:#6E6761">(לא חובה)</span></div>
  <div class="purp" role="radiogroup" aria-label="המודלים בשביל">${P.map(([k,v])=>`<button type="button" role="radio" aria-checked="${g.purpose===k}" class="pp${g.purpose===k?' on':''}" data-lgpurp="${k}">${v}</button>`).join('')}</div>
  <p class="sub" style="font-size:12px;margin:8px 0 10px">הטלפון משמש רק לעדכונים על ההזמנות שלך.</p>${err}
  <button class="btn" type="submit" ${g.busy?'disabled':''}>${g.busy?'שולחים…':'שליחת קוד'}</button></form>
  <p class="sub" style="margin-top:16px">יש כבר חשבון? <button class="lnk" data-lgmode="signin">כניסה</button></p>`};
};
SC.profile=()=>{const p=L.prof||{},first=needProfile(),f=L.pf;
 return {title:first?'עוד רגע מתחילים':'הפרטים שלי',sub:first?'פעם אחת בלבד. כך נדע למי שייכת ההזמנה ואיך ליצור איתך קשר כשהמודל מוכן.':`<span dir="ltr">${esc(L.user?L.user.email:'')}</span>`,body:`<form id="pfform" novalidate>
  <div class="lbl">שם מלא</div><div class="field big"><input id="pfn" autocomplete="name" maxlength="80" value="${esc(f.n!=null?f.n:p.full_name||'')}" aria-label="שם מלא" style="width:100%"></div>
  <div class="lbl">טלפון נייד</div><div class="field big"><input id="pfp" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" maxlength="16" placeholder="050-1234567" value="${esc(f.p!=null?f.p:p.phone||'')}" aria-label="טלפון נייד" style="width:100%"></div>
  <p class="sub" style="font-size:13px;margin:4px 0 10px">משמש רק ליצירת קשר על ההזמנות שלך.</p>
  ${f.err?`<div class="banner err" role="alert">${f.err}</div>`:''}
  <button class="btn" type="submit" ${f.busy?'disabled':''}>${f.busy?'שומרים…':first?'שמירה והמשך':'שמירה'}</button></form>`}};
/* עיגולי סטטוס (כמו באב-טיפוס), לפי המצב האמיתי של ההזמנה */
function liveBubbles(){const act=S.orders.filter(o=>o.state!=='past');if(!act.length)return '';
 const one=o=>{const r=o.db,stt=r.status,pend=o.state!=='active',st=pend?'wait':stt==='failed'?'err':['ready','shipped'].includes(stt)?'ok':'run',
  p=st==='run'?(stt==='printing'?Math.max(8,Math.min(95,r.print_progress||0)):stt==='finishing'?95:stt==='prep'?30:20):st==='wait'?15:100,c=st==='err'?'#D92626':st==='ok'?'#1E9E57':st==='wait'?'#A39B93':'#2F6FED';
  return `<button class="bub" style="--c:${c};--p:${p}" ${pend?'data-tab="orders"':`data-trackid="${o.id}"`} aria-label="${esc(o.name)}: ${esc(stLine(o))}"><span>${svg('cube',26)}</span>${st==='ok'?'<b style="background:#1E9E57">✓</b>':st==='err'?'<b style="background:#D92626">!</b>':st==='wait'?'<b style="background:#6E6761">…</b>':''}</button>`};
 const shown=act.slice(0,act.length>3?2:3);return `<div class="bub-wrap ${S.bubSide||'right'}" id="bubw">${shown.map(one).join('')}${act.length>3?`<button class="bub more" style="--c:#1F1C1A;--p:100" data-tab="orders">+${act.length-2}</button>`:''}</div>`}
/* במחשב: רשימת הזמנות פעילות במקום עיגולי הסטטוס הצפים */
function liveActiveList(){const act=S.orders.filter(o=>o.state!=='past');if(!act.length)return '';
 const one=o=>{const r=o.db,stt=r.status,pend=o.state!=='active',st=pend?'wait':stt==='failed'?'err':['ready','shipped'].includes(stt)?'ok':'run',
  p=st==='run'?(stt==='printing'?Math.max(8,Math.min(95,r.print_progress||0)):stt==='finishing'?95:stt==='prep'?30:20):st==='wait'?15:100,c=st==='err'?'#C9372C':st==='ok'?'#1E6B3F':st==='wait'?'#A39A92':'#F26B38';
  return `<button class="arow" ${pend?'data-tab="orders"':`data-trackid="${o.id}"`}><span class="arow-t"><b>${esc(o.name)}</b><small>${esc(stLine(o))}</small></span><span class="arow-p" aria-hidden="true"><i style="width:${p}%;background:${c}"></i></span><span class="arow-a" aria-hidden="true">←</span></button>`};
 return `<div class="alist"><div class="alist-h">הזמנות פעילות</div>${act.map(one).join('')}</div>`}
SC.home=()=>{const act=S.orders.filter(o=>o.state!=='past');
 return {body:`<div class="hm" style="${act.length?'padding-bottom:84px':''}"><h2 class="hm-t" style="margin:0!important">שלום${firstName()?', '+esc(firstName()):''}</h2>
 <div class="hm-d" style="margin:22px 0 4px"><div class="lbl" style="text-align:center">תאריך הגשה</div><button class="field big dlb" data-dlopen="1">${svg('cal',18)}<span class="${S.deadline?'':'ph0'}">${S.deadline?fmtD(S.deadline):'בחירת תאריך הגשה'}</span></button>${S.deadline?`<div class="hm-left" style="justify-content:center"><i></i>${leftTxt(daysLeft())}</div>`:''}</div>
 ${act.length?'':`<div class="empty" style="padding:22px 6px"><p style="margin:0"><b>עוד אין הזמנות פעילות</b></p></div>`}
 ${document.body.classList.contains('desk')?liveActiveList():''}<div class="list" style="margin-top:12px"><button data-go="path"><span>המועדון שלי<small>${S.points} נקודות למימוש</small></span><span>←</span></button></div></div>${document.body.classList.contains('desk')?'':liveBubbles()}`,side:['האזור האישי','','']}};
SC.quote=()=>{const o=S.orders.find(x=>x.id===S.quoteId);if(!o)return {title:'הצעה סופית',body:'<p class="sub">לא נמצאה הזמנה.</p>'};const r=o.db,l=(r.lines||[]),d=r.est_price!=null?r.price-r.est_price:null;
 return {title:'הצעה סופית',sub:`${esc(o.name)} · #${o.id}`,body:`<div class="banner ok">הכנו את הקובץ להדפסה. זה המחיר הסופי, והוא לא ישתנה.</div>
 <div class="rec">${l.map(x=>`<div><span>${esc(x[0])}</span><span>${x[1]===0?'כלול':(x[1]<0?'−':'')+Math.abs(x[1])+' ₪'}</span></div>`).join('')}<div class="tot"><span>סה"כ</span><span>${r.price} ₪</span></div></div>
 ${d!=null&&d!==0?`<p class="sub">ההערכה בשליחה הייתה ${r.est_price} ₪. ${d>0?`המחיר הסופי גבוה ב-${d} ₪, כי הזמן והחומר האמיתיים בסלייסר היו גדולים מההערכה.`:`המחיר הסופי נמוך ב-${-d} ₪ מההערכה.`}</p>`:''}
 <div class="list"><div class="li"><span>${o.recv==='ship'?'יגיע עד':'מוכן לאיסוף'}</span><b>${fmt(r.ready_date)}</b></div>${r.act_hours?`<div class="li"><span>זמן הדפסה</span><b>כ-${Math.round(r.act_hours)} שעות</b></div>`:''}</div>
 ${r.staff_note?`<div class="box"><b>הערה מהצוות</b><div class="sub" style="margin:2px 0 0">${esc(r.staff_note)}</div></div>`:''}
 <div class="ptsb"><span class="ptsi" aria-hidden="true">★</span><span><b>${r.earn_points} נקודות למועדון</b> אחרי קבלת המודל</span></div>`,
 foot:`<button class="btn" data-paybit="${o.id}">אישור ותשלום בביט · ${r.price} ₪</button><button class="lnk" data-cancelord="${o.id}" style="width:100%;margin-top:6px">לא מתאים לי, לבטל בלי עלות</button>`}};
const _menu=SC.menu;
SC.menu=()=>{const m=_menu();const p=L.prof||{};
 m.body=`<div class="box" style="margin-bottom:12px"><b>${esc(p.full_name||'')}</b><div class="sub" style="margin:2px 0 8px" dir="ltr">${esc(L.user?L.user.email:'')}</div><div class="row2"><button class="btn sec sm" data-go="profile">עריכת פרופיל</button><button class="btn sec sm" data-logout="1">יציאה</button></div></div>`+m.body.replace(/<button data-info="פרופיל">[\s\S]*?<\/button>/,'');
 return m};
const _orders=SC.orders;
SC.orders=()=>{const O=S.orders,B=(t,attr,sec)=>`<button class="btn ${sec?'sec':''} sm" ${attr}>${t}</button>`;
 const card=(o,status,acts,hi)=>`<div class="ocard ${hi?'hi':''}"><div class="oth" aria-hidden="true">${esc((o.ext||'3D').toUpperCase())}</div><div class="oin"><b>${esc(o.name)}</b><small>#${o.id} · ${o.price} ₪</small><div class="ost">${status}</div>${acts?`<div class="oact">${acts}</div>`:''}</div></div>`;
 let h='';
 const ready=O.filter(isReady);if(ready.length)h+=`<div class="sec-t">מוכן</div>`+ready.map(o=>card(o,o.status==='shipped'?'המשלוח בדרך':`בניין סגו, חוות המחשבים, קומה 2${o.arr?' · נשמר עד '+fmt(add(o.arr,14)):''}`,B(o.status==='shipped'?'מעקב':'פרטי איסוף',`data-trackid="${o.id}"`),true)).join('');
 const pend=O.filter(o=>['quote','unpaid','paywait','urgent','fix'].includes(o.state));
 if(pend.length)h+=`<div class="sec-t">ממתינות לפעולה</div>`+pend.map(o=>o.state==='quote'?card(o,`בבדיקה ותמחור · הערכה כ-${o.db.est_price||o.price} ₪. נכין את הקובץ להדפסה ונשלח לך מחיר סופי ומועד לאישור`,B('ביטול הזמנה',`data-cancelord="${o.id}"`,1)):o.state==='unpaid'&&o.db.quoted_at?card(o,`<b>הצעה סופית: ${o.price} ₪</b> · מוכן ${fmt(o.db.ready_date)}`,B('לפרטים ואישור',`data-quote="${o.id}"`)+B('ביטול הזמנה',`data-cancelord="${o.id}"`,1),true):o.state==='fix'?card(o,`צריך לתקן את הקובץ · ${esc(o.fixes[0])}`,B('ביטול הזמנה',`data-cancelord="${o.id}"`,1)):card(o,o.state==='urgent'?'בקשה דחופה · ממתינה לאישור נציג. משלמים רק אחרי אישור.':o.state==='paywait'?'ממתינה לאישור התשלום · אפשר לבטל בלי עלות':'ממתינה לתשלום · אפשר לבטל בלי עלות',(o.state==='unpaid'?B('לתשלום בביט',`data-paybit="${o.id}"`):'')+B('ביטול הזמנה',`data-cancelord="${o.id}"`,1))).join('');
 const act=O.filter(o=>o.state==='active'&&!isReady(o));
 if(act.length)h+=`<div class="sec-t">בהדפסה</div>`+act.map(o=>card(o,`${esc(stLine(o))}${o.arr?` · ${o.recv==='ship'?'יגיע עד':'מוכן לאיסוף'} ${fmt(o.arr)}`:''}`,B('מעקב',`data-trackid="${o.id}"`))).join('');
 const past=O.filter(o=>o.state==='past');
 if(past.length)h+=`<div class="sec-t">הזמנות קודמות</div>`+past.map(o=>card(o,esc(o.meta),o.status==='delivered'?B('פרטים',`data-trackid="${o.id}"`,1):'')).join('');
 if(!O.length)h=`<div class="empty"><p>עוד אין הזמנות.</p><button class="btn" data-tab="a_upload">הזמנה חדשה</button></div>`;
 return {title:'ההזמנות שלי',body:h,side:['ההזמנות שלי','ההזמנות האמיתיות מהמערכת, מתעדכנות בזמן אמת.','']}};
function syncTrack(o){const r=o.db;
 S.track=Object.assign(S.track&&S.track.id===o.id?S.track:{},{name:o.name,arrive:o.arr||add(TODAY,4),recv:o.recv,parts:o.parts,id:o.id,got:r.status==='delivered'?(r.delivered_at||'').slice(0,10)||TODAY:null});
 S.failed=r.status==='failed';
 S.prog=['ready','shipped','delivered'].includes(r.status)?100:r.status==='finishing'?99:r.status==='printing'||r.status==='failed'?Math.min(98,r.print_progress||0):0;
 if(S.track.got&&r.product_rating&&!S.qstars)S.qstars=r.product_rating}
const _track=SC.track;
SC.track=()=>{const o=S.track&&S.orders.find(x=>x.id===S.track.id);if(o)syncTrack(o);const t=_track();
 if(o){const r=o.db;t.sub+=` · ${esc(ST[r.status]||'')}`;if(r.status==='failed'&&r.failure_note)t.body=t.body.replace('<ul class="steps">',`<p class="sub">מה קרה: ${esc(r.failure_note)}</p><ul class="steps">`)}
 t.body=t.body.replace(/<div class="ph" style="height:90px">תמונה חיה מהמדפסת<\/div>/,'').replace(/<button class="lnk" data-chat="1"[^>]*>[^<]*<\/button>/g,'');
 if(S.prog<100)t.foot='';
 if(S.failed&&o&&o.db.status!=='failed')S.failed=false;
 return t};
const _apay=SC.a_pay;SC.a_pay=()=>{const t=_apay();t.title='סיכום ושליחה';t.foot=`<button class="btn" data-pay-go="a">שליחת הזמנה לתמחור · הערכה כ-${sum(aLines())} ₪</button>`;return t};
const _fb=SC.feedback;SC.feedback=()=>{const t=_fb();t.body=t.body.replace('<textarea','<textarea id="fbtext"');return t};

/* ---------- מעטפת ורינדור ---------- */
const _shell=H.get('shell');
H.set('shell',function(sc){let h=_shell(sc);
 if(S.scr==='login'||(S.scr==='profile'&&needProfile()))h=h.replace(/<nav class="nav">[\s\S]*?<\/nav>/,'').replace(/<button class="ib" data-go="menu"[\s\S]*?<\/button>/,'').replace(/<button class="ib" data-back="1"[^>]*>→<\/button>/,'');
 if(L.busy)h+=`<div class="toast" role="status" style="bottom:120px">${L.busy}</div>`;
 return h});
const _render=H.get('render');
H.set('render',function(){
 if(!L.ready){document.getElementById('screen').innerHTML='<div class="body" style="display:flex;align-items:center;justify-content:center;height:100%"><p class="sub">טוענים…</p></div>';return}
 if(!L.user){if(S.scr!=='login'){S.hist=[];S.scr='login'}}
 else if(needProfile()&&S.scr!=='profile'){S.hist=[];S.scr='profile'}
 else if(S.scr==='login'){S.hist=[];S.scr=S.a&&S.a.file?'a_upload':'home'}
 /* a re-render (a toast fading, a save) must not throw away what is being typed */
 const ae=document.activeElement,keep=ae&&ae.id&&ae.matches&&ae.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea')?{id:ae.id,v:ae.value,s:ae.selectionStart,e:ae.selectionEnd}:null;
 _render();
 if(keep){const f=document.getElementById(keep.id);if(f&&f!==ae){f.value=keep.v;f.focus();try{f.setSelectionRange(keep.s,keep.e)}catch(_){}}}
 if(S.scr==='track')clearInterval(S.timer);
 if(S.scr==='home'&&L.user&&!needProfile()&&!S.orders.some(o=>o.state!=='past'))startHint();
 const f=document.getElementById(S.scr==='login'?(L.login.step==='code'?'lgc':L.login.mode==='signin'?'lge':'lgn'):'');if(f&&!L.login.busy&&!L.focused){L.focused=true;f.focus()}});

/* חץ עדין אל "הזמנה חדשה" כשעוד אין הזמנות */
{const st=document.createElement('style');st.textContent='.mhint{position:absolute;z-index:5;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:2px;color:#F26B38;font-size:13px;font-weight:700;transform:translateX(50%)}.mhint svg{animation:mhb 1.4s ease-in-out 4}@keyframes mhb{0%,100%{transform:translateY(0)}50%{transform:translateY(7px)}}@media (prefers-reduced-motion:reduce){.mhint svg{animation:none}}';document.head.appendChild(st)}
function startHint(){const sc=document.getElementById('screen'),b=sc&&sc.querySelector('.nav [data-tab="a_upload"]');if(!b)return;
 if(getComputedStyle(sc).position==='static')sc.style.position='relative';
 const r=sc.getBoundingClientRect(),q=b.getBoundingClientRect(),h=document.createElement('div');h.className='mhint';h.setAttribute('aria-hidden','true');
 h.innerHTML='<span>מתחילים כאן</span><svg width="26" height="34" viewBox="0 0 26 34" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2v28M5 22l8 9 8-9"/></svg>';
 h.style.right=(r.right-(q.left+q.width/2))+'px';h.style.bottom=(r.bottom-q.top+4)+'px';sc.appendChild(h)}
/* ---------- סיכום: כתובת למשלוח ---------- */
const _aPay=H.get('aPayHTML');
H.set('aPayHTML',function(){let h=_aPay();
 h=h.replace('<div class="lbl">מחיר</div>','<div class="lbl">הערכת מחיר</div>').replace(/<span>סה"כ/,'<span>סה"כ משוער')
  .replace(/<div class="banner ok">המחיר סופי ולא ישתנה אחרי ההדפסה<\/div>|<div class="banner" role="status">המחיר סופי, חוץ מהתיקון הידני[^<]*<\/div>/,'<p class="sub" role="status" style="margin:10px 0 14px;font-size:14px;line-height:1.55">אחרי בדיקת הקובץ נשלח מחיר סופי ומועד. משלמים רק אחרי אישור המחיר, ועד אז אפשר לבטל בלי עלות.</p>')
  .replace(/<b>(\d+) נקודות למועדון/,'<b>כ-$1 נקודות למועדון');if(S.a.recv==='ship')h+=`<div class="lbl">כתובת למשלוח</div><div class="field big"><input id="shipaddr" autocomplete="street-address" maxlength="200" placeholder="רחוב, מספר, עיר" value="${esc(S.a.shipAddr||'')}" aria-label="כתובת למשלוח" style="width:100%"></div>`;return h});
document.addEventListener('input',e=>{const id=e.target.id,g=L.login;if(id==='shipaddr')S.a.shipAddr=e.target.value;else if(id==='lgn')g.name=e.target.value;else if(id==='lgp')g.phone=e.target.value;else if(id==='lge')g.email=e.target.value});

/* ---------- שליחת הזמנה אמיתית ---------- */
function gz(u8){return new Promise((res,rej)=>fflate.gzip(u8,{level:6},(err,out)=>err?rej(err):res(out)))}
function infillOf(){const a=S.a,x=a.an?MASSAEngine.infill(H.pAn?H.pAn():a.an,a.scale):null;return x?{pattern:x.k,density:x.density,why:x.why,save:Math.round(x.save*100)}:null}
function supOf(){const q=S.a.sup;if(!q||!q.ok)return null;const r=q.r;return r?{need:true,type:r.type,plate:r.plate,areas:r.areas.length,free:r.areas.filter(x=>x.free).length,mm2:Math.round(r.area)}:{need:false}}
function specOf(){const a=S.a,e=aEst(),B=H.pBodies(),T=aTotals();
 const bodies=B.slice(0,600).map(b=>{const l=lk(b.id);return {name:b.name,layer:b.layerName||'',color:l.c,texture:l.t!=='smooth'?l.t:H.isCarved(b)?'carved':'smooth'}});
 const rr=reviewRows().map(r=>[r[0],String(r[1]).replace(/<[^>]*>/g,'')]);
 return {kind:a.kind,file:a.file,scale:a.scale,mat:'PLA',finish:'מאט',summary:rr,bodies,bodies_total:B.length,
  colors:usedCols(),textures:Object.keys(usedTex()),site:H.isSite&&H.isSite()?a.site:null,relief:Object.fromEntries(Object.keys(usedTex()).map(k=>[k,{th:H.fzOf(k).th,pd:H.fzOf(k).pd}])),day:a.day,split:!!a.split,recv:a.recv||'pickup',ship_zone:a.recv==='ship'?(a.shipZone==='other'?'other':'haifa'):null,
  fix:a.fix||null,fix_pieces:a.fixed?a.fixed.pieces:null,fix_auto:a.fixed&&H.fixedList?H.fixedList(false):null,float:a.float&&a.float.list&&a.float.list.length&&a.model?[...new Set(a.float.list.filter(x=>B.some(b=>b.layer===x.layer)).map(x=>(a.model.layers[x.layer]||{}).name).filter(Boolean))]:null,fix_manual:!!a.fixManual,fix_list:a.fixManual&&a.an&&H.issues?H.issues().M.map(x=>String(x.t).replace(/<[^>]*>/g,'')):null,layers:a.model&&a.sel?a.sel.map(i=>a.model.layers[i]&&a.model.layers[i].name):null,
  crop:a.cshape?{shape:a.cshape}:a.crect?{rect:a.crect}:null,base_cut:a.base===null||a.base===undefined?null:a.base,deleted:(a.delStack||[]).length,rot:a.rot||null,infill:infillOf(),support:supOf(),carved:B.filter(b=>H.isCarved(b)).length||null,
  plot:a.plotMode==='extract'?{keep_existing:a.keepExisting!==false,alts:(a.alts||[]).length,summary:(rr.find(r=>r[0]==='מגרש')||[])[1]||''}:null,
  est:{grams:Math.round(T.g),hours:T.h,tower_extra:T.tw&&T.tw.grams||null,parts:e?cutPlan(a,a.scale).parts+aExtra().parts:aParts().length,plan:e?(P=>({ax:P.ax,size:P.e.size.map(v=>Math.round(v*10)/10),base:P.base,tower:P.tower?{n:P.tower.n,side:Math.round(P.tower.side)}:null}))(cutPlan(a,a.scale)):null}}}
/* קובץ מוכן להדפסה: 3MF במילימטרים, בקנה המידה שנבחר, אחרי החיתוך, המחיקות והתיקונים.
   כל גוש הוא אובייקט נפרד בשם body_N_צבע, עם הצבע שלו (basematerials), כדי שבסלייסר אפשר לבחור כל גוש ולתת לו פילמנט ומרקם */
/* הקובץ יוצא כפרויקט מוכן של Bambu Studio: המודל חתוך לפי החלוקה, כל חלק הוא אובייקט אחד על משטח משלו, ולכל משטח מקום קבוע ופנוי למגדל הצבעים.
   אם זה לא אפשרי (הרבה חלקים, אין מקום), חוזרים לקובץ הרגיל, והעובד חותך ידנית */
async function buildPlates(){const a=S.a;if(!a.model||!a.an||!window.MASSAPlate)return null;const r=await fetch('x2d.json?v=1');if(!r.ok)return null;const cfg=await r.json(),B=H.pBodies(),used=[...new Set(usedCols())],bodies=[];B.forEach(b=>{const c=lk(b.id).c;if(!used.includes(c))used.push(c)});
 for(let n=0;n<B.length;n++){const b=B[n],l=lk(b.id);bodies.push({name:`body_${n+1}_${l.c}${l.t!=='smooth'?'_'+l.t:H.isCarved(b)?'_carved':''}`,ci:used.indexOf(l.c),tris:(await H.reliefPrint(b))||b.tris})}
 const q=await MASSAPlate.build(MASSAEngine,{bodies,hex:used.map(c=>(CK[c]||CK.white)[2].toUpperCase()),ax:cutPlan(a,a.scale).ax,scale:a.scale,units:a.model.units,title:`MASSA 1:${a.scale}`,cfg});if(!q)return null;
 L.print=q.info;return await new Promise((res,rej)=>fflate.zip(q.files,{level:6},(e,out)=>e?rej(e):res(out)))}
async function buildPrint3mf(){L.print=null;try{const q=await buildPlates();if(q)return q}catch(e){console.error(e)}L.print=null;const a=S.a;if(!a.model)return null;const B=H.pBodies(),U=(window.MASSAEngine&&MASSAEngine.UNIT_MM[a.model.units])||1,k=U/a.scale;
 let mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];B.forEach(b=>{const t=b.tris;for(let i=0;i<t.length;i+=3)for(let d=0;d<3;d++){const v=t[i+d];if(v<mn[d])mn[d]=v;if(v>mx[d])mx[d]=v}});
 if(!isFinite(mn[0]))return null;const off=[128-(mn[0]+mx[0])/2*k,128-(mn[1]+mx[1])/2*k,-mn[2]*k];
 const enc=new TextEncoder(),chunks=[];let buf=[],len=0;const flush=()=>{if(buf.length){chunks.push(enc.encode(buf.join('')));buf=[];len=0}};const put=x=>{buf.push(x);len+=x.length;if(len>4e6)flush()};
 const used=[...new Set(B.map(b=>lk(b.id).c))],mi=Object.fromEntries(used.map((c,i)=>[c,i]));
 put(`<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n<metadata name="Title">MASSA 1:${a.scale}</metadata>\n<resources>\n<basematerials id="1">${used.map(c=>`<base name="${c}" displaycolor="${((CK[c]||CK.white)[2]).toUpperCase()}FF"/>`).join('')}</basematerials>\n`);
 const ids=[];
 for(let n=0;n<B.length;n++){const b=B[n],L=lk(b.id),t=(await H.reliefPrint(b))||b.tris,m=MASSAEngine.solidMesh(t,k,off),nt=m.idx.length/3,id=n+2;
  put(`<object id="${id}" type="model" name="body_${n+1}_${L.c}${L.t!=='smooth'?'_'+L.t:H.isCarved(b)?'_carved':''}" pid="1" pindex="${mi[L.c]}"><mesh><vertices>`);
  for(const q of m.pts)put(`<vertex x="${+m.p[q].toFixed(4)}" y="${+m.p[q+1].toFixed(4)}" z="${+m.p[q+2].toFixed(4)}"/>`);
  put(`</vertices><triangles>`);
  for(let v=0;v<m.idx.length;v+=3)put(`<triangle v1="${m.idx[v]}" v2="${m.idx[v+1]}" v3="${m.idx[v+2]}"/>`);
  put(`</triangles></mesh></object>\n`);if(nt)ids.push(id);if(n%20===19)await new Promise(r=>setTimeout(r,0))}
 put(`</resources>\n<build>${ids.map(i=>`<item objectid="${i}"/>`).join('')}</build>\n</model>\n`);flush();
 let tot=0;chunks.forEach(c=>tot+=c.length);const model=new Uint8Array(tot);let o=0;chunks.forEach(c=>{model.set(c,o);o+=c.length});
 const files={'[Content_Types].xml':enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
  '_rels/.rels':enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
  '3D/3dmodel.model':model};
 return await new Promise((res,rej)=>fflate.zip(files,{level:6},(e,out)=>e?rej(e):res(out)))}
H.set('payA',async function(){const a=S.a,l=aLines(),tot=sum(l),urg=a.day&&rInfo(a.day).urgent;
 if(L.busy)return;
 if(H.outCols&&H.outCols().length){S.toast='צבע שבחרת חסר כרגע. בוחרים צבע אחר';S.scr='a_color';render();return}
 if(!a.src){S.toast='לא נמצא קובץ. צריך להעלות אותו שוב';render();return}
 if(a.recv==='ship'&&!(a.shipAddr||'').trim()){S.toast='צריך לכתוב כתובת למשלוח';render();const i=document.getElementById('shipaddr');if(i)i.focus();return}
 try{
  L.busy='מכינים את הקובץ…';render();
  const raw=new Uint8Array(a.buf||await a.src.arrayBuffer());const z=await gz(raw);
  if(z.byteLength>50*1024*1024){L.busy='';S.toast='הקובץ גדול מדי לשליחה גם אחרי דחיסה (מעל 50 מגה-בייט). כדאי לייצא רק את השכבות שמדפיסים';render();return}
  L.busy='שולחים את הקובץ…';render();
  const isS=!!(H.isSite&&H.isSite()),ext=isS?'obj':(a.file||'').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'')||'bin';
  const path=`${L.user.id}/${Date.now()}.${ext}.gz`;
  const up=await sb.storage.from('models').upload(path,z,{contentType:'application/gzip',upsert:false});
  if(up.error)throw up.error;
  let printPath=null;
  try{L.busy='מכינים קובץ מוכן להדפסה…';render();let ob=await buildPrint3mf();for(let i=0;i<2&&ob&&ob.byteLength>50*1024*1024;i++){/* too big to send: the same texture on a lighter mesh */H.TX2.max=(H.TX2.max||1500000)/2;ob=await buildPrint3mf()}H.TX2.max=0;
   if(ob&&ob.byteLength<=50*1024*1024){const pp=`${L.user.id}/${Date.now()}.print.3mf`,r2=await sb.storage.from('models').upload(pp,ob,{contentType:'application/octet-stream',upsert:false});if(!r2.error)printPath=pp}}catch(err){console.error(err)}
  L.busy='שומרים את ההזמנה…';render();
  if(H.supReady)await H.supReady();const sp=specOf(),T=aTotals();if(printPath&&L.print)sp.print=L.print;
  const {data:id,error}=await sb.rpc('create_order',{p:{name:`${isS?'מודל סביבה':'מודל'} · ${a.file}`,file_path:path,file_name:isS?'site_1-'+a.scale+'.obj':a.file,print_file_path:printPath,scale:a.scale,spec:sp,lines:l,price:tot,
   redeem_points:a.redeem?S.points:0,earn_points:Math.round(tot*0.05),est_grams:Math.round(T.g),est_hours:T.h,parts:sp.est.parts,recv:a.recv||'pickup',
   ship_address:a.recv==='ship'?a.shipAddr.trim():null,due_date:a.day,urgent:!!urg}});
  if(error)throw error;
  await loadOrders();L.busy='';S.hist=[];
  S.toast=urg?'הבקשה הדחופה נשלחה. נעדכן אותך במחיר הסופי ובמועד':'ההזמנה נשלחה. נעדכן אותך במחיר הסופי ובמועד';S.scr='orders'
  render();
 }catch(err){console.error(err);L.busy='';S.toast='השליחה לא הצליחה. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב';render()}});

/* ---------- פעולות ---------- */
async function rpc(name,args,ok){L.busy='רגע…';render();const {data,error}=await sb.rpc(name,args);L.busy='';
 if(error){S.toast='הפעולה לא הצליחה. כדאי לנסות שוב';render();return null}await loadOrders();await loadProfile();if(ok)ok(data);render();return data}
async function sendCode(){const g=L.login,em=g.email.trim().toLowerCase(),up=g.mode!=='signin';
 if(up&&g.name.trim().length<2){g.err='צריך לכתוב שם מלא';render();return}
 if(up&&!PHONE_RE.test(normPhone(g.phone))){g.err='צריך מספר טלפון תקין, למשל 050-1234567';render();return}
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){g.err='צריך כתובת מייל מלאה, למשל name@gmail.com';render();return}
 if(up)try{localStorage.setItem('massa-pending',JSON.stringify({email:em,name:g.name.trim(),phone:normPhone(g.phone),purpose:g.purpose||null}))}catch(_){}
 g.email=em;g.busy=true;g.err='';render();
 const {error}=await sb.auth.signInWithOtp({email:em,options:{emailRedirectTo:location.origin+location.pathname,shouldCreateUser:up}});
 g.busy=false;
 if(error){g.err=!up&&/signup|not allowed|not found/i.test(error.message)?'לא מצאנו חשבון עם המייל הזה. אפשר להירשם בלחיצה על "הרשמה".':/rate|seconds|limit/i.test(error.message)?'נשלחו כבר כמה קודים. כדאי לחכות דקה ולנסות שוב.':'לא הצלחנו לשלוח קוד. כדאי לבדוק את הכתובת ולנסות שוב.';render();return}
 g.step='code';g.sentAt=Date.now();L.focused=false;render()}
document.addEventListener('submit',async e=>{const f=e.target;
 if(f.id==='lgmail'){e.preventDefault();const g=L.login;const n=document.getElementById('lgn'),ph=document.getElementById('lgp');if(n)g.name=n.value;if(ph)g.phone=ph.value;g.email=document.getElementById('lge').value;sendCode();return}
 if(f.id==='lgcode'){e.preventDefault();const g=L.login,c=document.getElementById('lgc').value.replace(/\D/g,'');
  if(c.length<6){g.err='צריך להקליד את כל הספרות מהמייל';render();return}
  g.busy=true;g.err='';L.verifying=true;render();
  const {data,error}=await sb.auth.verifyOtp({email:g.email,token:c,type:'email'});g.busy=false;
  if(error){L.verifying=false;g.err='הקוד לא נכון או שפג תוקפו. אפשר לבקש קוד חדש.';render();return}
  await savePending(data.session);L.verifying=false;g.step='email';await onSession(data.session);return}
 if(f.id==='pfform'){e.preventDefault();const n=document.getElementById('pfn').value.trim(),ph=normPhone(document.getElementById('pfp').value);L.pf.n=document.getElementById('pfn').value;L.pf.p=document.getElementById('pfp').value;
  if(n.length<2){L.pf.err='צריך לכתוב שם מלא';render();return}
  if(!PHONE_RE.test(ph)){L.pf.err='צריך מספר טלפון תקין, למשל 050-1234567';render();return}
  const first=needProfile();L.pf.busy=true;L.pf.err='';render();
  const {error}=await sb.from('profiles').update({full_name:n,phone:ph}).eq('id',L.user.id);L.pf.busy=false;
  if(error){L.pf.err='השמירה לא הצליחה. כדאי לנסות שוב';render();return}
  L.pf.n=L.pf.p=null;await loadProfile();S.toast=first?'נשמר. אפשר להתחיל':'הפרופיל נשמר';if(first){S.hist=[];S.scr='home'}else{S.scr=S.hist.pop()||'menu'}render();return}
},true);
document.addEventListener('click',async e=>{const t=e.target.closest('button,[data-part]');if(!t)return;const ds=t.dataset;
 const stop=()=>{e.stopPropagation();e.preventDefault()};
 if(ds.quote){stop();S.quoteId=+ds.quote;go('quote');return}
 if(ds.lgmode){stop();const g=L.login;g.mode=ds.lgmode;g.err='';g.step='email';L.focused=false;render();return}
 if(ds.lgpurp){stop();const g=L.login;g.purpose=g.purpose===ds.lgpurp?'':ds.lgpurp;render();return}
 if(ds.lgback){stop();L.login.step='email';L.login.err='';L.focused=false;render();return}
 if(ds.lgresend){stop();if(Date.now()-L.login.sentAt<60000){L.login.err=`אפשר לבקש קוד חדש בעוד ${Math.ceil((60000-(Date.now()-L.login.sentAt))/1000)} שניות.`;render();return}sendCode();return}
 if(ds.go==='profile'){L.pf={err:'',busy:false}}
 if(ds.logout){stop();await sb.auth.signOut();return}
 if(ds.paybit)loadBit();
 if(ds.paid){stop();const id=+ds.paid;rpc('student_paid',{oid:id},()=>{S.toast='תודה! נעדכן כשהנציג יאשר את התשלום';S.hist=[];S.scr='orders'});return}
 if(ds.cancelyes){stop();const o=S.orders.find(x=>x.id===S.cancelId);S.sheet=null;rpc('student_cancel',{oid:S.cancelId},()=>{S.toast=o&&o.state==='paywait'?`הזמנה #${o.id} בוטלה. הכסף שהעברת יוחזר בתוך 14 ימים`:`הזמנה #${o?o.id:''} בוטלה. לא חויבת`});return}
 if(ds.trackid){stop();const o=S.orders.find(x=>x.id===+ds.trackid);if(!o)return;S.qstars=0;S.stars=0;S.track={id:o.id};syncTrack(o);go('track');return}
 if(ds.received){stop();const id=S.track.id;rpc('student_received',{oid:id},()=>{S.qstars=0;S.toast='תודה! הנקודות נוספו למועדון שלך'});return}
 if(ds.qstar){stop();const n=+ds.qstar;S.qstars=n;render();sb.rpc('student_rate',{oid:S.track.id,product:n});return}
 if(ds.failok){stop();rpc('student_fail_answer',{oid:S.track.id,accept:true},()=>{S.failAck=true;S.toast='תודה. ההזמנה חזרה לתור'});return}
 if(ds.failrefund){stop();rpc('student_fail_answer',{oid:S.track.id,accept:false},()=>{S.track=null;S.toast='ההזמנה בוטלה. ההחזר המלא יגיע בתוך 14 ימים';S.hist=[];S.scr='orders'});return}
 if(ds.sent){stop();const tx=(document.getElementById('fbtext')||{}).value||null;rpc('student_rate',{oid:S.track.id,app:S.stars,feedback:tx},()=>{S.toast=`תודה! המשוב נשלח · יש לך ${S.points} נקודות במועדון שלי`;S.hist=[];S.scr='home'});return}
 if(ds.approve||ds.urgok||ds.fail||ds.reorder||ds.receipt){stop();return}
 if(ds.calok||ds.calclear){setTimeout(()=>{sb.from('profiles').update({deadline:S.deadline}).eq('id',L.user.id).then(()=>{if(L.prof)L.prof.deadline=S.deadline})},0);return}
},true);
document.addEventListener('change',e=>{if(e.target.id==='dl'&&L.user)setTimeout(()=>sb.from('profiles').update({deadline:S.deadline}).eq('id',L.user.id),0)});

/* פרטים שמולאו במסך הכניסה נשמרים בחשבון אחרי האימות (גם בכניסה דרך הקישור במייל) */
async function savePending(sess){if(!sess)return;let p=null;try{p=JSON.parse(localStorage.getItem('massa-pending')||'null')}catch(_){}
 if(!p||!sess.user||(sess.user.email||'').toLowerCase()!==p.email)return;
 const {error}=await sb.from('profiles').update(Object.assign({full_name:p.name,phone:p.phone},p.purpose?{purpose:p.purpose}:{})).eq('id',sess.user.id);if(!error)try{localStorage.removeItem('massa-pending')}catch(_){}}
window.__massaUser=()=>!!L.user;
window.__massaStLine=o=>stLine(o);
window.__massaActive=()=>liveActiveList();window.__massaOrders=()=>S.orders.filter(o=>o.state!=='past');window.__massaFirst=()=>firstName();
window.__massaLogin=(mode,note)=>{const g=L.login;if(mode)g.mode=mode;g.note=note||'';g.err='';if(g.step!=='code')g.step='email';L.focused=false;render()};
window.__massaReload=async()=>{if(L.user){await loadOrders();render()}};
/* ---------- התחלה ---------- */
sb.auth.onAuthStateChange((ev,sess)=>{if(ev==='SIGNED_OUT'){L.login={step:'email',mode:'signup',purpose:'',note:'',email:'',name:'',phone:'',err:'',busy:false,sentAt:0};onSession(null)}else if((ev==='SIGNED_IN'||ev==='INITIAL_SESSION')&&!L.verifying)setTimeout(async()=>{await savePending(sess);onSession(sess)},0)});
render();
})();
