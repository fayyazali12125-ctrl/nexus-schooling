/* Nexus Schooling System: Finance & Fee Collection module */
(function(){
const N=window.NX;const {S,$,esc}=N;
const TYPES={tuition:'Monthly fee',admission:'Admission fee',exam:'Exam fee',annual:'Annual charges',transport:'Transport',books:'Books & stationery',fine:'Late fine',other:'Other',adjustment:'Adjustment'};
const DTYPES=['Management','Sibling','Staff child','Merit','Orphan / needy','Free','Other'];
const CLASS_ORDER=['Play Group','Nursery','KG','Class 1','Class 2','Class 3','Class 4','Class 5','Class 6','Class 7','Class 8','Class 9','Class 10 (Matric)'];
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const rs=n=>'Rs '+Math.round(n||0).toLocaleString('en-US');
const num=n=>Math.round(n||0).toLocaleString('en-US');
const mLabel=m=>m?MONTHS[+m.slice(5)-1]+' '+m.slice(0,4):'';
const mShort=m=>MONTHS[+m.slice(5)-1]+'-'+m.slice(2,4);
const addM=(m,k)=>{let y=+m.slice(0,4),mo=+m.slice(5)-1+k;y+=Math.floor(mo/12);mo=((mo%12)+12)%12;return y+'-'+String(mo+1).padStart(2,'0')};
const sessionMonths=()=>{const s=(F.d&&F.d.settings.sessionStart)||'2026-04';return Array.from({length:12},(_,i)=>addM(s,i))};
const clsRank=c=>{const i=CLASS_ORDER.indexOf(c);return i<0?99:i};
const normPhone=p=>{let d=String(p||'').replace(/\D/g,'');if(d.length===10&&d[0]==='3')d='92'+d;else if(d.length===11&&d[0]==='0')d='92'+d.slice(1);else if(d.length===12&&d.startsWith('92')){}else if(d.length===13&&d.startsWith('0092'.slice(1)))d=d.slice(1);return d.length===12&&d.startsWith('923')?d:''};
const today=()=>N.today();
const CODE={c1:'MG',c2:'GT',c3:'SB',c4:'KP',c5:'GT2'};

const F={cid:null,d:null,sub:'counter',q:'',sel:'',cls:'',prof:'',loading:false,ov:null,imp:null,lastRcpt:null,defMin:1,waQueue:null,from:'',to:''};

/* ---------- data ---------- */
async function call(action,extra){const j=await N.api(action,{campusId:S.campusId,...extra});return j}
function take(j){if(!j||j.feeCampusId!==S.campusId)return;F.d=j;F.cid=j.feeCampusId;F.c=null;N.store.set('nx.fee.'+F.cid,JSON.stringify(j))}
async function load(force){
  if(!S.campusId){F.d=null;F.cid=null;return loadAll()}
  if(F.cid!==S.campusId){F.cid=S.campusId;F.c=null;try{F.d=JSON.parse(N.store.get('nx.fee.'+S.campusId)||'null')}catch(e){F.d=null}if(F.d&&F.d.feeCampusId!==S.campusId)F.d=null;F.sel='';F.prof=''}
  else if(!force&&F.d&&F.fresh===S.campusId){return}
  draw();F.loading=true;N.status('Loading fee records…');
  try{take(await call('feeBootstrap'));F.fresh=S.campusId;N.status('Up to date')}catch(e){N.status(e.message+(F.d?'. Showing last saved copy.':''))}
  F.loading=false;draw();
}
async function act(action,extra,okMsg){N.status('Saving…');try{const j=await call(action,extra);take(j);N.status(okMsg||'Saved ✓');draw();return j}catch(e){N.status('Not saved: '+e.message);alertBox(e.message);return null}}
function alertBox(t){const el=document.querySelector('#fDlg[open] .ferr')||document.querySelector('section[data-v=fees] .ferr:not([hidden])');if(el){el.textContent=t;el.hidden=false}}

/* ---------- calculations ---------- */
function calc(){
  if(F.c)return F.c;const d=F.d;if(!d)return null;
  const paid={},payOf={};
  d.payments.forEach(p=>{if(p.status==='void')return;p.allocations.forEach(a=>{paid[a.c]=(paid[a.c]||0)+a.a;(payOf[a.c]=payOf[a.c]||[]).push(p.id)})});
  const byS={};d.students.forEach(s=>{byS[s.id]={s,charges:[],payments:[],billed:0,paid:0,credit:0,due:0,months:[],grid:{}}});
  const tOrd=Object.keys(TYPES);
  d.charges.forEach(c=>{const x=byS[c.studentId];if(x)x.charges.push({...c,paid:paid[c.id]||0,pays:payOf[c.id]||[]})});
  d.payments.forEach(p=>{const x=byS[p.studentId];if(x)x.payments.push(p)});
  const sibKey=s=>{const p=normPhone(s.phone1)||normPhone(s.phone2);return p?p+'|'+String(s.fatherName||'').toLowerCase().replace(/[^a-z]/g,''):''};
  const sib={};d.students.forEach(s=>{const k=sibKey(s);if(k)(sib[k]=sib[k]||[]).push(s.id)});
  Object.values(byS).forEach(x=>{
    x.charges.sort((a,b)=>a.month.localeCompare(b.month)||tOrd.indexOf(a.type)-tOrd.indexOf(b.type)||a.createdAt.localeCompare(b.createdAt));
    x.payments.sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
    let credit=0;x.charges.forEach(c=>{if(c.amount<0)credit+=-c.amount});
    x.charges.forEach(c=>{if(c.amount<0){c.due=0;c.waived=0;return}x.billed+=c.amount;x.paid+=c.paid;const bal=Math.max(0,c.amount-c.paid),w=Math.min(bal,credit);c.waived=w;credit-=w;c.due=bal-w;x.due+=c.due});
    x.credit=credit;x.balance=x.due-credit;x.adjust=x.charges.filter(c=>c.amount<0).reduce((a,c)=>a-c.amount,0);
    const mm={};x.charges.forEach(c=>{if(c.amount<0)return;const g=mm[c.month]=mm[c.month]||{amount:0,paid:0,due:0,waived:0};g.amount+=c.amount;g.paid+=c.paid;g.due+=c.due;g.waived+=c.waived});
    for(const m in mm){const g=mm[m];g.st=g.due<=0?(g.paid>=g.amount?'paid':g.paid>0?'part':'adj'):(g.paid+g.waived)>0?'part':'due'}
    x.grid=mm;x.months=Object.keys(mm).filter(m=>mm[m].due>0).sort();
    const k=sibKey(x.s);x.sibs=k&&sib[k].length>1?sib[k].filter(id=>id!==x.s.id):[];
  });
  const list=Object.values(byS).sort((a,b)=>clsRank(a.s.className)-clsRank(b.s.className)||a.s.className.localeCompare(b.s.className)||(a.s.section||'').localeCompare(b.s.section||'')||a.s.name.localeCompare(b.s.name));
  F.c={byS,list};return F.c;
}
const net=s=>Math.max(0,(s.tuitionFee||0)-(s.discount||0));
const classes=()=>{const set=new Set(CLASS_ORDER);(F.d?F.d.students:[]).forEach(s=>s.className&&set.add(s.className));return [...set].sort((a,b)=>clsRank(a)-clsRank(b)||a.localeCompare(b))};
const usedClasses=()=>{const set=new Set();(F.d?F.d.students:[]).forEach(s=>s.className&&set.add(s.className));return [...set].sort((a,b)=>clsRank(a)-clsRank(b)||a.localeCompare(b))};
const sName=x=>x.s.name+(x.s.className?' · '+x.s.className+(x.s.section?' '+x.s.section:''):'');

/* ---------- styles ---------- */
document.head.insertAdjacentHTML('beforeend',`<style>
.fsub{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
.fsub button{min-height:42px;border-radius:21px;border:1.5px solid var(--line);background:var(--card);padding:0 16px;font-weight:700}
.fsub button[aria-pressed=true]{background:var(--navy);color:#fff;border-color:var(--navy)}
.fk{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin-bottom:16px}
.fk .card{padding:14px 16px}.fk b{display:block;font-size:clamp(22px,3vw,30px);font-weight:800;line-height:1.15;font-variant-numeric:tabular-nums}.fk .lbl{font-weight:600;font-size:14px}.fk .sub{font-size:13px;color:var(--mute)}
.fk .red b{color:var(--red)}.fk .grn b{color:var(--green)}
.cgrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:16px;align-items:start}
@media(max-width:860px){.cgrid{grid-template-columns:1fr}}
.res{display:flex;flex-direction:column;max-height:60vh;overflow:auto;margin-top:10px}
.res button{display:flex;justify-content:space-between;gap:10px;text-align:left;border:0;border-bottom:1px solid var(--line);background:transparent;padding:10px 6px;min-height:52px;align-items:center}
.res button[aria-current=true]{background:var(--blueL)}
.res b{display:block}.res span{font-size:13px;color:var(--mute)}
.amt{font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}.amt.r{color:var(--red)}.amt.g{color:var(--green)}
.ftab{width:100%;border-collapse:collapse;font-size:14.5px}
.ftab th,.ftab td{padding:9px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}
.ftab th{font-size:12.5px;color:var(--mute);font-weight:600;white-space:nowrap}
.ftab td.n,.ftab th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.ftab tfoot td{font-weight:800;border-bottom:0}
.ftab tr.grp td{background:var(--blueL);font-weight:800;color:var(--navy)}
.ftab .lnk{border:0;background:none;padding:0;font-weight:700;color:inherit;text-align:left;cursor:pointer;text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px}
.mg{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:10px 0}
@media(max-width:520px){.mg{grid-template-columns:repeat(4,1fr)}}
.mg div{border-radius:10px;padding:6px 4px;text-align:center;font-size:12px;border:1.5px solid var(--line);line-height:1.3}
.mg div b{display:block;font-size:13px}
.mg .paid{background:var(--greenL);border-color:transparent;color:var(--green)}.mg .due{background:var(--redL);border-color:transparent;color:var(--red)}.mg .part{background:var(--amberL);border-color:transparent;color:#8a5b00}.mg .nb{color:var(--mute)}.mg .adj{background:var(--blueL);border-color:transparent;color:var(--navy)}
.chk{display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid var(--line)}
.chk input{width:22px;height:22px;flex:none}.chk .g{flex:1}.chk .g span{display:block;font-size:13px;color:var(--mute)}
.frm{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px}
.frm label{font-size:13px;font-weight:600;display:grid;gap:4px}
.ferr{background:var(--redL);color:var(--red);padding:10px 12px;border-radius:10px;font-weight:600;margin:10px 0}
.fok{background:var(--greenL);color:var(--green);padding:12px 14px;border-radius:12px;font-weight:700;margin:10px 0}
#fDlg{width:min(860px,96vw);max-height:92vh;border:0;border-radius:18px;padding:0;background:var(--bg);color:var(--ink)}
#fDlg::backdrop{background:rgba(10,14,35,.55)}
#fDlg .dh{position:sticky;top:0;z-index:2;background:var(--navy);color:#fff;padding:14px 18px;display:flex;gap:10px;align-items:center}
#fDlg .dh b{font-size:18px;display:block}#fDlg .dh span{font-size:13px;opacity:.85}
#fDlg .dh button{margin-left:auto;background:rgba(255,255,255,.15);color:#fff;border:0;min-height:40px;min-width:40px;border-radius:10px;font-size:20px}
#fDlg .db{padding:16px 18px;display:grid;gap:14px}
.acts{display:flex;gap:8px;flex-wrap:wrap}
.badge{display:inline-block;padding:1px 8px;border-radius:12px;font-size:12px;font-weight:700;background:var(--blueL);color:var(--navy);margin-left:6px;vertical-align:middle}
.badge.r{background:var(--redL);color:var(--red)}.badge.a{background:var(--amberL);color:#8a5b00}.badge.g{background:var(--greenL);color:var(--green)}
.iconb{min-height:36px;border-radius:9px;border:1.5px solid var(--line);background:var(--card);padding:0 10px;font-size:13.5px;font-weight:600;white-space:nowrap}
.wa{background:#1fa855!important;border-color:#1fa855!important;color:#fff!important}
.filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center}
.filters .f{width:auto;flex:1 1 160px}
</style>`);

/* ---------- shell ---------- */
function root(){return $('#feeRoot')}
function draw(){
  const el=root();if(!el||document.querySelector('section[data-v=fees]').hidden)return;
  if(!S.campusId){drawAll();return}
  if(!F.d){el.innerHTML='<div class="card note">Loading fee records…</div>';return}
  const subs=[['counter','Fee counter'],['students','Students & dues'],['dues','Monthly dues & vouchers'],['reports','Reports'],['settings','Fee settings']];
  el.innerHTML=`<div class="tools" style="margin-bottom:8px"><h2 style="font-size:24px;flex:1 1 220px">Finance & fee collection</h2>
   <span class="note">Session ${esc(mLabel(sessionMonths()[0]))} – ${esc(mLabel(sessionMonths()[11]))}</span></div>
   <div class="fsub" role="group" aria-label="Fee sections">${subs.map(([k,n])=>`<button data-sub="${k}" aria-pressed="${F.sub===k}">${n}</button>`).join('')}</div><div id="fBody"></div>`;
  ({counter:dCounter,students:dStudents,dues:dDues,reports:dReports,settings:dSettings}[F.sub]||dCounter)();
  if(F.prof&&$('#fDlg').open)profile(F.prof,true);
}
document.addEventListener('click',e=>{const b=e.target.closest('#feeRoot [data-sub]');if(b){F.sub=b.dataset.sub;draw()}});

function kpis(c){
  let due=0,billed=0,paid=0,withDues=0,act=0,roll=0,disc=0;
  c.list.forEach(x=>{billed+=x.billed;paid+=x.paid;due+=Math.max(0,x.balance);if(x.balance>0)withDues++;if(x.s.status!=='left'){act++;roll+=net(x.s);disc+=x.s.tuitionFee&&x.s.discountType!=='Free'?Math.min(x.s.discount,x.s.tuitionFee):0}});
  const t=today();let tc=0,tn=0;F.d.payments.forEach(p=>{if(p.status!=='void'&&p.date===t&&p.method!=='Imported'){tc+=p.amount;tn++}});
  return {due,billed,paid,withDues,act,roll,disc,tc,tn};
}

/* ---------- all campuses (admin) ---------- */
async function loadAll(){
  if(!N.isAdmin())return;const ids=S.campuses.map(c=>c.id);F.ov=F.ov||{};drawAll();
  for(const id of ids){try{const j=await N.api('feeBootstrap',{campusId:id});F.ov[id]=j}catch(e){F.ov[id]={err:e.message}}if(!S.campusId)drawAll()}
}
function drawAll(){
  const el=root();if(!el)return;
  if(!N.isAdmin()){el.innerHTML='';return}
  const rows=S.campuses.map(c=>{const j=F.ov&&F.ov[c.id];if(!j)return `<tr><td><b>${esc(c.name)}</b></td><td colspan="6" class="note">Loading…</td></tr>`;if(j.err)return `<tr><td><b>${esc(c.name)}</b></td><td colspan="6" class="note">${esc(j.err)}</td></tr>`;
    const save=F.d,sc=F.c;F.d=j;F.c=null;const k=kpis(calc());F.d=save;F.c=sc;
    return {c,k,html:`<tr><td><b>${esc(c.name)}</b></td><td class="n">${k.act}</td><td class="n">${num(k.roll)}</td><td class="n">${num(k.paid)}</td><td class="n"><b style="color:var(--red)">${num(k.due)}</b></td><td class="n">${k.withDues}</td><td class="n">${num(k.tc)}</td><td><button class="btn" style="min-height:36px" data-fopen="${esc(c.id)}">Open</button></td></tr>`}});
  const T={act:0,roll:0,paid:0,due:0,wd:0,tc:0};rows.forEach(r=>{if(r.k){T.act+=r.k.act;T.roll+=r.k.roll;T.paid+=r.k.paid;T.due+=r.k.due;T.wd+=r.k.withDues;T.tc+=r.k.tc}});
  el.innerHTML=`<div class="card"><h2 style="font-size:22px;margin-bottom:4px">Fees: all campuses</h2><p class="note" style="margin-top:0">Choose a campus to collect fees, print vouchers or see its students.</p>
  <div style="overflow-x:auto"><table class="ftab"><thead><tr><th>Campus</th><th class="n">Students</th><th class="n">Monthly fee roll</th><th class="n">Collected (session)</th><th class="n">Dues remaining</th><th class="n">Students with dues</th><th class="n">Collected today</th><th></th></tr></thead>
  <tbody>${rows.map(r=>typeof r==='string'?r:r.html).join('')}</tbody><tfoot><tr><td>All campuses</td><td class="n">${T.act}</td><td class="n">${num(T.roll)}</td><td class="n">${num(T.paid)}</td><td class="n" style="color:var(--red)">${num(T.due)}</td><td class="n">${T.wd}</td><td class="n">${num(T.tc)}</td><td></td></tr></tfoot></table></div></div>`;
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-fopen]');if(b){$('#campusSel').value=b.dataset.fopen;$('#campusSel').onchange({target:{value:b.dataset.fopen}})}});

/* ---------- counter ---------- */
function search(q){const c=calc();q=q.trim().toLowerCase();if(!q)return [];const d=q.replace(/\D/g,'');
  return c.list.filter(x=>{const s=x.s;return s.name.toLowerCase().includes(q)||String(s.fatherName).toLowerCase().includes(q)||(s.grNo&&String(s.grNo).toLowerCase()===q)||(d.length>=4&&(String(s.phone1).replace(/\D/g,'').includes(d)||String(s.phone2).replace(/\D/g,'').includes(d)))}).slice(0,40)}
function dCounter(){
  const c=calc(),k=kpis(c);
  const todayP=F.d.payments.filter(p=>p.date===today()&&p.method!=='Imported').sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  $('#fBody').innerHTML=`<div class="fk">
   <div class="card grn"><div class="lbl">Collected today</div><b>${rs(k.tc)}</b><div class="sub">${k.tn} receipt${k.tn===1?'':'s'}</div></div>
   <div class="card red"><div class="lbl">Total dues remaining</div><b>${rs(k.due)}</b><div class="sub">${k.withDues} students have dues</div></div>
   <div class="card"><div class="lbl">Collected this session</div><b>${rs(k.paid)}</b><div class="sub">of ${rs(k.billed)} billed</div></div></div>
  <div class="cgrid"><div class="card"><h3 style="font-size:18px;margin-bottom:8px">Find student</h3>
   <input class="f" id="fq" type="search" placeholder="Name, father's name, GR no. or phone" value="${esc(F.q)}" autocomplete="off" aria-label="Search student">
   <div class="res" id="fres"></div></div>
   <div class="card" id="fcol"></div></div>
  <div class="card" style="margin-top:16px"><h3 style="font-size:18px;margin-bottom:6px">Today's receipts</h3>${todayP.length?rcptTable(todayP):'<p class="note">No fee received yet today.</p>'}</div>`;
  results();colPanel();
  $('#fq').addEventListener('input',e=>{F.q=e.target.value;results()});
}
function results(){const el=$('#fres');if(!el)return;const c=calc();
  const r=F.q.trim()?search(F.q):c.list.filter(x=>x.balance>0).sort((a,b)=>b.months.length-a.months.length||b.balance-a.balance).slice(0,12);
  el.innerHTML=(F.q.trim()?'':'<div class="note" style="padding:4px 6px">Most pending (type to search):</div>')+(r.map(x=>`<button data-pick="${esc(x.s.id)}" aria-current="${F.sel===x.s.id}"><span style="flex:1"><b>${esc(x.s.name)}${x.s.status==='left'?' <span class="badge r">left</span>':''}</b><span>s/o, d/o ${esc(x.s.fatherName||'—')} · ${esc(x.s.className)}${x.s.grNo?' · GR '+esc(x.s.grNo):''}</span></span><span class="amt ${x.balance>0?'r':'g'}">${x.balance>0?rs(x.balance):'Clear'}</span></button>`).join('')||'<p class="note" style="padding:6px">No student found.</p>')}
document.addEventListener('click',e=>{const b=e.target.closest('#fres [data-pick]');if(b){F.sel=b.dataset.pick;F.lastRcpt=null;results();colPanel();if(innerWidth<860)$('#fcol').scrollIntoView({behavior:'smooth'})}});
function colPanel(){
  const el=$('#fcol');if(!el)return;const c=calc(),x=c.byS[F.sel];
  if(F.lastRcpt){const p=F.d.payments.find(p=>p.id===F.lastRcpt);const y=p&&c.byS[p.studentId];if(p&&y){el.innerHTML=`<div class="fok">✓ ${rs(p.amount)} received from ${esc(y.s.name)}. Receipt ${esc(p.id)}</div>
    <p>Remaining dues now: <b class="amt ${y.balance>0?'r':'g'}">${y.balance>0?rs(y.balance):'Nothing, all clear'}</b></p>
    <div class="acts"><button class="btn pri" data-rc="${esc(p.id)}">⤓ Receipt (PDF)</button><button class="btn wa" data-war="${esc(p.id)}">WhatsApp receipt</button><button class="btn" data-next>Next student</button></div>`;return}}
  if(!x){el.innerHTML='<div class="empty"><b>Fee counter</b><br>Search and tap a student to collect fee. Tick the months being paid, enter the amount received, and print the receipt.</div>';return}
  const open=x.charges.filter(ch=>ch.due>0);
  el.innerHTML=`<div style="display:flex;gap:10px;align-items:start;flex-wrap:wrap"><div style="flex:1"><h3 style="font-size:20px">${esc(x.s.name)}</h3><div class="note">s/o, d/o ${esc(x.s.fatherName||'—')} · ${esc(x.s.className)}${x.s.section?' '+esc(x.s.section):''}${x.s.grNo?' · GR '+esc(x.s.grNo):''}<br>Monthly fee ${rs(net(x.s))}${x.s.discount?' (after '+rs(x.s.discount)+' '+esc(x.s.discountType||'discount')+')':''}${x.s.phone1?' · '+esc(x.s.phone1):''}</div></div>
   <button class="iconb" data-prof="${esc(x.s.id)}">Full record</button></div>
   ${grid(x)}
   <div class="ferr" hidden></div>
   ${open.length?`<div style="margin-top:6px"><div class="note" style="font-weight:600;margin-bottom:4px">Pending dues (oldest first): tick what is being paid</div>${open.map(ch=>`<label class="chk"><input type="checkbox" data-ch="${esc(ch.id)}" data-due="${ch.due}" checked><span class="g"><b>${esc(mLabel(ch.month))}</b> · ${esc(TYPES[ch.type]||ch.type)}<span>${esc(ch.note||'')}${ch.paid?' Already paid '+rs(ch.paid)+'.':''}</span></span><span class="amt">${rs(ch.due)}</span></label>`).join('')}</div>`:`<p class="fok" style="font-weight:600">No dues pending${x.credit?'. Advance credit '+rs(x.credit):''}.</p>`}
   <div class="acts" style="margin:8px 0"><button class="iconb" data-addnext="${esc(x.s.id)}">+ Add next month's fee (advance)</button></div>
   ${open.length?`<div class="frm" style="margin-top:8px"><label>Amount received (Rs)<input class="f" id="fAmt" type="number" inputmode="numeric" min="1" step="1"></label>
   <label>Paid by<select class="f" id="fMeth"><option>Cash</option><option>Bank deposit</option><option>JazzCash</option><option>Easypaisa</option><option>Cheque</option></select></label>
   <label>Date<input class="f" id="fDate" type="date" value="${today()}" max="${today()}"></label>
   <label style="grid-column:1/-1">Note (optional)<input class="f" id="fNote" placeholder="e.g. paid by uncle, bank slip no."></label></div>
   <div id="fAlloc" class="note" style="margin:8px 0"></div>
   <button class="btn grn" id="fCollect" style="width:100%;min-height:52px;font-size:17px">Receive fee & make receipt</button>`:''}`;
  syncAmt();
}
function checked(){return [...document.querySelectorAll('#fcol [data-ch]')].filter(i=>i.checked)}
function syncAmt(){const a=$('#fAmt');if(!a)return;const t=checked().reduce((s,i)=>s+ +i.dataset.due,0);a.value=t||'';allocNote()}
function allocNote(){const el=$('#fAlloc');if(!el)return;const x=calc().byS[F.sel];const amt=+($('#fAmt').value||0),sel=new Set(checked().map(i=>i.dataset.ch));const {al,left}=allocate(x,sel,amt);
  const tot=checked().reduce((s,i)=>s+ +i.dataset.due,0);
  el.innerHTML=!amt?'Enter the amount received.':left>0?`<span style="color:var(--red);font-weight:700">This is ${rs(left)} more than the ticked dues (${rs(tot)}). Tick more months or use "Add next month's fee".</span>`:
   `Goes to: ${al.map(a=>{const ch=x.charges.find(c=>c.id===a.c);return esc(mShort(ch.month))+' '+(a.a<ch.due?'(part '+num(a.a)+')':'')}).join(', ')}. Remaining after this: <b>${rs(Math.max(0,x.balance-amt))}</b>`}
function allocate(x,sel,amount){let left=Math.round(amount);const al=[];for(const ch of x.charges){if(!sel.has(ch.id)||ch.due<=0)continue;const a=Math.min(ch.due,left);if(a>0){al.push({c:ch.id,a});left-=a}if(left<=0)break}return {al,left}}
document.addEventListener('change',e=>{if(e.target.matches('#fcol [data-ch]'))syncAmt()});
document.addEventListener('input',e=>{if(e.target.id==='fAmt')allocNote()});
document.addEventListener('click',async e=>{
  const t=e.target;
  if(t.id==='fCollect'){const x=calc().byS[F.sel];const amt=Math.round(+($('#fAmt').value||0));const {al,left}=allocate(x,new Set(checked().map(i=>i.dataset.ch)),amt);
    const err=$('#fcol .ferr');err.hidden=true;
    if(amt<=0){err.textContent='Enter the amount received.';err.hidden=false;return}
    if(left>0){err.textContent='Amount is more than the ticked dues.';err.hidden=false;return}
    t.disabled=true;t.textContent='Saving…';
    const j=await act('collect',{payment:{studentId:x.s.id,amount:amt,method:$('#fMeth').value,date:$('#fDate').value,note:$('#fNote').value,allocations:al}},'Fee received ✓');
    if(j&&j.payment){F.lastRcpt=j.payment.id;F.q='';draw()}else{t.disabled=false;t.textContent='Receive fee & make receipt'}}
  else if(t.closest('[data-next]')){F.lastRcpt=null;F.sel='';F.q='';draw();setTimeout(()=>$('#fq')&&$('#fq').focus(),50)}
  else if(t.closest('[data-addnext]')){const id=t.closest('[data-addnext]').dataset.addnext,x=calc().byS[id];
    const have=new Set(x.charges.filter(c=>c.type==='tuition').map(c=>c.month));const sm=sessionMonths();let m=sm.find(m=>!have.has(m)&&(!x.s.joinMonth||m>=x.s.joinMonth));
    if(!m){const last=[...have].sort().pop()||sm[0];m=addM(last,1)}
    if(!net(x.s)){alertBox('This student has no monthly fee set. Edit the student first.');return}
    await act('addCharge',{charge:{studentId:id,month:m,type:'tuition',gross:x.s.tuitionFee,discount:x.s.discount,amount:net(x.s),note:'Added at counter'}},mLabel(m)+' fee added ✓')}
  else if(t.closest('[data-rc]'))receiptPdf(t.closest('[data-rc]').dataset.rc);
  else if(t.closest('[data-war]'))waReceipt(t.closest('[data-war]').dataset.war);
  else if(t.closest('[data-prof]'))profile(t.closest('[data-prof]').dataset.prof);
  else if(t.closest('[data-vch]'))voucherPdf([t.closest('[data-vch]').dataset.vch],null);
  else if(t.closest('[data-wad]'))waDue(t.closest('[data-wad]').dataset.wad);
  else if(t.closest('[data-void]')){const b=t.closest('[data-void]');if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to cancel receipt';setTimeout(()=>{b.dataset.sure='';b.textContent='Cancel'},4000);return}
    const reason=prompt('Reason for cancelling receipt '+b.dataset.void+'?')||'';await act('voidPayment',{id:b.dataset.void,reason},'Receipt cancelled')}
});
function grid(x){const sm=sessionMonths();return `<div class="mg">${sm.map(m=>{const g=x.grid[m];const cls=!g?'nb':g.st;return `<div class="${cls}" title="${esc(mLabel(m))}"><b>${MONTHS[+m.slice(5)-1]}</b>${!g?(x.s.joinMonth&&m<x.s.joinMonth?'—':'not billed'):g.st==='paid'?'Paid':g.st==='adj'?'Adjusted':g.due?num(g.due):'Paid + adj.'}</div>`}).join('')}</div>`}
function rcptTable(list,showStudent=true){const c=calc();return `<div style="overflow-x:auto"><table class="ftab"><thead><tr><th>Receipt</th><th>Date</th>${showStudent?'<th>Student</th>':''}<th>For</th><th>Method</th><th class="n">Amount</th><th></th></tr></thead><tbody>${list.map(p=>{const x=c.byS[p.studentId];const ms=[...new Set(p.allocations.map(a=>{const ch=x&&x.charges.find(c=>c.id===a.c);return ch?mShort(ch.month):''}))].join(', ');
  return `<tr style="${p.status==='void'?'opacity:.5;text-decoration:line-through':''}"><td><b>${esc(p.id)}</b></td><td>${esc(p.date)}</td>${showStudent?`<td>${x?`<button class="lnk" data-prof="${esc(x.s.id)}">${esc(x.s.name)}</button><div class="note">${esc(x.s.className)}</div>`:''}</td>`:''}<td style="font-size:13px">${esc(ms)}</td><td>${esc(p.method)}<div class="note">${esc(p.receivedBy)}</div></td><td class="n"><b>${num(p.amount)}</b></td>
  <td style="white-space:nowrap">${p.status==='void'?'<span class="badge r">cancelled</span>':`<button class="iconb" data-rc="${esc(p.id)}">Receipt</button> <button class="iconb wa" data-war="${esc(p.id)}">WhatsApp</button>${N.isAdmin()?` <button class="iconb" data-void="${esc(p.id)}">Cancel</button>`:''}`}</td></tr>`}).join('')}</tbody></table></div>`}

/* ---------- students ---------- */
function dStudents(){
  const c=calc(),cls=usedClasses();
  $('#fBody').innerHTML=`<div class="filters"><select class="f" id="fCls" aria-label="Class"><option value="">All classes</option>${cls.map(n=>`<option ${F.cls===n?'selected':''}>${esc(n)}</option>`).join('')}</select>
   <input class="f" id="fq2" type="search" placeholder="Search name, father, GR, phone" value="${esc(F.q2||'')}" aria-label="Search">
   <select class="f" id="fShow" aria-label="Show" style="flex:0 1 170px"><option value="">All students</option><option value="due" ${F.show==='due'?'selected':''}>With dues only</option><option value="disc" ${F.show==='disc'?'selected':''}>With discount</option><option value="left" ${F.show==='left'?'selected':''}>Left school</option></select>
   <button class="btn pri" id="fAddSt">+ Add student</button><button class="btn" id="fXl">⤓ Excel</button></div>
   <div class="card" style="overflow-x:auto" id="fStTable"></div>
   <p class="note">Tap a name to open the full record: month-by-month fee, add dues or adjustments, voucher, receipts and WhatsApp.</p>`;
  stTable();
  $('#fCls').onchange=e=>{F.cls=e.target.value;stTable()};$('#fShow').onchange=e=>{F.show=e.target.value;stTable()};
  $('#fq2').addEventListener('input',e=>{F.q2=e.target.value;stTable()});
  $('#fAddSt').onclick=()=>editStudent(null);$('#fXl').onclick=excel;
}
function stTable(){const c=calc();const q=(F.q2||'').trim().toLowerCase();
  let l=c.list.filter(x=>(!F.cls||x.s.className===F.cls)&&(F.show==='left'?x.s.status==='left':F.show==='due'?x.balance>0:F.show==='disc'?(x.s.discount>0||x.s.discountType==='Free'):x.s.status!=='left'||x.balance>0));
  if(q){const ids=new Set(search(q).map(x=>x.s.id));l=l.filter(x=>ids.has(x.s.id))}
  const sm=sessionMonths();let html='',cur=null,T={n:0,fee:0,bal:0},G=null;
  const flush=()=>{if(G)html+=`<tr class="grp"><td colspan="5">${esc(cur)}: ${G.n} students</td><td class="n">${num(G.fee)}</td><td></td><td class="n">${num(G.bal)}</td><td></td></tr>`};
  const rows=[];
  l.forEach(x=>{if(x.s.className!==cur){if(G)rows.push(['g',cur,G]);cur=x.s.className;G={n:0,fee:0,bal:0}}G.n++;G.fee+=net(x.s);G.bal+=Math.max(0,x.balance);T.n++;T.fee+=net(x.s);T.bal+=Math.max(0,x.balance);rows.push(['s',x])});if(G)rows.push(['g',cur,G]);
  // class header first then students
  const out=[];let buf=[];rows.forEach(r=>{if(r[0]==='s')buf.push(r[1]);else{out.push(`<tr class="grp"><td colspan="5">${esc(r[1])} · ${r[2].n} student${r[2].n===1?'':'s'}</td><td class="n">${num(r[2].fee)}</td><td></td><td class="n">${num(r[2].bal)}</td><td></td></tr>`);buf.forEach(x=>out.push(stRow(x)));buf=[]}});
  $('#fStTable').innerHTML=l.length?`<table class="ftab"><thead><tr><th>GR</th><th>Student</th><th>Father</th><th>Contact</th><th>Discount</th><th class="n">Monthly fee</th><th>Pending months</th><th class="n">Dues</th><th></th></tr></thead><tbody>${out.join('')}</tbody>
   <tfoot><tr><td colspan="5">Total · ${T.n} students</td><td class="n">${num(T.fee)}</td><td></td><td class="n" style="color:var(--red)">${num(T.bal)}</td><td></td></tr></tfoot></table>`:'<div class="empty"><b>No students here.</b><br>Add students one by one, or ask the administrator to import the Excel sheet (Fee settings → Import).</div>'}
function stRow(x){const s=x.s;return `<tr><td>${esc(s.grNo||'')}</td><td><button class="lnk" data-prof="${esc(s.id)}">${esc(s.name)}</button>${s.section?` <span class="note">${esc(s.section)}</span>`:''}${x.sibs.length?'<span class="badge" title="Sibling(s) in this campus">sibling</span>':''}${s.status==='left'?'<span class="badge r">left</span>':''}</td><td>${esc(s.fatherName)}</td><td style="white-space:nowrap">${esc(s.phone1||'')}</td>
  <td>${s.discountType==='Free'?'<span class="badge g">Free</span>':s.discount?num(s.discount)+' <span class="note">'+esc(s.discountType||'')+'</span>':''}</td><td class="n">${num(net(s))}</td>
  <td style="font-size:13px">${x.months.length?`<span class="badge ${x.months.length>=3?'r':'a'}">${x.months.length}</span> ${esc(x.months.map(mShort).join(', '))}`:x.credit?'<span class="badge g">advance '+num(x.credit)+'</span>':''}</td>
  <td class="n"><b class="amt ${x.balance>0?'r':''}">${x.balance>0?num(x.balance):'–'}</b></td>
  <td style="white-space:nowrap">${x.balance>0?`<button class="iconb wa" data-wad="${esc(s.id)}" aria-label="WhatsApp reminder to ${esc(s.name)}">WhatsApp</button> <button class="iconb" data-vch="${esc(s.id)}">Voucher</button>`:''}</td></tr>`}

/* ---------- profile dialog ---------- */
if(!$('#fDlg'))document.body.insertAdjacentHTML('beforeend','<dialog id="fDlg"></dialog>');
$('#fDlg').addEventListener('close',()=>{F.prof=''});
$('#fDlg').addEventListener('click',e=>{if(e.target.id==='fDlg'||e.target.closest('[data-x]'))$('#fDlg').close()});
function profile(id,refresh){
  const c=calc(),x=c.byS[id],dlg=$('#fDlg');if(!x){if(dlg.open)dlg.close();return}F.prof=id;const s=x.s;
  const sm=sessionMonths(),scroll=dlg.scrollTop;
  dlg.innerHTML=`<div class="dh"><div><b>${esc(s.name)}</b><span>s/o, d/o ${esc(s.fatherName||'—')} · ${esc(s.className)}${s.section?' '+esc(s.section):''}${s.grNo?' · GR '+esc(s.grNo):''}</span></div><button data-x aria-label="Close">×</button></div>
  <div class="db"><div class="ferr" hidden></div>
   <div class="acts"><button class="btn grn" data-collect="${esc(id)}">Collect fee</button><button class="btn" data-vch="${esc(id)}">⤓ Voucher</button><button class="btn wa" data-wad="${esc(id)}">WhatsApp reminder</button><button class="btn" data-edit="${esc(id)}">Edit details</button></div>
   <div class="fk" style="margin:0"><div class="card"><div class="lbl">Billed</div><b>${num(x.billed)}</b><div class="sub">Monthly fee ${num(net(s))}${s.discount?' · discount '+num(s.discount)+' ('+esc(s.discountType||'')+')':''}</div></div><div class="card grn"><div class="lbl">Paid</div><b>${num(x.paid)}</b><div class="sub">${x.payments.filter(p=>p.status!=='void').length} payments${x.adjust?' · adjusted '+num(x.adjust):''}</div></div><div class="card ${x.balance>0?'red':'grn'}"><div class="lbl">${x.balance<0?'Advance credit':'Dues remaining'}</div><b>${num(Math.abs(x.balance))}</b><div class="sub">${x.months.length?x.months.length+' month'+(x.months.length>1?'s':'')+' pending':'Nothing pending'}</div></div></div>
   <div class="card"><h3 style="font-size:17px">Session fee record</h3>${grid(x)}<div class="note">Green paid · amber part paid · red unpaid · blue cleared by adjustment · grey not billed.</div></div>
   <div class="card"><h3 style="font-size:17px;margin-bottom:6px">Dues and adjustments</h3>
    ${x.charges.length?`<div style="overflow-x:auto"><table class="ftab"><thead><tr><th>Month</th><th>Item</th><th class="n">Amount</th><th class="n">Paid</th><th class="n">Remaining</th><th></th></tr></thead><tbody>${x.charges.map(ch=>`<tr><td>${esc(mLabel(ch.month))}</td><td>${esc(TYPES[ch.type]||ch.type)}${ch.discount>0?` <span class="note">(${num(ch.gross)} − ${num(ch.discount)} discount)</span>`:''}<div class="note">${esc(ch.note)}</div></td><td class="n">${num(ch.amount)}</td><td class="n">${ch.paid?num(ch.paid):''}</td><td class="n"><b>${ch.amount<0?'':ch.due?num(ch.due):ch.waived?'adjusted':'✓'}</b></td><td>${ch.paid?'':`<button class="iconb" data-delch="${esc(ch.id)}">Remove</button>`}</td></tr>`).join('')}</tbody></table></div>`:'<p class="note">No dues yet.</p>'}
    <form id="fAddCh" class="frm" style="margin-top:12px"><label>Month<select class="f" name="month">${[...new Set([...sm,addM(sm[11],1)])].map(m=>`<option value="${m}" ${m===today().slice(0,7)?'selected':''}>${esc(mLabel(m))}</option>`).join('')}</select></label>
     <label>Type<select class="f" name="type">${Object.entries(TYPES).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
     <label>Amount (Rs)<input class="f" name="amount" type="number" inputmode="numeric" step="1" required placeholder="e.g. 500"></label>
     <label>Note<input class="f" name="note" placeholder="e.g. Mid-term exam"></label>
     <button class="btn pri" style="align-self:end">Add</button></form>
    <p class="note" style="margin-bottom:0">To reduce dues (waive or correct), choose <b>Adjustment</b> and enter a minus amount, e.g. −500.</p></div>
   <div class="card"><h3 style="font-size:17px;margin-bottom:6px">Payments</h3>${x.payments.length?rcptTable(x.payments,false):'<p class="note">No payments yet.</p>'}</div>
   <div class="card"><h3 style="font-size:17px;margin-bottom:6px">Details</h3><div class="note" style="font-size:15px;line-height:1.7;color:var(--ink)">
    Phone: ${s.phone1?`<a href="tel:${esc(s.phone1)}">${esc(s.phone1)}</a>`:'—'}${s.phone2&&s.phone2!==s.phone1?' · '+esc(s.phone2):''}<br>Address: ${esc(s.address||'—')}<br>
    ${s.dob?'Date of birth: '+esc(s.dob)+'<br>':''}Fee from: ${esc(s.joinMonth?mLabel(s.joinMonth):'start of session')} · Status: ${esc(s.status)}<br>
    ${x.sibs.length?'Siblings: '+x.sibs.map(i=>`<button class="lnk" data-prof="${esc(i)}">${esc(c.byS[i].s.name)} (${esc(c.byS[i].s.className)})</button>`).join(', ')+'<br>':''}${s.notes?'Notes: '+esc(s.notes):''}</div></div>
  </div>`;
  if(!dlg.open)dlg.showModal();else if(refresh)dlg.scrollTop=scroll;
}
document.addEventListener('submit',async e=>{if(e.target.id!=='fAddCh')return;e.preventDefault();const f=new FormData(e.target),amt=Math.round(+f.get('amount'));
  if(!amt){alertBox('Enter an amount');return}if(amt<0&&f.get('type')!=='adjustment'){alertBox('Only an Adjustment can be a minus amount');return}
  await act('addCharge',{charge:{studentId:F.prof,month:f.get('month'),type:f.get('type'),gross:amt,discount:0,amount:amt,note:f.get('note')}},'Added ✓')});
document.addEventListener('click',async e=>{const t=e.target;
  const del=t.closest('[data-delch]');if(del){if(del.dataset.sure!=='1'){del.dataset.sure='1';del.textContent='Sure?';setTimeout(()=>{del.dataset.sure='';del.textContent='Remove'},4000);return}await act('deleteCharge',{id:del.dataset.delch},'Removed');return}
  const col=t.closest('[data-collect]');if(col){$('#fDlg').close();F.sub='counter';F.sel=col.dataset.collect;F.lastRcpt=null;if(location.hash!=='#fees')location.hash='#fees';draw();return}
  const ed=t.closest('[data-edit]');if(ed)editStudent(ed.dataset.edit)});

function editStudent(id){
  const x=id&&calc().byS[id],s=x?x.s:{name:'',fatherName:'',grNo:'',className:F.cls||'',section:'',phone1:'',phone2:'',address:'',tuitionFee:'',discount:0,discountType:'',status:'active',joinMonth:today().slice(0,7),notes:'',gender:'',dob:'',admissionDate:today()};
  const dlg=$('#fDlg'),sm=sessionMonths();F.prof='';
  dlg.innerHTML=`<div class="dh"><div><b>${x?'Edit student':'Add student'}</b><span>${esc(N.campusName(S.campusId))}</span></div><button data-x aria-label="Close">×</button></div>
  <form class="db" id="fStForm"><div class="ferr" hidden></div><div class="frm">
   <label>Student name *<input class="f" name="name" required value="${esc(s.name)}"></label>
   <label>Father's name<input class="f" name="fatherName" value="${esc(s.fatherName)}"></label>
   <label>GR no.<input class="f" name="grNo" value="${esc(s.grNo)}"></label>
   <label>Class<input class="f" name="className" list="fClsList" required value="${esc(s.className)}"></label>
   <label>Section<input class="f" name="section" value="${esc(s.section)}"></label>
   <label>Gender<select class="f" name="gender"><option value=""></option><option value="M" ${s.gender==='M'?'selected':''}>Male</option><option value="F" ${s.gender==='F'?'selected':''}>Female</option></select></label>
   <label>Contact no. (WhatsApp)<input class="f" name="phone1" inputmode="tel" value="${esc(s.phone1)}" placeholder="03xx-xxxxxxx"></label>
   <label>Second contact<input class="f" name="phone2" inputmode="tel" value="${esc(s.phone2)}"></label>
   <label style="grid-column:1/-1">Address<input class="f" name="address" value="${esc(s.address)}"></label>
   <label>Full monthly fee (Rs)<input class="f" name="tuitionFee" type="number" min="0" step="1" inputmode="numeric" value="${esc(s.tuitionFee)}"></label>
   <label>Discount per month (Rs)<input class="f" name="discount" type="number" min="0" step="1" inputmode="numeric" value="${esc(s.discount)}"></label>
   <label>Discount type<select class="f" name="discountType"><option value=""></option>${DTYPES.map(t=>`<option ${s.discountType===t?'selected':''}>${t}</option>`).join('')}</select></label>
   <label>Fee starts from<select class="f" name="joinMonth">${[...new Set([s.joinMonth,...sm].filter(Boolean))].sort().map(m=>`<option value="${m}" ${m===s.joinMonth?'selected':''}>${esc(mLabel(m))}</option>`).join('')}</select></label>
   <label>Date of birth<input class="f" name="dob" type="date" value="${esc(s.dob)}"></label>
   <label>Status<select class="f" name="status"><option value="active">Studying</option><option value="left" ${s.status==='left'?'selected':''}>Left school</option></select></label>
   <label style="grid-column:1/-1">Notes<input class="f" name="notes" value="${esc(s.notes)}"></label></div>
   <datalist id="fClsList">${classes().map(c=>`<option value="${esc(c)}">`).join('')}</datalist>
   <p class="note" id="fNet"></p>
   <div class="acts"><button class="btn pri">${x?'Save changes':'Add student'}</button><button type="button" class="btn" data-x>Cancel</button></div>
   <p class="note">Changing the fee or discount applies to months billed from now on. Months already billed keep their amount; change those with an Adjustment.</p></form>`;
  const upd=()=>{const f=dlg.querySelector('form');const n=Math.max(0,(+f.tuitionFee.value||0)-(+f.discount.value||0));$('#fNet').textContent='Monthly fee to pay: '+rs(n)};upd();
  dlg.querySelector('form').addEventListener('input',upd);
  dlg.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const o=Object.fromEntries(new FormData(e.target));if(x)o.id=x.s.id;
    if(+o.discount>+o.tuitionFee){alertBox('Discount cannot be more than the fee');return}
    const j=await act('saveStudent',{student:o},x?'Saved ✓':'Student added ✓');if(j){if(x)profile(x.s.id);else dlg.close()}});
  if(!dlg.open)dlg.showModal();
}

