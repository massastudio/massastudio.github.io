/* מסה — האתר במחשב (מסך רחב, 1100 פיקסלים ומעלה).
   לפני כניסה: דף פתיחה מלא — "מעלים קובץ, מקבלים מודל". המודל מוצג כשרטוט (הקובץ) שראש ההדפסה הופך למודל מודפס.
   הרשמה / כניסה נפתחות בלוח צד. בלי חשבון אי אפשר להעלות קובץ, כדי שההזמנות יישמרו.
   אחרי כניסה: סרגל קבוע, פאנל A עם שלבי ההזמנה (מסכי האפליקציה), ואזור B רחב עם המודל. */
(function(){
if(!window.MASSA_LIVE||!window.MASSA_HOOK)return;
const H=window.MASSA_HOOK,S=H.S,esc=H.esc,mq=matchMedia('(min-width:1100px)');
const UNIT=m=>(window.MASSAEngine&&MASSAEngine.UNIT_MM[m.units])||1;
const isUser=()=>!!(window.__massaUser&&window.__massaUser());
const NEED='כדי להזמין ולראות הזמנות נכנסים לחשבון. כך כל ההזמנות נשמרות אצלך.';
let calOpen=false,calM=null,on=false,root,A,B,phone,stage,vkey=null,heroBuilt=false,pendingTab=null,wasUser=null,screenMount=false;

const css=`
body.desk{background:#F3EFEB;margin:0;-webkit-font-smoothing:antialiased}
body.desk .wrap{display:none}
#dk{display:none}
body.desk #dk{display:grid;grid-template-rows:64px minmax(0,1fr);height:100vh;color:#1F1C1A;font-family:Heebo,system-ui,sans-serif;--m:clamp(24px,4.4vw,72px)}
.dk-top{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:0 var(--m);background:rgba(243,239,235,.82);-webkit-backdrop-filter:saturate(160%) blur(18px);backdrop-filter:saturate(160%) blur(18px);border-bottom:1px solid rgba(31,28,26,.08);position:relative;z-index:6}
.dk-logo{justify-self:start;display:flex;align-items:center;font:700 18px Heebo,sans-serif;letter-spacing:.3px;background:none;border:0;color:inherit;cursor:pointer;padding:0}
.dk-logo img{width:37px;height:36px;margin-inline-end:12px;display:block}
.dk-logo span{font-weight:300;opacity:.35;margin:0 10px}
.dk-nav{display:flex;gap:4px}
.dk-nav button,.dk-acc{font:inherit;font-size:14px;background:none;border:0;border-radius:980px;padding:7px 14px;color:#1F1C1A;cursor:pointer}
.dk-nav button[aria-current="page"],.dk-acc[aria-current="page"]{background:rgba(31,28,26,.07);font-weight:500}
.dk-nav button:hover,.dk-acc:hover{background:rgba(31,28,26,.05)}
.dk-acc{justify-self:end;display:flex;align-items:center;gap:8px}
.dk-main{position:relative;display:grid;grid-template-columns:420px minmax(0,1fr);min-height:0;overflow:clip}
#dk[data-mode="hero"] .dk-main,#dk[data-mode="uhome"] .dk-main{display:block}
#dk[data-mode="uhome"] #dkB{position:absolute;inset:0}
#dk[data-mode="uhome"] #dkA{display:none}
#dk[data-mode="hero"] #dkB{position:absolute;inset:0}
#dkA{background:#FBF9F7;min-height:0;display:flex;flex-direction:column;box-shadow:0 0 0 1px rgba(31,28,26,.08);z-index:4}
#dk[data-mode="hero"] #dkA{position:absolute;top:0;bottom:0;left:0;width:440px;transform:translateX(-104%);transition:transform .42s cubic-bezier(.2,.75,.2,1),box-shadow .42s;box-shadow:none}
#dk[data-mode="hero"].auth #dkA{transform:none;box-shadow:0 30px 80px rgba(31,28,26,.22)}
.dkA-close{display:none;align-self:flex-end;margin:14px 14px 0;width:36px;height:36px;border-radius:50%;border:0;background:rgba(31,28,26,.06);font-size:18px;cursor:pointer;color:#1F1C1A}
#dk[data-mode="hero"] .dkA-close{display:block}
#dkA .phone{max-width:none;width:100%;flex:1;min-height:0;background:none;border-radius:0;padding:0;margin:0;display:flex}
#dkA .screen{flex:1;height:auto;max-height:none;min-height:0;border-radius:0;color:#1F1C1A;background:transparent;padding:8px 14px 0}
#dkA .sbar,#dkA .nav,#dkA .top .ib[data-go="menu"]{display:none}
#dkA .top .logo{visibility:hidden}
#dkA .top{border-bottom:0}
#dkA .top:not(:has(.ib[data-back])){display:none}
#dkA .ib{border:0;background:rgba(31,28,26,.06);border-radius:50%}
#dkA .btn{border-radius:980px;min-height:50px;font-size:16px;font-weight:500}
#dkA .lbl{font-size:14px;font-weight:500;color:#1F1C1A}
#dkA .field{border-radius:12px;border-color:#D9D2CB;background:#fff}
#dkA .field:focus-within{border-color:#1F1C1A}
#dkA .pp{border-radius:980px;border-color:#D9D2CB}
#dkA .pp.on{background:#1F1C1A;border-color:#1F1C1A}
#dkA .lnk{color:#1F1C1A}
#dkA .prog{position:relative;padding-top:26px;padding-bottom:12px;background:#FBF9F7;z-index:2}
#dkA .uperr{display:none}
#dkA .prog::before{content:attr(data-l);position:absolute;top:2px;right:16px;font-size:13px;color:#6E6761}
#dkA .prog span{height:3px}
#dkA .opt{border:1px solid #E1DAD3;border-radius:14px;background:#fff;color:#1F1C1A}
#dkA .opt.on{border-color:#1F1C1A;background:#fff;box-shadow:inset 0 0 0 1px #1F1C1A}
#dkA [data-pc]{display:none}
#dkA .upmob{display:none!important}
#dkA .updesk{display:block}
#dkA .bub-wrap{left:0;right:0;bottom:28px;flex-direction:row;justify-content:center;gap:14px}
.dk-scrim{position:absolute;inset:0;background:rgba(31,28,26,.18);opacity:0;pointer-events:none;transition:opacity .3s;z-index:3}
#dk[data-mode="hero"].auth .dk-scrim,#dk.how .dk-scrim{opacity:1;pointer-events:auto}
#dkB{position:relative;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:clip}
.h2{position:absolute;inset:0;overflow:hidden}
.h2 .hph,.h2 .hwf{position:absolute;inset:0;background:url(img/hero.jpg) center top/cover no-repeat}
.h2 .hwf{background-image:url(img/hero-wire.jpg);-webkit-mask-image:linear-gradient(to right,#000 var(--x,100%),transparent calc(var(--x,100%) + .5px));mask-image:linear-gradient(to right,#000 var(--x,100%),transparent calc(var(--x,100%) + .5px))}
.h2 .hnz{position:absolute;top:0;bottom:0;left:var(--x,100%);width:1.5px;margin-left:-.75px;background:linear-gradient(#F26B3800 0,#F26B3800 46%,#F26B38 54%,#F26B38);pointer-events:none}
.h2 .htx{position:relative;padding:clamp(36px,7vh,88px) var(--m) 0}
.h2 h1{font:700 clamp(42px,4.4vw,68px)/1.1 Heebo,sans-serif;color:#1F1C1A;margin:0;letter-spacing:-.6px;white-space:nowrap}
.h2 p{font-size:clamp(17px,1.35vw,21px);color:#6E6761;margin:12px 0 28px}
.h2 .cta{display:flex;gap:24px;align-items:center}
.btn-o{font:inherit;font-size:16px;font-weight:500;background:#F26B38;color:#fff;border:0;border-radius:980px;padding:13px 32px;cursor:pointer}
.btn-o:hover{background:#E05A28}
.btn-u{font:inherit;font-size:16px;font-weight:500;background:none;border:0;border-bottom:1px solid rgba(31,28,26,.35);color:#1F1C1A;cursor:pointer;padding:0 0 2px}
.uh{position:absolute;top:0;right:0;bottom:0;width:min(460px,40%);padding:clamp(32px,6vh,72px) var(--m) 32px 0;display:flex;flex-direction:column;gap:10px;overflow:auto}
.uh h1{font:500 clamp(28px,2.4vw,36px)/1.2 Heebo,sans-serif;color:#1F1C1A;margin:0}
.uh-dl{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:17px;color:#6E6761;margin:4px 0 14px}
.uh-dl b{color:#1F1C1A;font-weight:500}
.uh-dl input{font:inherit;font-size:14px;color:#1F1C1A;border:1px solid #D9D2CB;border-radius:980px;padding:4px 12px;background:rgba(255,255,255,.7)}
.dlb{display:inline-flex;align-items:center;gap:8px;font:inherit;font-size:15px;color:#1F1C1A;background:rgba(255,255,255,.65);border:1px solid rgba(31,28,26,.15);border-radius:980px;padding:6px 14px;cursor:pointer}
.dlb:hover{background:#fff;border-color:rgba(31,28,26,.35)}
.uh-dlw{position:relative}
.dkc{position:absolute;top:calc(100% + 8px);right:0;z-index:5;width:300px;background:#FBF9F7;border:1px solid rgba(31,28,26,.1);border-radius:16px;box-shadow:0 18px 40px rgba(31,28,26,.16);padding:14px;font-size:14px}
.dkc-h{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
.dkc-h b{font-weight:500;font-size:15px}
.dkc-n{width:30px;height:30px;border-radius:50%;border:0;background:none;cursor:pointer;font-size:16px;color:#1F1C1A}
.dkc-n:hover{background:rgba(31,28,26,.06)}.dkc-n:disabled{opacity:.25;cursor:default}
.dkc-g{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center}
.dkc-g .w{font-size:12px;color:#A39A92;padding:4px 0}
.dkc-g button{height:36px;border:0;border-radius:50%;background:none;font:inherit;font-size:14px;color:#1F1C1A;cursor:pointer}
.dkc-g button:hover:not(:disabled){background:rgba(31,28,26,.07)}
.dkc-g button:disabled{color:#CFC7BF;cursor:default}
.dkc-g button.t{box-shadow:inset 0 0 0 1px rgba(31,28,26,.3)}
.dkc-g button.s{background:#1F1C1A;color:#fff}
.dkc-f{display:flex;justify-content:space-between;margin-top:10px;padding-top:10px;border-top:1px solid #E6DFD8}
.dkc-f button{font:inherit;font-size:13px;color:#6E6761;background:none;border:0;cursor:pointer;padding:2px 0}
.dkc-f button:hover{color:#1F1C1A}
.uh .cta{display:flex;gap:22px;align-items:center;margin-bottom:22px}
.us{position:absolute;top:0;left:var(--m);width:min(400px,32%);padding-top:clamp(40px,7.5vh,88px)}
.us-h{font-size:14px;font-weight:500;color:#6E6761;margin:0 0 6px}
.srow{display:grid;grid-template-columns:1fr auto;gap:2px 12px;align-items:center;width:100%;text-align:right;font:inherit;background:none;border:0;border-top:1px solid rgba(31,28,26,.12);padding:12px 2px;cursor:pointer;color:#1F1C1A}
.srow:last-of-type{border-bottom:1px solid rgba(31,28,26,.12)}
.srow b{font-size:16px;font-weight:500}.srow small{grid-column:1;font-size:13px;color:#6E6761}
.srow .sa{grid-row:1/3;grid-column:2;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;border:1px solid rgba(31,28,26,.18);background:rgba(255,255,255,.6);color:#1F1C1A;font-size:14px;transition:background .2s,border-color .2s,transform .2s}
.srow:hover .sa{background:#fff;border-color:#1F1C1A;transform:translateX(-3px)}
.srow:focus-visible .sa{border-color:#1F1C1A}
.srow .sp{grid-column:1;height:2px;background:rgba(31,28,26,.1);border-radius:1px;overflow:hidden;margin-top:4px}.srow .sp i{display:block;height:100%;background:#1F1C1A}
.srow:hover{background:rgba(255,255,255,.35)}
.us-club{display:inline-flex;align-items:center;gap:8px;margin-top:16px;font:inherit;font-size:14px;font-weight:500;color:#fff;background:#F26B38;border:0;border-radius:10px;padding:8px 14px;cursor:pointer}
.us-club:hover{background:#E05A28}
.uh-card{background:rgba(251,249,247,.86);-webkit-backdrop-filter:blur(14px) saturate(140%);backdrop-filter:blur(14px) saturate(140%);border:1px solid rgba(31,28,26,.08);border-radius:18px;padding:16px}
.uh-card .alist{margin:0}.uh-card .arow{background:#fff}
.uh-club{display:flex;justify-content:space-between;align-items:center;width:100%;font:inherit;font-size:15px;color:#1F1C1A;background:none;border:0;border-top:1px solid #E6DFD8;padding:12px 2px 0;margin-top:6px;cursor:pointer}
.uh-club small{color:#6E6761;font-size:13px}
.uh-empty{font-size:15px;color:#6E6761;margin:0 0 4px}
.how{position:absolute;top:0;bottom:0;left:0;width:min(520px,92vw);box-sizing:border-box;background:#FBF9F7;z-index:4;padding:24px 36px;overflow:auto;transform:translateX(-104%);transition:transform .42s cubic-bezier(.2,.75,.2,1),box-shadow .42s;box-shadow:none}
#dk.how .how{transform:none;box-shadow:0 30px 80px rgba(31,28,26,.22)}
.how h2{font:700 30px Heebo,sans-serif;margin:8px 0 22px}
.how ol{list-style:none;margin:0;padding:0;counter-reset:s}
.how li{counter-increment:s;display:grid;grid-template-columns:44px 1fr;gap:4px 14px;padding:18px 0;border-top:1px solid #E6DFD8}
.how li::before{content:counter(s);grid-row:span 2;width:36px;height:36px;border-radius:50%;border:1.5px solid #1F1C1A;display:grid;place-items:center;font-weight:700}
.how li b{font-size:18px}.how li span{color:#6E6761;line-height:1.55}
.how .btn-o{margin-top:22px}
.dk-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:32px;position:relative}
.dk-view{position:absolute;inset:0}
.dk-cap{display:flex;gap:20px;align-items:center;padding:14px 28px;background:rgba(251,249,247,.85);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);border-top:1px solid rgba(31,28,26,.08);font-size:14px;color:#6E6761;min-height:24px}
.dk-cap b{color:#1F1C1A}
.dk-fit{padding:4px 12px;border-radius:980px;font-size:13px;font-weight:700}
.dk-fit.ok{background:#E6F2EA;color:#1E6B3F}.dk-fit.no{background:#FBEDE5;color:#9A3A12}
.uhero{display:flex;flex-direction:column;align-items:flex-start;height:100%;box-sizing:border-box;padding:clamp(28px,5vh,56px) var(--m) 24px;overflow:auto}
.uhero h1{font:700 30px/1.2 Heebo,sans-serif;color:#1F1C1A;margin:0}
.uhero p{font-size:16px;color:#6E6761;margin:6px 0 0}
.uhero .plate{align-self:center;margin:auto 0}
.plate{position:relative;width:min(440px,62%,54vh);aspect-ratio:300/312;flex:none;filter:drop-shadow(0 22px 26px rgba(31,28,26,.2)) drop-shadow(0 2px 3px rgba(31,28,26,.15))}
.plate svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.plate-dz{position:absolute;inset:11% 8% 13%;border:2px dashed transparent;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#3B3222;text-align:center;font:inherit;font-size:14px;background:transparent;cursor:pointer;transition:border-color .2s,background .2s}
.plate-dz b{font-size:18px;font-weight:700;color:#2A2218}
.plate-dz small{font-size:12px;color:#5E4F2E;direction:ltr}
.plate-dz:hover{border-color:rgba(42,34,24,.25)}
#dk.drag .plate-dz{border-color:#F26B38;background:rgba(242,107,56,.12)}
.plate-st{position:absolute;inset:11% 8% 13%;display:flex;align-items:center;justify-content:center}
.plate-st .card{background:rgba(251,249,247,.94);border-radius:14px;padding:16px 18px;text-align:center;color:#1F1C1A;font-size:14px;line-height:1.5;display:flex;flex-direction:column;gap:8px;align-items:center;max-width:90%}
.plate-st .bar{width:180px;height:4px;border-radius:2px;background:#E6DFD8;overflow:hidden}
.plate-st .bar span{display:block;height:100%;background:#F26B38;transition:width .2s}
#dkA .hm-t{text-align:right!important}
#dkA .hm-d .lbl{text-align:right!important}
#dkA .hm-left{justify-content:flex-start!important}
#dkA .list button{border:1px solid #E1DAD3!important;border-radius:14px!important;background:#fff}
#dkA .dlb{justify-content:flex-start}
#dkA .bub-wrap{display:none}
#dkA .pv,#dkA .pv + .sub{display:none!important}
#dkA .steps,#dkA .meter,#dkA .mobonly{display:none}
#dkv{direction:ltr}
#dkA .screen{scrollbar-width:thin;scrollbar-color:#D9D2CB transparent}
#dkA .fzt .btn{min-height:32px;padding:0 14px;font-size:13px}
#dkA .btn[data-trackid]{background:transparent;color:#1F1C1A;border:1px solid #D9D2CB;min-height:38px;font-weight:500}
.alist{margin-top:22px}
.alist-h{font-size:14px;font-weight:500;margin-bottom:8px}
.arow{width:100%;display:grid;grid-template-columns:1fr 18px;grid-template-rows:auto 4px;gap:8px 10px;align-items:center;text-align:right;font:inherit;background:#fff;border:1px solid #E1DAD3;border-radius:14px;padding:12px 14px;margin-bottom:8px;cursor:pointer;color:#1F1C1A}
.arow:hover{border-color:#BFB6AD}
.arow-t b{display:block;font-size:15px;font-weight:500}.arow-t small{display:block;font-size:13px;color:#6E6761;margin-top:2px}
.arow-p{grid-column:1;height:4px;border-radius:2px;background:#EDE7E1;overflow:hidden}.arow-p i{display:block;height:100%;border-radius:2px}
.arow-a{grid-row:1/3;grid-column:2;color:#6E6761}
.opan{height:100%;box-sizing:border-box;overflow:auto;padding:clamp(28px,5vh,56px) var(--m) 32px}
.opan-h{display:flex;gap:16px;align-items:center}
.opan-x{width:64px;height:64px;border-radius:16px;background:#fff;border:1px solid #E1DAD3;display:grid;place-items:center;font-size:13px;font-weight:700;color:#6E6761;flex:none}
.opan h2{font:700 30px/1.2 Heebo,sans-serif;margin:0;color:#1F1C1A}
.opan-h small{font-size:15px;color:#6E6761}
.opan-st{margin:26px 0 8px;font-size:17px}
.osteps{list-style:none;margin:18px 0 30px;padding:0;display:grid;grid-template-columns:repeat(5,1fr);gap:0}
.osteps li{position:relative;padding-top:22px;font-size:13px;color:#A39A92}
.osteps li::before{content:"";position:absolute;top:5px;right:0;left:0;height:2px;background:#E1DAD3}
.osteps li::after{content:"";position:absolute;top:0;right:0;width:12px;height:12px;border-radius:50%;background:#F3EFEB;border:2px solid #D2C9C0;box-sizing:border-box}
.osteps li.done{color:#1F1C1A}.osteps li.done::before{background:#1F1C1A}.osteps li.done::after{background:#1F1C1A;border-color:#1F1C1A}
.osteps li.cur{color:#1F1C1A;font-weight:700}.osteps li.cur::after{background:#F26B38;border-color:#F26B38}
.opan dl{display:grid;grid-template-columns:150px 1fr;gap:0;margin:0;max-width:720px;border-top:1px solid #E1DAD3}
.opan dt,.opan dd{margin:0;padding:12px 0;border-bottom:1px solid #E1DAD3;font-size:15px}
.opan dt{color:#6E6761}
.opan-note{margin-top:20px;padding:12px 16px;border-radius:12px;background:#FBEDE5;color:#8A3412;max-width:720px}
.opan-empty{height:100%;display:grid;place-items:center;color:#6E6761;font-size:16px}
/* עמוד שלם: מועדון, וכל מסך שאינו שלב בהזמנה. התוכן שלו ממלא את כל הרוחב */
#dk[data-mode="page"] .dk-main{grid-template-columns:minmax(0,1fr)}#dk[data-mode="page"] #dkB{display:none}
#dk[data-mode="page"] #dkA,#dk[data-mode="acct"] #dkA{background:none;box-shadow:none}
#dk[data-mode="page"] #dkA .top,#dk[data-mode="acct"] #dkA .top{display:none}
#dk[data-mode="page"] #dkA .screen{padding:0}#dk[data-mode="page"] #dkA .body{padding:clamp(20px,3.6vh,40px) var(--m) 24px;max-width:none}
#dk[data-mode="page"] #dkA .cl .btn{width:auto;padding:0 32px}
#dk[data-mode="page"] #dkA .body>h2{font-size:30px}#dk[data-mode="page"] #dkA .empty{padding:6px 0 0;text-align:right}#dk[data-mode="page"] #dkA .empty .btn{width:auto;padding:0 32px}
/* החשבון: תפריט קבוע מימין, והתוכן של מה שנבחר לידו */
#dk[data-mode="acct"] .dk-main{grid-template-columns:260px minmax(0,640px);gap:clamp(40px,6vw,96px);justify-content:center}
#dk[data-mode="acct"] #dkB{order:-1;overflow:auto;padding:clamp(28px,6vh,64px) 0 24px;display:block}
#dk[data-mode="acct"] #dkA .screen{padding:0}#dk[data-mode="acct"] #dkA .body{padding:clamp(28px,6vh,64px) 4px 40px;max-width:none}
#dk[data-mode="acct"] #dkA .body>h2{font-size:30px;margin:0 0 6px}#dk[data-mode="acct"] #dkA .body>.sub{font-size:16px;margin-bottom:22px}
#dk[data-mode="acct"] #dkA #pfform{max-width:420px}#dk[data-mode="acct"] #dkA .btn{width:max-content!important;padding:0 36px;margin-top:8px}#dk[data-mode="acct"]:not(.solo) #dkA .body:has(#pfform)>.sub{display:none}#dk[data-mode="acct"] #dkA .list{border:1px solid #E1DAD3}#dk[data-mode="acct"] #dkA .btn+.sub{text-align:right!important}#dk[data-mode="acct"] #dkA .body>h2{margin-bottom:14px}
#dk[data-mode="acct"].solo .dk-main{grid-template-columns:minmax(0,480px)}#dk[data-mode="acct"].solo #dkB{display:none}
.ac-w{padding:0 14px 18px;margin-bottom:10px;border-bottom:1px solid #E1DAD3}.ac-w b{display:block;font-size:20px;font-weight:700;overflow-wrap:anywhere}.ac-w small{display:block;font-size:14px;color:#6E6761;overflow-wrap:anywhere;text-align:right}
.ac-n{display:grid;gap:2px}.ac-n button{font:inherit;font-size:16px;text-align:right;background:none;border:0;border-radius:12px;padding:11px 14px;color:#1F1C1A;cursor:pointer}.ac-n button:hover{background:rgba(31,28,26,.05)}.ac-n button[aria-current="page"]{background:rgba(31,28,26,.07);font-weight:500}
.ac-n .ac-x{margin-top:10px;color:#6E6761}
body.desk button:focus-visible,body.desk a:focus-visible{outline:3px solid #F26B38;outline-offset:2px}
@media (max-height:720px){.h2 h1{font-size:44px}}
@media (prefers-reduced-motion:reduce){.plate-in,.plate-dz,#dkA,.how{transition:none}}
`;

const PEI=`<svg viewBox="0 0 300 312" aria-hidden="true"><defs>
<linearGradient id="peiG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#CDB781"/><stop offset=".55" stop-color="#BBA26A"/><stop offset="1" stop-color="#A88E57"/></linearGradient>
<filter id="peiT" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.15" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .16 0 0 0 0 .13 0 0 0 0 .07 0 0 0 .9 -.28" result="g"/><feComposite in="g" in2="SourceGraphic" operator="in" result="gr"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="gr"/></feMerge></filter>
<linearGradient id="peiS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<path d="M18 22H118L126 10H174L182 22H282Q290 22 290 30V288L276 302H24L10 288V30Q10 22 18 22Z" fill="url(#peiG)" filter="url(#peiT)"/>
<path d="M18 22H118L126 10H174L182 22H282Q290 22 290 30V288L276 302H24L10 288V30Q10 22 18 22Z" fill="url(#peiS)"/>
<rect x="138" y="14" width="24" height="4" rx="2" fill="#7E6A3F" opacity=".55"/>
<rect x="104" y="288" width="92" height="9" rx="2" fill="#F4EEDF" opacity=".85"/>
<text x="150" y="295" text-anchor="middle" font-family="Heebo,sans-serif" font-size="6.5" fill="#5E4F2E" direction="ltr">256 × 256 mm · PEI</text></svg>`;

function plateHTML(){const a=S.a;let st='';
 if(a.err)st=`<div class="plate-st"><div class="card" role="alert"><b>${esc(a.err.t)}</b><span>${a.err.m}</span><button class="btn-u" data-dkpick="1">בחירת קובץ אחר</button></div></div>`;
 else if(a.file&&(a.up<100||a.parsing||!a.model))st=`<div class="plate-st" aria-live="polite"><div class="card"><b>${esc(a.file)}</b><div class="bar"><span style="width:${a.up<100?a.up:100}%"></span></div><span style="color:#6E6761">${a.up<100?'מעלים את הקובץ…':a.server?'הקובץ יעובד אצלנו':'קוראים את המודל…'}</span></div></div>`;
 return `<div class="plate">${PEI}${st||`<button class="plate-dz" data-dkpick="1"><b>גוררים לכאן את הקובץ</b><span>או לחיצה לבחירה מהמחשב</span><small>Rhino · STL · OBJ · 3MF</small></button>`}</div>`}

function userPanel(){const f=window.__massaFirst?window.__massaFirst():'',dl=S.deadline;
 const left=dl?Math.ceil((new Date(dl)-new Date(new Date().toDateString()))/864e5):null;
 return `<h1>שלום${f?', '+esc(f):''}</h1>
 <div class="uh-dl"><div class="uh-dlw"><button class="dlb" data-dkcal="1" aria-expanded="${calOpen}" aria-haspopup="dialog"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>${dl?`ההגשה ${new Date(dl).toLocaleDateString('he-IL',{weekday:'short',day:'numeric',month:'numeric'})}${left!=null&&left>=0?` · עוד ${left===0?'היום':left===1?'יום אחד':left+' ימים'}`:''}`:'תאריך הגשה'}</button>${calOpen?calHTML(dl):''}</div></div>
 <div class="cta"><button class="btn-o" data-tab="a_upload">הזמנה חדשה</button></div>`}
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function calHTML(dl){const today=new Date(new Date().toDateString()),sel=dl?ymd(new Date(dl)):'';if(!calM){const b=dl?new Date(dl):today;calM=new Date(b.getFullYear(),b.getMonth(),1)}
 const y=calM.getFullYear(),m=calM.getMonth(),first=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate(),cur=y===today.getFullYear()&&m===today.getMonth();
 let g='';['א','ב','ג','ד','ה','ו','ש'].forEach(w=>g+=`<span class="w">${w}</span>`);for(let i=0;i<first;i++)g+='<span></span>';
 for(let d=1;d<=n;d++){const dt=new Date(y,m,d),k=ymd(dt);g+=`<button data-dkday="${k}" class="${k===ymd(today)?'t':''}${k===sel?' s':''}" ${dt<today?'disabled':''} aria-label="${dt.toLocaleDateString('he-IL',{weekday:'long',day:'numeric',month:'long'})}">${d}</button>`}
 return `<div class="dkc" role="dialog" aria-label="בחירת תאריך הגשה"><div class="dkc-h"><button class="dkc-n" data-dkmon="-1" ${cur?'disabled':''} aria-label="החודש הקודם">›</button><b>${calM.toLocaleDateString('he-IL',{month:'long',year:'numeric'})}</b><button class="dkc-n" data-dkmon="1" aria-label="החודש הבא">‹</button></div><div class="dkc-g">${g}</div>
 <div class="dkc-f">${dl?'<button data-dkday="">הסרת התאריך</button>':'<span></span>'}<button data-dkcal="0">סגירה</button></div></div>`}
function setDeadline(v){let i=document.getElementById('dl');if(!i){i=document.createElement('input');i.id='dl';i.type='hidden';root.appendChild(i)}
 if(!v){S.deadline=null;S.a.day=null}i.value=v||'';i.dispatchEvent(new Event('change',{bubbles:true}));if(!v)H.get('render')()}
const oname=o=>String(o.name||'').replace(/^מודל\s*·\s*/,'').replace(/\.(3dm|stl|obj|3mf|skp|rvt)$/i,'');
function statusCol(){const L=window.__massaOrders?window.__massaOrders():[],line=window.__massaStLine||(()=>'');
 const rows=L.map(o=>{const r=o.db||{},act=o.state==='active',pr=r.status==='printing'?Math.max(4,Math.min(99,r.print_progress||0)):null;
  return `<button class="srow" ${act?`data-trackid="${o.id}"`:'data-tab="orders"'}><b>${esc(oname(o))}</b><span class="sa" aria-hidden="true">←</span><small>${esc(line(o))}${o.arr&&act?` · ${o.recv==='ship'?'יגיע':'מוכן'} ${H.fmt(o.arr)}`:''}</small>${pr!=null?`<span class="sp" aria-hidden="true"><i style="width:${pr}%"></i></span>`:''}</button>`}).join('');
 return `<div class="us-h">${L.length?'הזמנות פעילות':'עוד אין הזמנות פעילות'}</div>${rows}<button class="us-club" data-go="path">המועדון שלי · ${S.points||0} נקודות למימוש <span aria-hidden="true">←</span></button>`}
function userHome(){return `<section class="uhero"><h1>הזמנה חדשה</h1><p>גוררים קובץ למשטח, או בוחרים מהמחשב.</p>${plateHTML()}</section>`}

const HOW=`<aside class="how" aria-label="איך זה עובד"><button class="dkA-close" style="display:block;margin:0 0 0 auto" data-dkclose="1" aria-label="סגירה">✕</button>
 <h2>איך זה עובד</h2><ol>
 <li><b>מעלים קובץ</b><span>קובץ Rhino, STL, OBJ או 3MF. רואים מיד את המודל על משטח ההדפסה, בוחרים קנה מידה ומקבלים הערכת מחיר.</span></li>
 <li><b>מאשרים מחיר סופי</b><span>אנחנו מכינים את הקובץ להדפסה ושולחים מחיר סופי ומועד. משלמים בביט רק אחרי שמאשרים.</span></li>
 <li><b>אוספים את המודל</b><span>מדפיסים ב-Bambu Lab X2D, ב-PLA מאט. איסוף בטכניון, בניין סגו, או משלוח.</span></li>
 </ol><button class="btn-o" data-dkauth="signup">הרשמה</button></aside>`;

function heroHTML(user){const layers='<div class="hph" aria-hidden="true"></div><div class="hwf" aria-hidden="true"></div><div class="hnz" aria-hidden="true"></div>';
 if(user)return `<section class="h2" aria-label="האזור האישי">${layers}<div class="uh"></div><div class="us" aria-label="הזמנות פעילות"></div></section>`;
 return `<section class="h2" aria-label="מעלים קובץ, מקבלים מודל">${layers}<div class="htx"><h1>מעלים קובץ, מקבלים מודל</h1><p>הדפסת מודלים לסטודנטים לאדריכלות</p>
 <div class="cta"><button class="btn-o" data-dkauth="signup">הרשמה</button><button class="btn-u" data-dkhow="1">איך זה עובד</button></div></div></section>`}

/* ראש ההדפסה: נכנס מימין ונעצר ב-42%, ואחר כך עוקב קלות אחרי העכבר */
let raf=0;
function runHero(){cancelAnimationFrame(raf);const el=B.querySelector('.h2');if(!el)return;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){el.style.setProperty('--x','42%');return}
 const REST=42,t0=performance.now();let x=100,target=REST,intro=true;const ease=t=>1-Math.pow(1-t,3);
 el.onpointermove=e=>{target=REST+(e.clientX/innerWidth-0.5)*30};
 (function f(now){if(!el.isConnected)return;if(intro){const t=Math.min(1,(now-t0)/2600);x=100-(100-REST)*ease(t);if(t>=1)intro=false}else x+=(target-x)*0.06;
  el.style.setProperty('--x',x.toFixed(2)+'%');raf=requestAnimationFrame(f)})(t0)}

function bb(model,sel){const mn=[1/0,1/0,1/0],mx=[-1/0,-1/0,-1/0];(sel&&sel.length?sel:model.layers.map((_,i)=>i)).forEach(i=>{const t=model.layers[i]&&model.layers[i].tris;if(!t)return;for(let j=0;j<t.length;j+=3)for(let d=0;d<3;d++){const v=t[j+d];if(v<mn[d])mn[d]=v;if(v>mx[d])mx[d]=v}});return isFinite(mn[0])?{mn,mx}:null}

function capHTML(){const a=S.a;if(!a.model)return '';const f=UNIT(a.model),b=bb(a.model,a.sel);if(!b)return `<b>${esc(a.file)}</b>`;
 const off=a.an&&a.bkey&&a.hid&&Object.values(a.hid).some(Boolean),mm=off?H.aEst().size:[0,1,2].map(d=>(b.mx[d]-b.mn[d])*f/a.scale),fits=mm[0]<=256&&mm[1]<=256&&mm[2]<=256;
 return `<b>${esc(a.file)}</b><span>1:${a.scale}</span><span>בהדפסה: ${mm.map(v=>(v/10).toFixed(1)).join(' × ')} ס״מ</span><span class="dk-fit ${fits?'ok':'no'}">${fits?'נכנס במשטח':'גדול מהמשטח, יחולק לחלקים'}</span>`}
function bedOv(){const a=S.a,f=UNIT(a.model),b=bb(a.model,a.sel);if(!b)return null;return {w:256*a.scale,cx:(b.mn[0]+b.mx[0])/2*f,cy:(b.mn[1]+b.mx[1])/2*f,z:b.mn[2]*f}}
/* מסכי ההזמנה מציירים את המודל בתצוגה קטנה בפאנל. במחשב התצוגה עוברת לאזור הרחב, עם כל הכלים שלה (בחירה, חיתוך, סימון מגרש) */
function stageEl(){let v=B.querySelector('#dkv');if(!v){B.innerHTML=`<div class="dk-stage"><div class="dk-view" id="dkv" role="img" aria-label="המודל"></div></div><div class="dk-cap"></div>`;v=B.querySelector('#dkv')}vkey='screen';return v}
function wrapM3(){if(!window.M3||M3.__dk)return;M3.__dk=true;const m0=M3.mount,mb=M3.mountBodies;
 M3.mount=function(el,model,sel,ov){if(on&&el&&A&&A.contains(el)){screenMount=true;el=stageEl();
   if(S.scr==='a_layers'&&(!ov||!ov.bed)){const bd=bedOv(),f=UNIT(model);if(bd)ov=Object.assign({f,seg:[],pts:[],key:'dk'},ov||{},{bed:bd,key:((ov&&ov.key)||'dk')+'|bed'+S.a.scale})}}
  return m0.call(this,el,model,sel,ov)};
 M3.mountBodies=function(el){if(on&&el&&A&&A.contains(el)){screenMount=true;arguments[0]=stageEl()}return mb.apply(this,arguments)}}

const LOOKSCR=['a_date','a_preview','a_pay'];
window.__dkStage=()=>on&&root&&isUser()?stageEl():null;
function syncB(){const a=S.a;if(S.scr==='b_lib'||S.scr==='b_model'){stageEl();return}
 if(screenMount||(a.model&&A.querySelector('.pv'))){if(!B.querySelector('#dkv'))stageEl();vkey='screen';const c=B.querySelector('.dk-cap');if(c)c.innerHTML=capHTML();return}
 if(a.model&&!a.err&&window.M3){const f=UNIT(a.model),b=bb(a.model,a.sel);if(!b){vkey=null;B.innerHTML=`<div class="dk-stage">${plateHTML()}</div>`;return}
  const key=[a.file,a.scale,(a.sel||[]).join(','),a.model.layers.length].join('|');
  const cap=capHTML();
  if(key===vkey){const c=B.querySelector('.dk-cap');if(c)c.innerHTML=cap;return}
  if(LOOKSCR.includes(S.scr)&&H.mountLook){try{H.mountLook(stageEl());const c=B.querySelector('.dk-cap');if(c)c.innerHTML=cap;return}catch(e){console.error(e)}}
  vkey=key;B.innerHTML=`<div class="dk-stage"><div class="dk-view" id="dkv" role="img" aria-label="המודל על משטח ההדפסה"></div></div><div class="dk-cap">${cap}</div>`;
  const ov={f,seg:[],pts:[],key:'dk|'+key,bed:{w:256*a.scale,cx:(b.mn[0]+b.mx[0])/2*f,cy:(b.mn[1]+b.mx[1])/2*f,z:b.mn[2]*f}};
  try{M3.mount(document.getElementById('dkv'),a.model,a.sel,ov)}catch(e){B.querySelector('.dk-stage').innerHTML='<p>התצוגה התלת-ממדית לא זמינה בדפדפן הזה</p>'}
  return}
 vkey=null;
 if(!a.file){const pl=B.querySelector('.uhero .plate');if(!pl)B.innerHTML=userHome();else pl.outerHTML=plateHTML();return}
 B.innerHTML=`<div class="dk-stage">${plateHTML()}</div>`}

/* החשבון: מה שבוחרים בתפריט מוצג לידו */
const ACCT=['menu','profile','info'],ORD=['orders','track','quote','a_bit','feedback'];
function acctNav(){const w=window.__massaWho?window.__massaWho():{},I=[['','הפרטים שלי'],...['חומרים ומחירים','איך זה עובד','מדיניות ביטול והחזרים','עזרה ומשוב'].map(x=>[x,x])];
 return `<div class="ac-w"><b>${esc(w.name||'')}</b><small dir="ltr">${esc(w.email||'')}</small></div><nav class="ac-n" aria-label="החשבון שלי">${I.map(([k,t])=>`<button ${k?`data-info="${k}"`:'data-go="profile"'} ${(k?S.scr==='info'&&S.info===k:S.scr==='profile')?'aria-current="page"':''}>${t}</button>`).join('')}<button class="ac-x" data-logout="1">יציאה מהחשבון</button></nav>`}
const STEPS=['נשלחה לתמחור','מחיר סופי ואישור','בהכנה ובהדפסה','מוכן','נמסר'];
function stepOf(st){return st==='quote'?0:['unpaid','paywait'].includes(st)?1:['queued','prep','printing','finishing'].includes(st)?2:['ready','shipped'].includes(st)?3:st==='delivered'?4:-1}
function orderPanel(){const O=S.orders||[];if(!O.length)return `<div class="opan-empty">עוד אין הזמנות. הזמנה חדשה מתחילה בסרגל למעלה.</div>`;
 const id=S.scr==='track'&&S.track?S.track.id:S.scr==='quote'?S.quoteId:S.scr==='a_bit'?S.payId:S.scr==='feedback'&&S.track?S.track.id:null;
 const o=O.find(x=>x.id===id)||O.find(x=>x.state!=='past')||O[0],r=o.db||{},k=stepOf(r.status),sum=(r.spec&&r.spec.summary)||[];
 const line=window.__massaStLine?window.__massaStLine(o):'';
 return `<section class="opan" aria-label="פרטי ההזמנה"><div class="opan-h"><div class="opan-x" aria-hidden="true">${esc((o.ext||'3D').toUpperCase())}</div><div><h2>${esc(o.name)}</h2><small>#${o.id} · ${o.price} ₪${o.arr?` · ${o.recv==='ship'?'יגיע עד':'מוכן לאיסוף'} ${H.fmt(o.arr)}`:''}</small></div></div>
 ${line?`<div class="opan-st">${esc(line)}</div>`:''}
 ${k>=0?`<ol class="osteps">${STEPS.map((t,i)=>`<li class="${i<k?'done':i===k?'cur':''}">${t}</li>`).join('')}</ol>`:`<div class="opan-note">${r.status==='failed'?'ההדפסה נכשלה. פרטים והמשך בהזמנה שבפאנל.':'ההזמנה בוטלה.'}</div>`}
 ${sum.length?`<dl>${sum.map(([a,b])=>`<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`:''}</section>`}

function sync(){if(!on)return;const u=isUser();
 if(u!==wasUser){root.classList.remove('auth','how');heroBuilt=false;wasUser=u;
  if(u&&pendingTab){const t=pendingTab;pendingTab=null;setTimeout(()=>{S.hist=[];S.scr=t;H.get('render')()},0)}}
 root.dataset.mode=u?'work':'hero';
 const tab=S.scr==='a_bit'?'orders':S.scr.startsWith('a_')?(S.scr!=='a_upload'&&H.isSite&&H.isSite()?'b_lib':'a_upload'):S.scr.startsWith('b_')?'b_lib':S.scr;
 root.querySelectorAll('.dk-nav button').forEach(b=>b.setAttribute('aria-current',(u?b.dataset.tab===tab:b.dataset.tab==='home')?'page':'false'));
 {const c=root.querySelector('.dk-acc'),h=A.querySelector('.body>h2');c.setAttribute('aria-current',u&&ACCT.includes(S.scr)?'page':'false');root.classList.toggle('solo',S.scr==='profile'&&!!h&&h.textContent!=='הפרטים שלי')}
 root.querySelector('.dk-acc span').textContent=u?'החשבון שלי':'כניסה';
 setInert();
 {const pr=A.querySelector('.prog');if(pr){const n=pr.children.length,k=pr.querySelectorAll('.on').length;pr.setAttribute('data-l','שלב '+k+' מתוך '+n)}}
 if(!u){if(heroBuilt!=='out'){vkey=null;B.innerHTML=heroHTML()+HOW;heroBuilt='out';runHero();setInert()}return}
 if(S.scr==='home'){root.dataset.mode='uhome';if(heroBuilt!=='in'){vkey=null;B.innerHTML=heroHTML(true);heroBuilt='in';runHero()}const p=B.querySelector('.uh');if(p)p.innerHTML=userPanel();const q=B.querySelector('.us');if(q)q.innerHTML=statusCol();return}
 heroBuilt=false;
 if(S.scr==='menu'){S.scr='profile';H.get('render')();return}
 if(ACCT.includes(S.scr)){root.dataset.mode='acct';vkey=null;B.innerHTML=acctNav();return}
 if(ORD.includes(S.scr)&&(S.orders||[]).length){vkey=null;B.innerHTML=orderPanel();return}
 if(!/^[ab]_/.test(S.scr)||S.scr==='a_bit'){root.dataset.mode='page';vkey=null;B.innerHTML='';return}
 syncB()}

function setInert(){const u=isUser(),h=root.querySelector('.how');A.inert=!u&&!root.classList.contains('auth');if(h)h.inert=!root.classList.contains('how')}
function openAuth(mode,note){root.classList.remove('how');root.classList.add('auth');setInert();if(window.__massaLogin)window.__massaLogin(mode,note||'')}
function closeAll(){root.classList.remove('auth','how');pendingTab=null;setInert()}

function take(f){const inp=document.getElementById('fin');if(!inp||!f)return;
 if(!isUser()){openAuth('signup','קודם נכנסים לחשבון, כדי שההזמנה תישמר אצלך. אחרי הכניסה גוררים את הקובץ שוב.');return}
 const dt=new DataTransfer();dt.items.add(f);inp.files=dt.files;S.hist=[];S.scr='a_upload';inp.dispatchEvent(new Event('change',{bubbles:true}))}

function build(){const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
 root=document.createElement('div');root.id='dk';root.setAttribute('dir','rtl');
 root.innerHTML=`<input type="file" id="fin" hidden accept=".3dm,.skp,.rvt,.stl,.obj,.3mf"><header class="dk-top"><button class="dk-logo" data-tab="home" aria-label="מסה MASSA, לדף הבית"><img src="img/mark.svg?v=1" alt="" width="37" height="36">מסה<span aria-hidden="true">|</span>MASSA</button>
 <nav class="dk-nav" aria-label="ניווט ראשי"><button data-tab="home">בית</button><button data-tab="a_upload">הזמנה חדשה</button><button data-tab="b_lib">ספריית אתרים</button><button data-tab="orders">ההזמנות שלי</button><button data-tab="path">המועדון</button></nav>
 <button class="dk-acc" data-dkacc="1"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg><span>כניסה</span></button></header>
 <main class="dk-main"><aside id="dkA" aria-label="שלבי ההזמנה"><button class="dkA-close" data-dkclose="1" aria-label="סגירה">✕</button></aside><section id="dkB" aria-label="המודל"></section><div class="dk-scrim" data-dkclose="1"></div></main>`;
 document.body.prepend(root);A=root.querySelector('#dkA');B=root.querySelector('#dkB');phone=document.querySelector('.phone');stage=document.querySelector('.stage');
 root.addEventListener('click',e=>{if(calOpen&&!e.target.closest('.uh-dlw')){calOpen=false;H.get('render')()}const t=e.target.closest('[data-dkpick],[data-dkauth],[data-dkhow],[data-dkclose],[data-dkacc],[data-tab],[data-dkcal],[data-dkmon],[data-dkday]');if(!t||!root.contains(t)||A.contains(t)&&!t.dataset.dkclose)return;const d=t.dataset,u=isUser();
  if(d.dkpick!==undefined){e.preventDefault();e.stopPropagation();if(!u){openAuth('signup',NEED);return}const i=document.getElementById('fin');i.value='';i.click();return}
  if(d.dkauth){e.preventDefault();e.stopPropagation();openAuth(d.dkauth);return}
  if(d.dkhow){e.preventDefault();e.stopPropagation();root.classList.remove('auth');root.classList.add('how');setInert();return}
  if(d.dkclose){e.preventDefault();e.stopPropagation();closeAll();return}
  if(d.dkcal!==undefined){e.preventDefault();e.stopPropagation();calOpen=d.dkcal!=='0'&&!calOpen?true:d.dkcal==='0'?false:!calOpen;if(calOpen)calM=null;H.get('render')();return}
  if(d.dkmon){e.preventDefault();e.stopPropagation();calM=new Date(calM.getFullYear(),calM.getMonth()+(+d.dkmon),1);H.get('render')();return}
  if(d.dkday!==undefined){e.preventDefault();e.stopPropagation();calOpen=false;setDeadline(d.dkday);return}
  if(d.dkacc){e.preventDefault();e.stopPropagation();if(!u){openAuth('signin');return}S.hist=[];S.scr='profile';H.get('render')();return}
  if(d.tab&&!u){e.preventDefault();e.stopPropagation();if(d.tab==='home'){closeAll();return}pendingTab=d.tab;openAuth('signin',d.tab==='path'?'הנקודות שמורות בחשבון. אחרי הכניסה המועדון ייפתח.':NEED)}
 },true);
 addEventListener('keydown',e=>{if(on&&e.key==='Escape'){if(calOpen){calOpen=false;H.get('render')();return}closeAll()}});
 let depth=0;const files=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files');
 addEventListener('dragenter',e=>{if(!on||!files(e))return;depth++;root.classList.add('drag')});
 addEventListener('dragleave',()=>{if(!on)return;depth=Math.max(0,depth-1);if(!depth)root.classList.remove('drag')});
 addEventListener('dragover',e=>{if(on&&files(e))e.preventDefault()});
 addEventListener('drop',e=>{if(!on)return;e.preventDefault();depth=0;root.classList.remove('drag');const f=e.dataTransfer&&e.dataTransfer.files[0];if(f)take(f)});
 document.addEventListener('change',e=>{if(on&&e.target.id==='fin'&&e.target.closest('#dk')&&isUser()&&!S.scr.startsWith('a_')){S.hist=[];S.scr='a_upload'}},true);
}

function enable(v){if(v===on)return;on=v;if(v&&!root)build();document.body.classList.toggle('desk',v);
 if(v)A.appendChild(phone);else if(phone&&stage)stage.prepend(phone);vkey=null;heroBuilt=false;wasUser=null;H.get('render')()}

const _r=H.get('render');H.set('render',function(){wrapM3();screenMount=false;_r();sync()});
mq.addEventListener('change',e=>enable(e.matches));enable(mq.matches);
})();
