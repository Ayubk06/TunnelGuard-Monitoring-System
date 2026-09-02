// ============================================================
//   TUNNELGUARD SERVER v2.1 — FIXED
//   Run: node server.js
//   Dashboard: http://YOUR_IP:3000
// ============================================================

const express = require('express');
const cors    = require('cors');
const path    = require('path');
const sqlite3 = require('sqlite3').verbose();
const app     = express();

app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'Frontend')));

// ============================================================
//   CONFIG — only change these two lines when IP changes
// ============================================================
const MY_IP = '172.31.140.125';
const PORT  = 3000;

// ============================================================
//   TWILIO — paste your real credentials here
// ============================================================
const TWILIO_SID   = 'ACcfa2a01f06dfc6d118ac06d678b83f20';
const TWILIO_TOKEN = 'f30c9e5ec520bb464570918ee1d5bfdd';
const TWILIO_FROM  = '+19346474524';
const ALERT_TO     = '+919322401297';

let twilioClient = null;
try {
  if (!TWILIO_SID.startsWith('YOUR')) {
    const twilio = require('twilio');
    twilioClient = twilio(TWILIO_SID, TWILIO_TOKEN);
    console.log('✅ Twilio SMS ready');
  } else {
    console.log('⚠️  Twilio not configured — SMS disabled');
  }
} catch(e) {
  console.log('⚠️  Twilio error:', e.message);
}

// ============================================================
//   DATABASE — all DB logic lives here (database.js removed)
// ============================================================
const db = new sqlite3.Database('./tunnel-data.db', err => {
  if (err) console.error('DB Error:', err);
  else     console.log('✅ SQLite: tunnel-data.db');
});

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS sensor_data (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    zone        TEXT    DEFAULT 'Tunnel A',
    temperature REAL,
    humidity    REAL,
    gas         INTEGER,
    water_level INTEGER,
    water_near  INTEGER DEFAULT 0,
    flow_rate   REAL    DEFAULT 0,
    battery     INTEGER DEFAULT 100,
    gas_alert   INTEGER DEFAULT 0,
    timestamp   DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS sms_log (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    message   TEXT,
    status    TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
});

function saveReading(data) {
  db.run(
    `INSERT INTO sensor_data(zone,temperature,humidity,gas,water_level,water_near,flow_rate,battery,gas_alert)
     VALUES(?,?,?,?,?,?,?,?,?)`,
    [
      data.zone        || 'Tunnel A',
      data.temperature || 0,
      data.humidity    || 0,
      data.gas         || 0,
      data.water_level || 0,
      data.water_near  ? 1 : 0,
      data.flow_rate   || 0,
      data.battery     || 100,
      data.gas_alert   ? 1 : 0
    ]
  );
}

function getHistory(hours, callback) {
  db.all(
    `SELECT * FROM sensor_data WHERE timestamp > datetime('now',?) ORDER BY timestamp DESC LIMIT 200`,
    [`-${hours} hours`],
    callback
  );
}

// ============================================================
//   IN-MEMORY LATEST DATA
// ============================================================
let latest = {
  zone:'Tunnel A', temperature:25, humidity:60,
  hum_stat:'Good', gas:45, gas_stat:'Clean Air',
  gas_alert:false, water_level:90, water_near:false,
  water_str:'far', flow_rate:0, flow_total:0,
  flow_stat:'low', battery:85, lastUpdate:new Date(),
  anomalies:[], floodPrediction:null
};

// ============================================================
//   INPUT VALIDATION
// ============================================================
function validatePayload(b) {
  const errors = [];
  if (b.temperature !== undefined) {
    const t = parseFloat(b.temperature);
    if (isNaN(t) || t < -40 || t > 100) errors.push('temperature out of range (-40 to 100)');
    else b.temperature = t;
  }
  if (b.gas !== undefined) {
    const g = parseFloat(b.gas);
    if (isNaN(g) || g < 0 || g > 10000) errors.push('gas out of range (0 to 10000)');
    else b.gas = g;
  }
  if (b.water_level !== undefined) {
    const w = parseFloat(b.water_level);
    if (isNaN(w) || w < 0 || w > 500) errors.push('water_level out of range (0 to 500)');
    else b.water_level = w;
  }
  if (b.humidity !== undefined) {
    const h = parseFloat(b.humidity);
    if (isNaN(h) || h < 0 || h > 100) errors.push('humidity out of range (0 to 100)');
    else b.humidity = h;
  }
  if (b.flow_rate !== undefined) {
    const f = parseFloat(b.flow_rate);
    if (isNaN(f) || f < 0) errors.push('flow_rate must be >= 0');
    else b.flow_rate = f;
  }
  // Whitelist — strip any unknown keys to prevent state pollution
  const allowed = ['zone','temperature','humidity','hum_stat','gas','gas_stat',
    'gas_alert','water_level','water_near','water_str','flow_rate','flow_total',
    'flow_stat','battery'];
  Object.keys(b).forEach(k => { if (!allowed.includes(k)) delete b[k]; });
  return errors;
}