/* ---------- monthly dues & vouchers ---------- */
function dDues(){
  const c=calc(),sm=sessionMonths(),cur=today().slice(0,7),def=F.gm||(sm.includes(cur)?cur:sm[0]);F.gm=def;
  const rows=sm.map(m=>{let b=0,n=0,p=0,d=0,un=0;c.list.forEach(x=>{const g=x.grid[m];if(g){n++;b+=g.amount;p+=g.paid;d+=g.due;if(g.due>0)un++}});return {m,b,n,p,d,un}});
  $('#fBody').innerHTML=`<div class="cgrid"><div class="card"><h3 style="font-size:18px;margin-bottom:6px">Add monthly fee (dues)</h3>
   <p class="note" style="margin-top:0">Adds each studying student's monthly fee (after discount) for the month you choose. Students already billed for that month are skipped, so pressing it twice is safe.</p>
   <div class="frm"><label>Month<select class="f" id="gM">${sm.map(m=>`<option value="${m}" ${m===def?'selected':''}>${esc(mLabel(m))}</option>`).join('')}</select></label>
   <label>Class<select class="f" id="gC"><option value="">All classes</option>${usedClasses().map(n=>`<option ${F.gc===n?'selected':''}>${esc(n)}</option>`).join('')}</select></label></div>
   <p id="gPrev" style="font-weight:600"></p><div class="ferr" hidden></div><button class="btn grn" id="gGo">Add fee for this month</button></div>
   <div class="card"><h3 style="font-size:18px;margin-bottom:6px">Fee vouchers (A4, 3 copies)</h3>
   <p class="note" style="margin-top:0">Each page has a Parent copy, School copy and Office copy with the school logo. A voucher shows the chosen month plus all earlier unpaid months.</p>
   <div class="frm"><label>Voucher for month<select class="f" id="vM">${[...sm,addM(sm[11],1)].map(m=>`<option value="${m}" ${m===def?'selected':''}>${esc(mLabel(m))}</option>`).join('')}</select></label>
   <label>Class<select class="f" id="vC"><option value="">All classes</option>${usedClasses().map(n=>`<option>${esc(n)}</option>`).join('')}</select></label>
   <label>Due date<input class="f" type="date" id="vD"></label></div>
   <label class="chk" style="border:0"><input type="checkbox" id="vOnly" checked><span class="g">Only students who have dues</span></label>
   <button class="btn pri" id="vGo">⤓ Download vouchers (PDF)</button> <span class="note" id="vCount"></span></div></div>
   <div class="card" style="margin-top:16px;overflow-x:auto"><h3 style="font-size:18px;margin-bottom:6px">Month-wise position</h3>
   <table class="ftab"><thead><tr><th>Month</th><th class="n">Students billed</th><th class="n">Billed</th><th class="n">Collected</th><th class="n">Remaining</th><th class="n">Not paid</th></tr></thead><tbody>
   ${rows.map(r=>`<tr><td><b>${esc(mLabel(r.m))}</b></td><td class="n">${r.n||'–'}</td><td class="n">${r.n?num(r.b):''}</td><td class="n">${r.n?num(r.p):''}</td><td class="n" style="color:var(--red)"><b>${r.d?num(r.d):r.n?'✓':''}</b></td><td class="n">${r.un||''}</td></tr>`).join('')}</tbody>
   <tfoot><tr><td>Session</td><td></td><td class="n">${num(rows.reduce((a,r)=>a+r.b,0))}</td><td class="n">${num(rows.reduce((a,r)=>a+r.p,0))}</td><td class="n" style="color:var(--red)">${num(rows.reduce((a,r)=>a+r.d,0))}</td><td></td></tr></tfoot></table>
   <p class="note">Remaining here is per month. Adjustments from the Excel import (opening balances) are shown on each student's record.</p></div>`;
  const s=F.d.settings,vd=$('#vD');const dd=dueFor;vd.value=dd(def);
  const prev=()=>{const m=$('#gM').value,cl=$('#gC').value;F.gm=m;F.gc=cl;let n=0,t=0;c.list.forEach(x=>{const st=x.s;if(st.status!=='active'||(cl&&st.className!==cl)||(st.joinMonth&&st.joinMonth>m)||net(st)<=0)return;if(x.charges.some(ch=>ch.month===m&&ch.type==='tuition'))return;n++;t+=net(st)});
    $('#gPrev').textContent=n?`${n} student${n>1?'s':''} will be billed ${rs(t)} for ${mLabel(m)}.`:`Everyone${cl?' in '+cl:''} is already billed for ${mLabel(m)}.`;$('#gGo').disabled=!n};prev();
  const vc=()=>{const l=voucherList($('#vM').value,$('#vC').value,$('#vOnly').checked);$('#vCount').textContent=l.length+' voucher'+(l.length===1?'':'s')};vc();
  $('#gM').onchange=prev;$('#gC').onchange=prev;$('#vM').onchange=e=>{vd.value=dd(e.target.value);vc()};$('#vC').onchange=vc;$('#vOnly').onchange=vc;
  $('#gGo').onclick=async()=>{$('#gGo').disabled=true;const j=await act('generateDues',{month:$('#gM').value,className:$('#gC').value});if(j)N.status(j.generated+' students billed for '+mLabel($('#gM')?$('#gM').value:F.gm)+' ✓')};
  $('#vGo').onclick=()=>{const l=voucherList($('#vM').value,$('#vC').value,$('#vOnly').checked);if(!l.length){N.status('No vouchers to print for this choice.');return}voucherPdf(l,$('#vM').value,$('#vD').value,$('#vC').value)};
}
function voucherList(m,cl,only){const c=calc();return c.list.filter(x=>x.s.status!=='left'&&(!cl||x.s.className===cl)&&(!only||x.charges.some(ch=>ch.due>0&&ch.month<=m))).map(x=>x.s.id)}

