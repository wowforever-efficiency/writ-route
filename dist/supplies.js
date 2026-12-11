'use strict';
{
const PRICE_API='';
const S={data:null,open:new Set(),live:null};
const BASE_FAVOR={초급:[5,10],수습:[10,20],숙련:[15,30],전문:[20,40]};

const SKEY='writ-route-supplies';
const q=sel=>document.querySelector(sel),qa=sel=>[...document.querySelectorAll(sel)];

function opts(){
 return{
  mode:(q('input[name=priceMode]:checked')||{}).value||'market',
  buyCrate:$('buyCrate').checked,
  green:$('greenCrate').checked,
  profs:new Set(qa('[data-prof]:checked').map(i=>i.dataset.prof)),
  tiers:new Set(qa('[data-tier]:checked').map(i=>i.dataset.tier))
 };
}
function saveOpts(){try{const o=opts();localStorage.setItem(SKEY,JSON.stringify({...o,v2:1,profs:[...o.profs],tiers:[...o.tiers],goal:$('goalFavor').value,rc:{f:$('receiptFavor').value,s:$('rcStage').value,w:$('rcWithin').value,t:$('rcTarget').value,l:$('rcLabel').checked,g:$('rcLegacy').value}}))}catch{}}
function loadOpts(){try{const o=JSON.parse(localStorage.getItem(SKEY));if(!o)return;if(!o.v2){o.mode='market'}const m=q(`input[name=priceMode][value="${o.mode}"]`);if(m)m.checked=true;$('buyCrate').checked=o.buyCrate!==false;$('greenCrate').checked=!!o.green;qa('[data-prof]').forEach(i=>i.checked=(o.profs||[]).includes(i.dataset.prof));if(o.tiers)qa('[data-tier]').forEach(i=>i.checked=o.tiers.includes(i.dataset.tier));if(o.goal)$('goalFavor').value=o.goal;if(o.rc){$('receiptFavor').value=o.rc.f||10;$('rcStage').value=o.rc.s||0;$('rcWithin').value=o.rc.w||0;$('rcTarget').value=o.rc.t||42000;$('rcLabel').checked=!!o.rc.l;$('rcLegacy').value=o.rc.g||0}}catch{}}

function favorOf(c,o){const b=BASE_FAVOR[c.tier]||[c.favor||0,c.favor||0];const v=c.crafted?b[1]:b[0];return(o.green?2:1)*v}

function makeCoster(o){
 const items=S.data.items,memo=new Map();
 const ah=id=>{const it=items[id];if(!it)return Infinity;const v=it[o.mode]??it.min;return v==null?Infinity:v};
 const best=(id,depth=0)=>{
  const key=id+':'+depth;if(memo.has(key))return memo.get(key);
  const it=items[id];let res={unit:ah(id),how:'ah'};
  if(it&&depth<4)for(const r of it.recipes||[]){if(!o.profs.has(r.prof))continue;let sum=0;const parts=[];
   for(const g of r.reagents){const b=best(g.id,depth+1);sum+=b.unit*g.qty;parts.push({id:g.id,qty:g.qty,unit:b.unit,how:b.how})}
   const unit=sum/(r.makes||1);if(unit<res.unit||res.how==='ah'&&!isFinite(res.unit))res={unit,how:'craft',recipe:r,parts}}
  memo.set(key,res);return res;
 };
 const craftOnly=id=>{const it=items[id];let res=null;
  for(const r of(it&&it.recipes)||[]){if(!o.profs.has(r.prof))continue;let sum=0;const parts=[];for(const g of r.reagents){const b=best(g.id,1);sum+=b.unit*g.qty;parts.push({id:g.id,qty:g.qty,unit:b.unit,how:b.how})}const unit=sum/(r.makes||1);if(!res||unit<res.unit)res={unit,recipe:r,parts}}
  return res};
 return{ah,best,craftOnly};
}

function evaluate(o){
 const C=makeCoster(o),items=S.data.items;
 return S.data.crates.filter(c=>o.tiers.has(c.tier)).map(c=>{
  const favor=favorOf(c,o),crateCost=o.buyCrate?(c.cratePrice??Infinity):0;
  const bundles=c.bundles.map(b=>{const it=items[b.id]||{name:'#'+b.id,recipes:[]};const ahTotal=C.ah(b.id)*b.qty;const cr=C.craftOnly(b.id);const craftTotal=cr?cr.unit*b.qty:null;const use=craftTotal!=null&&craftTotal<ahTotal?'craft':'ah';const fill=use==='craft'?craftTotal:ahTotal;
   const craftable=(it.recipes||[]).map(r=>r.prof);
   return{...b,name:it.name,stock:it.stock??0,ahTotal,craftTotal,craft:cr,use,fill,craftable,perFavor:(fill+crateCost)/favor}});
  bundles.sort((a,b)=>a.fill-b.fill);
  const top=bundles[0];
  return{...c,favor,crateCost,bundles,top,total:top.fill+crateCost,perFavor:(top.fill+crateCost)/favor};
 }).sort((a,b)=>a.perFavor-b.perFavor);
}

const fmtMoney=v=>isFinite(v)?money(Math.round(v)):'<span class="missing">매물 없음</span>';
const fmtText=v=>isFinite(v)?moneyText(Math.round(v)):'매물 없음';

function craftLine(cr){if(!cr)return'';const n=id=>(S.data.items[id]||{}).name||id;
 return cr.parts.map(p=>`${esc(n(p.id))} ${p.qty}${p.how==='craft'?' (직접 제작)':''}`).join(' + ')+(cr.recipe.makes>1?` → ${cr.recipe.makes}개`:'')+` · ${esc(cr.recipe.prof)}${cr.recipe.skill?' '+cr.recipe.skill:''}`;}

function render(){
 if(!S.data)return;
 const o=opts(),list=evaluate(o);
 const best=list.find(c=>isFinite(c.perFavor));
 $('bestPerFavor').innerHTML=best?fmtMoney(best.perFavor):'—';
 $('bestCrate').innerHTML=best?`<b>${esc(best.name)}</b> · ${esc(best.tier)} · 호의 ${best.favor}`:'조건에 맞는 보급품이 없습니다.';
 $('bestBundle').textContent=best?`${best.top.name} × ${best.top.qty}${best.top.use==='craft'?' (직접 제작)':''}로 채우기`:'—';
 $('supplySummary').textContent=`${list.length}종 · ${o.mode==='min'?'최저가':'시세'} 기준${o.buyCrate?' · 상자 구매 포함':''}${o.profs.size?' · 제작: '+[...o.profs].join(', '):''}`;
 const goal=Math.max(1,Math.floor(+$('goalFavor').value||0)),gp=favorPlan(list.filter(c=>isFinite(c.perFavor)),o,goal);
 S.goalMap=new Map();for(const x of gp.plan){if(!S.goalMap.has(x.c.id))S.goalMap.set(x.c.id,[]);S.goalMap.get(x.c.id).push(x)}
 S.goal=goal;
 $('supplyRows').innerHTML=(list.length?`<p class="goal-legend">목표 호의 <b>${goal.toLocaleString()}</b> 기준으로 채울 상자 수와 살 재료를 각 보급품에 표시했습니다. <a href="#supplyGoal">목표 바꾸기 →</a></p>`:'')+(list.length?list.map((c,i)=>rowHTML(c,i+1,o)).join(''):'<p class="empty">선택한 등급이 없습니다.</p>');
 renderGoal(list,o);
 renderReceipt(list,o);
}

function rowHTML(c,rank,o){
 const t=c.top,warn=[];
 if(o.buyCrate&&c.crateStock<5)warn.push(`상자 매물 ${c.crateStock}개`);
 if(t.use==='ah'&&t.stock<t.qty)warn.push(`${t.name} 매물 ${t.stock}개`);
 const g=(S.goalMap&&S.goalMap.get(c.id))||[];
 const buy=g.length?`<div class="goal-buy"><b>목표 ${S.goal.toLocaleString()} 호의</b><span>${g.map(({b,n})=>`상자 ${n}개 · ${esc(b.name)} ${(b.qty*n).toLocaleString()}개${b.use==='craft'?' (직접 제작)':''}`).join(' / ')}${o.buyCrate?` · 빈 상자 ${g.reduce((s,x)=>s+x.n,0)}개 구매`:''}</span><em>${fmtMoney(g.reduce((s,x)=>s+x.n*(x.b.fill+c.crateCost),0))}</em></div>`:'';
 return `<details class="supply-row${rank===1?' is-best':''}${g.length?' in-goal':''}"${S.open.has(c.id)?' open':''} data-id="${c.id}"><summary>
 <span class="rank">${rank}</span>
 <span class="s-name"><b>${esc(c.name)}</b><small>${esc(c.tier)} · ${c.crafted?'제작품':'채집물'} · 호의 ${c.favor}</small></span>
 <span class="s-bundle"><b>${esc(t.name)} × ${t.qty}</b><small>${t.use==='craft'?'직접 제작':'경매장 구매'} ${fmtMoney(t.fill)}${warn.length?` · <em class="warn">${esc(warn.join(' · '))}</em>`:''}</small></span>
 <span class="s-crate"><small>상자</small>${o.buyCrate?fmtMoney(c.crateCost):'<span class="muted">보유</span>'}</span>
 <span class="s-per"><small>호의 1당</small>${fmtMoney(c.perFavor)}</span>${buy}</summary>
 <table class="bundle-table"><thead><tr><th>넣을 묶음</th><th>경매장 완성품</th><th>직접 제작</th><th>호의 1당</th></tr></thead><tbody>${c.bundles.map(b=>`<tr class="${b===t?'is-top':''}"><td><a href="https://wow.kraplo.com/item?item_id=${b.id}" target="_blank" rel="noopener">${esc(b.name)} × ${b.qty} ↗</a><small>매물 ${b.stock.toLocaleString()}개${b.craftable.length&&!b.craft?` · ${esc([...new Set(b.craftable)].join('·'))} 체크 시 제작 비교`:''}</small></td><td class="${b.use==='ah'?'pick':''}">${fmtMoney(b.ahTotal)}</td><td class="${b.use==='craft'?'pick':''}">${b.craft?fmtMoney(b.craftTotal)+`<small>${craftLine(b.craft)}</small>`:'<span class="muted">—</span>'}</td><td>${fmtMoney(b.perFavor)}</td></tr>`).join('')}</tbody></table>
 <p class="mini">상자 경매장 최저가 ${c.cratePrice!=null?fmtMoney(c.cratePrice):'—'} · 매물 ${c.crateStock}개 · <a href="https://wow.kraplo.com/item?item_id=${c.id}" target="_blank" rel="noopener">상자 시세 ↗</a></p></details>`;
}

function favorPlan(usable,o,goal){
 const opts2=[];for(const c of usable)for(const b of c.bundles){if(!isFinite(b.perFavor))continue;opts2.push({c,b,per:b.perFavor,cap:b.use==='ah'?Math.floor(b.stock/b.qty):Infinity})}
 opts2.sort((x,y)=>x.per-y.per);
 const crateLeft=new Map(usable.map(c=>[c.id,o.buyCrate?c.crateStock:Infinity]));
 let left=goal,cost=0;const plan=[];
 for(const x of opts2){if(left<=0)break;const cl=crateLeft.get(x.c.id);const n=Math.min(Math.ceil(left/x.c.favor),cl,x.cap);if(n<=0)continue;crateLeft.set(x.c.id,cl-n);plan.push({c:x.c,b:x.b,n});left-=n*x.c.favor;cost+=n*(x.b.fill+x.c.crateCost)}
 return{cost,left,plan,got:goal-left};
}
const REP_STAGES=[['중립적',0],['약간 우호적',3000],['우호적',9000],['매우 우호적',21000],['확고한 동맹',42000]];
function writBestPerRep(){
 try{if(typeof rows==='undefined'||!rows.length)return null;const c=rows.filter(r=>r.cost!=null&&r.reputation&&r.stock>=r.quantity).map(r=>({r,per:r.cost/r.reputation,perW:r.writPrice!=null?(r.cost+r.writPrice)/r.reputation:Infinity}));if(!c.length)return null;const a=c.slice().sort((x,y)=>x.per-y.per)[0],b=c.slice().sort((x,y)=>x.perW-y.perW)[0];return{own:a,buy:b}}catch{return null}
}
function renderReceipt(list,o){
 const price=Math.max(1,+$('receiptFavor').value||10),cur=REP_STAGES[+$('rcStage').value][1]+Math.max(0,+$('rcWithin').value||0),target=+$('rcTarget').value,label=$('rcLabel').checked?2000:0;
 const legacy=Math.min(5,Math.max(0,+$('rcLegacy').value||0)),per=Math.round(50*(1+legacy*0.02));
 const need=Math.max(0,target-cur-label),n=Math.ceil(need/per);
 const usable=list.filter(c=>isFinite(c.perFavor));
 const all=S.data.crates.filter(c=>c.cratePrice!=null&&c.crateStock>0).sort((a,b)=>a.cratePrice-b.cratePrice);
 if(!usable.length||!all.length){$('receiptResult').innerHTML='<p class="mini">계산할 수 있는 보급품이 없습니다.</p>';return}
 const one=favorPlan(usable,o,price);
 const per1=(all[0].cratePrice+one.cost)/per;
 let crates=0,leftN=n;const used=[];for(const c of all){if(leftN<=0)break;const k=Math.min(leftN,c.crateStock);used.push({c,k});crates+=k*c.cratePrice;leftN-=k}
 const fav=favorPlan(usable,o,n*price);
 const total=crates+fav.cost,w=writBestPerRep();
 const stageNote=cur<3000?`<p class="mini warn">영수증은 약간 우호적(3,000)부터 살 수 있습니다. 지금 평판에서는 먼저 ${(3000-cur-label>0?(3000-cur-label).toLocaleString():0)} 평판을 화물 송장·장인의 계약서로 채워야 합니다.</p>`:'';
 $('receiptResult').innerHTML=need<=0?'<p class="mini">이미 목표 평판에 도달했습니다.</p>':`<div class="goal-sum"><div><small>평판 1당 (영수증 1장 = 평판 ${per})</small><strong>${fmtMoney(per1)}</strong></div><div><small>필요한 영수증</small><strong>${n.toLocaleString()}장</strong></div><div><small>예상 총비용</small><strong>${fmtMoney(total)}</strong></div></div>
 <ol class="goal-plan"><li><span><b>상인의 호의</b> ${(n*price).toLocaleString()}개</span><span>영수증 ${price}호의 × ${n.toLocaleString()}장 · 호의 1당 평균 ${fmtText(fav.cost/Math.max(fav.got,1))}</span><em>${fmtMoney(fav.cost)}</em></li>${used.slice(0,4).map(({c,k})=>`<li><span><b>빈 ${esc(c.name)}</b> ${k.toLocaleString()}개</span><span>영수증을 붙일 상자 · 하나 ${fmtText(c.cratePrice)}</span><em>${fmtMoney(k*c.cratePrice)}</em></li>`).join('')}${used.length>4?`<li><span>그 밖의 빈 상자 ${used.slice(4).reduce((s,u)=>s+u.k,0).toLocaleString()}개</span><span></span><em>${fmtMoney(used.slice(4).reduce((s,u)=>s+u.k*u.c.cratePrice,0))}</em></li>`:''}</ol>
 ${leftN>0?`<p class="mini warn">경매장의 빈 상자가 ${leftN.toLocaleString()}개 모자랍니다. 몬스터에게서 얻은 상자를 쓰면 됩니다.</p>`:''}${fav.left>0?`<p class="mini warn">호의를 모을 상자·재료 매물이 모자라 ${fav.left.toLocaleString()} 호의가 비었습니다.</p>`:''}${stageNote}
 ${w?`<div class="compare"><b>장인의 계약서와 비교</b><span>보유한 계약서로 물품만 살 때 평판 1당 최저 ${fmtText(w.own.per)} (${esc(w.own.r.itemName)})</span><span>계약서까지 살 때 평판 1당 최저 ${isFinite(w.buy.perW)?fmtText(w.buy.perW)+' ('+esc(w.buy.r.itemName)+')':'—'}</span><span class="mini">계약서는 같은 의뢰를 하루에 한 번만 평판으로 칠 수 있다고 알려져 있어, 많이 올릴 때는 영수증이 빠를 수 있습니다.</span></div>`:''}
 <p class="mini">영수증 1장 = 빈 상자 하나에 붙여 재고 수령인에게 내면 평판 ${per}${legacy?` (기본 50 + 유산 특성 ${legacy*2}%)`:''} (호의는 받지 않음). 호의 값은 위 ‘계산 기준’과 같은 방법으로 모을 때의 평균입니다. 빈 상자와 호의용 상자가 같은 매물을 나눠 쓰는 경우는 따로 빼지 않았습니다.</p>`;
}
function renderGoal(list,o){
 const goal=Math.max(1,Math.floor(+$('goalFavor').value||0));
 const usable=list.filter(c=>isFinite(c.perFavor));
 if(!usable.length){$('goalResult').innerHTML='<p class="mini">계산할 수 있는 보급품이 없습니다.</p>';return}
 const{cost,left,plan,got}=favorPlan(usable,o,goal);
 $('goalResult').innerHTML=`<div class="goal-sum"><div><small>예상 비용</small><strong>${fmtMoney(cost)}</strong></div><div><small>얻는 호의</small><strong>${Math.max(got,0).toLocaleString()}</strong></div><div><small>호의 1당 평균</small><strong>${fmtMoney(cost/Math.max(got,1))}</strong></div></div>
 <ol class="goal-plan">${plan.map(({c,b,n})=>`<li><span><b>${esc(c.name)}</b> ${n}개</span><span>${esc(b.name)} × ${(b.qty*n).toLocaleString()}${b.use==='craft'?' (직접 제작)':''}</span><em>${fmtMoney(n*(b.fill+c.crateCost))}</em></li>`).join('')}</ol>
 ${left>0?`<p class="mini warn">경매장 상자·재료 매물이 모자라 ${left.toLocaleString()} 호의가 남습니다. 몬스터에게서 얻은 상자를 더하거나 ‘빈 상자를 경매장에서 사서 채움’을 끄고 계산해 보세요.</p>`:''}
 <p class="mini">${o.buyCrate?'상자와 재료는 호의 1당 싼 순서로, 경매장 매물 수만큼만 산다고 계산했습니다. ':'재료는 경매장 매물 수만큼만 산다고 계산했습니다. '}재료를 한꺼번에 많이 사면 최저가보다 비싸지므로 ‘시세’ 기준이 더 현실적입니다.</p>`;
}

async function livePrices(){
 const d=S.data,ids=[...new Set([...Object.keys(d.items).map(Number),...d.crates.map(c=>c.id)])],chunks=[];
 for(let i=0;i<ids.length;i+=45)chunks.push(ids.slice(i,i+45));
 const res=await Promise.all(chunks.map(c=>fetch(`${PRICE_API}/prices?ids=${c.join(',')}`,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()})));
 let maxT=0,got=0;
 for(const r of res)for(const[id,v]of Object.entries(r.values||{})){if(!v)continue;got++;maxT=Math.max(maxT,v.t||0);const it=d.items[id];if(it)Object.assign(it,{min:v.min,market:v.market,stock:v.stock});for(const c of d.crates)if(c.id===+id)Object.assign(c,{cratePrice:v.min,crateStock:v.stock})}
 if(!got)throw Error('empty');
 if(maxT)d.collectedAt=new Date(maxT*1000).toISOString();
 return got;
}
async function load(force){
 const btn=$('supplyRefresh');btn.disabled=true;$('supplyRefreshNote').textContent='시세를 불러오는 중…';
 let note='';
 try{
  if(!S.data||!PRICE_API){const r=await fetch('supplies.json'+(force?'?t='+Date.now():''),{cache:force?'no-store':'default'});if(!r.ok)throw Error(r.status);S.data=await r.json()}
  if(PRICE_API){try{await livePrices();S.live=Date.now();note='Kraplo에서 방금 조회'}catch(e){note='실시간 조회 실패 · 저장된 시세 표시';console.error(e)}}
  else note='';
  const t=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(S.data.collectedAt));
  const age=Math.round((Date.now()-new Date(S.data.collectedAt))/60000);
  $('supplySnapshot').textContent=`경매장 자료 ${t} KST · Kraplo`;
  const fmt=d=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
  let next=new Date(new Date(S.data.collectedAt).getTime()+3600000);while(next<Date.now()-5*60000)next=new Date(next.getTime()+3600000);
  $('supplyRefreshNote').textContent=`경매장 자료 ${t} KST${age>=0?` (${age<60?age+'분':Math.floor(age/60)+'시간'} 전)`:''} · 다음 자료 ${fmt(next)}쯤`;
  $('supplyRefreshNote').title='블리자드가 경매장 자료를 약 1시간마다 공개하며, 사이트는 5분마다 새 자료가 나왔는지 확인합니다.';
  render();
 }catch(e){$('supplyRefreshNote').textContent='시세를 불러오지 못했습니다. 다시 눌러주세요.';console.error(e)}
 btn.disabled=false;
}

