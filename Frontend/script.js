// ============================================================
//   TUNNELGUARD PRO — script.js  v2.3 (control-room UI wiring + delta/min-max + ack workflow)
//   Original v2.1 logic is unchanged below — additions are marked "NEW:"
//   and live inside updateDash() / pushChart() / DOMContentLoaded.
// ============================================================

const SERVER = window.location.origin;

// ============================================================
//   TOOL RECOMMENDATIONS
// ============================================================
const toolRecommendations = {
  gas_leak: {
    title:"🚨 Gas Leak Detected", severity:"HIGH",
    tools:[
      {name:"Gas Mask",icon:"🥽",purpose:"Respiratory protection"},
      {name:"Portable Gas Detector",icon:"📟",purpose:"Continuous monitoring"},
      {name:"Ventilation Fan",icon:"🌀",purpose:"Air circulation"},
      {name:"Emergency Oxygen",icon:"💨",purpose:"Backup supply"}
    ],
    protocol:"1. Evacuate area 2. Ventilate 3. Use protective gear"
  },
  high_temperature: {
    title:"🔥 High Temperature", severity:"MEDIUM",
    tools:[
      {name:"Heat-resistant Suit",icon:"👷",purpose:"Thermal protection"},
      {name:"Infrared Thermometer",icon:"🌡️",purpose:"Spot checking"},
      {name:"Portable Cooling",icon:"❄️",purpose:"Area cooling"},
      {name:"Hydration Packs",icon:"💧",purpose:"Worker hydration"}
    ],
    protocol:"1. Check ventilation 2. Monitor continuously 3. Limit exposure time"
  },
  water_flooding: {
    title:"💧 Water Level Critical", severity:"HIGH",
    tools:[
      {name:"Submersible Pump",icon:"⛽",purpose:"Water removal"},
      {name:"Waterproof Boots",icon:"🥾",purpose:"Foot protection"},
      {name:"Drainage Rods",icon:"🎣",purpose:"Unclog drains"},
      {name:"Emergency Raft",icon:"🛟",purpose:"Flood evacuation"}
    ],
    protocol:"1. Activate pumps 2. Check drainage 3. Evacuate if rising"
  },
  blockage: {
    title:"🚧 Possible Blockage", severity:"LOW",
    tools:[
      {name:"Jetting Machine",icon:"💦",purpose:"High-pressure cleaning"},
      {name:"Inspection Camera",icon:"📹",purpose:"Visual inspection"},
      {name:"Rodding Tools",icon:"🔧",purpose:"Manual cleaning"},
      {name:"Sediment Trap",icon:"🧹",purpose:"Debris collection"}
    ],
    protocol:"1. Inspect with camera 2. Use jetting machine 3. Clear debris"
  },
  normal: {
    title:"✅ Conditions Normal", severity:"LOW",
    tools:[
      {name:"Basic Toolkit",icon:"🛠️",purpose:"Routine maintenance"},
      {name:"Safety Helmet",icon:"⛑️",purpose:"Head protection"},
      {name:"Flashlight",icon:"🔦",purpose:"Visibility"},
      {name:"First Aid Kit",icon:"🩹",purpose:"Emergency medical"}
    ],
    protocol:"Standard safety gear required"
  }
};

function recommendTools(t,g,w){
  if(g>200)return'gas_leak';
  if(w>160)return'water_flooding';
  if(t>40)return'high_temperature';
  if(w>140&&g<100)return'blockage';
  return'normal';
}

function updateToolsDisplay(condition){
  const r=toolRecommendations[condition];
  const ca=document.getElementById('conditionAlert');
  const ct=document.getElementById('conditionTitle');
  const cp=document.getElementById('conditionProtocol');
  const tg=document.getElementById('toolsGrid');
  if(!ca||!tg)return;
  ct.textContent=r.title;
  cp.textContent=r.protocol;
  ca.className='condition-alert '+r.severity.toLowerCase();
  tg.innerHTML=r.tools.map(t=>`
    <div class="tool-card">
      <div class="tool-icon">${t.icon}</div>
      <h4>${t.name}</h4>
      <p>${t.purpose}</p>
    </div>`).join('');
}