/* ---------- reports ---------- */
function dReports(){
  const c=calc(),k=kpis(c),r=F.rep||'class';
  const tabs=[['class','Class-wise'],['def','Defaulters'],['daily','Daily collection'],['disc','Discounts & siblings']];
  $('#fBody').innerHTML=`<div class="fk"><div class="card"><div class="lbl">Studying students</div><b>${k.act}</b><div class="sub">Monthly fee roll ${rs(k.roll)}</div></div>
   <div class="card"><div class="lbl">Billed this session</div><b>${rs(k.billed)}</b></div><div class="card grn"><div class="lbl">Collected</div><b>${rs(k.paid)}</b><div class="sub">${k.billed?Math.round(k.paid/k.billed*100):0}% of billed</div></div>
   <div class="card red"><div class="lbl">Dues remaining</div><b>${rs(k.due)}</b><div class="sub">${k.withDues} students</div></div><div class="card"><div class="lbl">Discount per month</div><b>${rs(k.disc)}</b></div></div>
   <div class="filters"><div class="fsub" style="margin:0;flex:1">${tabs.map(([a,b])=>`<button data-rep="${a}" aria-pressed="${r===a}">${b}</button>`).join('')}</div><button class="btn pri" id="fXl2">⤓ Full Excel report</button></div><div id="fRep"></div>`;
  $('#fXl2').onclick=excel;({class:rClass,def:rDef,daily:rDaily,disc:rDisc}[r])();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-rep]');if(b){F.rep=b.dataset.rep;dReports()}});