function showView(){
 const v=location.hash==='#supplies'||location.hash.startsWith('#supply')?'supplies':'writ';
 $('view-writ').hidden=v!=='writ';$('view-supplies').hidden=v!=='supplies';
 qa('.side-tab').forEach(a=>a.classList.toggle('is-active',a.dataset.view===v));
 qa('nav [data-for]').forEach(s=>s.hidden=s.dataset.for!==v);
 document.title=v==='supplies'?'장인의 여정 — 잘못 놓인 보급품 효율':'장인의 여정 — 계약서 반납 플래너';
 if(v==='supplies'&&!S.data)load(false);
 if(location.hash==='#supplies'||location.hash==='#writ')window.scrollTo({top:0});
}

loadOpts();
$('supplyPanel').addEventListener('change',()=>{saveOpts();render()});
$('goalFavor').addEventListener('input',()=>{saveOpts();if(S.data)render()});
$('supplyRep').addEventListener('input',()=>{saveOpts();if(S.data)render()});
$('supplyRep').addEventListener('change',()=>{saveOpts();if(S.data)render()});
$('goalPresets').addEventListener('click',e=>{const b=e.target.closest('[data-goal]');if(!b)return;$('goalFavor').value=b.dataset.goal;saveOpts();render()});
$('supplyRefresh').onclick=()=>load(true);
$('supplyRows').addEventListener('toggle',e=>{const d=e.target;if(!d.matches||!d.matches('.supply-row'))return;const id=+d.dataset.id;d.open?S.open.add(id):S.open.delete(id)},true);
$('supplyExpand').onclick=()=>{$('supplyBox').open=true;qa('.supply-row').forEach(d=>{d.open=true;S.open.add(+d.dataset.id)})};
$('supplyCollapse').onclick=()=>{qa('.supply-row').forEach(d=>{d.open=false});S.open.clear()};
window.addEventListener('hashchange',showView);
setInterval(()=>{if(S.data&&!document.hidden)load(true)},5*60*1000);
showView();
}
