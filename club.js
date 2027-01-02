/* מסה — המועדון. בניין אחד שגדל עם ההזמנות: כל נקודה היא שכבה של 30 ס״מ, ו-10 נקודות הן קומה.
   הנתונים אמיתיים: 5% מכל הזמנה שהתקבלה ו-5 נקודות על משוב. כל הזמנה בנויה בצבע שבו היא הודפסה.
   מה שעוד לא התקבל מוצג בכתום בהיר. אפשר גם להדפיס את הבניין עצמו, כמו כל קובץ אחר. */
(function(){
if(!window.MASSA_HOOK)return;
const H=window.MASSA_HOOK,S=H.S,SC=H.SC,CK=H.CK,esc=H.esc,FL=10,Z=.3,WAIT='#F8CDB6',C=S.club={sel:null};
const F=n=>n===1?'קומה אחת':n+' קומות',P=n=>n===1?'נקודה אחת':n+' נקודות';

/* מה בנה את הבניין, מההזמנה הראשונה ועד האחרונה */
function parts(){const L=[],W=[];(S.orders||[]).slice().reverse().forEach(o=>{const r=o.db;if(!r)return;const c=r.spec&&r.spec.colors&&r.spec.colors[0],k=typeof c==='string'?c:c&&(c.id||c[0]),hex=CK[k]?CK[k][2]:'#F5F5F2',cn=CK[k]?CK[k][1]:'',n=+r.earn_points||0,name=String(o.name||'').replace(/^(מודל סביבה|מודל) · /,'')||'הזמנה';
  if(r.status==='delivered'){if(n)L.push({id:'o'+o.id,name,n,hex,cn,d:r.delivered_at});if(r.app_rating!=null)L.push({id:'f'+o.id,name:'משוב על האתר',n:5,hex:'#F26B38',cn:'',d:r.delivered_at})}
  else if(r.status!=='cancelled'&&n)W.push({id:'w'+o.id,name,n,hex:WAIT,cn:'',wait:true})});
 const sum=L.reduce((s,x)=>s+x.n,0);if(S.path>sum)L.push({id:'x',name:sum?'נקודות נוספות':'נקודות שנצברו',n:S.path-sum,hex:'#F5F5F2',cn:''});return {L,W,sum:Math.max(S.path,sum)}}

/* הצורה: לכל קומה רצפה בולטת (הנקודה הראשונה) ומעליה קומה נסוגה. ההיסט קבוע, כדי שהבניין לא ישתנה בין כניסות */
const SH=[[0,0,12,9],[1.5,.9,10.5,8.4],[-.6,1.2,10.8,8.1],[.9,-.9,9.6,9],[-.9,.3,10.8,7.8],[1.2,1.2,9.3,8.4]];
const shape=i=>{const s=SH[i%SH.length];return {x0:s[0]-s[2]/2,y0:s[1]-s[3]/2,x1:s[0]+s[2]/2,y1:s[1]+s[3]/2}};
function box(t,q,z0,z1,win){const o=[[q.x0,q.y0],[q.x1,q.y0],[q.x1,q.y1],[q.x0,q.y1]],f=(a,b,c,d)=>t.push(...a,...b,...c,...a,...c,...d);f([...o[0],z1],[...o[1],z1],[...o[2],z1],[...o[3],z1]);f([...o[0],z0],[...o[3],z0],[...o[2],z0],[...o[1],z0]);
 o.forEach((a,i)=>{const c=o[(i+1)%4],L=Math.hypot(c[0]-a[0],c[1]-a[1]),h=z1-z0;if(win&&h>=1.45&&window.MASSASite&&MASSASite.wall)MASSASite.wall(t,a,c,z0,z1,{n:Math.max(2,Math.round(L/2.4)),w:1.2,h:Math.min(1.5,h-.75),s:Math.min(.6,(h-.7)/2+.05),floors:1,fh:h,base:z0,d:.16,at:()=>-9});else f([...a,z0],[...c,z0],[...c,z1],[...a,z1])})}
function solid(list){let at=0;return list.map(p=>{const t=[],a=at,b=at+p.n;at=b;for(let i=Math.floor(a/FL);i*FL<b;i++){const q=shape(i),o={x0:q.x0-.6,y0:q.y0-.6,x1:q.x1+.6,y1:q.y1+.6},z=i*FL*Z;if(a<=i*FL)box(t,o,z,z+Z);const lo=Math.max(a,i*FL+1),hi=Math.min(b,(i+1)*FL);if(hi>lo)box(t,q,lo*Z,hi*Z,true)}return {id:p.id,tris:new Float32Array(t)}})}
let memo={};
function model(){const {L,W,sum}=parts(),none=!L.length&&!W.length,all=none?[{id:'g',n:FL,hex:WAIT,name:'כאן תעמוד הקומה הראשונה',wait:true}]:L.concat(W),k=all.map(p=>p.id+p.n+p.hex).join();if(memo.k!==k){const g=[];box(g,{x0:-10.5,y0:-9,x1:10.5,y1:9},-.5,-.02);memo={k,B:[{id:'bed',tris:new Float32Array(g)}].concat(solid(all)),all,none}}return Object.assign({L,W,sum},memo)}
/* הבניין כקובץ STL במילימטרים, רק מה שכבר נבנה */
function stl(){const B=solid(parts().L),n=B.reduce((s,b)=>s+b.tris.length/9,0),u=new ArrayBuffer(84+n*50),d=new DataView(u);d.setUint32(80,n,true);let o=84;B.forEach(b=>{for(let i=0;i<b.tris.length;i+=9){o+=12;for(let j=0;j<9;j++,o+=4)d.setFloat32(o,b.tris[i+j]*1000,true);o+=2}});return new File([u],'הבניין שלי.stl')}

const css=`.cl{display:grid;gap:20px}.cl h2{font-size:30px;font-weight:700;margin:0;line-height:1.2}.cl-lead{color:#6E6761;margin:6px 0 0;font-size:16px;line-height:1.5}
.cl-v{position:relative;overflow:hidden;border-radius:20px;background:#EFEAE5;height:340px}.cl-3d{position:absolute;inset:0}.cl-cap{position:absolute;right:20px;top:16px;z-index:2;pointer-events:none}.cl-cap b{display:block;font-size:26px;font-weight:700;line-height:1.15}.cl-cap span{font-size:14px;color:#6E6761}
.cl-bal{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-top:26px;padding-bottom:14px;border-bottom:1px solid #E1DAD3}.cl-bal b{font-size:22px;font-weight:700}.cl-bal span{font-size:15px;color:#6E6761}
.cl-l{list-style:none;margin:0;padding:0}.cl-l button{display:grid;grid-template-columns:14px 1fr auto;gap:12px;align-items:center;width:100%;font:inherit;font-size:15px;color:#1F1C1A;text-align:start;background:none;border:0;border-bottom:1px solid #E6DFD8;padding:11px 2px;cursor:pointer}.cl-l button:hover,.cl-l button[aria-pressed=true]{background:rgba(31,28,26,.04)}.cl-l button[aria-pressed=true]{font-weight:500}.cl-l i{width:14px;height:14px;border-radius:4px;box-shadow:inset 0 0 0 1px rgba(31,28,26,.22)}.cl-l small{display:block;font-size:13px;font-weight:400;color:#6E6761}.cl-l span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cl-l em{font-style:normal;font-variant-numeric:tabular-nums}
.cl-how{font-size:14px;color:#6E6761;line-height:1.6;margin:18px 0 0}.cl-how p{margin:0 0 6px}.cl-go{margin-top:20px}.cl-pr{margin-top:14px;padding:0;min-height:0}
body.desk .cl{grid-template-columns:340px minmax(0,1fr);gap:clamp(32px,4vw,64px);height:100%;box-sizing:border-box}body.desk .cl-i{overflow:auto;scrollbar-width:thin;scrollbar-color:#D9D2CB transparent;padding-inline-end:4px}body.desk .cl-i h2{font-size:34px}body.desk .cl-v{height:auto;min-height:0}body.desk .cl-cap{right:30px;top:24px}body.desk .cl-cap b{font-size:36px}
@media(max-width:999px){.cl-bal{margin-top:0}}`;
{const s=document.createElement('style');s.textContent=css;document.head.appendChild(s)}

SC.path=()=>{const m=model(),fl=Math.floor(m.sum/FL),left=FL-m.sum%FL,desk=document.body.classList.contains('desk'),hd=`<h2>המועדון</h2><p class="cl-lead">כל הזמנה מוסיפה לבניין שלך. 10 נקודות הן קומה.</p>`,day=d=>d?H.fmt(String(d).slice(0,10)):'';
 const row=p=>`<li><button data-clp="${p.id}" aria-pressed="${C.sel===p.id}"><i style="background:${p.hex}"></i><span>${esc(p.name)}<small>${p.wait?'יתווסף אחרי קבלת המודל':[p.cn,day(p.d)].filter(Boolean).join(' · ')}</small></span><em dir="ltr">+${p.n}</em></button></li>`;
 return {body:`<div class="cl">${desk?'':`<div>${hd}</div>`}${desk?'':stageH(m,fl,left)}<div class="cl-i">${desk?hd:''}
 <div class="cl-bal"><b>${S.points?P(S.points):'0 נקודות'}</b><span>${S.points?`${S.points} ₪ הנחה בהזמנה הבאה`:'למימוש'}</span></div>
 ${m.none?'':`<ul class="cl-l" aria-label="ההזמנות שבנו את הבניין">${m.W.concat(m.L.slice().reverse()).map(row).join('')}</ul>`}
 <div class="cl-how"><p>צוברים 5% ממחיר ההזמנה, אחרי שהמודל מתקבל. הזמנה של 200 ₪ מוסיפה קומה. משוב על האתר מוסיף 5 נקודות.</p><p>מממשים במסך הסיכום, ונקודה שווה 1 ₪. המימוש לא מוריד קומות.</p></div>
 <button class="btn cl-go" data-tab="a_upload">הזמנה חדשה</button>${fl?'<br><button class="lnk cl-pr" data-clprint="1">להדפיס את הבניין עצמו</button>':''}</div>${desk?stageH(m,fl,left):''}</div>`,side:['','','']}};
function stageH(m,fl,left){return `<div class="cl-v"><div class="cl-3d" id="cl3d" data-own="1"></div><div class="cl-cap"><b>${m.sum<FL?'הקומה הראשונה':F(fl)}</b><span>${m.sum?`עוד ${P(left)} ל${fl?'קומה '+(fl+1):'קומה שלמה'}`:m.W.length?'נבנית אחרי קבלת המודל':'מחכה להזמנה הראשונה'}</span></div></div>`}
function mount(){const el=document.getElementById('cl3d');if(!el||S.scr!=='path')return;const m=model(),look={bed:{hex:'#DCD4CB',tex:'smooth'}},names={};m.all.forEach(p=>{look[p.id]={hex:p.hex,tex:'smooth'};names[p.id]=m.none?p.name:`${p.name} · ${P(p.n)}`});
 if(C.sel&&!look[C.sel])C.sel=null;try{M3.mountBodies(el,m.B,look,C.sel?[C.sel]:[],id=>{if(m.none)return;C.sel=id===undefined||id===null||id===C.sel?null:id;H.get('render')()},'club'+m.k,{cell:4,outline:true,accent:0xF26B38,skip:['bed'],names,keep:'club'+m.k,fitAll:true})}catch(e){console.error(e);el.innerHTML=''}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-clp],[data-clprint]');if(!b)return;e.stopPropagation();if(b.dataset.clp){C.sel=C.sel===b.dataset.clp?null:b.dataset.clp;H.get('render')();return}
 const f=stl();S.hist=[];H.go('a_upload');const i=document.getElementById('fin');if(!i)return;const t=new DataTransfer();t.items.add(f);i.files=t.files;i.dispatchEvent(new Event('change',{bubbles:true}))},true);
const _r=H.get('render');H.set('render',function(){_r();if(S.scr==='path')mount()});
})();