function classSummary(){const c=calc(),m={};c.list.forEach(x=>{const k=x.s.className||'—';const g=m[k]=m[k]||{n:0,roll:0,billed:0,paid:0,due:0,wd:0};if(x.s.status!=='left'){g.n++;g.roll+=net(x.s)}g.billed+=x.billed;g.paid+=x.paid;g.due+=Math.max(0,x.balance);if(x.balance>0)g.wd++});return Object.entries(m).sort((a,b)=>clsRank(a[0])-clsRank(b[0])||a[0].localeCompare(b[0]))}
function rClass(){const l=classSummary();const T=l.reduce((a,[,g])=>{for(const k in g)a[k]=(a[k]||0)+g[k];return a},{});
  $('#fRep').innerHTML=`<div class="card" style="overflow-x:auto"><table class="ftab"><thead><tr><th>Class</th><th class="n">Students</th><th class="n">Monthly fee roll</th><th class="n">Billed</th><th class="n">Collected</th><th class="n">Dues remaining</th><th class="n">With dues</th><th></th></tr></thead><tbody>
  ${l.map(([n,g])=>`<tr><td><b>${esc(n)}</b></td><td class="n">${g.n}</td><td class="n">${num(g.roll)}</td><td class="n">${num(g.billed)}</td><td class="n">${num(g.paid)}</td><td class="n" style="color:var(--red)"><b>${num(g.due)}</b></td><td class="n">${g.wd}</td><td><button class="iconb" data-gocls="${esc(n)}">Students</button></td></tr>`).join('')}</tbody>
  <tfoot><tr><td>Total</td><td class="n">${T.n||0}</td><td class="n">${num(T.roll)}</td><td class="n">${num(T.billed)}</td><td class="n">${num(T.paid)}</td><td class="n" style="color:var(--red)">${num(T.due)}</td><td class="n">${T.wd||0}</td><td></td></tr></tfoot></table></div>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-gocls]');if(b){F.cls=b.dataset.gocls;F.show='';F.q2='';F.sub='students';draw()}});
function defList(){const c=calc();return c.list.filter(x=>x.balance>0&&x.months.length>=F.defMin&&(!F.defCls||x.s.className===F.defCls)).sort((a,b)=>b.months.length-a.months.length||b.balance-a.balance)}
function rDef(){const l=defList();const tot=l.reduce((a,x)=>a+x.balance,0);const noPh=l.filter(x=>!normPhone(x.s.phone1)&&!normPhone(x.s.phone2)).length;
  $('#fRep').innerHTML=`<div class="filters"><label class="note">Pending at least <select class="f" id="dMin" style="width:auto">${[1,2,3,4,6].map(n=>`<option value="${n}" ${F.defMin===n?'selected':''}>${n} month${n>1?'s':''}</option>`).join('')}</select></label>
   <select class="f" id="dCls" style="flex:0 1 200px"><option value="">All classes</option>${usedClasses().map(n=>`<option ${F.defCls===n?'selected':''}>${esc(n)}</option>`).join('')}</select>
   <button class="btn wa" id="dQ">Send WhatsApp reminders one by one</button><button class="btn" id="dPdf">⤓ Vouchers for this list</button></div>
   <div id="dQbox"></div>
   <div class="card" style="overflow-x:auto"><p style="margin-top:0"><b>${l.length} students · ${rs(tot)}</b>${noPh?` <span class="note">(${noPh} without a valid mobile number)</span>`:''}</p>
   <table class="ftab"><thead><tr><th>Student</th><th>Class</th><th>Father</th><th>Contact</th><th>Pending months</th><th class="n">Dues</th><th></th></tr></thead><tbody>
   ${l.map(x=>`<tr><td><button class="lnk" data-prof="${esc(x.s.id)}">${esc(x.s.name)}</button></td><td>${esc(x.s.className)}</td><td>${esc(x.s.fatherName)}</td><td style="white-space:nowrap">${esc(x.s.phone1||'')}</td><td style="font-size:13px"><span class="badge ${x.months.length>=3?'r':'a'}">${x.months.length}</span> ${esc(x.months.map(mShort).join(', '))}</td><td class="n"><b>${num(x.balance)}</b></td><td><button class="iconb wa" data-wad="${esc(x.s.id)}">WhatsApp</button></td></tr>`).join('')}</tbody></table></div>`;
  $('#dMin').onchange=e=>{F.defMin=+e.target.value;rDef()};$('#dCls').onchange=e=>{F.defCls=e.target.value;rDef()};
  $('#dPdf').onclick=()=>{const ids=l.map(x=>x.s.id);if(ids.length)voucherPdf(ids,null)};
  $('#dQ').onclick=()=>{F.waQueue={ids:l.filter(x=>normPhone(x.s.phone1)||normPhone(x.s.phone2)).map(x=>x.s.id),i:0};qBox()};qBox();
}
function qBox(){const el=$('#dQbox');if(!el)return;const q=F.waQueue;if(!q){el.innerHTML='';return}
  if(q.i>=q.ids.length){el.innerHTML=`<div class="fok">All ${q.ids.length} reminders opened ✓ <button class="iconb" data-qx>Close</button></div>`;return}
  const x=calc().byS[q.ids[q.i]];
  el.innerHTML=`<div class="card" style="margin-bottom:12px;border:2px solid #1fa855"><b>Reminder ${q.i+1} of ${q.ids.length}:</b> ${esc(x.s.name)} (${esc(x.s.className)}), ${rs(x.balance)}<div class="note">WhatsApp opens with the message ready. Press send there, then come back and tap Next.</div>
   <div class="acts" style="margin-top:8px"><button class="btn wa" data-qgo>Open WhatsApp for ${esc(x.s.name)}</button><button class="btn" data-qskip>Skip</button><button class="btn" data-qx>Stop</button></div></div>`}
document.addEventListener('click',e=>{const q=F.waQueue;if(!q)return;
  if(e.target.closest('[data-qgo]')){waDue(q.ids[q.i]);q.i++;setTimeout(qBox,400)}else if(e.target.closest('[data-qskip]')){q.i++;qBox()}else if(e.target.closest('[data-qx]')){F.waQueue=null;qBox()}});
function rDaily(){const t=today();F.from=F.from||t;F.to=F.to||t;
  const l=F.d.payments.filter(p=>p.date>=F.from&&p.date<=F.to&&p.method!=='Imported').sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
  const ok=l.filter(p=>p.status!=='void'),by={};ok.forEach(p=>by[p.method]=(by[p.method]||0)+p.amount);const tot=ok.reduce((a,p)=>a+p.amount,0);
  $('#fRep').innerHTML=`<div class="filters"><label class="note">From <input class="f" type="date" id="rF" value="${F.from}" style="width:auto"></label><label class="note">To <input class="f" type="date" id="rT" value="${F.to}" style="width:auto"></label><button class="btn" id="rPdf">⤓ Collection sheet (PDF)</button></div>
  <div class="fk"><div class="card grn"><div class="lbl">Total collected</div><b>${rs(tot)}</b><div class="sub">${ok.length} receipts</div></div>${Object.entries(by).map(([m,v])=>`<div class="card"><div class="lbl">${esc(m)}</div><b>${rs(v)}</b></div>`).join('')}</div>
  <div class="card">${l.length?rcptTable(l):'<p class="note">No fee collected in these dates.</p>'}</div>`;
  $('#rF').onchange=e=>{F.from=e.target.value;rDaily()};$('#rT').onchange=e=>{F.to=e.target.value;rDaily()};$('#rPdf').onclick=()=>collectionPdf(ok,tot,by);
}
function rDisc(){const c=calc();const l=c.list.filter(x=>x.s.status!=='left'&&(x.s.discount>0||x.s.discountType==='Free'));const by={};l.forEach(x=>{const t=x.s.discountType||'Other';const g=by[t]=by[t]||{n:0,amt:0};g.n++;g.amt+=x.s.discountType==='Free'?x.s.tuitionFee:x.s.discount});
  const sessDisc=F.d.charges.reduce((a,ch)=>a+(ch.discount>0?ch.discount:0),0);
  const groups={};c.list.forEach(x=>{if(x.sibs.length&&x.s.status!=='left'){const k=[x.s.id,...x.sibs].sort().join();groups[k]=groups[k]||[x.s.id,...x.sibs].map(i=>c.byS[i])}});
  $('#fRep').innerHTML=`<div class="fk"><div class="card"><div class="lbl">Discount given this session</div><b>${rs(sessDisc)}</b><div class="sub">on months already billed</div></div>${Object.entries(by).map(([t,g])=>`<div class="card"><div class="lbl">${esc(t)}</div><b>${g.n}</b><div class="sub">${rs(g.amt)} per month</div></div>`).join('')}</div>
  <div class="card" style="overflow-x:auto;margin-bottom:16px"><h3 style="font-size:17px;margin-bottom:6px">Students with discount</h3><table class="ftab"><thead><tr><th>Student</th><th>Class</th><th>Type</th><th class="n">Full fee</th><th class="n">Discount</th><th class="n">Pays</th></tr></thead><tbody>
  ${l.map(x=>`<tr><td><button class="lnk" data-prof="${esc(x.s.id)}">${esc(x.s.name)}</button><div class="note">${esc(x.s.fatherName)}</div></td><td>${esc(x.s.className)}</td><td>${esc(x.s.discountType||'—')}</td><td class="n">${num(x.s.tuitionFee)}</td><td class="n">${x.s.discountType==='Free'?'Free':num(x.s.discount)}</td><td class="n">${num(net(x.s))}</td></tr>`).join('')||'<tr><td class="note">None.</td></tr>'}</tbody></table></div>
  <div class="card"><h3 style="font-size:17px;margin-bottom:6px">Sibling families (${Object.keys(groups).length})</h3><p class="note" style="margin-top:0">Found by the same father's name and contact number. Use this to check that sibling discounts are given where your policy says.</p>
  ${Object.values(groups).map(g=>`<div class="li"><div class="g">${g.map(x=>`<button class="lnk" data-prof="${esc(x.s.id)}">${esc(x.s.name)}</button> <span class="note" style="display:inline">${esc(x.s.className)} · pays ${num(net(x.s))}${x.s.discount?' (−'+num(x.s.discount)+' '+esc(x.s.discountType||'')+')':''}</span>`).join('<br>')}<span>Father: ${esc(g[0].s.fatherName)} · ${esc(g[0].s.phone1||'')}</span></div></div>`).join('')||'<p class="note">None found.</p>'}</div>`}

/* ---------- settings & import ---------- */
function dSettings(){const s=F.d.settings,admin=N.isAdmin();
  $('#fBody').innerHTML=`<div class="sgrid"><form class="card" id="fSet"><h3>Voucher and reminder settings</h3><div class="ferr" hidden></div><div class="frm">
   <label>Fee due on day<input class="f" name="dueDay" type="number" min="1" max="28" value="${esc(s.dueDay)}"></label>
   <label>Late fine after due date (Rs)<input class="f" name="lateFine" type="number" min="0" value="${esc(s.lateFine)}"></label>
   <label style="grid-column:1/-1">Bank / payment details on voucher<input class="f" name="bankDetails" value="${esc(s.bankDetails)}" placeholder="e.g. Meezan Bank, A/C title, A/C no."></label>
   <label style="grid-column:1/-1">Note on voucher<textarea class="f" name="voucherNote">${esc(s.voucherNote)}</textarea></label>
   <label style="grid-column:1/-1">WhatsApp reminder message<textarea class="f" name="waTemplate" rows="6">${esc(s.waTemplate)}</textarea></label>
   <label style="grid-column:1/-1">WhatsApp receipt message<textarea class="f" name="waReceipt" rows="5">${esc(s.waReceipt)}</textarea></label></div>
   <p class="note">Words in {curly brackets} are filled in for each student: {name} {father} {class} {months} {total} {due} {campus} {school}; for receipts also {amount} {date} {receipt} {balance}.</p>
   <button class="btn pri">Save settings</button></form>
   ${admin?`<div class="card" id="fImp"><h3>Import students and dues from Excel</h3><p class="note" style="margin-top:0">For the administrator. Choose the campus at the top first. The sheet can have one tab per class (10TH, 9TH … KG, NUR, PN) with Name, F.Name, Contact, FEE_AMT, month columns (Apr, May …) and Rem Dues.</p>
    <input type="file" id="fFile" accept=".xlsx,.xls" class="f"><div id="fImpOut"></div></div>`:''}</div>`;
  $('#fSet').addEventListener('submit',async e=>{e.preventDefault();await act('saveFeeSettings',{settings:Object.fromEntries(new FormData(e.target))},'Settings saved ✓')});
  if(admin){$('#fFile').onchange=e=>readImport(e.target.files[0]);if(F.imp&&F.imp.cid===S.campusId)impPreview()}
}
const SHEET_CLASS={'10TH':'Class 10 (Matric)','9TH':'Class 9','8TH':'Class 8','7TH':'Class 7','6TH':'Class 6','5TH':'Class 5','4TH':'Class 4','3RD':'Class 3','2ND':'Class 2','1ST':'Class 1','KG':'KG','NS':'Nursery','NUR':'Nursery','NURSERY':'Nursery','PN':'Play Group','PRE-NUR':'Play Group','PG':'Play Group','PLAY GROUP':'Play Group'};
function sheetClass(n){const k=n.trim().toUpperCase();if(SHEET_CLASS[k])return SHEET_CLASS[k];const m=k.match(/^(\d+)/);return m?(m[1]==='10'?'Class 10 (Matric)':'Class '+ +m[1]):n.trim()}
const nval=v=>{if(typeof v==='number')return v;const s=String(v??'').replace(/,/g,'').trim();return s&&!isNaN(+s)?+s:null};
const phone=v=>{if(v==null||v==='')return '';if(typeof v==='number'){const s=String(Math.round(v));return s.length===10&&s[0]==='3'?'0'+s:s}return String(v).trim()};
const ymdD=d=>d instanceof Date&&!isNaN(d)?d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'):'';
async function readImport(file){if(!file)return;const out=$('#fImpOut');out.innerHTML='<p class="note">Reading…</p>';
  try{if(!window.XLSX)throw new Error('Excel tools are still loading, try again');const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true});F.imp=parseBook(wb,file.name);F.imp.cid=S.campusId;impPreview()}
  catch(e){out.innerHTML=`<div class="ferr">${esc(e.message)}</div>`}}
function parseBook(wb,fname){
  const sm=sessionMonths(),MON={};sm.forEach(m=>MON[MONTHS[+m.slice(5)-1].toLowerCase()]=m);
  const students=[],charges=[],payments=[],sheets=[],diffs=[];let key=0;
  wb.SheetNames.forEach(sn=>{const rows=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:true,defval:null});
    let hr=-1;for(let i=0;i<Math.min(6,rows.length);i++)if((rows[i]||[]).some(v=>String(v??'').trim().toLowerCase()==='name')){hr=i;break}
    if(hr<0){sheets.push({sn,skip:true});return}
    const h=rows[hr].map(v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' '));
    const find=re=>h.findIndex(x=>re.test(x));
    const col={name:h.indexOf('name'),father:find(/^(f\.? ?name|fname|father)/),fee:find(/fee_amt|fee amoun|^fee amount$|^monthly fee$/),actual:find(/^actual fees?$/),disc:find(/^fee disc|^dis_amt$|^discount$/),rem:find(/^rem ?(dues?|amount)$/),
      gr:find(/^grn$|^gr\.? ?no/),sec:find(/^sec$|^section$/),dob:find(/^dbrth$|birth/),addr:find(/^addr2$/),addr1:find(/^addr1$/),gender:find(/^gender$/),adm:find(/^adm_amt$/),exam:find(/exam fee/),
      phones:h.map((x,i)=>/cont|mcell|phone|mobile/.test(x)?i:-1).filter(i=>i>=0)};
    if(col.father<0)col.father=col.name+1;
    let mcols=[];h.forEach((x,i)=>{const k=x.slice(0,3);if(MON[k]&&/^[a-z]+\.?$/.test(x)&&i>col.fee)mcols.push([i,MON[k]])});
    {// an empty month column at the end may mean "billed, nobody paid yet" or "not billed yet": keep whichever matches Rem Dues better
     const data=rows.slice(hr+1).filter(r=>r&&String(r[col.name]??'').trim()&&!/^total/i.test(String(r[col.name])));
     const empty=i=>!data.some(r=>r[i]!=null&&String(r[i]).trim()!=='');
     const score=mc=>col.rem<0?0:data.filter(r=>{const f=nval(r[col.fee])||0;let b=0;mc.forEach(([i])=>{const v=String(r[i]??'').trim();if(/new|free/i.test(v))return;b+=Math.max(0,f-(nval(r[i])||0))});return Math.round(b)===Math.round(nval(r[col.rem])||0)}).length;
     let cut=mcols.slice();while(cut.length&&empty(cut[cut.length-1][0]))cut.pop();
     mcols=mcols.filter(([i])=>!empty(i)||cut.some(c=>c[0]>i));
     if(cut.length<mcols.length&&score(cut)>score(mcols))mcols=cut;
     const full=h.map((x,i)=>[x,i]).filter(([x,i])=>MON[x.slice(0,3)]&&/^[a-z]+\.?$/.test(x)&&i>col.fee).map(([x,i])=>[i,MON[x.slice(0,3)]]);
     if(full.length>mcols.length&&score(full)>score(mcols))mcols=full;}
    const cls=sheetClass(sn);let n=0,remT=0;
    for(let r=hr+1;r<rows.length;r++){const row=rows[r]||[];const name=String(row[col.name]??'').trim();if(!name||/^total/i.test(name)||!isNaN(+name))continue;
      const feeV=row[col.fee],free=/free/i.test(String(feeV??''));let netF=free?0:(nval(feeV)||0);let disc=col.disc>=0?(nval(row[col.disc])||0):0;
      const act=col.actual>=0?nval(row[col.actual]):null;let gross=act&&act>=netF?act:netF+disc;if(act&&act>=netF)disc=act-netF;
      const ph=[...new Set(col.phones.map(i=>phone(row[i])).filter(Boolean))];
      const notes=[];if(col.adm>=0&&row[col.adm]!=null&&row[col.adm]!=='')notes.push('Admission fee: '+(nval(row[col.adm])!=null?'paid '+row[col.adm]:row[col.adm]));if(col.exam>=0&&nval(row[col.exam]))notes.push('Exam fee in sheet: '+row[col.exam]);
      const sk='s'+(++key),st={key:sk,name,fatherName:String(row[col.father]??'').trim(),className:cls,section:col.sec>=0?String(row[col.sec]??'').trim():'',grNo:col.gr>=0&&row[col.gr]!=null?String(row[col.gr]).trim():'',
        phone1:ph[0]||'',phone2:ph[1]||'',address:String((col.addr>=0&&row[col.addr])||(col.addr1>=0&&row[col.addr1])||'').trim(),gender:col.gender>=0?String(row[col.gender]??'').trim().slice(0,1).toUpperCase():'',dob:col.dob>=0?ymdD(row[col.dob]):'',
        tuitionFee:free?(act||0):gross,discount:free?(act||0):disc,discountType:free?'Free':disc>0?'Management':'',status:'active',joinMonth:'',notes:notes.join('; ')};
      const mine=[];const pays=[];
      mcols.forEach(([i,m])=>{const v=row[i];const sv=String(v??'').trim();if(/new/i.test(sv)||/free/i.test(sv)){return}
        if(!st.joinMonth)st.joinMonth=m;const p=nval(v)||0;
        if(netF>0||p>0){const ch={key:'c'+(++key),studentKey:sk,month:m,type:'tuition',gross:netF>0?gross:p,discount:netF>0?disc:0,amount:netF>0?netF:p,paid:0};mine.push(ch);pays.push([m,p,ch])}});
      if(!st.joinMonth&&mcols.length){const anyNew=mcols.some(([i])=>/new/i.test(String(row[i]??'')));if(anyNew)st.joinMonth=addM(mcols[mcols.length-1][1],1)}
      pays.forEach(([m,p,ch])=>{if(p<=0)return;let left=p;const al=[];const take=c=>{const a=Math.min(c.amount-c.paid,left);if(a>0){c.paid+=a;left-=a;al.push({chargeKey:c.key,a})}};take(ch);
        mine.filter(c=>c.month<m).forEach(c=>{if(left>0)take(c)});if(left>0){ch.amount+=left;ch.gross+=left;ch.paid+=left;const last=al.find(a=>a.chargeKey===ch.key);if(last)last.a+=left;else al.push({chargeKey:ch.key,a:left});left=0}
        const end=addM(m,1)+'-01',d=new Date(+end.slice(0,4),+end.slice(5,7)-1,0);let ds=ymdD(d);if(ds>today())ds=today();payments.push({studentKey:sk,date:ds,method:'Imported',note:'From Excel sheet ('+mLabel(m)+' column)',allocations:al})});
      const bal=mine.reduce((a,c)=>a+c.amount-c.paid,0);const remV=col.rem>=0?nval(row[col.rem]):null;const rem=remV==null?0:remV;remT+=rem;
      if(Math.round(rem-bal)!==0){const last=mcols.length?mcols[mcols.length-1][1]:sm[0];mine.push({key:'c'+(++key),studentKey:sk,month:last,type:'adjustment',gross:rem-bal,discount:0,amount:rem-bal,note:'Opening balance from Excel (Rem Dues '+rem+', months add up to '+bal+')'});diffs.push({name,cls,rem,bal})}
      mine.forEach(c=>{delete c.paid;charges.push(c)});students.push(st);n++}
    sheets.push({sn,cls,n,remT,months:mcols.map(x=>x[1])});
  });
  // siblings
  const fam={};students.forEach(s=>{const p=normPhone(s.phone1);if(p){const k=p+'|'+s.fatherName.toLowerCase().replace(/[^a-z]/g,'');(fam[k]=fam[k]||[]).push(s)}});
  Object.values(fam).forEach(g=>{if(g.length>1)g.forEach(s=>{if(s.discount>0&&s.discountType==='Management')s.discountType='Sibling'})});
  return {fname,students,charges,payments,sheets,diffs};
}
function impPreview(){const I=F.imp,out=$('#fImpOut');if(!out)return;const remT=I.sheets.reduce((a,s)=>a+(s.remT||0),0);const has=F.d.students.length;
  out.innerHTML=`<p style="margin:10px 0 6px"><b>${esc(I.fname)}</b>: ${I.students.length} students, Rem Dues total <b>${rs(remT)}</b></p>
  <div style="overflow-x:auto"><table class="ftab"><thead><tr><th>Sheet</th><th>Becomes class</th><th class="n">Students</th><th>Months</th><th class="n">Rem Dues</th></tr></thead><tbody>${I.sheets.map(s=>s.skip?`<tr><td>${esc(s.sn)}</td><td colspan="4" class="note">skipped (no Name column)</td></tr>`:`<tr><td>${esc(s.sn)}</td><td>${esc(s.cls)}</td><td class="n">${s.n}</td><td style="font-size:13px">${s.months.length?esc(mShort(s.months[0])+' – '+mShort(s.months[s.months.length-1])):''}</td><td class="n">${num(s.remT)}</td></tr>`).join('')}</tbody></table></div>
  ${I.diffs.length?`<details style="margin:10px 0"><summary><b>${I.diffs.length} students</b> where Rem Dues does not equal the unpaid months. Their Rem Dues is kept and the difference is shown as an "Opening balance" line. Check these.</summary><div style="max-height:260px;overflow:auto"><table class="ftab"><thead><tr><th>Student</th><th>Class</th><th class="n">Months unpaid</th><th class="n">Rem Dues kept</th></tr></thead><tbody>${I.diffs.map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(d.cls)}</td><td class="n">${num(d.bal)}</td><td class="n"><b>${num(d.rem)}</b></td></tr>`).join('')}</tbody></table></div></details>`:''}
  <label class="chk" style="border:0"><input type="checkbox" id="fRep1" ${has?'checked':''}><span class="g"><b>Replace</b> the fee data already in ${esc(N.campusName(S.campusId))} (${has} students now)</span></label>
  <div class="ferr" hidden></div><button class="btn grn" id="fImpGo">Import into ${esc(N.campusName(S.campusId))}</button>`;
  $('#fImpGo').onclick=async()=>{if(I.cid!==S.campusId){alertBox('The campus was changed. Choose the file again.');return}$('#fImpGo').disabled=true;$('#fImpGo').textContent='Importing… (this can take a minute)';
    const j=await act('importFees',{replace:$('#fRep1').checked,data:{students:I.students,charges:I.charges,payments:I.payments}},'Imported ✓');
    if(j){F.imp=null;F.sub='reports';F.rep='class';draw();N.status(`Imported ${j.imported.students} students ✓`)}else{$('#fImpGo').disabled=false;$('#fImpGo').textContent='Try import again'}};
}

