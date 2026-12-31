const SAVE_KEY = "electricity-tycoon-save-v1";
const PLAYER_KEY = "electricity-tycoon-player-id";
const API_BASE = "https://electricity-tycoon-api.onrender.com";
let cloudReady = false;
let cloudTimer = null;
const AREAS = [
  {id:"homes",name:"주택가",type:"주거 지역",icon:"🏘️",demand:180,price:115,population:420},
  {id:"shops",name:"상업지구",type:"상업 지역",icon:"🏬",demand:220,price:145,population:260},
  {id:"apartments",name:"아파트 단지",type:"주거 지역",icon:"🏢",demand:160,price:120,population:350},
  {id:"factory",name:"산업단지",type:"산업 지역",icon:"🏭",demand:210,price:155,population:90},
  {id:"office",name:"업무지구",type:"업무 지역",icon:"🏙️",demand:80,price:135,population:80},
  {id:"harbor",name:"항만지구",type:"물류 지역",icon:"🚢",demand:260,price:165,population:180,unlockCost:300000},
  {id:"university",name:"대학가",type:"교육 지역",icon:"🎓",demand:190,price:150,population:520,unlockCost:650000},
  {id:"newtown",name:"신도시",type:"복합 주거 지역",icon:"🌆",demand:420,price:175,population:1200,unlockCost:1200000}
];
const initialState = () => ({
  money:500000, stock:0, marketPrice:70, revenue:0, spent:0, bought:0, supplied:0,
  reputation:0, efficiency:1, totalRevenue:0, successfulDeliveries:0, batteryLevel:1, contractBids:0, unlockedAreas:["homes","shops","apartments","factory","office"], areas:Object.fromEntries(AREAS.map(a=>[a.id,0])), contractWins:0,
  history:[], day:1, pendingRequests:Array.from({length:12},(_,i)=>makeRequest(i+1)), nextRequestId:13
});
let state = loadState();
function makeRequest(id){
 const buildings=["한빛아파트","푸른마을아파트","센트럴파크아파트","별빛아파트","강변아파트","햇살아파트","시티뷰아파트","그린타운아파트","행복아파트","스카이아파트"];
 const dong=1+Math.floor(Math.random()*8), floor=2+Math.floor(Math.random()*25), unit=[1,2,3,4][Math.floor(Math.random()*4)];
 return {id,building:buildings[Math.floor(Math.random()*buildings.length)],dong,floor,unit,demand:20+Math.floor(Math.random()*61),price:125+Math.floor(Math.random()*41)};
}
function loadState(){
 try{
  const raw=localStorage.getItem(SAVE_KEY);
  if(!raw)return initialState();
  const parsed=JSON.parse(raw), defaults=initialState();
  const loaded={...defaults,...parsed,areas:{...defaults.areas,...(parsed.areas||{})},unlockedAreas:Array.isArray(parsed.unlockedAreas)?parsed.unlockedAreas:defaults.unlockedAreas};
  loaded.pendingRequests=Array.isArray(parsed.pendingRequests)?parsed.pendingRequests.filter(r=>!r.emergency||r.expiresAt>Date.now()):Array.from({length:12},(_,i)=>makeRequest(i+1));
  loaded.nextRequestId=parsed.nextRequestId||loaded.pendingRequests.length+1;
  return loaded;
 }catch{return initialState()}
}
function save(){
 localStorage.setItem(SAVE_KEY,JSON.stringify(state));
 if(!cloudReady)return;
 clearTimeout(cloudTimer);
 cloudTimer=setTimeout(async()=>{
  try{await fetch(API_BASE+"/api/save/"+getPlayerId(),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({state})})}
  catch(error){console.warn("Cloud save failed",error)}
 },450);
}
function getPlayerId(){
 let id=localStorage.getItem(PLAYER_KEY);
 if(!id){id=crypto.randomUUID();localStorage.setItem(PLAYER_KEY,id)}
 return id;
}
async function initCloud(){
 render();
 try{
  const response=await fetch(API_BASE+"/api/save/"+getPlayerId());
  if(!response.ok)throw new Error("API "+response.status);
  const data=await response.json();
  if(data.state){
   const defaults=initialState();
   state={...defaults,...data.state,areas:{...defaults.areas,...(data.state.areas||{})}};
  }
  cloudReady=true;
  render();
  if(!data.state)save();
  toast("클라우드 저장 연결 완료");
 }catch(error){
  console.warn("Cloud load failed",error);
  cloudReady=true;
  render();
  toast("서버 연결 실패 · 이 기기에 임시 저장 중");
 }
}
function money(n){return "₩ "+Math.floor(n).toLocaleString("ko-KR")}
function num(n){return Math.floor(n).toLocaleString("ko-KR")}
function toast(message){const el=document.getElementById("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2300)}
function addHistory(title,detail,amount,positive=true){state.history.unshift({title,detail,amount,positive,time:new Date().toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit"})});state.history=state.history.slice(0,12)}
function renderRequests(){
 const root=document.getElementById("requestList");
 if(!root)return;
 root.innerHTML=state.pendingRequests.map(r=>`
  <article class="request-card ${r.emergency?"emergency-card":""}">
   <div class="request-place"><span>${r.emergency?"🚨":"🏢"}</span><div><b>${r.emergency?r.building:r.building+" "+r.dong+"동 "+r.floor+String(r.unit).padStart(2,"0")+"호"}</b><small>${r.emergency?"긴급 정전 이벤트 · 제한 시간 45초":"긴급 전력 공급 요청"}</small></div></div>
   <div class="request-detail"><span>요청량 <b>${num(r.demand)} kWh</b></span><span>공급 보상 <b>${money(r.demand*r.price)}</b></span></div>
   <button class="primary-btn request-btn" data-id="${r.id}" ${state.stock<r.demand?"disabled":""}>${state.stock<r.demand?"전력 구매 필요":"즉시 공급"}</button>
  </article>`).join("");
 root.querySelectorAll(".request-btn").forEach(btn=>btn.addEventListener("click",()=>supplyRequest(Number(btn.dataset.id))));
 document.getElementById("requestCount").textContent="대기 요청 "+state.pendingRequests.length+"건";
}
function supplyRequest(id){
 const index=state.pendingRequests.findIndex(r=>r.id===id);
 if(index<0)return;
 const r=state.pendingRequests[index];
 if(state.stock<r.demand){toast("보유 전력이 부족합니다.");return}
 const earned=Math.floor(r.demand*r.price*state.efficiency);
 state.stock-=r.demand;state.money+=earned;state.revenue+=earned;state.totalRevenue+=earned;
 state.supplied+=r.demand;state.successfulDeliveries=(state.successfulDeliveries||0)+1;state.reputation+=r.emergency?5:1;state.pendingRequests.splice(index,1);
 addHistory(r.building+" "+r.dong+"동 "+r.floor+String(r.unit).padStart(2,"0")+"호","개별 전력 요청 "+num(r.demand)+" kWh","+ "+money(earned),true);
 toast((r.emergency?"🚨 긴급 정전 복구 완료! ":"개별 세대 공급 완료! ")+money(earned)+" 획득");
 render();
}
function updateMarketPrice(){
 const previous=state.marketPrice;
 const change=Math.floor(Math.random()*31)-15;
 state.marketPrice=Math.max(35,Math.min(130,previous+change));
 if(state.marketPrice!==previous){
  const direction=state.marketPrice>previous?"상승":"하락";
  toast("📈 도매 전력 시세 "+direction+" · "+money(state.marketPrice)+"/kWh");
  render();
 }
 setTimeout(updateMarketPrice,12000+Math.random()*18000);
}
function addIncomingRequest(){
 if(state.pendingRequests.length<24){state.pendingRequests.push(makeRequest(state.nextRequestId++));renderRequests();save()}
 setTimeout(addIncomingRequest,750+Math.random()*9250);
}
function triggerEmergency(){
 if(state.pendingRequests.some(r=>r.emergency)){setTimeout(triggerEmergency,15000);return}
 const area=AREAS[Math.floor(Math.random()*AREAS.length)];
 const r={id:state.nextRequestId++,building:"긴급 정전 · "+area.name,dong:0,floor:0,unit:0,demand:150+Math.floor(Math.random()*151),price:220+Math.floor(Math.random()*81),emergency:true,expiresAt:Date.now()+45000};
 state.pendingRequests.unshift(r);toast("🚨 긴급 정전 발생! "+area.name+"에 전력을 공급하세요!");renderRequests();save();
 setTimeout(()=>{const i=state.pendingRequests.findIndex(x=>x.id===r.id);if(i>=0){state.pendingRequests.splice(i,1);toast("긴급 정전 이벤트가 종료됐습니다.");renderRequests();save()}},45000);
 setTimeout(triggerEmergency,45000+Math.random()*45000);
}
function renderAreas(){
 const root=document.getElementById("areaList");
 root.innerHTML=AREAS.filter(a=>state.unlockedAreas.includes(a.id)).map(a=>{
  const delivered=state.areas[a.id]||0, remaining=Math.max(0,a.demand-delivered), percent=Math.min(100,delivered/a.demand*100);
  const revenue=Math.floor(remaining*a.price*state.efficiency);
  return `<article class="area-card"><div class="area-top"><div class="area-name"><span class="area-icon">${a.icon}</span><div><h3>${a.name}</h3><small>${a.type}</small></div></div><span class="status ${remaining===0?"ok":""}">${remaining===0?"공급 완료":"전력 부족"}</span></div><div class="area-data"><div>필요 전력<b>${num(a.demand)} kWh</b></div><div>남은 수요<b>${num(remaining)} kWh</b></div><div>공급 단가<b>${money(a.price)}/kWh</b></div></div><div class="progress"><span style="width:${percent}%"></span></div><div class="area-actions"><small>예상 매출 ${money(revenue)}</small><button class="primary-btn supply-btn" data-area="${a.id}" ${remaining===0||state.stock<remaining?"disabled":""}>${remaining===0?"공급 완료":state.stock<remaining?"전력 부족":"전력 공급하기"}</button></div></article>`;
 }).join("");
 document.querySelectorAll(".supply-btn").forEach(btn=>btn.addEventListener("click",()=>supply(btn.dataset.area)));
 const shortage=AREAS.filter(a=>state.unlockedAreas.includes(a.id)&&(state.areas[a.id]||0)<a.demand).length;
 document.getElementById("shortageCount").textContent="부족 구역 "+shortage+"곳";
}
function render(){
 document.getElementById("money").textContent=money(state.money);
 document.getElementById("stock").textContent=num(state.stock)+" kWh";
 document.getElementById("level").textContent="Lv. "+(1+Math.floor(state.reputation/5));
 const activeAreas=AREAS.filter(a=>state.unlockedAreas.includes(a.id));
 document.getElementById("population").textContent=num(activeAreas.reduce((s,a)=>s+a.population,0)*(1+Math.floor((state.successfulDeliveries||0)/10)*0.1))+"명";
 const demand=activeAreas.reduce((s,a)=>s+a.demand,0), delivered=activeAreas.reduce((s,a)=>s+(state.areas[a.id]||0),0);
 document.getElementById("demand").textContent=num(demand)+" kWh";
 document.getElementById("supplyRate").textContent=Math.floor(delivered/demand*100)+"%";
 document.getElementById("todayRevenue").textContent=money(state.revenue);
 document.getElementById("marketPrice").textContent=money(state.marketPrice)+"/kWh";
 document.getElementById("companyLevel").textContent="회사 레벨 "+(1+Math.floor(state.reputation/5));
 document.getElementById("reputation").textContent="평판 "+state.reputation;
 document.getElementById("totalSupplied").textContent=num(state.supplied)+" kWh";
 document.getElementById("statBought").textContent=num(state.bought)+" kWh";
 document.getElementById("statSupplied").textContent=num(state.supplied)+" kWh";
 document.getElementById("statRevenue").textContent=money(state.totalRevenue);
 document.getElementById("statSpent").textContent=money(state.spent);
 const cost=Math.max(100000,Math.floor(100000*Math.pow(1.8,state.efficiency-1)));
 document.getElementById("upgradeCost").textContent="업그레이드 비용 "+money(cost);
 document.getElementById("upgradeButton").disabled=state.money<cost;
 updatePurchase();
 renderAreas();renderRequests();renderHistory();renderExpansion();renderCompetitors();renderIndustry();save();
}
function updatePurchase(){const amount=Math.max(0,Math.floor(Number(document.getElementById("buyAmount").value)||0));document.getElementById("purchaseCost").textContent=money(amount*state.marketPrice);document.getElementById("buyButton").disabled=amount<100||state.money<amount*state.marketPrice}
function buyPower(){
 const input=document.getElementById("buyAmount"), amount=Math.floor(Number(input.value)||0), cost=amount*state.marketPrice;
 if(amount<100){toast("최소 100 kWh부터 구매할 수 있어요.");return}
 if(cost>state.money){toast("보유 자금이 부족합니다.");return}
 const capacity=2000+(state.batteryLevel||1)*2000;if(state.stock+amount>capacity){toast("저장 용량이 부족합니다. 배터리 저장소를 확장하세요.");return}
 state.money-=cost;state.stock+=amount;state.spent+=cost;state.bought+=amount;
 addHistory("전력 구매",num(amount)+" kWh 구매", "-"+money(cost),false);
 toast(num(amount)+" kWh 전력을 구매했습니다.");render();
}
function supply(id){
 const area=AREAS.find(a=>a.id===id);if(!area)return;
 const remaining=area.demand-(state.areas[id]||0);
 if(remaining<=0){toast("이미 공급을 완료한 구역입니다.");return}
 if(state.stock<remaining){toast("전력이 부족합니다. 거래소에서 먼저 구매하세요.");return}
 const earned=Math.floor(remaining*area.price*state.efficiency);
 state.stock-=remaining;state.areas[id]=(state.areas[id]||0)+remaining;
 state.money+=earned;state.revenue+=earned;state.totalRevenue+=earned;state.supplied+=remaining;state.successfulDeliveries=(state.successfulDeliveries||0)+1;state.reputation+=1;
 addHistory(area.name+" 전력 공급",num(remaining)+" kWh 공급 완료","+ "+money(earned),true);
 toast(area.name+" 공급 완료! "+money(earned)+" 획득");render();
}
function upgrade(){
 const cost=Math.max(100000,Math.floor(100000*Math.pow(1.8,state.efficiency-1)));
 if(state.money<cost)return;
 state.money-=cost;state.spent+=cost;state.efficiency++;
 addHistory("운영 효율 업그레이드","공급 수익 증가","-"+money(cost),false);
 toast("운영 효율이 향상됐습니다!");render();
}

function renderExpansion(){
 const root=document.getElementById("expansionList");if(!root)return;
 root.innerHTML=AREAS.filter(a=>!state.unlockedAreas.includes(a.id)).map(a=>`<article class="expansion-card"><div class="expansion-icon">${a.icon}</div><div class="expansion-info"><b>${a.name}</b><small>${a.type} · 인구 ${num(a.population)}명 · 수요 ${num(a.demand)} kWh</small><span>해금 비용 ${money(a.unlockCost)}</span></div><button class="primary-btn expand-btn" data-id="${a.id}" ${state.money<a.unlockCost?"disabled":""}>구역 해금</button></article>`).join("")||'<p class="empty">모든 구역을 확장했습니다!</p>';
 root.querySelectorAll(".expand-btn").forEach(btn=>btn.addEventListener("click",()=>unlockArea(btn.dataset.id)));
}
function unlockArea(id){
 const area=AREAS.find(a=>a.id===id);if(!area||state.unlockedAreas.includes(id))return;
 if(state.money<area.unlockCost){toast("확장 자금이 부족합니다.");return}
 state.money-=area.unlockCost;state.spent+=area.unlockCost;state.unlockedAreas.push(id);state.areas[id]=0;
 addHistory(area.name+" 확장","새 도시 구역 해금","-"+money(area.unlockCost),false);
 toast(area.name+" 확장 완료! 새 전력 수요가 생겼습니다.");render();
}
const RIVALS=[
 {name:"푸른빛 에너지",icon:"🔷",base:8,tag:"저렴한 공급"},
 {name:"한강 전력",icon:"🌊",base:14,tag:"대규모 공급"},
 {name:"미래전력",icon:"🚀",base:20,tag:"첨단 운영"}
];
function renderCompetitors(){
 const root=document.getElementById("competitorList");if(!root)return;
 const rivals=RIVALS.map(r=>({...r,score:r.base+Math.floor(state.supplied/500)+Math.floor(state.reputation/3)}));
 const rows=[{name:"우리 회사",icon:"⚡",tag:"플레이어",score:state.reputation+Math.floor(state.supplied/250),us:true},...rivals].sort((a,b)=>b.score-a.score);
 root.innerHTML=rows.map((r,i)=>`<div class="rival-row ${r.us?"our-company":""}"><b>#${i+1} ${r.icon} ${r.name}</b><span>${r.tag}</span><strong>경쟁력 ${num(r.score)}</strong></div>`).join("");
 const need=35+state.contractWins*10, reward=180000+state.contractWins*70000;
 const score=state.reputation+Math.floor(state.supplied/250);
 const btn=document.getElementById("contractButton");
 document.getElementById("contractRequirement").textContent="필요 경쟁력 "+num(need)+" · 현재 "+num(score);
 document.getElementById("contractReward").textContent=money(reward);
 btn.disabled=score<need||state.money<50000||state.contractWins>=5;
}
function competeContract(){
 const need=35+state.contractWins*10, score=state.reputation+Math.floor(state.supplied/250);
 if(state.contractWins>=5){toast("현재 시즌의 계약을 모두 완료했습니다.");return}
 if(state.money<50000||score<need){toast("계약 조건이 부족합니다.");return}
 const reward=180000+state.contractWins*70000;
 state.money-=50000;state.spent+=50000;state.money+=reward;state.revenue+=reward;state.totalRevenue+=reward;state.reputation+=4;state.contractWins++;
 addHistory("대형 공급 계약 수주","경쟁 회사와의 계약 경쟁 승리","+ "+money(reward),true);
 toast("계약 수주 성공! "+money(reward)+" 획득");render();
}

function renderIndustry(){
 const level=1+Math.floor((state.successfulDeliveries||0)/10);
 document.getElementById("buildingLevel").textContent="도시 발전 단계 "+level;
 document.getElementById("buildingProgress").textContent=(state.successfulDeliveries||0)%10+"/10회 공급 완료";
 document.getElementById("buildingProgressBar").style.width=((state.successfulDeliveries||0)%10*10)+"%";
 document.getElementById("batteryCapacity").textContent=num(2000+(state.batteryLevel||1)*2000)+" kWh";
 document.getElementById("batteryLevel").textContent="저장소 레벨 "+(state.batteryLevel||1);
 const cost=200000*(state.batteryLevel||1);
 document.getElementById("batteryUpgradeCost").textContent=money(cost);
 document.getElementById("batteryUpgradeButton").disabled=state.money<cost;
 const wins=state.contractBids||0, need=3000+wins*1500, reward=500000+wins*250000;
 document.getElementById("bidRequirement").textContent="필요 누적 공급량 "+num(need)+" kWh · 현재 "+num(state.supplied)+" kWh";
 document.getElementById("bidReward").textContent=money(reward);
 document.getElementById("bidButton").disabled=state.supplied<need||state.money<150000||wins>=10;
}
function upgradeBattery(){
 const cost=200000*(state.batteryLevel||1);if(state.money<cost)return;
 state.money-=cost;state.spent+=cost;state.batteryLevel=(state.batteryLevel||1)+1;
 addHistory("배터리 저장소 확장","저장 용량 증가","-"+money(cost),false);
 toast("배터리 저장 용량이 증가했습니다!");render();
}
function bidGovernment(){
 const wins=state.contractBids||0, need=3000+wins*1500, fee=150000, reward=500000+wins*250000;
 if(wins>=10||state.supplied<need||state.money<fee){toast("입찰 조건을 충족하지 못했습니다.");return}
 state.money-=fee;state.spent+=fee;state.money+=reward;state.revenue+=reward;state.totalRevenue+=reward;state.contractBids++;
 state.reputation+=8;addHistory("정부 전력 입찰 성공","공공기관 장기 공급 계약","+"+money(reward),true);
 toast("🏆 정부 입찰 성공! "+money(reward)+" 획득");render();
}
function renderHistory(){
 const root=document.getElementById("historyList");
 root.innerHTML=state.history.length?state.history.map(h=>`<div class="history-row"><div>${h.title}<small>${h.time} · ${h.detail}</small></div><b class="${h.positive?"positive":""}">${h.amount}</b></div>`).join(""):'<p class="empty">아직 거래 기록이 없습니다.</p>';
}
document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{
 document.querySelectorAll(".tab").forEach(t=>t.classList.remove("active"));
 document.querySelectorAll(".tab-page").forEach(p=>p.classList.remove("active"));
 btn.classList.add("active");document.getElementById(btn.dataset.tab).classList.add("active");
}));
document.getElementById("buyAmount").addEventListener("input",updatePurchase);
document.getElementById("buyButton").addEventListener("click",buyPower);
document.getElementById("upgradeButton").addEventListener("click",upgrade);
document.getElementById("contractButton").addEventListener("click",competeContract);
document.getElementById("batteryUpgradeButton").addEventListener("click",upgradeBattery);
document.getElementById("bidButton").addEventListener("click",bidGovernment);
document.getElementById("resetButton").addEventListener("click",()=>{
 if(confirm("저장된 게임 데이터를 모두 초기화할까요?")){state=initialState();render();toast("게임 데이터가 초기화됐습니다.")}
});
initCloud();
setTimeout(addIncomingRequest,750+Math.random()*9250);
setTimeout(triggerEmergency,45000+Math.random()*45000);
