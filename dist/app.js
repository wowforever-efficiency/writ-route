'use strict';
const $=id=>document.getElementById(id);
const EK=['그늘숲','가시덤불 골짜기','죽음의 고개','슬픔의 늪','저주받은 땅','불타는 평원','이글거리는 협곡','황야의 땅','저습지','아라시 고원','힐스브래드 구릉지','알터랙 산맥','동부 내륙지','서부 역병지대','동부 역병지대'];
const KAL=['먼지진흙 습지대','버섯구름 봉우리','타나리스','운고로 분화구','실리더스','페랄라스','잊혀진 땅','돌발톱 산맥','잿빛 골짜기','아즈샤라','악령의 숲','여명의 설원','달의 숲','하이잘 산'];
const order=[...EK,'강물터',...KAL];
const continent=r=>r.zone==='강물터'||EK.includes(r.zone)?'동부 왕국':KAL.includes(r.zone)?'칼림도어':'위치 미확인';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const moneyText=v=>v==null?'매물 없음':`${Math.floor(v/10000)?Math.floor(v/10000)+'골드 ':''}${Math.floor(v%10000/100)?Math.floor(v%10000/100)+'실버 ':''}${v%100||v===0?v%100+'코퍼':''}`.trim();
const money=v=>v==null?'<span class="missing">매물 없음</span>':`<span class="money">${Math.floor(v/10000)?`<span class="g">${Math.floor(v/10000)}골드</span> `:''}${Math.floor(v%10000/100)?`<span class="s">${Math.floor(v%10000/100)}실버</span> `:''}${v%100||v===0?`<span class="c">${v%100}코퍼</span>`:''}</span>`;
let data,rows=[],selected=new Set(),visible=[];
function price(r){return r.cost==null||($('withWrit').checked&&r.writPrice==null)?null:r.cost+($('withWrit').checked?r.writPrice:0)}
function eligible(r){const p=price(r);return p!=null&&p<=15000&&r.stock>=r.quantity}
function caps(){const m=[$('mat150').checked&&15000,$('mat100').checked&&10000].filter(Boolean),w=[$('writ50').checked&&5000,$('writ100').checked&&10000].filter(Boolean);return{mat:m.length?Math.min(...m):null,writ:w.length?Math.min(...w):null}}
function passCaps(r,c){if(c.mat!=null){const p=price(r);if(p==null||p>c.mat||r.stock<r.quantity)return false}if(c.writ!=null&&(r.writPrice==null||r.writPrice>c.writ))return false;return true}
function save(){try{localStorage.setItem('writ-route-selection',JSON.stringify([...selected]))}catch{}}
function toast(t){$('toast').textContent=t;$('toast').style.opacity=1;setTimeout(()=>$('toast').style.opacity=0,2200)}
async function copy(t){try{await navigator.clipboard.writeText(t);toast('복사했습니다.')}catch{const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();toast(ok?'복사했습니다.':'복사할 수 없습니다. CSV 내려받기를 이용해주세요.')}}
function render(){
 const q=$('search').value.trim().toLowerCase();
 const cp=caps();
 visible=rows.filter(r=>passCaps(r,cp)&&(!$('continent').value||continent(r)===$('continent').value)&&(!$('zone').value||r.zone===$('zone').value)&&(!$('profession').value||r.profession===$('profession').value)&&(!q||`${r.name} ${r.itemName} ${r.zone||''} ${r.npc||''}`.toLowerCase().includes(q)));
 visible.sort((a,b)=>$('sort').value==='price'?(price(a)??Infinity)-(price(b)??Infinity):$('sort').value==='rep'?(price(a)==null?Infinity:price(a)/(a.reputation||1))-(price(b)==null?Infinity:price(b)/(b.reputation||1)):$('sort').value==='name'?a.itemName.localeCompare(b.itemName,'ko'):(order.indexOf(a.zone)<0?999:order.indexOf(a.zone))-(order.indexOf(b.zone)<0?999:order.indexOf(b.zone))||a.itemName.localeCompare(b.itemName,'ko'));
 $('resultCount').textContent=`${visible.length}종 표시 / 전체 ${rows.length}종`;
 $('catalogSummary').textContent=`${visible.length}종 표시 · ${selected.size}종 담음`;
 $('empty').hidden=!!visible.length;
 $('rows').innerHTML=visible.map(r=>`<tr><td><input aria-label="${esc(r.itemName)} 동선에 담기" type="checkbox" data-select="${r.writId}" ${selected.has(r.writId)?'checked':''}></td><td><strong>${esc(r.itemName)}</strong><small>${esc(r.profession)} · ${r.reputation||'—'} 평판 등급${r.itemName!==r.name.replace('장인의 계약서: ','')?'<br>'+esc(r.name):''}</small></td><td>${r.quantity??'?'}개<small>매물 ${r.stock.toLocaleString()}개</small></td><td>${money(r.cost)}${r.quantity>1?`<small>단가 ${moneyText(r.unitPrice)} × ${r.quantity}</small>`:''}</td><td>${money(r.writPrice)}${r.writPrice==null?'<small>보유 계약서로만 진행</small>':''}</td><td><strong>${esc(r.zone||'위치 미확인')}</strong><small>${esc(r.npc||'고객 위치 확인 필요')}${r.x!=null?' · '+r.x.toFixed(1)+', '+r.y.toFixed(1):''}</small></td><td><span class="badge">+${r.reputation??'?'}</span></td><td><div class="row-links"><a href="${r.questUrl}" target="_blank" rel="noopener">퀘스트 ↗</a><a href="${r.priceUrl}" target="_blank" rel="noopener">물품 시세 ↗</a><a href="${r.writUrl}" target="_blank" rel="noopener">계약서 시세 ↗</a></div></td></tr>`).join('');
 renderPlan();
}
function selectedRows(){return rows.filter(r=>selected.has(r.writId))}
function zoneGroups(){
 const by=new Map();for(const r of selectedRows()){const z=r.zone||'위치 미확인';if(!by.has(z))by.set(z,[]);by.get(z).push(r)}
 let zones=[...by.keys()].sort((a,b)=>(order.indexOf(a)<0?999:order.indexOf(a))-(order.indexOf(b)<0?999:order.indexOf(b)));
 if($('direction').value==='reverse')zones.reverse();return zones.map(z=>[z,by.get(z)]);
}
const TRAVEL_KEY='writ-route-travel';
function travelState(){return{start:$('start').value,tele:[...document.querySelectorAll('[data-tele]:checked')].map(i=>i.dataset.tele),hearth:(document.querySelector('input[name=hearth]:checked')||{}).value||''}}
function saveTravel(){try{localStorage.setItem(TRAVEL_KEY,JSON.stringify({...travelState(),direction:$('direction').value}))}catch{}}
function travelOptions(st){const unl=st.tele.filter(k=>Travel.TELEPORTS[k].unlimited),lim=st.tele.filter(k=>!Travel.TELEPORTS[k].unlimited);if(st.hearth)lim.push('hearth');return{start:st.start,unlimited:unl,limited:lim,hearth:st.hearth,hearthName:(Travel.INNS.find(i=>i[0]===st.hearth)||[,''])[1]}}
let lastPlan=null,openStops=new Set();
function computePlan(){
 const zl=zoneGroups(),known=zl.filter(([z])=>Travel.ZONES[z]),unknown=zl.filter(([z])=>!Travel.ZONES[z]),st=travelState(),keep=$('direction').value!=='smart';
 const p=Travel.plan(known,{...travelOptions(st),keepOrder:keep});
 const base=st.tele.length||st.hearth?Travel.plan(known,{start:st.start,unlimited:[],limited:[],keepOrder:keep}).total:p.total;
 return lastPlan={legs:p.legs,total:p.total,base,unknown};
}
const minText=m=>{m=Math.round(m);return m>=60?`${Math.floor(m/60)}시간 ${m%60}분`:`${m}분`};
function stepsOf(l){
 const out=Travel.summarize(l.steps);
 if(l.entry&&l.entry.extra)out.push({icon:'➜',text:`${Travel.nodeName(l.entry.node)}에서 탈것으로 지역 진입`,min:l.entry.extra,kind:'ride'});
 if(!out.length)out.push({icon:'➜',text:'앞 지역에서 탈것으로 바로 이동',min:0,kind:'ride'});
 out.push({icon:'◎',text:'지역 안 이동 · 반납',min:l.entry?l.entry.loop:0,kind:'zone'});
 return out;
}
const REP_LEVELS=[0,3000,9000,21000,42000];
function renderRep(){
 const el=$('repResult');if(!el)return;
 const cur=REP_LEVELS[+$('repStage').value]+Math.max(0,+$('repWithin').value||0),target=+$('repTarget').value,label=$('repLabel').checked?2000:0,buy=$('repBuyWrit').checked;
 const need=Math.max(0,target-cur-label),rr=selectedRows().filter(r=>r.reputation);
 if(need<=0){el.innerHTML='<p class="mini">이미 목표 평판에 도달했습니다.</p>';return}
 if(!rr.length){el.innerHTML='<p class="mini">계약서를 담으면 몇 바퀴가 필요한지 계산합니다.</p>';return}
 const priced=rr.filter(r=>r.cost!=null&&(!buy||r.writPrice!=null)),rep=rr.reduce((s,r)=>s+r.reputation,0),cost=priced.reduce((s,r)=>s+r.cost+(buy?r.writPrice:0),0);
 const runs=Math.ceil(need/rep),best=priced.map(r=>({r,per:(r.cost+(buy?r.writPrice:0))/r.reputation})).sort((x,y)=>x.per-y.per).slice(0,3);
 el.innerHTML=`<div class="goal-sum"><div><small>남은 평판</small><strong>${need.toLocaleString()}</strong></div><div><small>한 바퀴 평판 · 비용</small><strong>+${rep.toLocaleString()}</strong><small>${moneyText(cost)}${priced.length<rr.length?` (시세 없는 ${rr.length-priced.length}종 제외)`:''}</small></div><div><small>필요한 바퀴</small><strong>${runs.toLocaleString()}바퀴</strong><small>같은 의뢰는 하루 한 번 → 약 ${runs.toLocaleString()}일</small></div><div><small>예상 총비용 · 평판 1당</small><strong>${money(cost*runs)}</strong><small>${moneyText(Math.round(cost/rep))}</small></div></div>${best.length?`<p class="mini">평판 1당 가장 싼 계약서: ${best.map(b=>`${esc(b.r.itemName)} ${moneyText(Math.round(b.per))}`).join(' · ')}</p>`:''}<p class="mini">약간 우호적 이후에는 잘못 놓인 보급품 탭의 ‘위조된 배달 영수증’으로도 평판을 올릴 수 있습니다. <a href="#supplyRep">영수증 계산 보기 →</a></p>`;
 try{localStorage.setItem('writ-route-rep',JSON.stringify({s:$('repStage').value,w:$('repWithin').value,t:$('repTarget').value,l:$('repLabel').checked,b:buy}))}catch{}
}
function setupRep(){
 try{const s=JSON.parse(localStorage.getItem('writ-route-rep'));if(s){$('repStage').value=s.s||0;$('repWithin').value=s.w||0;$('repTarget').value=s.t||42000;$('repLabel').checked=!!s.l;$('repBuyWrit').checked=!!s.b}}catch{}
 $('repGoal').addEventListener('input',renderRep);$('repGoal').addEventListener('change',renderRep);
}
function renderPlan(){
 renderRep();
 const rr=selectedRows(),known=rr.filter(r=>r.cost!=null),allKnown=rr.filter(r=>r.cost!=null&&r.writPrice!=null);
 $('selectedCount').textContent=rr.length;
 $('selectedCost').innerHTML=money(known.reduce((s,r)=>s+r.cost,0))+(known.length<rr.length?'<small>시세 없는 '+(rr.length-known.length)+'종 제외</small>':'');
 $('selectedAllCost').innerHTML=money(allKnown.reduce((s,r)=>s+r.cost+r.writPrice,0))+(allKnown.length<rr.length?'<small>시세 없는 '+(rr.length-allKnown.length)+'종 제외</small>':'');
 if(!rr.length){$('selectedZones').textContent=0;$('selectedTime').innerHTML='—';$('routeSummary').innerHTML='';$('routeFoldSummary').textContent='담은 계약서 없음';$('routeGroups').innerHTML='<div class="stop-card"><h3>아직 담은 계약서가 없습니다.</h3><p>위 목록에서 계약서를 체크하거나 ‘현재 목록 모두 담기’를 눌러주세요.</p></div>';lastPlan=null;return}
 const p=computePlan(),saved=p.base-p.total;
 $('selectedZones').textContent=p.legs.length+p.unknown.length;
 $('selectedTime').innerHTML=`약 ${minText(p.total)}`+(saved>=1?`<small>순간이동 없이 ${minText(p.base)} → ${Math.round(saved)}분 단축</small>`:'<small>비행·배·지하철 기준 추정</small>');
 const used=[...new Set(p.legs.flatMap(l=>l.steps.filter(s=>s.type==='teleport').map(s=>s.label)))];
 $('routeSummary').innerHTML=`<p><b>${esc(Travel.nodeName($('start').value))}</b>에서 출발 · ${p.legs.length}개 지역 · 약 ${minText(p.total)}</p>`+(used.length?`<ul>${used.map(u=>`<li>${esc(u)}</li>`).join('')}</ul>`:'<p class="mini">이 동선에서는 순간이동을 쓰지 않습니다.</p>');
 let last='',html='',i=0;
 for(const l of p.legs){const items=l.zone.items,c=continent(items[0]);if(c!==last){if(last)html+='</div>';html+=`<div class="continent-block"><h3 class="continent-title">${esc(c)}</h3>`;last=c}
  html+=stopHTML(++i,l.zone.zone,items,stepsOf(l),l.cost,l.zone.guess)}
 if(last)html+='</div>';
 if(p.unknown.length){html+='<div class="continent-block"><h3 class="continent-title">위치 미확인 · 동선 계산 제외</h3>';for(const[z,items]of p.unknown)html+=stopHTML(++i,z,items,null,null,false);html+='</div>'}
 $('routeGroups').innerHTML=html;
 $('routeFoldSummary').textContent=`${p.legs.length+p.unknown.length}개 지역 · 약 ${minText(p.total)}`;
}
function stopHTML(i,z,items,steps,cost,guess){
 const customers=new Map();for(const r of items){const k=r.npc||'위치 확인 필요';if(!customers.has(k))customers.set(k,[]);customers.get(k).push(r)}
 const brief=steps?steps.filter(s=>s.kind!=='zone').map(s=>s.icon+' '+s.text).join('  ·  '):'좌표 확인 필요';
 let h=`<div class="stop"><span class="stop-number">${i}</span><details class="stop-card stop-detail"${openStops.has(z)?' open':''} data-zone="${esc(z)}"><summary><div class="stop-header"><h4>${esc(z)}</h4><small>${items.length}건 · 물품 ${money(items.filter(r=>r.cost!=null).reduce((s,r)=>s+r.cost,0))}${cost!=null?` · 약 ${minText(cost)}`:''}</small></div><p class="stop-brief">${esc(brief)}</p></summary>`;
 if(steps)h+=`<ol class="travel-steps">${steps.map(s=>`<li class="t-${s.kind}"><span class="t-icon">${s.icon}</span><span>${esc(s.text)}</span>${s.min?`<em>${s.min<1?'1분 미만':Math.round(s.min)+'분'}</em>`:''}</li>`).join('')}</ol>`+(guess?'<p class="mini">이 지역은 진입 경로가 확인되지 않아 이동 시간을 추정했습니다.</p>':'');
 for(const[n,rs]of customers){const r=rs[0];h+=`<div class="customer"><div class="customer-line"><strong>${esc(n)}</strong>${r.x!=null?`<button class="coord" data-coord="${r.writId}" title="지역과 좌표 복사">${r.x.toFixed(1)}, ${r.y.toFixed(1)} ⧉</button>`:'<span class="mini">좌표 확인 필요</span>'}</div><ul class="items">${rs.map(r=>`<li><a href="${r.questUrl}" target="_blank" rel="noopener">${esc(r.itemName)} × ${r.quantity} ↗</a><span>${money(r.cost)}</span></li>`).join('')}</ul></div>`}
 return h+'</details></div>';
}
let bestRun=0;
function findBest(){
 const zl=zoneGroups().filter(([z])=>Travel.ZONES[z]);if(!zl.length){$('bestResult').innerHTML='<p class="mini">먼저 계약서를 담아주세요.</p>';return}
 const run=++bestRun,st=travelState(),base=travelOptions({...st,hearth:''}),cities=['darnassus','stormwind','ironforge'],inns=['',...Travel.INNS.map(i=>i[0])];
 const jobs=cities.flatMap(s=>inns.map(h=>[s,h])),res=[];let k=0;
 const opt=(s,h,quick)=>({...base,start:s,limited:h?[...base.limited,'hearth']:base.limited,hearth:h,hearthName:h?Travel.INNS.find(i=>i[0]===h)[1]:'',quick});
 $('findBest').disabled=true;
 const step=()=>{if(run!==bestRun)return;const end=Math.min(jobs.length,k+6);for(;k<end;k++){const[s,h]=jobs[k];res.push({s,h,t:Travel.plan(zl,opt(s,h,true)).total})}
  $('bestResult').innerHTML=`<p class="mini">계산 중… ${k}/${jobs.length}</p>`;
  if(k<jobs.length){setTimeout(step,0);return}
  res.sort((a,b)=>a.t-b.t);const top=res.slice(0,6).map(r=>({...r,t:Travel.plan(zl,opt(r.s,r.h,false)).total})).sort((a,b)=>a.t-b.t);
  const worst=res[res.length-1].t,innName=h=>h?Travel.INNS.find(i=>i[0]===h)[1]:'지정 안 함',b=top[0];
  $('bestResult').innerHTML=`<div class="best-card"><div><small>추천</small><strong>${esc(Travel.nodeName(b.s))}에서 출발 · 귀환석 ${esc(innName(b.h))}</strong><span>약 ${minText(b.t)} · 가장 느린 조합보다 ${Math.round(worst-b.t)}분 빠름</span></div><button type="button" class="outline" data-apply="${b.s}|${b.h}">이 설정으로 동선 보기</button></div>`+
   `<ol class="best-alt">${top.slice(1,4).map(r=>`<li><span>${esc(Travel.nodeName(r.s))} 출발 · 귀환석 ${esc(innName(r.h))}</span><em>약 ${minText(r.t)}</em><button type="button" data-apply="${r.s}|${r.h}">적용</button></li>`).join('')}</ol>`;
  $('findBest').disabled=false};
 step();
}
function setupTravel(){
 $('start').innerHTML=Travel.STARTS.map(k=>`<option value="${k}">${esc(Travel.nodeName(k))}</option>`).join('');
 const group=c=>Travel.INNS.filter(([k])=>Travel.NODES[k][1]===c).map(([k,n])=>`<label class="chip"><input type="radio" name="hearth" value="${k}"><span>${esc(n)}</span></label>`).join('');
 $('innList').innerHTML=`<label class="chip"><input type="radio" name="hearth" value="" checked><span>지정 안 함</span></label><p class="inn-group">동부 왕국</p>${group('동부 왕국')}<p class="inn-group">칼림도어</p>${group('칼림도어')}`;
 try{const s=JSON.parse(localStorage.getItem(TRAVEL_KEY));if(s){if(Travel.STARTS.includes(s.start))$('start').value=s.start;if(['smart','forward','reverse'].includes(s.direction))$('direction').value=s.direction;for(const k of s.tele||[]){const el=document.querySelector(`[data-tele="${k}"]`);if(el)el.checked=true}const h=document.querySelector(`input[name=hearth][value="${s.hearth||''}"]`);if(h)h.checked=true}}catch{}
 $('travelPanel').addEventListener('change',e=>{saveTravel();renderPlan();if(e.target.matches('[data-tele]')&&$('bestResult').innerHTML)$('bestResult').innerHTML='<p class="mini">순간이동 설정이 바뀌었습니다. 다시 찾아주세요.</p>'});
 $('findBest').onclick=findBest;
 $('bestResult').addEventListener('click',e=>{const b=e.target.closest('[data-apply]');if(!b)return;const[s,h]=b.dataset.apply.split('|');$('start').value=s;$('direction').value='smart';const r=document.querySelector(`input[name=hearth][value="${h}"]`);if(r)r.checked=true;saveTravel();renderPlan();$('route').scrollIntoView({behavior:'smooth'});toast('추천 설정을 적용했습니다.')});
}
function exportCSV(){const headers=['계약서','납품 물품','필요 수량','단가(코퍼)','물품 총액(코퍼)','계약서 가격(코퍼)','지역','고객','X','Y','평판','퀘스트 출처','시세 출처'];const values=visible.map(r=>[r.name,r.itemName,r.quantity,r.unitPrice,r.cost,r.writPrice,r.zone,r.npc,r.x,r.y,r.reputation,r.questUrl,r.priceUrl]);const csv='\ufeff'+[headers,...values].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='장인의계약서_KR-PvP-얼라이언스.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
async function init(){
 try{const response=await fetch('data.json');if(!response.ok)throw Error('data');data=await response.json();rows=data.rows;
 for(const[id,key]of[['zone','zone'],['profession','profession']]){const vals=[...new Set(rows.map(r=>r[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));for(const v of vals){const o=document.createElement('option');o.value=v;o.textContent=v;$(id).append(o)}}
 try{const saved=JSON.parse(localStorage.getItem('writ-route-selection'));selected=new Set(Array.isArray(saved)?saved:rows.filter(r=>r.eligible).map(r=>r.writId))}catch{selected=new Set(rows.filter(r=>r.eligible).map(r=>r.writId))}
 const ok=rows.filter(r=>r.eligible);$('eligibleCount').textContent=ok.length;$('allCount').textContent=rows.length;$('zoneCount').textContent=new Set(ok.map(r=>r.zone)).size;
 const time=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(data.priceCollectedAt));$('snapshot').textContent=`시세 조회 ${time} KST · 수집 지연 가능`;
 $('dataSummary').textContent=`150종 중 지도 위치 확인 ${rows.filter(r=>r.npc).length}종. 기본 예산 조건에 맞는 ${ok.length}종은 모두 반납 좌표를 확인했습니다.`;
 for(const id of['search','continent','zone','profession','sort','mat150','mat100','writ50','writ100','withWrit'])$(id).addEventListener(id==='search'?'input':'change',render);
 setupTravel();
 setupRep();
 $('rows').addEventListener('change',e=>{const id=Number(e.target.dataset.select);if(!id)return;e.target.checked?selected.add(id):selected.delete(id);save();if($('bestResult').innerHTML)$('bestResult').innerHTML='<p class="mini">담은 계약서가 바뀌었습니다. 다시 찾아주세요.</p>';$('catalogSummary').textContent=`${visible.length}종 표시 · ${selected.size}종 담음`;renderPlan()});
 $('routeGroups').addEventListener('toggle',e=>{const d=e.target;if(!d.matches||!d.matches('.stop-detail'))return;d.open?openStops.add(d.dataset.zone):openStops.delete(d.dataset.zone)},true);
 const setAll=v=>{document.querySelectorAll('.stop-detail').forEach(d=>{d.open=v;v?openStops.add(d.dataset.zone):openStops.delete(d.dataset.zone)})};
 $('expandAll').onclick=()=>{$('routeBox').open=true;setAll(true)};$('collapseAll').onclick=()=>setAll(false);
 try{$('catalogBox').open=localStorage.getItem('writ-route-catalog-open')==='1'}catch{}
 try{$('routeBox').open=localStorage.getItem('writ-route-route-open')!=='0'}catch{}
 $('routeBox').addEventListener('toggle',e=>{if(e.target!==$('routeBox'))return;try{localStorage.setItem('writ-route-route-open',$('routeBox').open?'1':'0')}catch{}});
 $('catalogBox').addEventListener('toggle',()=>{try{localStorage.setItem('writ-route-catalog-open',$('catalogBox').open?'1':'0')}catch{}});
 $('selectVisible').onclick=()=>{visible.forEach(r=>selected.add(r.writId));save();render();toast('현재 목록을 동선에 담았습니다.')};
 $('clear').onclick=()=>{selected.clear();save();render()};$('export').onclick=exportCSV;
 $('routeGroups').addEventListener('click',e=>{const b=e.target.closest('[data-coord]');if(!b)return;const r=rows.find(r=>r.writId===Number(b.dataset.coord));copy(`${r.zone} ${r.x.toFixed(1)}, ${r.y.toFixed(1)} — ${r.npc}`)});
 $('copyPlan').onclick=()=>{
  if(!lastPlan){toast('담은 계약서가 없습니다.');return}
  const lines=['장인의 계약서 반납 계획 · 한국 PvP 얼라이언스',`출발: ${Travel.nodeName($('start').value)} · 예상 ${minText(lastPlan.total)}`];
  lastPlan.legs.forEach((l,i)=>{lines.push(`${i+1}. ${l.zone.zone} (약 ${minText(l.cost)})`);for(const s of stepsOf(l).filter(s=>s.kind!=='zone'))lines.push(`   ${s.icon} ${s.text}${s.min?' '+Math.max(1,Math.round(s.min))+'분':''}`);for(const r of l.zone.items)lines.push(`   - ${r.itemName} × ${r.quantity} → ${r.npc||'위치 확인 필요'} (${r.x?.toFixed(1)||'?'}, ${r.y?.toFixed(1)||'?'}) / ${moneyText(r.cost)}`)});
  for(const[z,rr]of lastPlan.unknown){lines.push(`· ${z} (위치 미확인)`);for(const r of rr)lines.push(`   - ${r.itemName} × ${r.quantity}`)}
  lines.push('이동 시간은 추정치이며 물품 가격은 조회 시점 최저가 기준, 계약서 구매비 별도.');
  copy(lines.join('\n'))};
 render();
 }catch(e){$('snapshot').textContent='데이터를 불러오지 못했습니다. 페이지를 다시 열어주세요.';$('rows').innerHTML='<tr><td colspan="8">데이터 로드에 실패했습니다.</td></tr>';console.error(e)}
}
init();