/* ---------- WhatsApp ---------- */
function fill(t,o){return String(t||'').replace(/\{(\w+)\}/g,(m,k)=>o[k]!=null?o[k]:m)}
function openWa(phoneRaw,msg){const p=normPhone(phoneRaw);window.open('https://wa.me/'+(p||'')+'?text='+encodeURIComponent(msg),'_blank','noopener')}
function waDue(id){const x=calc().byS[id];if(!x)return;const s=F.d.settings,dd=(()=>{const t=new Date();let d=new Date(t.getFullYear(),t.getMonth(),Math.min(28,+s.dueDay||10));if(d<t)d=new Date(t.getFullYear(),t.getMonth(),t.getDate()+3);return d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})})();
  openWa(x.s.phone1||x.s.phone2,fill(s.waTemplate,{name:x.s.name,father:x.s.fatherName||'Parent',class:x.s.className,months:x.months.map(mLabel).join(', ')||'—',total:num(x.balance),due:dd,campus:N.campusName(S.campusId),school:N.SCHOOL}))}
function waReceipt(pid){const p=F.d.payments.find(p=>p.id===pid),x=p&&calc().byS[p.studentId];if(!x)return;
  openWa(x.s.phone1||x.s.phone2,fill(F.d.settings.waReceipt,{name:x.s.name,father:x.s.fatherName||'Parent',class:x.s.className,amount:num(p.amount),date:p.date,receipt:p.id,balance:num(Math.max(0,x.balance)),campus:N.campusName(S.campusId),school:N.SCHOOL}))}