function getStatus(t,g){
  if(t>40||g>200)return'danger';
  if(t>35||g>170)return'warning';
  return'safe';
}

function playAlertSound(){
  try{
    const ctx=new(window.AudioContext||window.webkitAudioContext)();
    const osc=ctx.createOscillator();
    const gain=ctx.createGain();
    osc.connect(gain);gain.connect(ctx.destination);
    osc.frequency.value=800;osc.type='sine';gain.gain.value=0.3;
    osc.start();setTimeout(()=>osc.stop(),1000);
  }catch(e){}
}

// ============================================================
//   CONTROL PANEL FUNCTIONS
// ============================================================
function simulateEmergency(){
  if(!confirm('Trigger emergency test?'))return;
  fetch(SERVER+'/api/data',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({temperature:45,gas:250,water_level:180,zone:'Tunnel A'})
  }).then(()=>{
    document.getElementById('stopEmergencyBtn').style.display='flex';
    alert('🚨 Emergency test triggered!');
  }).catch(()=>alert('Server not responding. Run: node server.js'));
}

function stopEmergency(){
  fetch(SERVER+'/api/data',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({temperature:25,gas:50,water_level:100,zone:'Tunnel A'})
  }).then(()=>{
    document.getElementById('stopEmergencyBtn').style.display='none';
    const ab=document.getElementById('alertMessage');
    if(ab){ab.style.background='rgba(61,220,132,0.1)';ab.style.borderLeftColor='#3ddc84';}
    const at=document.getElementById('alertText');
    if(at)at.textContent='✅ System operating normally';
    alert('✅ Emergency stopped.');
  }).catch(()=>alert('Server not responding.'));
}

function showHistory(){
  fetch(SERVER+'/api/history')
    .then(r=>r.json())
    .then(data=>{
      const tb=document.querySelector('#historyTable tbody');
      tb.innerHTML='';
      data.forEach(row=>{
        const s=getStatus(row.temperature,row.gas);
        const tr=document.createElement('tr');
        tr.innerHTML=`
          <td>${new Date(row.timestamp).toLocaleTimeString()}</td>
          <td>${row.temperature.toFixed(1)}</td>
          <td>${row.gas.toFixed(0)}</td>
          <td>${row.water_level||'--'}</td>
          <td><span class="status-badge status-${s}">${s.toUpperCase()}</span></td>`;
        tb.appendChild(tr);
      });
      document.getElementById('historyModal').style.display='block';
    })
    .catch(()=>alert('Cannot load history. Is node server.js running?'));
}

function closeModal(){document.getElementById('historyModal').style.display='none';}

