/* מסה — המועדון. מסע בקני מידה: מהמפה (1:100,000) ועד הבניין עצמו (1:1).
   בכל שרטוט מסגרת כתומה מסמנת את מה שרואים בתחנה הבאה. סרגל קני המידה למטה מראה איפה נמצאים, ואפשר להציץ בכל תחנה.
   הנקודות אמיתיות: 5% מכל הזמנה שנמסרה, ו-5 נקודות על משוב. */
(function(){
if(!window.MASSA_HOOK)return;
const H=window.MASSA_HOOK,S=H.S,SC=H.SC,ST=H.STATIONS,MAPS=H.MAPS,esc=H.esc,INK='#1F1C1A',OR='#F26B38',N=ST.length;
const idx=p=>{let i=0;ST.forEach((s,k)=>{if(p>=s[2])i=k});return i};
const f1=v=>(+v).toFixed(1),poly=(p,a='')=>`<path d="M${p.map(q=>f1(q[0])+' '+f1(q[1])).join('L')}Z" ${a}/>`,line=(x1,y1,x2,y2,a='')=>`<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" ${a}/>`,rect=(x,y,w,h,a='')=>`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" ${a}/>`;
/* המפות: ים בגוון, יבשה לבנה, ושמות מקומות. המסגרות השחורות הישנות יורדות, הכתומה מחליפה אותן */
const OFF=[-20,-96,-96],SEA='#E6DDD4',
 map=n=>{let m=MAPS[n];if(n===0)m=m.replace(/M-5,-5L331,-5L331,425L-5,425Z/g,'').replace(/<rect[^>]*stroke-dasharray[^>]*>/g,'');if(n===1){const c=(m.match(/<path d="(M326\.779[^"]*)"/)||[])[1]||'';m=`<path d="${c}L-5,425L-5,-5Z" fill="${SEA}" stroke="none"/><path d="${c}"/>`}
  return `<rect width="600" height="420" fill="#fff" stroke="none"/><g transform="scale(1.8405) translate(0 ${OFF[n]})">${m.replace(/url\(#SEA\d?\)/g,SEA)}</g>`},
 /* שמות מקומות: מיקום בציור, גודל קבוע בכל תחנה */
 LAB=[[[96,190,'הים התיכון',1],[300,152,'חיפה'],[196,276,'תל אביב'],[262,318,'ירושלים']],[[226,60,'הים התיכון',1],[298,181,'חיפה']],[[404,112,'מפרץ חיפה',1],[190,330,'הר הכרמל',1],[248,214,'העיר התחתית']],[[248,214,'העיר התחתית'],[300,150,'הנמל',1]]],rnd=i=>((Math.sin(i*12.9898)*43758.5453)%1+1)%1;
/* אדם בקנה מידה: h גובה */
const man=(x,y,h,c=INK)=>`<g fill="${c}" stroke="none"><circle cx="${f1(x)}" cy="${f1(y-h*.92)}" r="${f1(h*.075)}"/><path d="M${f1(x-h*.1)} ${f1(y-h*.8)}q${f1(h*.1)} ${f1(-h*.05)} ${f1(h*.2)} 0l${f1(h*.03)} ${f1(h*.36)}h${f1(-h*.05)}l${f1(-h*.02)} ${f1(h*.44)}h${f1(-h*.05)}l${f1(-h*.01)} ${f1(-h*.38)}l${f1(-h*.01)} ${f1(h*.38)}h${f1(-h*.05)}l${f1(-h*.02)} ${f1(-h*.44)}h${f1(-h*.05)}z"/></g>`;
const tree=(x,y,r,h)=>`<path d="M${x} ${y}V${f1(y-h)}M${x} ${f1(y-h*.45)}l${f1(r*.4)} ${f1(-r*.5)}M${x} ${f1(y-h*.55)}l${f1(-r*.4)} ${f1(-r*.5)}"/><circle cx="${x}" cy="${f1(y-h)}" r="${r}" fill="#fff" fill-opacity=".6"/>`;

/* 1:500 ו-1:250: מסות באקסונומטריה. הבניין שלנו: בסיס רחב וקומה מוסטת */
function massing(){const P=(x,y,z)=>[300+(x-y)*13,232+(x+y)*7.4-z*13],box=(x,y,z,w,d,h,c)=>{const a=c||['#fff','#EDE6DF','#D9D0C7'];return poly([P(x,y+d,z),P(x+w,y+d,z),P(x+w,y+d,z+h),P(x,y+d,z+h)],`fill="${a[1]}"`)+poly([P(x+w,y,z),P(x+w,y+d,z),P(x+w,y+d,z+h),P(x+w,y,z+h)],`fill="${a[2]}"`)+poly([P(x,y,z+h),P(x+w,y,z+h),P(x+w,y+d,z+h),P(x,y+d,z+h)],`fill="${a[0]}"`)};
 const L=[];let q=3;for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){const x=i*9.4-3.6,y=j*8.6-3.2,near=i>=0&&j>=0&&i+j<=2;if(!i&&!j){L.push([x+y,box(x,y,0,7.4,6.4,2,['#FFF4EE','#F9CDB8','#F2A583'])+box(x+1.6,y+.4,2,4.2,5.2,2.2,['#FFF4EE','#F9CDB8','#F2A583'])]);continue}
  const two=!near&&rnd(q++)>.45,h=near?.9+rnd(q++)*.7:1.6+rnd(q++)*4.6;if(two){const s=3+rnd(q++)*1.4;L.push([x+y,box(x,y,0,s-.4,6.2,h)]);L.push([x+y+s,box(x+s,y+rnd(q++)*1.5,0,7-s,4.6,1.4+rnd(q++)*3.4)])}else L.push([x+y,box(x,y,0,6.8,6.2,h)]);}
 L.sort((a,b)=>a[0]-b[0]);return L.map(l=>l[1]).join('')}
/* 1:100: תכנית קומת קרקע */
function plan(){const B=`fill="${INK}" stroke="none"`,w=(x,y,a,b)=>rect(x,y,a,b,B),door=(x,y,r,s)=>`<path d="M${x} ${y}v${s*r}A${r} ${r} 0 0 ${s>0?0:1} ${x+r} ${y}" stroke-width=".9"/>`,win=(x,y,a,b)=>rect(x,y,a,b,'fill="#fff"')+(a>b?line(x,y+b/2,x+a,y+b/2):line(x+a/2,y,x+a/2,y+b));let st='';for(let i=0;i<11;i++)st+=line(306+i*9,96,306+i*9,142);
 return rect(60,40,480,340,'fill="#F7F3EF" stroke="none"')+`<g stroke="#D9D0C7" stroke-width=".7">${Array.from({length:23},(_,i)=>line(80+i*20,40,80+i*20,84)+line(80+i*20,336,80+i*20,380)).join('')}</g>`+rect(110,84,380,252,'fill="#fff" stroke="none"')
 +w(110,84,380,12)+w(110,324,380,12)+w(110,84,12,252)+w(478,84,12,252)+w(290,96,8,70)+w(290,206,8,118)+w(122,200,60,8)+w(222,200,68,8)+w(298,142,110,6)+w(400,206,78,8)
 +win(150,84,90,12)+win(150,324,110,12)+win(330,324,120,12)+win(478,236,12,64)+win(110,236,12,60)+rect(290,166,8,40,'fill="#fff" stroke="none"')+rect(182,200,40,8,'fill="#fff" stroke="none"')+rect(424,84,40,12,'fill="#fff" stroke="none"')+door(182,208,40,1)+door(424,96,40,1)
 +st+`<path d="M312 119h84m-7-4l7 4l-7 4"/>`+rect(330,240,74,40)+rect(338,228,18,9)+rect(376,228,18,9)+rect(338,283,18,9)+rect(376,283,18,9)+rect(140,228,34,76)+line(150,228,150,304)+rect(204,240,46,46)+rect(140,110,60,52)+rect(144,114,24,14)+rect(172,114,24,14)+rect(420,218,56,20)+`<circle cx="434" cy="228" r="5"/><circle cx="450" cy="228" r="5"/>`
 +`<g stroke-width=".8"><path d="M40 180h30M530 180h30" stroke-dasharray="10 3 2 3"/><circle cx="30" cy="180" r="9" fill="#fff"/><circle cx="570" cy="180" r="9" fill="#fff"/></g>`+`<circle cx="520" cy="352" r="16" fill="#fff"/><circle cx="520" cy="352" r="2"/><circle cx="84" cy="66" r="14" fill="#fff"/><circle cx="84" cy="66" r="2"/>`}
/* 1:50 ו-1:25: חתך */
function section(){const B=`fill="${INK}" stroke="none"`,w=(x,y,a,b)=>rect(x,y,a,b,B);let gr='';for(let i=0;i<46;i++)gr+=line(i*14-10,356,i*14-24,374);let st='M330 318';for(let i=0;i<11;i++)st+=`v-11h9`;
 return `<g stroke="#CFC7BF" stroke-width=".8">${gr}</g>`+line(0,356,600,356,'stroke-width="2"')+w(110,318,392,12)+w(110,330,16,40)+w(486,330,16,40)+w(110,196,12,122)+w(490,196,12,122)+w(110,186,220,12)+w(430,186,72,12)+w(190,76,12,110)+w(420,76,12,110)+w(180,64,262,12)+w(180,48,10,18)+w(432,48,10,18)+w(110,168,10,20)+w(492,168,10,20)
 +rect(110,232,12,58,'fill="#fff"')+rect(490,226,12,92,'fill="#fff"')+rect(420,104,12,60,'fill="#fff"')+`<path d="${st}" stroke-width="2.2" fill="none"/>`+rect(150,262,74,56,'fill="#fff" fill-opacity="0"')+line(150,290,224,290)+rect(240,118,60,68,'fill="none"')+line(270,118,270,186)+man(262,318,66)+man(360,186,62)+tree(552,356,30,96)+tree(48,356,24,74)}
/* 1:20 עד 1:5: פרט חיבור גג וקיר */
function detail(){let h='',ins='M300 420';for(let i=0;i<40;i++)h+=line(120+i*16,250,60+i*16,310);let c='';for(let i=0;i<150;i++){const x=196+rnd(i*3+1)*392,y=196+rnd(i*3+2)*62,r=1+rnd(i*3+3)*2.6;c+=`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}"/>`}
 const wave=(x0,y0,n,s,v)=>{let d=`M${x0} ${y0}`;for(let i=0;i<n;i++)d+=v?`q${i%2?-s:s} ${s*.35} 0 ${s*.7}`:`q${s*.35} ${i%2?s:-s} ${s*.7} 0`;return `<path d="${d}"/>`};
 let bl='';for(let i=0;i<3;i++)bl+=rect(180,262+i*56,64,52,'fill="#EDE6DF"')+rect(192,270+i*56,16,36,'fill="#fff"')+rect(216,270+i*56,16,36,'fill="#fff"');
 return rect(180,190,420,70,'fill="#E3DAD1" stroke-width="1.8"')+`<g fill="#fff" stroke-width=".7">${c}</g>`+rect(180,96,56,94,'fill="#E3DAD1" stroke-width="1.8"')+bl+rect(244,262,10,170,'fill="#fff"')+rect(142,96,38,330,'fill="#fff"')+`<g stroke-width=".9">${wave(152,100,34,18,1)}</g>`+rect(132,90,10,336,'fill="#fff"')+rect(236,154,364,36,'fill="#fff"')+`<g stroke-width=".9">${wave(240,172,40,13,0)}</g>`+poly([[236,154],[236,140],[600,118],[600,154]],'fill="#F3EFEB"')+`<path d="M600 114L252 136Q240 137 240 124V100" stroke="${OR}" stroke-width="4"/>`+`<path d="M122 90V80H250V96" stroke-width="3" /><path d="M122 90v8M250 96v6" stroke-width="3"/>`+rect(128,82,118,8,'fill="#D9D0C7"')+`<g fill="${INK}" stroke="none">${[0,1,2,3,4,5].map(i=>`<circle cx="${270+i*58}" cy="246" r="4"/>`).join('')}</g>`+line(196,240,600,240,'stroke-width="2"')+`<g fill="#CFC7BF" stroke-width=".7">${Array.from({length:52},(_,i)=>`<circle cx="${f1(262+rnd(i+70)*336)}" cy="${f1(108-(rnd(i+9)*9)+(262+rnd(i+70)*-0)*0+((600-(262+rnd(i+70)*336))*.063))}" r="${f1(3+rnd(i+31)*2.4)}"/>`).join('')}</g>`}
/* 1:1: הבניין עצמו */
function real(){let g='';for(let i=0;i<14;i++)g+=line(0,364+i*4.6,600,364+i*6,'stroke="#D9D0C7" stroke-width=".7"');let b='';for(let r=0;r<9;r++)for(let c=0;c<13;c++)b+=rect(120+c*26+(r%2?13:0),226+r*15.4,24.6,14,`fill="${['#EADFD5','#E4D7CB','#F0E7DE'][Math.floor(rnd(r*17+c)*3)]}" stroke="none"`);
 return rect(0,0,600,364,'fill="#F7F3EF" stroke="none"')+`<circle cx="506" cy="82" r="30" fill="${OR}" stroke="none"/>`+rect(0,364,600,60,'fill="#E9E1D9" stroke="none"')+g+tree(66,364,44,140)+`<g clip-path="url(#clb)">${b}</g>`+rect(120,226,340,138,'fill="none"')+rect(186,100,230,126,'fill="#fff"')+rect(178,90,246,12,'fill="#fff"')+rect(112,218,356,10,'fill="#fff"')+poly([[460,226],[492,238],[492,364],[460,364]],'fill="#CFC4B9"')+poly([[416,100],[442,110],[442,226],[416,226]],'fill="#D9D0C7"')+[206,262,318].map(x=>rect(x,124,40,80,'fill="#6E6761"')+line(x+20,124,x+20,204,'stroke="#fff"')).join('')+rect(150,258,96,72,'fill="#6E6761"')+line(198,258,198,330,'stroke="#fff"')+rect(330,262,48,102,`fill="${OR}"`)+`<circle cx="370" cy="316" r="2.4" fill="#fff" stroke="none"/>`+man(300,366,74)+man(420,372,78)+man(402,373,48)+`<defs><clipPath id="clb"><rect x="120" y="226" width="340" height="138"/></clipPath></defs>`}

/* לכל תחנה: ציור, מרכז וזום, ומסגרת כתומה של התחנה הבאה (במידות הציור) */
const D=[()=>map(0),()=>map(1),()=>map(2),massing,plan,section,detail,real],cache=[],
 V=[[0,300,210,1],[0,261,149,2.6],[1,300,210,1],[1,248,212,2.4],[2,300,210,1],[2,392,182,2.7],[3,300,210,1],[3,300,206,2.5],[4,300,210,1],[5,300,210,1],[5,232,110,2.6],[6,300,210,1],[6,232,160,2],[6,204,124,3.8],[7,300,210,1]];
const draw=n=>cache[n]||(cache[n]=D[n]());
/* המסגרת: אם התחנה הבאה באותו ציור, החלון שלה. אם זה ציור חדש, הנקודה שבה הוא יושב */
const JUMP={1:[261,149,56],3:[248,209,100],5:[392,182,92],7:[300,214,196],10:[196,62,74]};
function frame(k){const a=V[k],b=V[k+1];if(!b)return '';let x,y,w;if(b[0]===a[0]){[,x,y]=b;w=600/b[3]}else if(JUMP[k]){[x,y,w]=JUMP[k]}else return '';const h=w*.7;return `<rect class="cl-fr" x="${f1(x-w/2)}" y="${f1(y-h/2)}" width="${f1(w)}" height="${f1(h)}"/>`}
const vb=k=>{const v=V[k],w=600/v[3],h=420/v[3];return `${f1(v[1]-w/2)} ${f1(v[2]-h/2)} ${f1(w)} ${f1(h)}`};
const sheet=k=>`<svg class="cl-svg" viewBox="${vb(k)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round" class="cl-g">${draw(V[k][0])}</g>${(LAB[k]||[]).map(([x,y,t,q])=>`<text x="${x}" y="${y}" text-anchor="middle" font-size="${f1(15/V[k][3])}" font-weight="${q?400:500}" fill="${q?'#7A726B':INK}">${t}</text>`).join('')}${frame(k)}</svg>`;
const cap=k=>{const i=idx(S.path),n=ST[k][2]-S.path;return `<b dir="ltr">${ST[k][0]}</b><span>${esc(ST[k][1])}</span><small>${k===i?'התחנה שלך':k<i?'התחנה הושגה':`עוד ${n} נקודות`}</small>`};

const css=`.cl{display:grid;gap:18px}
.cl h2{font-size:30px;font-weight:700;margin:0;line-height:1.2}.cl-lead{color:#6E6761;margin:4px 0 0;font-size:16px}
.cl-pt{display:flex;align-items:baseline;gap:10px;margin:26px 0 0}.cl-pt b{font-size:64px;font-weight:700;line-height:1;letter-spacing:-2px}.cl-pt span{font-size:16px;line-height:1.35}.cl-pt small{display:block;color:#6E6761;font-size:14px}
.cl-nx{margin:22px 0 0;font-size:15px}.cl-nx i{display:block;height:4px;border-radius:2px;background:#E1DAD3;margin:8px 0 0;overflow:hidden}.cl-nx i u{display:block;height:100%;background:#F26B38}
.cl dl{margin:26px 0 0;border-top:1px solid #E1DAD3}.cl dl div{display:grid;grid-template-columns:84px 1fr;gap:10px;padding:11px 0;border-bottom:1px solid #E1DAD3;font-size:15px}.cl dt{color:#6E6761}.cl dd{margin:0}
.cl-go{margin-top:24px}
.cl-v{position:relative;overflow:hidden;border-radius:20px;background:#FBF9F7;border:1px solid #E1DAD3;aspect-ratio:4/3;min-height:0}
.cl-svg text{font-family:Heebo,Arial,sans-serif}.cl-svg{position:absolute;inset:0;width:100%;height:100%;display:block}.cl-g *{vector-effect:non-scaling-stroke}
.cl-fr{fill:none;stroke:#F26B38;stroke-width:2;vector-effect:non-scaling-stroke;stroke-dasharray:6 5}
.cl-cap{position:absolute;right:16px;bottom:16px;background:rgba(251,249,247,.94);border-radius:14px;padding:10px 16px;display:grid;gap:0;box-shadow:0 6px 20px rgba(31,28,26,.1)}.cl-cap b{font-size:24px;font-weight:700;line-height:1.2;text-align:right}.cl-cap span{font-size:15px}.cl-cap small{font-size:13px;color:#6E6761}
.cl-r{position:relative;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;padding:14px 0 2px;margin:0 -16px}.cl-r::-webkit-scrollbar{display:none}
.cl-rl{display:flex;min-width:1080px;margin:0 16px;background:#FBF9F7;border:1px solid #D9D2CB;border-radius:6px;box-shadow:0 8px 18px -10px rgba(31,28,26,.35),inset 0 -10px 14px -12px rgba(31,28,26,.18)}
.cl-s{flex:1;position:relative;height:66px;border:0;background:none;font:inherit;font-size:13px;color:#8F877F;cursor:pointer;padding:26px 0 0;min-width:0}
.cl-s::before{content:"";position:absolute;top:0;left:0;right:0;height:10px;background:repeating-linear-gradient(to left,#CFC7BF 0 1px,transparent 1px 10%)}
.cl-s::after{content:"";position:absolute;top:0;left:calc(50% - .5px);width:1px;height:20px;background:#A39B93}
.cl-s.done{color:#1F1C1A}.cl-s.done::after{background:#1F1C1A;width:2px}.cl-s.done::before{background:repeating-linear-gradient(to left,#1F1C1A 0 1px,transparent 1px 10%)}
.cl-s.now{color:#1F1C1A;font-weight:700}.cl-s.now::after{background:#F26B38;width:4px;left:calc(50% - 2px);height:22px}
.cl-s[aria-pressed="true"]{background:rgba(242,107,56,.1)}.cl-s:hover{background:rgba(31,28,26,.05)}
.cl-me{position:absolute;top:-15px;left:50%;transform:translateX(-50%);width:0;height:0;border:8px solid transparent;border-top:11px solid #F26B38;border-bottom:0}
.cl-in{animation:clin .55s cubic-bezier(.2,.75,.2,1)}.cl-out{animation:clout .55s cubic-bezier(.2,.75,.2,1) forwards}.cl-in.bk{animation-name:clinb}.cl-out.bk{animation-name:cloutb}
@keyframes clin{from{opacity:0;transform:scale(.55)}}@keyframes clout{to{opacity:0;transform:scale(2.2)}}@keyframes clinb{from{opacity:0;transform:scale(1.8)}}@keyframes cloutb{to{opacity:0;transform:scale(.55)}}
@media(prefers-reduced-motion:reduce){.cl-in,.cl-out{animation:none}.cl-out{display:none}}
body.desk .cl{grid-template-columns:320px minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;gap:20px clamp(32px,4vw,64px);height:100%;box-sizing:border-box}
body.desk .cl-i{overflow:auto;scrollbar-width:thin;scrollbar-color:#D9D2CB transparent}body.desk .cl-i h2{font-size:34px}
body.desk .cl-v{aspect-ratio:auto;height:100%}body.desk .cl-r{grid-column:1/-1;margin:0}body.desk .cl-rl{margin:0}
body.desk .cl-cap{right:24px;bottom:24px;padding:14px 22px}body.desk .cl-cap b{font-size:34px}
@media(max-width:1099px){.cl-i{order:3}.cl-hd{order:0}.cl-pt{margin-top:4px}}`;
{const s=document.createElement('style');s.textContent=css;document.head.appendChild(s)}

SC.path=()=>{const i=idx(S.path),nx=ST[i+1],pr=nx?Math.round((S.path-ST[i][2])/(nx[2]-ST[i][2])*100):100;if(S.clubAt!==i){S.clubAt=i;S.clubK=i}const k=S.clubK,desk=document.body.classList.contains('desk'),hd=`<h2>המועדון</h2><p class="cl-lead">כל הדפסה מקרבת מהמפה אל הבניין.</p>`;
 return {body:`<div class="cl">${desk?'':`<div class="cl-hd">${hd}</div>`}<div class="cl-i">${desk?hd:''}
 <div class="cl-pt"><b>${S.points}</b><span>${S.points===1?'נקודה למימוש':'נקודות למימוש'}<small>שוות ${S.points} ₪ הנחה</small></span></div>
 ${nx?`<div class="cl-nx">עוד ${nx[2]-S.path} נקודות ל-<bdi dir="ltr">${nx[0]}</bdi><i><u style="width:${pr}%"></u></i></div>`:'<div class="cl-nx">הגעת לתחנה האחרונה.</div>'}
 <dl><div><dt>צוברים</dt><dd>5% ממחיר כל הזמנה, אחרי קבלת המודל. עוד 5 נקודות על משוב על האתר.</dd></div><div><dt>מממשים</dt><dd>במסך הסיכום, לפני שליחת ההזמנה. נקודה אחת = 1 ₪.</dd></div></dl>
 <button class="btn cl-go" data-tab="a_upload">הזמנה חדשה</button></div>
 <div class="cl-v" role="img" aria-live="polite" aria-label="${esc(ST[k][0]+', '+ST[k][1])}">${sheet(k)}<div class="cl-cap">${cap(k)}</div></div>
 <div class="cl-r"><div class="cl-rl" role="group" aria-label="סרגל קני המידה">${ST.map((s,n)=>`<button class="cl-s ${n<i?'done':n===i?'now':''}" data-club="${n}" aria-pressed="${n===k}" aria-label="${esc(s[0]+', '+s[1])}">${n===i?'<i class="cl-me" aria-hidden="true"></i>':''}<span dir="ltr">${s[0]}</span></button>`).join('')}</div></div></div>`,side:['','','']}};

/* מעבר בין תחנות: מתקרבים אל תוך המסגרת או מתרחקים ממנה */
let t=0;
function show(k){const v=document.querySelector('.cl-v');if(!v||k===S.clubK||k<0||k>=N)return;const bk=k<S.clubK?' bk':'';S.clubK=k;v.querySelectorAll('.cl-out').forEach(e=>e.remove());const old=v.querySelector('.cl-svg');old.setAttribute('class','cl-svg cl-out'+bk);
 const w=document.createElement('div');w.innerHTML=sheet(k);const nw=w.firstChild;nw.setAttribute('class','cl-svg cl-in'+bk);old.after(nw);clearTimeout(t);t=setTimeout(()=>old.remove(),560);v.querySelector('.cl-cap').innerHTML=cap(k);v.setAttribute('aria-label',ST[k][0]+', '+ST[k][1]);
 document.querySelectorAll('.cl-s').forEach((b,n)=>b.setAttribute('aria-pressed',n===k));see()}
function see(){const r=document.querySelector('.cl-r'),b=r&&r.querySelector('[aria-pressed="true"]');if(!b||r.scrollWidth<=r.clientWidth)return;const a=b.getBoundingClientRect(),c=r.getBoundingClientRect();r.scrollBy({left:a.left+a.width/2-c.left-c.width/2,behavior:'smooth'})}
document.addEventListener('click',e=>{const b=e.target.closest('[data-club]');if(b){e.stopPropagation();show(+b.dataset.club)}},true);
document.addEventListener('keydown',e=>{if(S.scr!=='path'||S.sheet||!['ArrowLeft','ArrowRight'].includes(e.key)||/^(INPUT|TEXTAREA)$/.test(e.target.tagName))return;e.preventDefault();show(S.clubK+(e.key==='ArrowLeft'?1:-1));const b=document.querySelector(`[data-club="${S.clubK}"]`);if(b&&document.activeElement&&document.activeElement.closest('.cl-r'))b.focus()});
const _r=H.get('render');H.set('render',function(){_r();if(S.scr==='path')see()});
})();