/* ---------- PDFs ---------- */
function words(n){n=Math.round(Math.abs(n));if(!n)return 'Zero';const a=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'],t=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  const two=n=>n<20?a[n]:t[Math.floor(n/10)]+(n%10?' '+a[n%10]:'');const three=n=>(n>=100?a[Math.floor(n/100)]+' Hundred'+(n%100?' ':''):'')+(n%100?two(n%100):'');
  const p=[];const cr=Math.floor(n/1e7),lk=Math.floor(n%1e7/1e5),th=Math.floor(n%1e5/1e3),rest=n%1000;if(cr)p.push(three(cr)+' Crore');if(lk)p.push(two(lk)+' Lakh');if(th)p.push(two(th)+' Thousand');if(rest)p.push(three(rest));return p.join(' ')}
const fmtD=d=>{if(!d)return '';const [y,m,dd]=d.split('-');return +dd+' '+MONTHS[+m-1]+' '+y};
async function newDoc(){if(!window.jspdf){N.status('PDF tools are still loading. Try again in a moment.');return null}const {jsPDF}=window.jspdf;return {doc:new jsPDF({unit:'mm',format:'a4',orientation:'landscape'}),L:await N.logo()}}
function panel(doc,L,it,x0,copy){
  const x=x0+6,w=87,campus=N.campusName(S.campusId);let y=8;
  const lh=17,lw=lh*L.w/L.h;doc.addImage(L.d,'JPEG',x,y,lw,lh);
  doc.setTextColor(40,58,138);doc.setFont('helvetica','bold');doc.setFontSize(11.5);doc.text(N.SCHOOL.toUpperCase(),x+lw+3,y+5.5);
  doc.setTextColor(4,139,76);doc.setFontSize(6.8);doc.text(N.TAG.toUpperCase(),x+lw+3,y+9.5);
  doc.setTextColor(60,66,90);doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.text(campus,x+lw+3,y+14);
  y=28;doc.setFillColor(40,58,138);doc.rect(x,y,w,7.5,'F');doc.setFillColor(4,139,76);doc.rect(x,y+7.5,w,.9,'F');
  doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(10.5);doc.text(it.title,x+2.5,y+5.2);doc.setFontSize(7.5);doc.text(copy,x+w-2.5,y+5.2,{align:'right'});
  y=41;const info=it.info;doc.setFontSize(7.8);
  info.forEach(([k,v],i)=>{const cx=i%2?x+w/2+1:x,cy=y+Math.floor(i/2)*8.2;doc.setTextColor(110,116,140);doc.setFont('helvetica','normal');doc.text(k,cx,cy);doc.setTextColor(21,26,48);doc.setFont('helvetica','bold');doc.setFontSize(8.6);doc.text(doc.splitTextToSize(String(v||'—'),w/2-2)[0],cx,cy+3.8);doc.setFontSize(7.8)});
  y+=Math.ceil(info.length/2)*8.2+1;
  doc.autoTable({startY:y,head:[['Month','Description','Rs']],body:it.rows,margin:{left:x,right:297-x-w},tableWidth:w,theme:'grid',
    styles:{font:'helvetica',fontSize:8,cellPadding:1.6,lineColor:[210,215,230],lineWidth:.15,textColor:[21,26,48]},headStyles:{fillColor:[232,236,250],textColor:[40,58,138],fontStyle:'bold'},
    columnStyles:{0:{cellWidth:18},1:{cellWidth:'auto'},2:{cellWidth:18,halign:'right'}},pageBreak:'avoid'});
  y=doc.lastAutoTable.finalY+2;
  it.totals.forEach(([k,v,strong])=>{if(strong){doc.setFillColor(strong==='g'?227:253,strong==='g'?244:232,strong==='g'?235:230);doc.rect(x,y,w,7,'F')}doc.setTextColor(21,26,48);doc.setFont('helvetica',strong?'bold':'normal');doc.setFontSize(strong?9.5:8.3);doc.text(k,x+2,y+4.8);doc.text(v,x+w-2,y+4.8,{align:'right'});y+=strong?7.6:5.4});
  doc.setFont('helvetica','italic');doc.setFontSize(7.3);doc.setTextColor(70,76,100);const wl=doc.splitTextToSize('Rupees '+words(it.wordsAmt)+' Only',w);doc.text(wl,x,y+3.5);y+=wl.length*3.4+4;
  doc.setFont('helvetica','normal');doc.setFontSize(7.3);it.lines.forEach(l=>{if(!l)return;const t=doc.splitTextToSize(l,w);if(y+t.length*3.3>186)return;doc.text(t,x,y);y+=t.length*3.3+1.5});
  if(it.grid){let gy=Math.max(y+3,148);doc.setFont('helvetica','bold');doc.setFontSize(7.3);doc.setTextColor(40,58,138);doc.text('FEE RECORD THIS SESSION',x,gy);gy+=1.8;const cw=w/6;
    it.grid.forEach(([mo,st],i)=>{const cx=x+(i%6)*cw,cy=gy+Math.floor(i/6)*9.5;const col=st==='Paid'?[227,244,235]:st==='Due'||st==='Part'?[253,232,230]:[242,243,248];doc.setFillColor(...col);doc.rect(cx+.4,cy,cw-.8,8.6,'F');
      doc.setTextColor(60,66,90);doc.setFont('helvetica','bold');doc.setFontSize(6.8);doc.text(mo,cx+cw/2,cy+3.4,{align:'center'});doc.setFont('helvetica','normal');doc.setFontSize(6.3);
      doc.setTextColor(...(st==='Paid'?[4,139,76]:st==='Due'||st==='Part'?[200,50,40]:[130,136,160]));doc.text(st,cx+cw/2,cy+7,{align:'center'})})}
  if(it.stamp){doc.setTextColor(4,139,76);doc.setFont('helvetica','bold');doc.setFontSize(22);doc.text('PAID',x+w-28,130,{angle:12})}
  doc.setDrawColor(150);doc.setLineWidth(.25);doc.line(x,192,x+34,192);doc.line(x+w-34,192,x+w,192);doc.setFontSize(7.3);doc.setTextColor(91,99,130);doc.setFont('helvetica','normal');doc.text(it.sign1,x,196);doc.text(it.sign2,x+w-34,196);
  doc.setFontSize(6.4);doc.text('Computer generated · '+N.SCHOOL+' · '+campus,x+w/2,203,{align:'center'});
}
function cuts(doc){doc.setDrawColor(170);doc.setLineWidth(.2);doc.setLineDashPattern([1.5,1.5],0);doc.line(99,4,99,206);doc.line(198,4,198,206);doc.setLineDashPattern([],0);doc.setFontSize(6);doc.setTextColor(170);doc.text('✂',97.6,6);doc.text('✂',196.6,6)}
function compact(rows){if(rows.length<=9)return rows;const keep=rows.slice(-6),old=rows.slice(0,-6);const tot=old.reduce((a,r)=>a+r[3],0);return [[old[0][0]+'–'+old[old.length-1][0],'Arrears ('+old.length+' items)','',tot],...keep]}
function dueFor(m){const s=F.d.settings;let d=m+'-'+String(Math.min(28,Math.max(1,+s.dueDay||10))).padStart(2,'0');const t=new Date();t.setDate(t.getDate()+7);const w=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');return d<today()?w:d}
function gridOf(x){return sessionMonths().map(m=>{const g=x.grid[m];return [MONTHS[+m.slice(5)-1],!g?'-':g.st==='paid'?'Paid':g.st==='adj'?'Adj.':g.due?(g.paid?'Part':'Due'):'Paid']})}
function voucherItem(id,uptoM,dueDate){const x=calc().byS[id],s=F.d.settings;const open=x.charges.filter(ch=>ch.due>0&&(!uptoM||ch.month<=uptoM));
  const rows=compact(open.map(ch=>[mShort(ch.month),(TYPES[ch.type]||ch.type)+(ch.paid?' (balance)':'')+(ch.note&&ch.type!=='tuition'?': '+ch.note:''),'',ch.due])).map(r=>[r[0],r[1],num(r[3])]);
  const total=open.reduce((a,ch)=>a+ch.due,0)-(uptoM?0:x.credit);const fine=+s.lateFine||0;const vm=uptoM||open.map(c=>c.month).pop()||today().slice(0,7);
  const due=dueDate||dueFor(vm);
  return {title:'FEE VOUCHER',info:[['Voucher no.',(CODE[S.campusId]||'NX')+'-'+vm.replace('-','')+'-'+(x.s.grNo||x.s.id.slice(-4))],['Fee month',mLabel(vm)],['Student',x.s.name],['Father',x.s.fatherName],['Class',x.s.className+(x.s.section?' '+x.s.section:'')],['GR no.',x.s.grNo],['Issue date',fmtD(today())],['Due date',fmtD(due)]],
    rows:rows.length?rows:[['','No dues','0']],totals:[['Payable by '+fmtD(due),rs(Math.max(0,total)),'r'],...(fine?[['After due date (late fine '+num(fine)+')',rs(Math.max(0,total)+fine)]]:[])],wordsAmt:Math.max(0,total),
    lines:[s.bankDetails?'Pay at: '+s.bankDetails:'Pay at the school fee office.',s.voucherNote],grid:gridOf(x),sign1:'Accounts office',sign2:'Received by'}}
function receiptItem(pid){const c=calc(),p=F.d.payments.find(p=>p.id===pid),x=c.byS[p.studentId];
  const rows=p.allocations.map(a=>{const ch=x.charges.find(c=>c.id===a.c);return ch?[mShort(ch.month),(TYPES[ch.type]||ch.type)+(a.a<ch.amount?(ch.due?' (part)':' (balance)'):''),num(a.a)]:['','Fee',num(a.a)]});
  return {title:'FEE RECEIPT',info:[['Receipt no.',p.id],['Date',fmtD(p.date)],['Student',x.s.name],['Father',x.s.fatherName],['Class',x.s.className+(x.s.section?' '+x.s.section:'')],['GR no.',x.s.grNo],['Paid by',p.method],['Received by',p.receivedBy]],
    rows,totals:[['Amount received',rs(p.amount),'g'],['Remaining dues after this',rs(Math.max(0,x.balance))]],wordsAmt:p.amount,stamp:p.status!=='void',
    lines:[p.status==='void'?'THIS RECEIPT WAS CANCELLED':'',p.note?'Note: '+p.note:'','Pending months now: '+(x.months.map(mShort).join(', ')||'none')],grid:gridOf(x),sign1:'Cashier',sign2:'Parent / guardian'}}
async function save(doc,name){const nm=name.replace(/[^\w\- ]+/g,' ').replace(/\s+/g,' ').trim()+'.pdf';
  if(navigator.canShare&&matchMedia('(pointer:coarse)').matches){try{const f=new File([doc.output('blob')],nm,{type:'application/pdf'});if(navigator.canShare({files:[f]})){await navigator.share({files:[f],title:nm});return}}catch(e){if(e.name==='AbortError')return}}
  doc.save(nm);N.status('PDF downloaded')}
async function voucherPdf(ids,m,dueDate,cl){const r=await newDoc();if(!r)return;const {doc,L}=r;
  ids.forEach((id,i)=>{if(i)doc.addPage();const it=voucherItem(id,m,dueDate);for(let k=0;k<3;k++)panel(doc,L,it,k*99,['PARENT COPY','SCHOOL COPY','OFFICE COPY'][k]);cuts(doc)});
  const x=calc().byS[ids[0]];await save(doc,ids.length>1?'Fee Vouchers '+(cl||'')+' '+(m?mLabel(m):today()):'Fee Voucher '+x.s.name+' '+(m?mLabel(m):today()))}
async function receiptPdf(pid){const r=await newDoc();if(!r)return;const {doc,L}=r;const it=receiptItem(pid);for(let k=0;k<3;k++)panel(doc,L,it,k*99,['PARENT COPY','SCHOOL COPY','OFFICE COPY'][k]);cuts(doc);await save(doc,'Receipt '+pid)}
async function collectionPdf(list,tot,by){if(!window.jspdf){N.status('PDF tools are still loading.');return}const {jsPDF}=window.jspdf,doc=new jsPDF({unit:'mm',format:'a4'}),L=await N.logo(),c=calc();
  const lh=20,lw=lh*L.w/L.h;doc.addImage(L.d,'JPEG',14,10,lw,lh);doc.setTextColor(40,58,138);doc.setFont('helvetica','bold');doc.setFontSize(16);doc.text(N.SCHOOL.toUpperCase(),18+lw,18);doc.setFontSize(10);doc.setTextColor(60,66,90);doc.setFont('helvetica','normal');doc.text(N.campusName(S.campusId)+' · Fee collection '+fmtD(F.from)+(F.to!==F.from?' to '+fmtD(F.to):''),18+lw,25);
  doc.autoTable({startY:36,head:[['Receipt','Date','Student','Class','For','Method','Rs']],body:list.map(p=>{const x=c.byS[p.studentId];return [p.id,p.date,x?x.s.name:'',x?x.s.className:'',[...new Set(p.allocations.map(a=>{const ch=x&&x.charges.find(c=>c.id===a.c);return ch?mShort(ch.month):''}))].join(', '),p.method,num(p.amount)]}),
    foot:[['','','','','',' Total',num(tot)]],styles:{fontSize:8.5,cellPadding:2},headStyles:{fillColor:[40,58,138]},footStyles:{fillColor:[227,244,235],textColor:[21,26,48],fontStyle:'bold'},columnStyles:{6:{halign:'right'}}});
  let y=doc.lastAutoTable.finalY+8;doc.setFontSize(10);Object.entries(by).forEach(([m,v])=>{doc.text(m+': '+rs(v),14,y);y+=6});
  doc.line(14,280,70,280);doc.line(140,280,196,280);doc.setFontSize(9);doc.text('Cashier',14,285);doc.text('Campus Head',140,285);
  await save(doc,'Fee Collection '+F.from+(F.to!==F.from?' to '+F.to:''))}

/* ---------- Excel ---------- */
function excel(){if(!window.XLSX){N.status('Please wait a moment and try again.');return}const c=calc(),sm=sessionMonths(),wb=XLSX.utils.book_new(),head=[[N.SCHOOL+' — '+N.campusName(S.campusId)+' — Fee record, made '+today()],[]];
  const st=[...head,['S.No','GR No','Name','Father name','Class','Section','Contact','Contact 2','Full fee','Discount','Discount type','Monthly fee',...sm.map(mShort),'Total billed','Total paid','Rem Dues','Pending months','Status']];
  c.list.forEach((x,i)=>{const s=x.s;st.push([i+1,s.grNo,s.name,s.fatherName,s.className,s.section,s.phone1,s.phone2,s.tuitionFee,s.discount,s.discountType,net(s),...sm.map(m=>{const g=x.grid[m];return !g?(s.joinMonth&&m<s.joinMonth?'New':''):g.paid})
    ,x.billed,x.paid,Math.max(0,x.balance),x.months.map(mShort).join(', '),s.status])});
  const a=XLSX.utils.aoa_to_sheet(st);a['!cols']=[{wch:5},{wch:7},{wch:22},{wch:20},{wch:16},{wch:7},{wch:14},{wch:14},{wch:8},{wch:8},{wch:12},{wch:9},...sm.map(()=>({wch:7})),{wch:10},{wch:10},{wch:10},{wch:30},{wch:8}];XLSX.utils.book_append_sheet(wb,a,'Students data sheet');
  const cs=classSummary();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([...head,['Class','Students','Monthly fee roll','Billed','Collected','Dues remaining','Students with dues'],...cs.map(([n,g])=>[n,g.n,g.roll,g.billed,g.paid,g.due,g.wd])]),'Class-wise');
  const dl=c.list.filter(x=>x.balance>0).sort((a,b)=>b.months.length-a.months.length);XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([...head,['Name','Father','Class','Contact','Months pending','Pending months','Dues'],...dl.map(x=>[x.s.name,x.s.fatherName,x.s.className,x.s.phone1,x.months.length,x.months.map(mShort).join(', '),x.balance])]),'Defaulters');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([...head,['Receipt','Date','Name','Class','Amount','Method','Months','Received by','Note','Status'],...F.d.payments.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(p=>{const x=c.byS[p.studentId];return [p.id,p.date,x?x.s.name:'',x?x.s.className:'',p.amount,p.method,x?[...new Set(p.allocations.map(a=>{const ch=x.charges.find(c=>c.id===a.c);return ch?mShort(ch.month):''}))].join(', '):'',p.receivedBy,p.note,p.status]})]),'Payments');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([...head,['Name','Class','Month','Type','Full','Discount','Amount','Paid','Remaining','Note'],...c.list.flatMap(x=>x.charges.map(ch=>[x.s.name,x.s.className,ch.month,TYPES[ch.type]||ch.type,ch.gross,ch.discount,ch.amount,ch.paid,ch.due,ch.note]))]),'All dues');
  XLSX.writeFile(wb,'Nexus Fees '+N.campusName(S.campusId)+' '+today()+'.xlsx')}

window.NXF={render(){if(!S.campusId){if(F.ov)drawAll();else loadAll();return}if(F.cid===S.campusId&&F.d&&F.fresh===S.campusId)draw();else load()},refresh(){F.fresh=null;F.ov=null;load(true)}};
})();
if(location.hash==='#fees')window.NXF.render();