function exportData(){
  fetch(SERVER+'/api/history')
    .then(r=>r.json())
    .then(data=>{
      const csv=[
        ['Timestamp','Temperature (°C)','Gas (PPM)','Water Level (cm)','Zone'],
        ...data.map(r=>[
          new Date(r.timestamp).toLocaleString(),
          r.temperature,r.gas,r.water_level||'N/A',r.zone||'Tunnel A'
        ])
      ].map(r=>r.join(',')).join('\n');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
      a.download=`tunnel-data-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      alert('✅ Data exported!');
    })
    .catch(()=>alert('Export failed.'));
}

function addNewSensor(){
  const z=prompt('Enter new zone name (e.g., Tunnel B):');
  if(z)alert(`"${z}" added!\n\nNote: Demo only — real multi-zone requires multiple ESP32 devices.`);
}

window.onclick=e=>{
  if(e.target===document.getElementById('historyModal'))closeModal();
  if(e.target===document.getElementById('aiReportModal'))closeAIReport();
  if(e.target===document.getElementById('mapModal'))closeMap();
};

function openMap(){
  document.getElementById('mapModal').style.display='block';
}
function closeMap(){
  document.getElementById('mapModal').style.display='none';
}

// ============================================================
//   PDF REPORT
// ============================================================
function generateComprehensiveReport(){
  const cur={
    temp:document.getElementById('temperature').textContent,
    gas:document.getElementById('gas').textContent,
    water:document.getElementById('water').textContent,
    status:document.getElementById('status').textContent,
    zone:document.getElementById('zone')?.textContent||'Tunnel A'
  };
  fetch(SERVER+'/api/history')
    .then(r=>r.json())
    .then(h=>makePDF(cur,h))
    .catch(()=>makePDF(cur,[]));
}

function makePDF(cur,hist){
  const{jsPDF}=window.jspdf;
  const doc=new jsPDF();
  const date=new Date().toLocaleDateString();
  const time=new Date().toLocaleTimeString();
  const id='RPT-'+Math.random().toString(36).substr(2,6).toUpperCase();

  doc.setFillColor(0,102,204);doc.rect(0,0,210,297,'F');
  doc.setTextColor(255,255,255);
  doc.setFontSize(32);doc.text('TUNNELGUARD',105,100,{align:'center'});
  doc.setFontSize(24);doc.text('MONITORING REPORT',105,120,{align:'center'});
  doc.setFontSize(16);
  doc.text(`Zone: ${cur.zone}`,105,160,{align:'center'});
  doc.text(`Status: ${cur.status}`,105,170,{align:'center'});
  doc.text(`${date} | ${time}`,105,180,{align:'center'});
  doc.text(`Report: ${id}`,105,190,{align:'center'});
  doc.setFontSize(10);doc.text('Confidential — Authorised Personnel Only',105,280,{align:'center'});

  doc.addPage();
  doc.setFillColor(0,102,204);doc.rect(0,0,210,20,'F');
  doc.setTextColor(255,255,255);doc.setFontSize(14);doc.text('Executive Summary',20,15);
  doc.setTextColor(0,0,0);doc.setFontSize(10);
  doc.text([`Report for ${cur.zone} — ${date} ${time}.`,`System status: ${cur.status}.`],20,35);

  const sc=cur.status==='SAFE'?[46,204,113]:cur.status==='WARNING'?[243,156,18]:[231,76,60];
  doc.setFillColor(...sc);doc.rect(20,55,170,8,'F');
  doc.setTextColor(255,255,255);doc.text(`STATUS: ${cur.status}`,25,61);
  doc.setTextColor(0,0,0);

  doc.autoTable({
    startY:75,
    head:[['Parameter','Value','Safe Limit','Status']],
    body:[
      ['Temperature',`${cur.temp}°C`,'<35°C',parseFloat(cur.temp)>35?'⚠️ Warning':'✅ Safe'],
      ['Gas Level',`${cur.gas} PPM`,'<170 PPM',parseFloat(cur.gas)>170?'⚠️ Warning':'✅ Safe'],
      ['Water Level',`${cur.water} cm`,'<150 cm',parseFloat(cur.water)>150?'⚠️ Warning':'✅ Safe']
    ],
    headStyles:{fillColor:[0,102,204],textColor:[255,255,255]},
    alternateRowStyles:{fillColor:[245,245,245]}
  });

  if(hist.length){
    doc.autoTable({
      startY:doc.lastAutoTable.finalY+10,
      head:[['Time','Temp °C','Gas PPM','Water cm','Status']],
      body:hist.slice(0,20).map(r=>[
        new Date(r.timestamp).toLocaleTimeString(),
        r.temperature.toFixed(1),r.gas,r.water_level||'--',
        getStatus(r.temperature,r.gas).toUpperCase()
      ]),
      headStyles:{fillColor:[0,102,204],textColor:[255,255,255]},
      alternateRowStyles:{fillColor:[245,245,245]}
    });
  }

  const pages=doc.getNumberOfPages();
  for(let i=1;i<=pages;i++){
    doc.setPage(i);
    doc.setFontSize(8);doc.setTextColor(120,120,120);
    doc.text(`Page ${i} of ${pages}`,180,285);
    doc.text(`ID: ${id}`,20,285);
  }

  doc.save(`TunnelGuard_${id}.pdf`);
  alert(`✅ Report saved: TunnelGuard_${id}.pdf`);
}

// ============================================================
//   AI REPORT VIEWER
// ============================================================
function viewAIReport(){
  const modal=document.getElementById('aiReportModal');
  const body=document.getElementById('aiReportBody');
  if(!modal||!body)return;
  body.innerHTML='<p style="color:#aaa;text-align:center;padding:30px">⏳ Generating AI report...</p>';
  modal.style.display='block';

  fetch(SERVER+'/api/report')
    .then(r=>r.json())
    .then(r=>{
      if(r.error||!r.riskLevel){
        body.innerHTML=`<div style="text-align:center;padding:30px">
          <div style="font-size:40px;margin-bottom:12px">📊</div>
          <div style="color:#ffb020;font-size:15px;font-weight:bold;margin-bottom:8px">Not enough data yet</div>
          <div style="color:#7c8a9a;font-size:13px">Wait 2–3 minutes for data to accumulate, then try again.</div>
        </div>`;
        return;
      }
      const rc=r.riskLevel==='HIGH'?'#ff4d4d':r.riskLevel==='MEDIUM'?'#ffb020':'#3ddc84';
      body.innerHTML=`
        <div style="margin-bottom:14px;padding:12px;background:rgba(255,255,255,0.05);border-radius:8px">
          <div style="font-size:11px;color:#7c8a9a;margin-bottom:4px">GENERATED</div>
          <div style="font-size:13px">${r.generated} &nbsp;|&nbsp; ${r.totalReadings} readings &nbsp;|&nbsp;
          <span style="color:${rc};font-weight:bold">RISK: ${r.riskLevel}</span></div>
        </div>
        <div style="margin-bottom:14px;padding:12px;background:rgba(255,255,255,0.05);border-radius:8px">
          <div style="font-size:11px;color:#7c8a9a;margin-bottom:6px">SUMMARY</div>
          <div style="font-size:13px;line-height:1.6;color:#ddd">${r.summary}</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:14px">
          <div style="padding:12px;background:rgba(255,77,77,0.1);border-radius:8px;border:1px solid rgba(255,77,77,0.2)">
            <div style="font-size:11px;color:#7c8a9a;margin-bottom:6px">🌡️ TEMPERATURE</div>
            <div style="font-size:12px;color:#ddd">Avg:<b>${r.temperature.average}°C</b> Max:<b>${r.temperature.max}°C</b></div>
            <div style="font-size:12px;color:#aaa;margin-top:4px">Trend: ${r.temperature.trend}</div>
            <div style="font-size:12px;margin-top:6px">${r.temperature.insight}</div>
          </div>
          <div style="padding:12px;background:rgba(255,176,32,0.1);border-radius:8px;border:1px solid rgba(255,176,32,0.2)">
            <div style="font-size:11px;color:#7c8a9a;margin-bottom:6px">💨 GAS</div>
            <div style="font-size:12px;color:#ddd">Avg:<b>${r.gas.average}ppm</b> Max:<b>${r.gas.max}ppm</b></div>
            <div style="font-size:12px;color:#aaa;margin-top:4px">Alerts: ${r.gas.alerts} | ${r.gas.trend}</div>
            <div style="font-size:12px;margin-top:6px">${r.gas.insight}</div>
          </div>
          <div style="padding:12px;background:rgba(77,141,255,0.1);border-radius:8px;border:1px solid rgba(77,141,255,0.2)">
            <div style="font-size:11px;color:#7c8a9a;margin-bottom:6px">💧 WATER</div>
            <div style="font-size:12px;color:#ddd">Avg:<b>${r.water.average}cm</b> Max:<b>${r.water.max}cm</b></div>
            <div style="font-size:12px;color:#aaa;margin-top:4px">Trend: ${r.water.trend}</div>
            <div style="font-size:12px;margin-top:6px">${r.water.insight}</div>
          </div>
        </div>
        <div style="padding:12px;background:rgba(255,255,255,0.05);border-radius:8px">
          <div style="font-size:11px;color:#7c8a9a;margin-bottom:8px">📋 RECOMMENDATIONS</div>
          ${r.recommendations.map(x=>`<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:13px;color:#ddd">• ${x}</div>`).join('')}
        </div>`;
    })
    .catch(()=>{body.innerHTML='<p style="color:#ff4d4d;padding:20px">Failed to load. Is node server.js running?</p>';});
}

function closeAIReport(){document.getElementById('aiReportModal').style.display='none';}

// ============================================================
//   NEW: visual helpers for ring gauge / water glass / gas bar / sparklines
// ============================================================
const RING_CIRC = 226.2; // 2 * PI * r(36)

function updateTempRing(t){
  const ring = document.getElementById('tempRing');
  const label = document.getElementById('tempSafeLabel');
  if(!ring) return;
  const pct = Math.max(0, Math.min(1, t/50)); // 0-50°C scale
  ring.style.strokeDashoffset = RING_CIRC * (1 - pct);
  let color = '#3ddc84', text = 'Within range · <35°C';
  if(t>40){ color='#ff4d4d'; text='Danger · above 40°C'; }
  else if(t>35){ color='#ffb020'; text='Warning · above 35°C'; }
  ring.style.stroke = color;
  if(label){ label.style.color = color; label.textContent = text; }
}

function updateGasBar(g){
  const marker = document.getElementById('gasMarker');
  const badge = document.getElementById('gasBadge');
  const gasValEl = document.getElementById('gasVal');
  if(!marker) return;
  const pct = Math.max(0, Math.min(100, (g/250)*100)); // 0-250 PPM scale
  marker.style.left = pct+'%';
  let color='#3ddc84', bg='rgba(61,220,132,.12)', text='SAFE', icon='fa-check';
  if(g>=200){ color='#ff4d4d'; bg='rgba(255,77,77,.12)'; text='DANGER'; icon='fa-skull-crossbones'; }
  else if(g>=170){ color='#ffb020'; bg='rgba(255,176,32,.12)'; text='WARNING'; icon='fa-triangle-exclamation'; }
  if(badge){ badge.style.color=color; badge.style.background=bg; badge.innerHTML=`<i class="fas ${icon}"></i> ${text}`; }
  if(gasValEl) gasValEl.style.color = color;
}

function updateWaterGlass(w){
  const fill = document.getElementById('waterFill');
  const label = document.getElementById('waterSafeLabel');
  if(!fill) return;
  const pct = Math.max(0, Math.min(100, (w/200)*100)); // 0-200cm scale, FLOOD=150 in server.js
  fill.style.height = pct+'%';
  let color='#3ddc84', grad='linear-gradient(180deg,#5b9dff,#2f6fed)', text='Safe';
  if(w>=150){ color='#ff4d4d'; grad='linear-gradient(180deg,#ff8080,#ff4d4d)'; text='Critical — flood level'; }
  else if(w>=100){ color='#ffb020'; grad='linear-gradient(180deg,#ffcf7f,#ffb020)'; text='Warning zone'; }
  fill.style.background = grad;
  if(label){ label.style.color=color; label.textContent=text; }
}

function updateBatteryCells(pct){
  const shell = document.getElementById('battShell');
  if(!shell) return;
  const cells = shell.querySelectorAll('.batt-cell');
  const lit = Math.round((pct/100)*cells.length);
  cells.forEach((c,i)=>{ c.classList.toggle('off', i>=lit); });
}

// NEW: resize each sparkline canvas ONCE (cache the size), never again.
// Resizing canvas.width mid-poll is what was causing the "reload" flicker.
const sparkSized = {};

function mkSpark(id, data, color){
  const c = document.getElementById(id);
  if(!c || !data.length) return;

  // Only set width/height the first time (or if the box actually changed size)
  if(!sparkSized[id] || sparkSized[id] !== c.offsetWidth){
    c.width = c.offsetWidth*2;
    c.height = 34*2;
    sparkSized[id] = c.offsetWidth;
  }

  const ctx = c.getContext('2d');
  ctx.setTransform(1,0,0,1,0,0);   // reset any previous scale before reapplying
  ctx.clearRect(0,0,c.width,c.height);
  ctx.scale(2,2);

  const W = c.offsetWidth, H = 34;
  const max = Math.max(...data), min = Math.min(...data);
  ctx.beginPath();
  data.forEach((v,i)=>{
    const x = data.length>1 ? (i/(data.length-1))*W : 0;
    const y = H - ((v-min)/((max-min)||1))*H*0.8 - 4;
    i===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
  });
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin='round'; ctx.stroke();
}

// NEW: rolling 15-min buffer for delta + min/max (client-side, no server change needed)
let readings = [];

function pushHistoryBuffer(t,g,w){
  readings.push({time:Date.now(), t, g, w});
  const cutoff = Date.now() - 15*60*1000;
  while(readings.length && readings[0].time < cutoff) readings.shift();
}

function getDelta(key, current){
  if(readings.length < 2) return null;
  const targetTime = Date.now() - 10*60*1000;
  let closest = readings[0];
  for(const r of readings){
    if(Math.abs(r.time-targetTime) < Math.abs(closest.time-targetTime)) closest = r;
  }
  // require the buffer to actually span close to 10 min before trusting the delta
  if(Date.now() - readings[0].time < 5*60*1000) return null;
  return current - closest[key];
}

function getMinMax(key){
  if(!readings.length) return null;
  const vals = readings.map(r=>r[key]);
  return { min: Math.min(...vals), max: Math.max(...vals) };
}

function renderDelta(elId, delta, unit){
  const el = document.getElementById(elId); if(!el) return;
  if(delta===null){ el.textContent='Gathering trend…'; el.style.color='var(--dim)'; return; }
  const arrow = delta>0.05 ? '▲' : delta<-0.05 ? '▼' : '▶';
  const color = delta>0.05 ? 'var(--amber)' : delta<-0.05 ? 'var(--green)' : 'var(--dim)';
  el.textContent = `${arrow} ${delta>0?'+':''}${delta.toFixed(1)}${unit} vs 10 min ago`;
  el.style.color = color;
}

function renderMinMax(elId, mm, unit){
  const el = document.getElementById(elId); if(!el) return;
  el.textContent = mm ? `Last 15 min: ${mm.min.toFixed(1)}–${mm.max.toFixed(1)}${unit}` : 'Last 15 min: —';
}

// ============================================================
//   MAIN DASHBOARD
// ============================================================
document.addEventListener('DOMContentLoaded',function(){
  console.log('🚀 TunnelGuard Pro starting...');

  const el={
    temp:        document.getElementById('temperature'),
    gas:         document.getElementById('gas'),
    water:       document.getElementById('water'),
    humidity:    document.getElementById('humidity'),
    flowRate:    document.getElementById('flowRate'),
    waterStatus: document.getElementById('waterStatus'),
    status:      document.getElementById('status'),
    statusText:  document.getElementById('statusText'),
    statusDot:   document.getElementById('statusIndicator'),
    alertText:   document.getElementById('alertText'),
    alertBox:    document.getElementById('alertMessage'),
    lastUpdate:  document.getElementById('lastUpdate'),
    battery:     document.getElementById('battery'),
    uptime:      document.getElementById('uptime')
  };

  let chart=null, tHist=[], gHist=[];
  let ackState = {acked:false, ackedAt:null, ackedFor:null}; // NEW: tracks operator acknowledgement of the active alert
  let start=new Date(), flashTimer=null;

  setupChart();
  setInterval(updateUptime,1000);
  setInterval(fetchData,2000);
  fetchData();

  async function fetchData(){
    try{
      const res=await fetch(SERVER+'/api/latest');
      const d=await res.json();
      updateDash(d);
      pushChart(d.temperature,d.gas);
      if(el.lastUpdate)el.lastUpdate.textContent='Last update: '+new Date().toLocaleTimeString();
      updateToolsDisplay(recommendTools(d.temperature,d.gas,d.water_level||120));
      updateAI(d.anomalies||[],d.floodPrediction||null);
    }catch(e){
      console.log('Waiting for server...');
      updateToolsDisplay('normal');
    }
  }

  function updateAI(an,flood){
    const panel=document.getElementById('aiAlertsPanel');
    const list=document.getElementById('aiAlertsList');
    const fd=document.getElementById('floodPrediction');
    if(panel&&list){
      if(an.length){
        panel.style.display='block';
        list.innerHTML=an.map(a=>`<div>${a}</div>`).join('');
      }else{panel.style.display='none';}
    }
    if(fd){
      if(flood){
        fd.style.display='flex';
        fd.querySelector('#floodText').innerHTML=`<span>${flood.message}</span> &nbsp;|&nbsp; Rising at ${flood.riseRate} cm/min`;
      }else fd.style.display='none';
    }
  }

  function updateDash(d){
    const t=d.temperature||0, g=d.gas||0, w=d.water_level!=null?d.water_level:0;

    if(el.temp)    el.temp.textContent    = d.temperature!=null?d.temperature.toFixed(1):'--';
    if(el.gas)     el.gas.textContent     = d.gas!=null?Math.round(d.gas):'--';
    if(el.water)   el.water.textContent   = d.water_level!=null?d.water_level:'--';
    if(el.battery) el.battery.textContent = d.battery!=null?d.battery:'--';
    if(el.humidity)el.humidity.textContent= d.humidity!=null?d.humidity.toFixed(1):'--';
    if(el.flowRate)el.flowRate.textContent= d.flow_rate!=null?d.flow_rate.toFixed(2):'--';

    // NEW: push into rolling buffer, then render delta + min/max
    pushHistoryBuffer(t, g, w);
    renderDelta('tempDelta', getDelta('t', t), '°C');
    renderMinMax('tempMinMax', getMinMax('t'), '°C');
    renderDelta('gasDelta', getDelta('g', g), ' ppm');
    renderMinMax('gasMinMax', getMinMax('g'), ' ppm');
    renderDelta('waterDelta', getDelta('w', w), 'cm');
    renderMinMax('waterMinMax', getMinMax('w'), 'cm');

    if(el.waterStatus){
      el.waterStatus.textContent=d.water_near?'NEAR ⚠':'FAR ✓';
      el.waterStatus.style.color=d.water_near?'#ffb020':'#3ddc84';
    }

    let status='SAFE', color='#3ddc84', msg='All parameters within safe limits';
    let alertMsg='✅ System operating normally', bg='rgba(61,220,132,0.1)', border='#3ddc84';

    if(t>40||g>200){
      status='DANGER'; color='#ff4d4d';
      msg='CRITICAL: Immediate attention required!';
      alertMsg=`🚨 EMERGENCY! Temp:${t}°C Gas:${g}ppm — EVACUATE!`;
      bg='rgba(255,77,77,0.15)'; border='#ff4d4d';
      flash(); playAlertSound();
      document.getElementById('stopEmergencyBtn').style.display='flex';
    }else if(t>35||g>170){
      status='WARNING'; color='#ffb020';
      msg='Warning: Approaching dangerous levels';
      alertMsg=`⚠️ WARNING: Temp:${t}°C Gas:${g}ppm — Monitor closely`;
      bg='rgba(255,176,32,0.15)'; border='#ffb020';
      stopFlash();
    }else{
      document.getElementById('stopEmergencyBtn').style.display='none';
      stopFlash();
    }

    if(el.status){el.status.textContent=status;el.status.style.color=color;}
    if(el.statusText)el.statusText.textContent=msg;
    if(el.statusDot)el.statusDot.style.background=color;
    if(el.alertText)el.alertText.textContent=alertMsg;
    if(el.alertBox){el.alertBox.style.background=bg;el.alertBox.style.borderLeftColor=border;}

    // NEW: acknowledge workflow — require a fresh ack whenever status changes
    const ackBtn = document.getElementById('ackBtn');
    const ackNote = document.getElementById('ackNote');
    if(status === 'SAFE'){
      ackState = {acked:false, ackedAt:null, ackedFor:null};
      if(ackBtn) ackBtn.style.display='none';
      if(ackNote) ackNote.style.display='none';
      if(el.alertBox) el.alertBox.classList.remove('acked');
    } else if(!ackState.acked || ackState.ackedFor !== status){
      ackState.acked = false;
      if(ackBtn) ackBtn.style.display='inline-flex';
      if(ackNote) ackNote.style.display='none';
      if(el.alertBox) el.alertBox.classList.remove('acked');
    }

    // NEW: drive the ring gauge, gas threshold bar, water glass, battery cells
    updateTempRing(t);
    updateGasBar(g);
    updateWaterGlass(w);
    if(d.battery!=null) updateBatteryCells(d.battery);
  }

  function flash(){
    if(flashTimer)return;
    let opaque = true;
    flashTimer=setInterval(()=>{
      opaque = !opaque;
      if(el.alertBox)el.alertBox.style.opacity = opaque ? '1' : '0.6';
    },500);
    setTimeout(stopFlash,10000);
  }
  function stopFlash(){
    if(flashTimer){clearInterval(flashTimer);flashTimer=null;}
    if(el.alertBox)el.alertBox.style.opacity='1';
  }

  function setupChart(){
    const ctx=document.getElementById('sensorChart')?.getContext('2d');
    if(!ctx)return;
    chart=new Chart(ctx,{
      type:'line',
      data:{
        labels:Array(20).fill(''),
        datasets:[
          {label:'Temperature (°C)',data:tHist,borderColor:'#ff4d4d',
           backgroundColor:'rgba(255,77,77,0.1)',borderWidth:2,fill:true,tension:0.4},
          {label:'Gas (PPM)',data:gHist,borderColor:'#4d8dff',
           backgroundColor:'rgba(77,141,255,0.1)',borderWidth:2,fill:true,tension:0.4}
        ]
      },
      options:{
        responsive:true,maintainAspectRatio:false,
        plugins:{legend:{labels:{color:'#eef2f6'}}},
        scales:{
          x:{display:false},
          y:{grid:{color:'rgba(255,255,255,0.08)'},ticks:{color:'#7c8a9a'}}
        },
        animation:{duration:0}
      }
    });
  }

  function pushChart(t,g){
    tHist.push(t||0); gHist.push(g||0);
    if(tHist.length>20){tHist.shift();gHist.shift();}
    if(chart){
      chart.data.datasets[0].data=tHist;
      chart.data.datasets[1].data=gHist;
      chart.update('none');
    }
    // NEW: reuse the same rolling history for the small card sparklines
    mkSpark('tempSpark', tHist, '#4d8dff');
    mkSpark('gasSpark', gHist, '#ff4d4d');
  }

  function updateUptime(){
    const s=Math.floor((new Date()-start)/1000);
    const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sec=s%60;
    if(el.uptime)el.uptime.textContent=
      `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
  }

  // NEW: operator acknowledgement — exposed globally so the button's onclick can find it
  window.acknowledgeAlert = function(){
    ackState.acked = true;
    ackState.ackedAt = new Date();
    ackState.ackedFor = el.status ? el.status.textContent : null;
    if(el.alertBox) el.alertBox.classList.add('acked');
    const btn = document.getElementById('ackBtn'); if(btn) btn.style.display='none';
    const note = document.getElementById('ackNote');
    if(note){ note.style.display='inline'; note.textContent = `Acknowledged at ${ackState.ackedAt.toLocaleTimeString()}`; }
    stopFlash();
    fetch(SERVER+'/api/acknowledge',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ message: el.alertText?el.alertText.textContent:'', status: ackState.ackedFor })
    }).catch(()=>console.log('Ack logging failed (server offline?)'));
  };

  console.log('✅ TunnelGuard Pro ready');
});