// ============================================================
//   ANOMALY DETECTION
// ============================================================
const N = 50;
let tArr=[], gArr=[], wArr=[];

function pushBaseline(t,g,w){
  tArr.push(t); gArr.push(g); wArr.push(w);
  if(tArr.length>N)tArr.shift();
  if(gArr.length>N)gArr.shift();
  if(wArr.length>N)wArr.shift();
}

function stats(arr){
  if(arr.length<5)return{mean:null,std:null};
  const mean=arr.reduce((a,b)=>a+b,0)/arr.length;
  const std=Math.sqrt(arr.reduce((s,b)=>s+Math.pow(b-mean,2),0)/arr.length);
  return{mean,std};
}

function detectAnomalies(t,g,w){
  const out=[];const Z=2.5;
  const ts=stats(tArr);
  if(ts.mean&&ts.std>0&&Math.abs(t-ts.mean)>Z*ts.std)
    out.push(`🌡️ Temp anomaly: ${t}°C (normal ~${ts.mean.toFixed(1)}°C)`);
  const gs=stats(gArr);
  if(gs.mean&&gs.std>0&&Math.abs(g-gs.mean)>Z*gs.std)
    out.push(`💨 Gas anomaly: ${g}ppm (normal ~${gs.mean.toFixed(0)}ppm)`);
  const ws=stats(wArr);
  if(ws.mean&&ws.std>0&&Math.abs(w-ws.mean)>Z*ws.std)
    out.push(`💧 Water anomaly: ${w}cm (normal ~${ws.mean.toFixed(0)}cm)`);
  return out;
}

// ============================================================
//   FLOOD PREDICTION
//   FIX: only runs if water_near is true (real sensor reading)
//   avoids false alarms from hardcoded 80/160 jump
// ============================================================
let wHist=[];
const FLOOD=150;

function floodPredict(lvl, waterNear){
  // Only track history when sensor actually detects water
  if(!waterNear && lvl < 100) return null;

  wHist.push({level:lvl,time:Date.now()});
  if(wHist.length>10)wHist.shift();
  if(wHist.length<3)return null;
  const oldest=wHist[0],newest=wHist[wHist.length-1];
  const mins=(newest.time-oldest.time)/60000;
  const rise=newest.level-oldest.level;
  if(mins===0||rise<=0)return null;
  const rate=rise/mins;
  const left=FLOOD-lvl;
  if(left<=0)return{message:'🚨 FLOOD LEVEL REACHED!',minutes:0,riseRate:rate.toFixed(2)};
  const eta=left/rate;
  if(eta>60)return null;
  return{message:`⚠️ Flood in ~${eta.toFixed(0)} min`,minutes:eta.toFixed(0),riseRate:rate.toFixed(2)};
}

// ============================================================
//   SMS
// ============================================================
let lastSMS={danger:0,anomaly:0,flood:0};
const COOL=5*60*1000;

async function sms(type,msg){
  if(Date.now()-lastSMS[type]<COOL){console.log(`[SMS] ${type} cooldown`);return;}
  if(!twilioClient){console.log(`[SMS] skipped: ${msg}`);return;}
  try{
    await twilioClient.messages.create({
      body:`🚨 TunnelGuard!\n${msg}\n${new Date().toLocaleString()}`,
      from:TWILIO_FROM,to:ALERT_TO
    });
    lastSMS[type]=Date.now();
    console.log(`[SMS] ✅ sent: ${type}`);
    db.run(`INSERT INTO sms_log(message,status)VALUES(?,'sent')`,[msg]);
  }catch(e){
    console.log(`[SMS] ❌ ${e.message}`);
    db.run(`INSERT INTO sms_log(message,status)VALUES(?,?)`,[msg,'failed:'+e.message]);
  }
}

