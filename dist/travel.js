'use strict';
const Travel=(()=>{
const NODES={
 stormwind:['스톰윈드','동부 왕국'],ironforge:['아이언포지','동부 왕국'],goldshire:['골드샤이어','동부 왕국'],kharanos:['카라노스','동부 왕국'],
 sentinel:['감시의 언덕','동부 왕국'],lakeshire:['레이크샤이어','동부 왕국'],darkshire:['다크샤이어','동부 왕국'],bootybay:['무법항','동부 왕국'],
 nethergarde:['네더가드 요새','동부 왕국'],morgan:['모건의 망루','동부 왕국'],thorium:['토륨 거점','동부 왕국'],thelsamar:['텔사마','동부 왕국'],
 menethil:['메네실 항구','동부 왕국'],refuge:['피난의 언덕','동부 왕국'],southshore:['사우스쇼어','동부 왕국'],aerie:['맹금의 봉우리','동부 왕국'],
 chillwind:['서리바람 야영지','동부 왕국'],lhc:['희망의 빛 예배당','동부 왕국'],
 darnassus:['다르나서스','칼림도어'],dolanaar:['돌라나르','칼림도어'],ruttheran:['루테란 마을','칼림도어'],auberdine:['아우버다인','칼림도어'],
 astranaar:['아스트라나르','칼림도어'],forestsong:['숲노래 초소','칼림도어'],stonetalon:['돌발톱 봉우리','칼림도어'],nijel:['나이젤의 야영지','칼림도어'],
 feathermoon:['페더문 요새','칼림도어'],thalanaar:['탈라나르','칼림도어'],theramore:['테라모어 섬','칼림도어'],ratchet:['톱니항','칼림도어'],
 gadgetzan:['가젯잔','칼림도어'],marshal:['마샬의 피난처','칼림도어'],cenarion:['세나리온 요새','칼림도어'],everlook:['눈망루 마을','칼림도어'],
 talonbranch:['발톱가지 숲','칼림도어'],nighthaven:['나이트헤이븐','칼림도어'],moonglade:['달의 숲 드루이드 거처','칼림도어'],talrendis:['탈렌드리스 초소','칼림도어']
};
const FLY=[
 ['stormwind','sentinel',1.6],['stormwind','lakeshire',1.8],['stormwind','darkshire',2.4],['stormwind','ironforge',4.2],['stormwind','nethergarde',3.8],
 ['stormwind','bootybay',4.5],['stormwind','morgan',3.0],['sentinel','bootybay',3.2],['sentinel','darkshire',1.9],['lakeshire','darkshire',1.5],
 ['lakeshire','nethergarde',2.3],['lakeshire','morgan',1.7],['darkshire','bootybay',3.0],['morgan','thorium',1.5],['ironforge','morgan',3.4],
 ['ironforge','thorium',2.5],['ironforge','thelsamar',1.3],['ironforge','menethil',2.3],['thelsamar','menethil',1.8],['menethil','refuge',2.0],
 ['menethil','southshore',2.8],['ironforge','southshore',4.0],['refuge','southshore',1.8],['southshore','aerie',2.2],['southshore','chillwind',2.8],
 ['aerie','chillwind',2.2],['chillwind','lhc',2.0],
 ['ruttheran','auberdine',2.2],['auberdine','astranaar',2.5],['auberdine','stonetalon',3.5],['auberdine','talonbranch',3.0],['astranaar','stonetalon',2.3],
 ['stonetalon','nijel',2.0],['nijel','feathermoon',3.0],['feathermoon','thalanaar',2.5],['thalanaar','gadgetzan',3.0],['thalanaar','theramore',3.5],
 ['astranaar','theramore',4.8],['theramore','ratchet',1.8],['theramore','gadgetzan',3.0],['ratchet','gadgetzan',3.2],['gadgetzan','marshal',2.3],
 ['gadgetzan','cenarion',3.0],['marshal','cenarion',2.0],['astranaar','forestsong',2.0],['forestsong','talrendis',2.0],['astranaar','talrendis',3.2],
 ['astranaar','talonbranch',2.8],['talonbranch','everlook',2.3],['talonbranch','nighthaven',1.5],['nighthaven','ruttheran',3.5]
];
const LINKS=[
 ['stormwind','ironforge',3.5,'tram','지하철'],['menethil','theramore',6,'boat','배'],['menethil','auberdine',6,'boat','배'],
 ['bootybay','ratchet',6,'boat','배'],['auberdine','ruttheran',3.5,'boat','배'],['darnassus','ruttheran',1.2,'walk','차원문'],
 ['stormwind','goldshire',1.5,'ride','탈것'],['ironforge','kharanos',1.5,'ride','탈것'],['darnassus','dolanaar',1.5,'ride','탈것'],
 ['moonglade','nighthaven',1.0,'ride','탈것']
];
const ZONES={
 '그늘숲':{w:2700,a:[['darkshire',77.5,44.3,0]]},
 '가시덤불 골짜기':{w:6380,a:[['bootybay',27.5,77.8,0],['darkshire',38,3,2.5]]},
 '죽음의 고개':{w:2500,a:[['darkshire',33,33,1.3]]},
 '슬픔의 늪':{w:2290,a:[['nethergarde',34,66,1.5],['darkshire',3,38,3.2]]},
 '저주받은 땅':{w:3350,a:[['nethergarde',65.5,24.3,0]]},
 '불타는 평원':{w:2930,a:[['morgan',84.3,68.3,0],['thorium',14,30,3]]},
 '이글거리는 협곡':{w:2230,a:[['thorium',37.9,30.9,0]]},
 '황야의 땅':{w:2490,a:[['thelsamar',45,5,2]]},
 '저습지':{w:4140,a:[['menethil',9.5,59.7,0],['thelsamar',52,71,1.5]]},
 '아라시 고원':{w:3600,a:[['refuge',45.8,46.1,0]]},
 '힐스브래드 구릉지':{w:3200,a:[['southshore',49.3,52.3,0]]},
 '알터랙 산맥':{w:2800,a:[['southshore',55,80,1]]},
 '동부 내륙지':{w:3850,a:[['aerie',11.1,46.2,0]]},
 '서부 역병지대':{w:4300,a:[['chillwind',42.9,85.1,0]]},
 '동부 역병지대':{w:4000,a:[['lhc',81.6,59.3,0],['chillwind',5,60,2]]},
 '강물터':{w:1500,a:[['bootybay',76.9,54.1,4]],guess:true},
 '먼지진흙 습지대':{w:5250,a:[['theramore',67.5,51.3,0]]},
 '버섯구름 봉우리':{w:4400,a:[['gadgetzan',76,95,1.8]]},
 '타나리스':{w:6900,a:[['gadgetzan',51,29.3,0]]},
 '운고로 분화구':{w:3700,a:[['marshal',45.2,5.8,0]]},
 '실리더스':{w:3480,a:[['cenarion',50.6,34.5,0]]},
 '페랄라스':{w:6950,a:[['feathermoon',30.2,43.3,0],['thalanaar',89.5,45.9,0]]},
 '잊혀진 땅':{w:4500,a:[['nijel',64.7,10.5,0]]},
 '돌발톱 산맥':{w:4880,a:[['stonetalon',36.4,7.2,0],['astranaar',78,42,2.5]]},
 '잿빛 골짜기':{w:5770,a:[['astranaar',34.4,48,0],['forestsong',85,43.5,0]]},
 '아즈샤라':{w:5070,a:[['talrendis',11.9,77.6,0]]},
 '악령의 숲':{w:5750,a:[['talonbranch',62.5,24.2,0],['astranaar',50,95,1.5]]},
 '여명의 설원':{w:7100,a:[['everlook',62.3,36.6,0]]},
 '달의 숲':{w:2300,a:[['nighthaven',44.2,45.4,0],['moonglade',56,32,0]]},
 '하이잘 산':{w:4000,a:[['talonbranch',60.1,61.2,5]],guess:true}
};
const TELEPORTS={
 mageSW:{node:'stormwind',cost:0.5,label:'마법사 순간이동: 스톰윈드',kind:'mage',unlimited:true},
 mageIF:{node:'ironforge',cost:0.5,label:'마법사 순간이동: 아이언포지',kind:'mage',unlimited:true},
 mageDN:{node:'darnassus',cost:0.5,label:'마법사 순간이동: 다르나서스',kind:'mage',unlimited:true},
 druid:{node:'moonglade',cost:0.5,label:'드루이드 순간이동: 달의 숲',kind:'druid',unlimited:true},
 gnome:{node:'gadgetzan',cost:0.6,label:'초안전 순간이동기: 가젯잔',kind:'eng',unlimited:false},
 goblin:{node:'everlook',cost:0.6,label:'차원 분리기 - 눈망루 마을',kind:'eng',unlimited:false}
};
const INNS=[
 ['stormwind','스톰윈드 (무역지구)'],['goldshire','골드샤이어'],['ironforge','아이언포지'],['kharanos','카라노스'],['thelsamar','텔사마'],
 ['lakeshire','레이크샤이어'],['sentinel','감시의 언덕'],['darkshire','다크샤이어'],['bootybay','무법항'],['menethil','메네실 항구'],
 ['southshore','사우스쇼어'],['aerie','맹금의 봉우리'],['lhc','희망의 빛 예배당'],
 ['darnassus','다르나서스'],['dolanaar','돌라나르'],['auberdine','아우버다인'],['astranaar','아스트라나르'],['stonetalon','돌발톱 봉우리'],
 ['nijel','나이젤의 야영지'],['feathermoon','페더문 요새'],['theramore','테라모어 섬'],['ratchet','톱니항'],['gadgetzan','가젯잔'],
 ['cenarion','세나리온 요새'],['everlook','눈망루 마을']
];
const STARTS=['stormwind','ironforge','darnassus','lakeshire','menethil','theramore','auberdine','gadgetzan','bootybay','southshore'];
const PER_CUSTOMER=0.4,YARDS_PER_MIN=11.2*60/1.35;
const ids=Object.keys(NODES),N=ids.length,idx=Object.fromEntries(ids.map((k,i)=>[k,i]));
const nodeName=k=>NODES[k][0];

function buildGraph(opts){
 const D=Array.from({length:N},()=>new Float64Array(N).fill(Infinity)),E=Array.from({length:N},()=>Array(N).fill(null));
 const put=(a,b,c,type,label)=>{const i=idx[a],j=idx[b];if(c<D[i][j]){D[i][j]=c;E[i][j]={type,label,min:c}}};
 for(let i=0;i<N;i++)D[i][i]=0;
 for(const[a,b,c]of FLY){put(a,b,c,'fly','비행');put(b,a,c,'fly','비행')}
 for(const[a,b,c,t,l]of LINKS){put(a,b,c,t,l);put(b,a,c,t,l)}
 for(const k of opts.unlimited){const t=TELEPORTS[k];for(const a of ids)if(a!==t.node)put(a,t.node,t.cost,'teleport',t.label)}
 const nx=Array.from({length:N},(_,i)=>Int16Array.from({length:N},(_,j)=>D[i][j]<Infinity?j:-1));
 for(let k=0;k<N;k++)for(let i=0;i<N;i++){const dik=D[i][k];if(dik===Infinity)continue;for(let j=0;j<N;j++){const v=dik+D[k][j];if(v<D[i][j]-1e-9){D[i][j]=v;nx[i][j]=nx[i][k]}}}
 const path=(a,b)=>{let i=idx[a];const j=idx[b],out=[];while(i!==j){const n=nx[i][j];if(n<0)return null;out.push({from:ids[i],to:ids[n],...E[i][n]});i=n}return out};
 return{D,path};
}

function zoneLoop(zone,customers,access){
 const z=ZONES[zone];const scale=z?z.w/100:3000/100;let x=access?access[1]:50,y=access?access[2]:50,dist=0;
 const rest=customers.filter(c=>c.x!=null).map(c=>[c.x,c.y]);
 const d=(ax,ay,bx,by)=>Math.hypot((ax-bx)*scale,(ay-by)*scale*2/3);
 while(rest.length){let bi=0,bd=Infinity;rest.forEach((p,i)=>{const v=d(x,y,p[0],p[1]);if(v<bd){bd=v;bi=i}});dist+=bd;[x,y]=rest.splice(bi,1)[0]}
 dist+=d(x,y,access?access[1]:50,access?access[2]:50);
 return dist/YARDS_PER_MIN+customers.length*PER_CUSTOMER;
}

function prepareStops(zoneList){
 return zoneList.map(([zone,items])=>{
  const custs=new Map();for(const r of items){const k=r.npc||'?';if(!custs.has(k))custs.set(k,{x:r.x,y:r.y})}
  const cs=[...custs.values()],z=ZONES[zone];
  const access=(z?z.a:[]).map(a=>{const loop=zoneLoop(zone,cs,a);return{node:a[0],extra:a[3],loop,half:a[3]+loop/2}});
  return{zone,items,access,guess:!!(z&&z.guess)};
 });
}

function plan(zoneList,opts){
 const G=buildGraph(opts),D=G.D,stops=prepareStops(zoneList).filter(s=>s.access.length),missing=zoneList.filter(([z])=>!ZONES[z]);
 const n=stops.length,limited=opts.limited.map(k=>({key:k,...(k==='hearth'?{node:opts.hearth,cost:0.5,label:`귀환석: ${opts.hearthName}`,kind:'hearth'}:TELEPORTS[k])}));
 const s0=idx[opts.start];
 const enter=(fromIdx,j)=>{let best=Infinity,b=null;for(const a of stops[j].access){const v=D[fromIdx][idx[a.node]]+a.half;if(v<best){best=v;b=a}}return[best,b]};
 const M=Array.from({length:n},()=>new Float64Array(n)),MI=Array.from({length:n},()=>Array(n));
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){if(i===j)continue;let best=Infinity,ch=null;for(const a of stops[i].access){const ai=idx[a.node];for(const b of stops[j].access){const v=a.half+D[ai][idx[b.node]]+b.half;if(v<best){best=v;ch={exit:a,via:a.node,entry:b}}}}
  for(const k of opts.unlimited){const t=TELEPORTS[k];const[v,b]=enter(idx[t.node],j);const tot=t.cost+v;if(tot<best){best=tot;ch={exit:null,tele:t,via:t.node,entry:b}}}
  M[i][j]=best;MI[i][j]=ch}
 const S=new Float64Array(n),SI=Array(n);
 for(let j=0;j<n;j++){const[v,b]=enter(s0,j);S[j]=v;SI[j]={exit:null,via:opts.start,entry:b,fromStart:true}}
 const L=limited.length,LT=limited.map(t=>Float64Array.from({length:n},(_,j)=>t.cost+enter(idx[t.node],j)[0]));
 const evaluate=(order,trace)=>{
  const F=1<<L;let cost=new Float64Array(F).fill(Infinity);cost[0]=0;const back=[];
  for(let p=0;p<order.length;p++){const j=order[p],nc=new Float64Array(F).fill(Infinity),bk=new Int8Array(F).fill(-2),pm=new Int16Array(F);
   for(let m=0;m<F;m++){if(cost[m]===Infinity)continue;const base=p?M[order[p-1]][j]:S[j];
    if(cost[m]+base<nc[m]){nc[m]=cost[m]+base;bk[m]=-1;pm[m]=m}
    for(let t=0;t<L;t++){if(m>>t&1)continue;const nm=m|1<<t,v=cost[m]+LT[t][j];if(v<nc[nm]){nc[nm]=v;bk[nm]=t;pm[nm]=m}}}
   cost=nc;if(trace)back.push({bk,pm})}
  let bm=0;for(let m=1;m<F;m++)if(cost[m]<cost[bm])bm=m;
  if(!trace)return cost[bm];
  const used=Array(order.length);let m=bm;for(let p=order.length-1;p>=0;p--){used[p]=back[p].bk[m];m=back[p].pm[m]}
  return{total:cost[bm],used};
 };
 let best=null,bestCost=Infinity;
 if(n){
  const tryOrder=o=>{let c=evaluate(o),improved=true;
   while(improved){improved=false;
    for(let i=0;i<n-1;i++)for(let k=i+1;k<n;k++){const t=o.slice(0,i).concat(o.slice(i,k+1).reverse(),o.slice(k+1));const v=evaluate(t);if(v<c-1e-6){o=t;c=v;improved=true}}
    for(let i=0;i<n;i++)for(let k=0;k<n;k++){if(i===k)continue;const t=o.slice();const[x]=t.splice(i,1);t.splice(k,0,x);const v=evaluate(t);if(v<c-1e-6){o=t;c=v;improved=true}}}
   if(c<bestCost){bestCost=c;best=o}};
  const nn=first=>{const o=[first],left=new Set([...Array(n).keys()].filter(x=>x!==first));while(left.size){const last=o[o.length-1];let bj=-1,bv=Infinity;for(const j of left)if(M[last][j]<bv){bv=M[last][j];bj=j}o.push(bj);left.delete(bj)}return o};
  const firsts=[...Array(n).keys()].sort((a,b)=>S[a]-S[b]).slice(0,Math.min(n,opts.quick?2:6));
  for(const f of firsts)tryOrder(nn(f));
 }
 const order=opts.keepOrder&&n?[...Array(n).keys()]:best||[];
 const tr=n?evaluate(order,true):{total:0,used:[]};
 const legs=order.map((j,p)=>{
  const u=tr.used[p];
  if(u>=0){const t=limited[u];const[v,b]=enter(idx[t.node],j);return{zone:stops[j],cost:LT[u][j],steps:[{type:'teleport',label:t.label,to:t.node,min:t.cost,kind:t.kind},...(G.path(t.node,b.node)||[])],entry:b}}
  const ch=p?MI[order[p-1]][j]:SI[j];const from=p?(ch.tele?null:ch.via):opts.start;const steps=[];
  if(ch.tele){steps.push({type:'teleport',label:ch.tele.label,to:ch.tele.node,min:ch.tele.cost,kind:ch.tele.kind});steps.push(...(G.path(ch.tele.node,ch.entry.node)||[]))}
  else steps.push(...(G.path(from,ch.entry.node)||[]));
  return{zone:stops[j],cost:p?M[order[p-1]][j]:S[j],steps,entry:ch.entry,exitNode:p?ch.via:null};
 });
 return{legs,total:tr.total,missing};
}

function summarize(steps){
 const out=[];for(const s of steps){const last=out[out.length-1];
  if(last&&last.type==='fly'&&s.type==='fly'){last.to=s.to;last.min+=s.min;last.hops++}else out.push({...s,from:s.from,hops:1})}
 return out.map(s=>s.type==='teleport'?{icon:'✧',text:s.label,min:s.min,kind:'teleport'}:
  s.type==='fly'?{icon:'✈',text:`${nodeName(s.from)} → ${nodeName(s.to)} 비행${s.hops>1?` (경유 ${s.hops-1}회)`:''}`,min:s.min,kind:'fly'}:
  {icon:s.type==='boat'?'⚓':s.type==='tram'?'⇄':'➜',text:`${nodeName(s.from)} → ${nodeName(s.to)} ${s.label}`,min:s.min,kind:s.type});
}

return{NODES,INNS,STARTS,TELEPORTS,ZONES,plan,summarize,nodeName};
})();