// ============================================================
//   AI REPORT
// ============================================================
function aiReport(rows,cb){
  if(!rows||!rows.length)return cb(null,{error:'No data yet — wait a few minutes'});
  const T=rows.map(r=>r.temperature).filter(v=>v!=null&&!isNaN(v));
  const G=rows.map(r=>r.gas).filter(v=>v!=null&&!isNaN(v));
  const W=rows.map(r=>r.water_level).filter(v=>v!=null&&!isNaN(v));
  if(!T.length||!G.length)return cb(null,{error:'Not enough valid data'});
  const alerts=rows.filter(r=>r.gas_alert).length;
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const aT=avg(T).toFixed(1),mxT=Math.max(...T).toFixed(1),mnT=Math.min(...T).toFixed(1);
  const aG=avg(G).toFixed(0),mxG=Math.max(...G).toFixed(0);
  const aW=W.length?avg(W).toFixed(0):'N/A',mxW=W.length?Math.max(...W).toFixed(0):'N/A';
  const trend=arr=>arr.length>5?(arr[arr.length-1]>arr[0]?'rising':'falling'):'stable';
  let risk='LOW';
  if(parseFloat(mxG)>200||parseFloat(mxT)>40)risk='HIGH';
  else if(parseFloat(mxG)>170||parseFloat(mxT)>35||parseFloat(mxW)>150)risk='MEDIUM';
  const desc={HIGH:'Critical conditions detected.',MEDIUM:'Warning thresholds approached.',LOW:'All parameters within safe limits.'}[risk];
  const recs={
    HIGH:['Immediate physical inspection','Check gas sensor calibration','Review ventilation','Notify safety team'],
    MEDIUM:['Increase monitoring frequency','Inspect drainage','Verify calibration'],
    LOW:['Continue standard monitoring','Weekly calibration','Document for compliance']
  }[risk];
  cb(null,{
    generated:new Date().toLocaleString(),period:'Last 24h',zone:'Tunnel A',
    riskLevel:risk,totalReadings:rows.length,gasAlerts:alerts,
    summary:`${rows.length} readings from Tunnel A. Risk: ${risk}. ${desc}`,
    temperature:{average:aT,max:mxT,min:mnT,trend:trend(T),
      insight:parseFloat(mxT)>35?`⚠️ Peaked at ${mxT}°C`:`✅ Safe avg ${aT}°C`},
    gas:{average:aG,max:mxG,trend:trend(G),alerts,
      insight:parseFloat(mxG)>170?`⚠️ Reached ${mxG}ppm, ${alerts} alert(s)`:`✅ Safe avg ${aG}ppm`},
    water:{average:aW,max:mxW,trend:W.length?trend(W):'stable',
      insight:parseFloat(mxW)>150?`⚠️ Reached ${mxW}cm`:`✅ Safe avg ${aW}cm`},
    recommendations:recs
  });
}

// ============================================================
//   WEATHER PROXY — keeps OWM key off the client
// ============================================================
const OWM_KEY = 'c5c2e4afeb0a27f089548881845b5030';
app.get('/api/weather', async(req,res)=>{
  try{
    const fetch = (await import('node-fetch')).default;
    const r = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?q=Mumbai,IN&appid=${OWM_KEY}&units=metric`
    );
    const d = await r.json();
    res.json(d);
  }catch(e){
    res.status(500).json({error:'Weather fetch failed'});
  }
});

// ============================================================
//   ROUTES
// ============================================================

// ESP32 posts sensor data here
app.post('/api/data', async(req,res)=>{
  const b = req.body;

  // Validate input
  const errors = validatePayload(b);
  if(errors.length){
    console.warn('[POST] Validation failed:', errors);
    return res.status(400).json({error:'Invalid data', details:errors});
  }

  console.log('📡 ESP32:', JSON.stringify(b));

  // Only update latest with safe whitelisted data
  latest = {...latest, ...b, lastUpdate:new Date()};

  saveReading(b);

  pushBaseline(b.temperature||0, b.gas||0, b.water_level||0);
  const an = detectAnomalies(b.temperature||0, b.gas||0, b.water_level||0);
  latest.anomalies = an;
  if(an.length) sms('anomaly','Anomaly!\n'+an.join('\n'));

  const flood = floodPredict(b.water_level||0, b.water_near||false);
  latest.floodPrediction = flood;
  if(flood) sms('flood', flood.message+` @ ${flood.riseRate}cm/min`);

  if((b.temperature||0)>40||(b.gas||0)>200)
    sms('danger',`DANGER! T:${b.temperature}°C G:${b.gas}ppm EVACUATE!`);

  res.json({success:true, anomalies:an, flood});
});

app.get('/api/latest', (req,res)=>res.json(latest));

app.get('/api/history', (req,res)=>{
  const h = parseInt(req.query.hours)||24;
  if(h<1||h>720){return res.status(400).json({error:'hours must be 1-720'});}
  getHistory(h, (err,rows)=>{
    if(err)return res.status(500).json({error:err.message});
    res.json(rows);
  });
});

app.get('/api/report', (req,res)=>{
  db.all(
    `SELECT * FROM sensor_data WHERE timestamp>datetime('now','-24 hours') ORDER BY timestamp ASC`,
    [], (err,rows)=>{
      if(err)return res.status(500).json({error:err.message});
      aiReport(rows,(e,r)=>res.json(r));
    }
  );
});

app.get('/api/anomalies', (req,res)=>res.json({
  anomalies:latest.anomalies||[],
  floodPrediction:latest.floodPrediction||null,
  baselineReady:tArr.length>=5,
  baselineSize:tArr.length
}));

// ============================================================
//   START
// ============================================================
app.listen(PORT, '0.0.0.0', ()=>{
  console.log(`\n✅ TunnelGuard Server v2.1`);
  console.log(`🌐 Dashboard : http://${MY_IP}:${PORT}`);
  console.log(`📡 ESP32 URL : http://${MY_IP}:${PORT}/api/data`);
  console.log(`📊 History   : http://${MY_IP}:${PORT}/api/history`);
  console.log(`🤖 AI Report : http://${MY_IP}:${PORT}/api/report`);
  console.log(`\n👉 If your IP changes, update MY_IP at top of this file\n`);
});