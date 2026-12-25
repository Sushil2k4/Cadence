'use strict';
window.AppEngine = (() => {
  const listeners = new Map();
  function on(event, cb) {
    if (!listeners.has(event)) listeners.set(event,new Set());
    const group = listeners.get(event);
    group.add(cb);
    return () => group.delete(cb);
  }
  function emit(event, value) {
    for (const cb of [...(listeners.get(event)||[])]) {
      try { cb(value); } catch (error) { console.warn('Listener failed',error); }
    }
  }
  const warn = message => emit('warning',message);
  const copy = x => JSON.parse(JSON.stringify(x));
  const keys = Object.keys;
  const modes = ['focus','shortBreak','longBreak','stopwatch'];
  const channels = ['brown','rain','drone','beats','fire','wind'];
  const storageKey = 'cadence.focus.v1';
  const pad = n => String(n).padStart(2,'0');
  function dateKey(ms=Date.now(), offset=0) {
    const d = new Date(ms);
    d.setDate(d.getDate()+offset);
    return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
  }
  function mix(levels={}, beat=10) {
    return Object.fromEntries(channels.map(id => [id,{
      enabled: !!levels[id], volume: levels[id] ?? .35, tone: id==='beats'?beat:.5
    }]));
  }
  const presets = [
    {name:'Deep Work',mix:mix({brown:.48,drone:.23})},
    {name:'Rainy Study',mix:mix({rain:.55,fire:.3,wind:.18})},
    {name:'Binaural Flow',mix:mix({beats:.32,brown:.22},16)}
  ];
  const instruments=['piano','bass','kick','snare','hats'];
  const tracks=[...channels,...instruments];
  const moods=['Midnight Jazz','Rainy Chill','Deep Synth'];
  const tonics=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
  const mapped=(ids,fn)=>Object.fromEntries(ids.map(id=>[id,fn(id)]));
  const position=()=>({x:0,y:0,z:-1,spatial:false});
  const defaults={
    music:{enabled:false,bpm:72,mood:moods[0],key:'C',swing:57,
      parts:mapped(instruments,()=>({muted:false,gain:.65}))},
    rack:{low:0,mid:0,high:0,lowHz:140,midHz:1100,highHz:5400,q:1,wet:.09,drive:.12},
    positions:mapped(tracks,position)
  };
  const initial = {
    version:2, day:dateKey(), tasks:[], active:null, sessions:[], cycle:0,
    settings:{focus:25,shortBreak:5,longBreak:15,every:4,auto:false,notify:false,chime:true,
      strict:false,threshold:15,autoPause:true,nudge:true},
    audio:{master:.55,muted:false,fade:true,mix:mix(),...defaults}, scenes:[], rules:[]
  };
  function upgrade(d) {
    if(d.version===1) {
      shape(d,['version','day','tasks','active','sessions','cycle','settings','audio','scenes']);
      shape(d.settings,['focus','shortBreak','longBreak','every','auto','notify','chime']);
      shape(d.audio,['master','muted','fade','mix']);
      d.settings={...initial.settings,...d.settings};
      d.audio={...d.audio,...copy(defaults)};
      for(const t of d.tasks) Object.assign(t,{category:'General',tags:[],estimate:1});
      for(const s of d.sessions) Object.assign(s,{category:'General',tags:[],integrity:null,
        switches:0,awayMs:0,distractions:[],spans:[]});
      for(const p of d.scenes) Object.assign(p,copy(defaults));
      d.version=2;
      d.rules=[];
    }
    return validate(d);
  }
  function validateStudio(a) {
    const {music:m,rack:r,positions:p}=a;
    shape(m,keys(defaults.music));
    check(bool(m.enabled)&&range(m.bpm,60,95)&&range(m.swing,50,75)&&moods.includes(m.mood)&&tonics.includes(m.key));
    shape(m.parts,instruments);
    for(const part of Object.values(m.parts)) {
      shape(part,['muted','gain']);
      check(bool(part.muted)&&range(part.gain));
    }
    shape(r,keys(defaults.rack));
    check([r.low,r.mid,r.high].every(v=>range(v,-12,12))&&range(r.lowHz,40,400)
      &&range(r.midHz,200,6000)&&range(r.highHz,2000,16000)&&range(r.q,.2,8)&&range(r.wet)&&range(r.drive));
    shape(p,tracks);
    for(const pos of Object.values(p)) {
      shape(pos,keys(position()));
      check(bool(pos.spatial)&&[pos.x,pos.y,pos.z].every(v=>range(v,-10,10)));
    }
  }
  function validateTags(t) {
    check(title(t.category,48)&&Array.isArray(t.tags)&&t.tags.length<=12&&t.tags.every(v=>title(v,32)));
  }
  function validateTask(t) {
    shape(t,['title','done','count','category','tags','estimate']);
    validateTags(t);
    check(title(t.title)&&bool(t.done)&&Number.isSafeInteger(t.count)&&t.count>=0&&Number.isInteger(t.estimate)&&range(t.estimate,1,999));
  }
  function validateMetrics(s) {
    validateTags(s);
    check((s.integrity===null||range(s.integrity,0,100))&&Number.isSafeInteger(s.switches)&&s.switches>=0
      &&range(s.awayMs,0,s.duration)&&Array.isArray(s.distractions)&&Array.isArray(s.spans));
    for(const e of s.distractions) {
      shape(e,['timestamp','paused']);
      check(Number.isSafeInteger(e.timestamp)&&range(e.timestamp,1,s.timestamp)&&bool(e.paused));
    }
    let sum=0,prev=0;
    for(const span of s.spans) {
      check(Array.isArray(span)&&span.length===2&&span.every(Number.isSafeInteger)
        &&span[0]>=prev&&span[1]>span[0]&&span[1]<=s.timestamp);
      sum+=span[1]-span[0];
      prev=span[1];
    }
    check(!s.spans.length||sum===s.duration);
  }
  function validateRule(rule,names) {
    shape(rule,['trigger','scene','music','bpm']);
    check(['focus','break','stopwatch'].includes(rule.trigger)
      &&(rule.scene===null||names.has(rule.scene))&&(rule.music===null||bool(rule.music))
      &&(rule.bpm===null||range(rule.bpm,60,95)));
  }
  function check(ok, message='Invalid backup or setting') {
    if (!ok) throw new Error(message);
  }
  const range = (v,min=0,max=1) => Number.isFinite(v)&&v>=min&&v<=max;
  const bool = v => typeof v==='boolean';
  const title = (v,n=160) => typeof v==='string' && v.trim()===v && v.length>0 && v.length<=n;
  function shape(obj, fields) {
    check(obj && typeof obj==='object' && !Array.isArray(obj) &&
      keys(obj).length===fields.length && fields.every(k=>Object.hasOwn(obj,k)));
  }
  function validateMix(m) {
    shape(m,channels);
    for (const id of channels) {
      const c=m[id];
      shape(c,['enabled','volume','tone']);
      check(bool(c.enabled)&&range(c.volume)&&(id==='beats'?[6,10,16].includes(c.tone):range(c.tone)));
    }
  }
  function validateAudio(a) {
    shape(a,keys(initial.audio));
    check(range(a.master)&&bool(a.muted)&&bool(a.fade));
    validateMix(a.mix);
    validateStudio(a);
  }
  function validateSettings(s) {
    shape(s,keys(initial.settings));
    check([s.strict,s.autoPause,s.nudge].every(bool)&&Number.isInteger(s.threshold)&&range(s.threshold,1,3600));
    check(modes.slice(0,3).every(k=>range(s[k],.1,1440)&&Number.isInteger(s[k]*10)));
    check(Number.isInteger(s.every)&&range(s.every,1,100)&&[s.auto,s.notify,s.chime].every(bool));
  }
  function validate(d) {
    shape(d,keys(initial));
    validateSettings(d.settings);
    validateAudio(d.audio);
    check(d.version===2&&typeof d.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(d.day)
      &&new Date(d.day).toISOString().slice(0,10)===d.day);
    check(Number.isInteger(d.cycle)&&range(d.cycle,0,d.settings.every-1));
    check(Array.isArray(d.tasks)&&d.tasks.length<=3);
    d.tasks.forEach(validateTask);
    check(d.active===null||(Number.isInteger(d.active)&&!!d.tasks[d.active]&&!d.tasks[d.active].done));
    check(Array.isArray(d.sessions)&&Array.isArray(d.scenes));
    for (const s of d.sessions) {
      shape(s,['timestamp','duration','mode','task','category','tags','integrity','switches','awayMs','distractions','spans']);
      validateMetrics(s);
      check(Number.isSafeInteger(s.timestamp)&&range(s.timestamp,1,253402300799999)
        &&Number.isSafeInteger(s.duration)&&range(s.duration,1,s.timestamp)
        &&['focus','stopwatch'].includes(s.mode)&&(s.task===null||title(s.task)));
    }
    const names=new Set(presets.map(p=>p.name));
    for (const p of d.scenes) {
      shape(p,['name','mix',...keys(defaults)]);
      validateStudio(p);
      check(title(p.name,60)&&!names.has(p.name));
      names.add(p.name);
      validateMix(p.mix);
    }
    check(Array.isArray(d.rules)&&new Set(d.rules.map(r=>r.trigger)).size===d.rules.length);
    d.rules.forEach(r=>validateRule(r,names));
    return d;
  }
  // One atomic transaction per edit. Normal writes append only new sessions.
  let data=copy(initial), db=null, backend='loading', savedCount=0, savedScenes='', pending=Promise.resolve();
  const fallbackKey='cadence.focus.v2';
  // If IndexedDB was inaccessible at boot, the local copy may contain
  // only part of the archive. Retain older records when it becomes available.
  function reconcile(stored,local) {
    const identity=s=>JSON.stringify([s.timestamp,s.duration,s.mode,s.task]);
    const known=new Set(local.sessions.map(identity));
    for(const s of stored.sessions) if(!known.has(identity(s))) local.sessions.push(s);
    local.sessions.sort((a,b)=>a.timestamp-b.timestamp);
    const names=new Set(local.scenes.map(s=>s.name));
    for(const p of stored.scenes) if(!names.has(p.name)) local.scenes.push(p);
    return local;
  }
  function openDB() {
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open('cadence.workstation',1);
      let failed=false;
      request.onblocked=request.onerror=()=>{failed=true; reject(new Error('Storage unavailable'));};
      request.onupgradeneeded=()=>{
        try {
          for(const name of ['state','sessions','scenes']) request.result.createObjectStore(name);
        } catch { request.transaction.abort(); }
      };
      request.onsuccess=()=>{
        if(failed) request.result.close();
        else resolve(request.result);
      };
    });
  }
  function transaction(mode,work) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['state','sessions','scenes'],mode);
      tx.onabort=tx.onerror=()=>reject(tx.error);
      try {
        const result=work(...['state','sessions','scenes'].map(k=>tx.objectStore(k)));
        tx.oncomplete=()=>resolve(result);
      } catch(error) { try { tx.abort(); } catch {} reject(error); }
    });
  }
  function fallback() {
    try { db?.close(); } catch {}
    db=null;
    backend='localStorage';
    try { localStorage.setItem(fallbackKey,JSON.stringify(data)); }
    catch { backend='memory'; warn('Storage unavailable. Export a backup before closing.'); }
  }
  function persist(replace=false) {
    if(backend==='loading'||backend==='protected') return;
    if(!db) { fallback(); return; }
    const {sessions,scenes,...meta}=data;
    const sceneKey=JSON.stringify(scenes);
    const write=transaction('readwrite',(state,log,mixes)=>{
      state.put(meta,'app');
      if(replace) log.clear();
      for(let i=replace?0:savedCount;i<sessions.length;i++) log.put(sessions[i],i);
      if(replace||savedScenes!==sceneKey) {
        mixes.clear();
        scenes.forEach((scene,i)=>mixes.put(scene,i));
      }
    });
    savedCount=sessions.length;
    savedScenes=sceneKey;
    pending=write.catch(()=>{
      fallback();
      warn(backend==='memory'?'Storage failed. Export your data.':'Using localStorage after a database error.');
    });
  }
  async function restore() {
    let legacy,local,stored;
    try { local=localStorage.getItem(fallbackKey); legacy=localStorage.getItem(storageKey); } catch {}
    try {
      db=await openDB();
      db.onversionchange=()=>fallback();
      const [meta,log,mixes]=await transaction('readonly',(state,sessions,scenes)=>
        [state.get('app'),sessions.getAll(),scenes.getAll()]);
      if(meta.result) stored={...meta.result,sessions:log.result,scenes:mixes.result};
    } catch {
      try {db?.close();} catch {}
      db=null;
    }
    try {
      if(local) {
        data=upgrade(JSON.parse(local));
        if(stored) data=reconcile(validate(stored),data);
      }
      else if(stored) data=validate(stored);
      else if(legacy) data=upgrade(JSON.parse(legacy));
    } catch {
      backend='protected';
      warn('Invalid saved data. Automatic writes disabled until you import a valid backup.');
      return;
    }
    backend=db?'IndexedDB':'localStorage';
    savedCount=data.sessions.length;
    savedScenes=JSON.stringify(data.scenes);
    if(!stored||local) {
      persist(true);
      await pending;
      if(db) try {
        if(local) localStorage.removeItem(fallbackKey);
        if(legacy) localStorage.removeItem(storageKey);
      } catch {}
    }
  }
  // Local calendar days use completion dates. Hourly totals split active spans
  // across hour boundaries. Legacy sessions use the interval ending at completion.
  const bucket=()=>({minutes:0,scored:0,weighted:0});
  function accumulate(b,ms,score) {
    b.minutes+=ms/60000;
    if(score!==null) {b.scored+=ms;b.weighted+=score*ms;}
  }
  function summarize({minutes,weighted,scored,...fields}) {
    return {...fields,minutes,integrity:scored?Math.round(weighted/scored):null};
  }
  function report() {
    const days=new Map(), categories=new Map(), now=Date.now();
    const hours=Array.from({length:24},(_,hour)=>({hour,...bucket()}));
    for(const s of data.sessions) {
      const day=dateKey(s.timestamp);
      if(!days.has(day)) days.set(day,{...bucket(),count:0});
      const b=days.get(day);
      b.count++;
      accumulate(b,s.duration,s.integrity);
      if(!categories.has(s.category)) categories.set(s.category,{...bucket(),category:s.category});
      accumulate(categories.get(s.category),s.duration,s.integrity);
      for(const [start,end] of s.spans.length?s.spans:[[s.timestamp-s.duration,s.timestamp]]) {
        let t=start;
        while(t<end) {
          const d=new Date(t);
          const stop=Math.min(end,t+3600000-(d.getMinutes()*60000+d.getSeconds()*1000+d.getMilliseconds()));
          accumulate(hours[d.getHours()],stop-t,s.integrity);
          t=stop;
        }
      }
    }
    const heatmap=Array.from({length:365},(_,i)=>{
      const date=dateKey(now,i-364);
      const entry=summarize(days.get(date)??{...bucket(),count:0});
      return {date,...entry,level:[0,25,60,120].filter(n=>entry.minutes>n).length};
    });
    const rolling=heatmap.map(({date},i)=>{
      let minutes=0;
      for(let j=0;j<7;j++) minutes+=days.get(dateKey(now,i-364-j))?.minutes??0;
      return {date,minutesPerDay:minutes/7};
    });
    const hourly=hours.map(summarize);
    const best=metric=>hourly.filter(h=>h.minutes&&h[metric]!==null)
      .sort((a,b)=>b[metric]-a[metric]||b.minutes-a.minutes)[0]??null;
    return {heatmap,hourly,peakHour:best('minutes'),bestIntegrity:best('integrity'),
      rolling,categories:[...categories.values()].map(summarize)};
  }
  // Session CSV is tabular. The optional complete form preserves nested
  // objects in quoted JSON cells alongside the record type and index.
  function exportCSV(full=false) {
    const fields=['timestamp','duration','mode','task','category','tags','integrity','switches','awayMs','distractions','spans'];
    function quote(v) {
      let str=Array.isArray(v)?JSON.stringify(v):String(v??'');
      if(/^[\s]*[=+@-]/.test(str)) str="'"+str;
      return '"'+str.replaceAll('"','""')+'"';
    }
    if(full) {
      const rows=['type,index,json'];
      for(const [key,value] of Object.entries(data)) {
        const records=Array.isArray(value)?value:[value];
        records.forEach((entry,i)=>rows.push([key,i,quote(JSON.stringify(entry))].join(',')));
      }
      return rows.join('\r\n');
    }
    return [fields.join(','),...data.sessions.map(row=>fields.map(k=>quote(row[k])).join(','))].join('\r\n');
  }
  const exportJSON=()=>JSON.stringify(data,null,2);
  const analytics=Object.freeze({report,heatmap:()=>report().heatmap,peakHour:()=>report().peakHour,
    rolling:()=>report().rolling,categories:()=>report().categories,exportCSV,exportJSON,importJSON});
  function stats() {
    const totals=new Map(), now=Date.now();
    for (const s of data.sessions) {
      const key=dateKey(s.timestamp);
      totals.set(key,(totals.get(key)||0)+s.duration);
    }
    const week=Array.from({length:7},(_,i)=>{
      const date=dateKey(now,i-6);
      return {date,minutes:(totals.get(date)||0)/60000};
    });
    let streak=0, offset=totals.has(dateKey(now))?0:-1;
    while (totals.has(dateKey(now,offset--))) streak++;
    return {today:week[6].minutes,week,streak};
  }
  const tasks=()=>copy({day:data.day,items:data.tasks,active:data.active});
  function announceTasks() { emit('tasks:change',tasks()); }
  function announceStats() { emit('stats:change',stats()); }
  function clearDay(day) {
    data.day=day;
    data.tasks=[];
    data.active=null;
    data.cycle=0;
  }
  function rollover(ms) {
    if (dateKey(ms)===data.day) return false;
    clearDay(dateKey(ms));
    return true;
  }
  function editTasks(fn) {
    sync();
    fn();
    persist();
    announceTasks();
  }
  function addTask(name,{category='General',estimate=1,tags=[]}={}) {
    editTasks(()=>{
      check(title(name.trim())&&data.tasks.length<3,'Enter a title. Maximum three tasks per day.');
      const item={title:name.trim(),count:0,done:false,category,estimate,tags};
      validateTask(item);
      data.tasks.push(copy(item));
      data.active??=data.tasks.length-1;
    });
  }
  function updateTask(i,patch) {
    editTasks(()=>{
      check(Number.isInteger(i)&&data.tasks[i]&&keys(patch).every(k=>['category','tags','estimate','title'].includes(k)));
      const item={...data.tasks[i],...patch};
      validateTask(item);
      data.tasks[i]=copy(item);
    });
  }
  function selectTask(i) {
    editTasks(()=>{
      check(i===null||(Number.isInteger(i)&&data.tasks[i]&&!data.tasks[i].done));
      data.active=i;
    });
  }
  function toggleTask(i) {
    editTasks(()=>{
      check(Number.isInteger(i)&&data.tasks[i]);
      data.tasks[i].done=!data.tasks[i].done;
      if (data.active===i) data.active=null;
    });
  }

  // Audio graph. Each voice owns its sources and retires after a short release.
  let ctx, master, bus, compressor;
  const voices=new Map(), buffers=new Map();
  const target=(param,value,tau=.025,at=ctx.currentTime)=>param.setTargetAtTime(value,at,tau);
  function gain(dest,value) {
    const node=ctx.createGain();
    node.gain.value=value;
    node.connect(dest);
    return node;
  }
  let rack,transport,analyser;
  // Track even scheduled notes, one-shot chimes and voices in their release tail.
  // The mixer state is persisted separately and survives a page restoration.
  const sourcesInGraph=new Set();
  function source(kind) {
    const node=kind==='noise'?ctx.createBufferSource():ctx.createOscillator();
    sourcesInGraph.add(node);
    node.addEventListener('ended',()=>sourcesInGraph.delete(node),{once:true});
    return node;
  }

  function release(action) {
    // A browser can revoke individual devices before the document exits.
    try { action()?.catch?.(()=>{}); } catch {}
  }

  function closeGraph() {
    const current=ctx;
    if(!current) return;
    // Disconnect first. Do not rely on a fade, a timer, or a promise on exit.
    release(()=>analyser.disconnect());
    release(()=>master.gain.cancelScheduledValues(0));
    release(()=>master.gain.setValueAtTime(0,current.currentTime));
    release(()=>master.disconnect());
    release(()=>transport?.stop());
    for(const channel of voices.values()) release(()=>channel.dispose(.001));
    for(const node of sourcesInGraph) {
      node.onended=null;
      release(()=>node.stop(0));
      release(()=>node.disconnect());
    }
    sourcesInGraph.clear();
    voices.clear();
    buffers.clear();
    ctx=master=bus=compressor=rack=transport=analyser=null;
    if(current.state!=='closed') {
      release(()=>current.suspend());
      release(()=>current.close());
    }
  }

  let exiting=false;
  function teardownMedia() {
    if(exiting) return;
    exiting=true;
    closeGraph();
    for(const media of document.querySelectorAll('audio, video')) {
      release(()=>media.pause());
      release(()=>{media.currentTime=0;});
      release(()=>media.srcObject?.getTracks?.().forEach(track=>track.stop()));
      release(()=>{media.srcObject=null;});
      media.removeAttribute('src');
      for(const child of media.querySelectorAll('source')) child.removeAttribute('src');
      release(()=>media.load());
    }
    release(()=>window.speechSynthesis?.cancel());
    release(()=>{navigator.mediaSession.playbackState='none';});
    release(()=>{navigator.mediaSession.metadata=null;});
  }
  function connect(...nodes) {
    for(let i=1;i<nodes.length;i++) nodes[i-1].connect(nodes[i]);
    return nodes[0];
  }
  function shaper(fn) {
    const node=ctx.createWaveShaper();
    node.curve=Float32Array.from({length:8193},(_,i)=>fn(i/4096-1));
    return node;
  }
  function createRack() {
    const band=type=>{
      const f=ctx.createBiquadFilter();
      f.type=type;
      return f;
    };
    const low=band('lowshelf'),mid=band('peaking'),high=band('highshelf');
    const room=ctx.createConvolver();
    const rate=ctx.sampleRate,ir=ctx.createBuffer(2,Math.floor(rate*2.6),rate);
    for(let ch=0;ch<2;ch++) {
      const a=ir.getChannelData(ch);
      let diffuse=0;
      for(let i=Math.round(rate*.016);i<a.length;i++) {
        diffuse=.68*diffuse+.32*(2*Math.random()-1);
        a[i]=diffuse*Math.exp(-7*i/a.length);
      }
      for(const ms of [19,31,47,63]) a[Math.round(rate*(ms+ch*2)/1000)]+=1.4;
    }
    room.buffer=ir;
    const tape=shaper(x=>Math.tanh(x*1.6)/1.6);
    tape.oversample='2x';
    const drive=gain(tape,1);
    const dry=gain(drive,1), wet=gain(drive,0);
    connect(low,mid,high,dry);
    connect(high,room,wet);
    compressor=ctx.createDynamicsCompressor();
    Object.entries({threshold:-4,knee:0,ratio:20,attack:0,release:.095})
      .forEach(([k,v])=>compressor[k].value=v);
    // Compressor attack alone cannot enforce a hard sample ceiling.
    const ceiling=shaper(x=>Math.max(-.94,Math.min(.94,x)));
    analyser=ctx.createAnalyser();
    analyser.fftSize=2048;
    master=gain(analyser,0);
    const trim=gain(compressor,1);
    connect(tape,trim);
    connect(compressor,ceiling,master);
    analyser.connect(ctx.destination);
    bus=gain(low,data.audio.fade&&state==='paused'?0:1);
    return {input:low,update(r) {
      for(const [id,node] of Object.entries({low,mid,high})) {
        target(node.gain,r[id]);
        target(node.frequency,Math.min(rate*.48,r[id+'Hz']));
      }
      target(mid.Q,r.q);
      target(dry.gain,Math.cos(r.wet*Math.PI/2));
      target(wet.gain,Math.sin(r.wet*Math.PI/2));
      target(drive.gain,1+4*r.drive);
      target(trim.gain,1.5/Math.sqrt(1+4*r.drive));
    }};
  }
  function getFrequencyData(out=new Uint8Array(1024)) {
    if(analyser) analyser.getByteFrequencyData(out);
    else out.fill(0);
    return out;
  }
  // Stereo bypass preserves left/right binaural isolation when HRTF is off.
  function strip(id) {
    const pan=ctx.createPanner();
    pan.panningModel='HRTF';
    pan.distanceModel='inverse';
    pan.rolloffFactor=.35;
    pan.positionZ.value=-1;
    const direct=gain(bus,1), space=gain(bus,0), input=gain(direct,0);
    connect(input,pan,space);
    return {input,update(level,tau=.035) {
      const p=data.audio.positions[id];
      target(input.gain,level,tau);
      target(direct.gain,p.spatial?0:1);
      target(space.gain,p.spatial?1:0);
      target(pan.positionX,p.x);
      target(pan.positionY,p.y);
      target(pan.positionZ,p.z);
    },disconnect() { for(const node of [input,pan,direct,space]) node.disconnect(); }};
  }
  function setPosition(id,patch) {
    check(tracks.includes(id));
    const p=data.audio.positions;
    setAudio({positions:{...p,[id]:{...p[id],spatial:true,...patch}}});
  }
  function setMusic(patch) { setAudio({music:{...data.audio.music,...patch}}); }
  function setPart(id,patch) {
    check(instruments.includes(id));
    const parts=data.audio.music.parts;
    setMusic({parts:{...parts,[id]:{...parts[id],...patch}}});
  }
  function setRack(patch) { setAudio({rack:{...data.audio.rack,...patch}}); }
  // Four beats per bar, eight swung subdivisions. Each graph is owned
  // by one transport, including the short release after a stop.
  function createTransport() {
    const strips=mapped(instruments,strip);
    const live=new Set();
    const wobble=ctx.createGain();
    const lfos=[[.43,3.8],[5.4,.85]].map(([hz,depth])=>{
      const o=source('tone');
      o.frequency.value=hz;
      o.connect(gain(wobble,depth));
      o.start();
      return o;
    });
    const rand=(a,b)=>a+Math.random()*(b-a);
    const choose=a=>a[Math.floor(Math.random()*a.length)];
    const hz=n=>440*2**((n-69)/12);
    let stopped=false;
    function cleanup() {
      if(stopped&&!live.size) {
        wobble.disconnect();
        for(const s of Object.values(strips)) s.disconnect();
      }
    }
    function note(id,t,level,decay,freq,type='sine',attack=.004) {
      const isNoise=type==='noise';
      const src=source(type);
      const env=gain(strips[id].input,0);
      let filter;
      if(isNoise) {
        src.buffer=noise('white');
        filter=ctx.createBiquadFilter();
        filter.type=id==='snare'?'bandpass':'highpass';
        filter.frequency.value=Math.min(ctx.sampleRate*.45,freq);
        filter.Q.value=.6;
        connect(src,filter,env);
      } else {
        src.type=type;
        src.frequency.value=freq;
        if(id==='piano') wobble.connect(src.detune);
        if(id==='kick') target(src.frequency,46,.026,t);
        src.connect(env);
      }
      target(env.gain,level,attack,t);
      target(env.gain,0,decay,t+attack*3);
      live.add(src);
      src.onended=()=>{
        if(id==='piano') wobble.disconnect(src.detune);
        src.disconnect();
        filter?.disconnect();
        env.disconnect();
        live.delete(src);
        cleanup();
      };
      src.start(t,...(isNoise?[rand(0,8)]:[]));
      src.stop(t+attack*3+decay*9);
    }
    // Root offsets and qualities are relative to the chosen tonic.
    const qualities={M:[0,4,7,11],m:[0,3,7,10],D:[0,4,10,14]};
    const harmony=[
      [[0,'M'],[2,'m'],[4,'m'],[5,'M'],[7,'D'],[9,'m']],
      [[0,'m'],[3,'M'],[5,'m'],[7,'D'],[8,'M'],[10,'D']],
      [[0,'m'],[2,'m'],[3,'M'],[5,'D'],[7,'m'],[10,'M']]
    ];
    const paths=[
      [[1,4,0,5],[0,2,3,4],[3,2,5,1],[5,1,4,0]],
      [[0,4,2,3],[2,5,1,4],[4,5,0,3]],
      [[0,3,2,1],[0,4,5,3],[2,1,0,3]]
    ];
    let path,root,voicing=[],style,barMood;
    function advance(bar,m) {
      style=moods.indexOf(m.mood);
      if(!path||bar%4===0||barMood!==style) path=choose(paths[style]);
      barMood=style;
      const [offset,quality]=harmony[style][path[bar%4]];
      root=36+(tonics.indexOf(m.key)+offset)%12;
      // Choose a close inversion with minimum motion from the preceding chord.
      const options=qualities[quality].map((_,i)=>{
        const notes=qualities[quality].map((v,j)=>root+12+v+(j<i?12:0)).sort((a,b)=>a-b);
        while(notes[0]>60) for(let j=0;j<notes.length;j++) notes[j]-=12;
        return notes;
      });
      const cost=notes=>notes.reduce((s,n,i)=>s+Math.abs(n-(voicing[i]??54+i*4)),0);
      voicing=options.sort((a,b)=>cost(a)-cost(b))[0];
    }
    function play(step,t,beat) {
      const i=step%8,vel=rand(.84,1.08);
      if(i===0||(i===5&&Math.random()<.48)) {
        voicing.forEach((n,j)=>{
          const at=t+j*.012+rand(0,.006), f=hz(n);
          const v=vel*rand(.057,.079)*(i?.57:1);
          note('piano',at,v,beat*(i?.24:.69),f,style===2?'triangle':'sine',.009);
          note('piano',at,v*.29,beat*.28,f*2.002);
          note('piano',at,v*(style===1?.11:.21),.086,f*4.01);
        });
      }
      if(i===0||i===4||(i===7&&Math.random()<.23))
        note('bass',t,.20*vel,beat*(i===7?.12:.4),hz(root+(i===4?choose([0,0,7,12]):0)),'triangle',.012);
      if(i===0||(i===4&&Math.random()<.82)||([3,7].includes(i)&&Math.random()<.24))
        note('kick',t,.39*vel,.085,131);
      if(i===2||i===6) {
        note('snare',t+.009,.21*vel,.065,rand(1450,2200),'noise',.008);
        note('snare',t+.009,.07*vel,.036,182);
      }
      if(i%2===0||Math.random()>.15)
        note('hats',t+rand(-.005,.006),vel*(i%2?.038:.068),i===7?.068:.024,rand(5700,8200),'noise',.002);
    }
    let step=0,next=ctx.currentTime+.07,beat=0;
    function pump() {
      if(stopped||ctx.state!=='running') return;
      const m=data.audio.music,now=ctx.currentTime;
      // Recover the grid after suspension without emitting a backlog of hits.
      if(now-next>10) {
        const bars=Math.floor((now-next)/(240/m.bpm));
        step+=bars*8;
        next+=bars*240/m.bpm;
      }
      while(next<now+.32) {
        if(!(step%2)) beat=60/m.bpm;
        if(!(step%8)) advance(step/8,m);
        const t=next+(step%2?beat*(m.swing/100-.5):0)+rand(-.007,.009);
        if(t>now+.006) play(step,t,beat);
        next+=beat/2;
        step++;
      }
    }
    function safePump() {
      try {pump();} catch {stop();warn('Music stopped after an audio scheduling error.');}
    }
    const job=setInterval(safePump,35);
    function stop() {
      if(stopped) return;
      stopped=true;
      clearInterval(job);
      for(const s of Object.values(strips)) target(s.input.gain,0,.018);
      for(const o of lfos) {o.stop();o.disconnect();}
      for(const node of live) try {node.stop(ctx.currentTime+.16);} catch {}
      cleanup();
    }
    return {stop,pump:safePump,update(m,tau) {
      for(const id of instruments) {
        const part=m.parts[id];
        strips[id].update(part.muted?0:part.gain,tau);
      }
      safePump();
    }};
  }
  function noise(kind) {
    if (buffers.has(kind)) return buffers.get(kind);
    const rate=ctx.sampleRate;
    const buffer=ctx.createBuffer(2,Math.floor(rate*(kind==='pink'?17:13)),rate);
    for (let ch=0;ch<2;ch++) {
      const a=buffer.getChannelData(ch);
      let b=0,x=0,y=0,z=0;
      for (let i=0;i<a.length;i++) {
        const w=2*Math.random()-1;
        if (kind==='brown') {
          b=.997*b+.035*w;
          a[i]=b;
        } else if (kind==='pink') {
          x=.99765*x+.099046*w;
          y=.963*y+.2965164*w;
          z=.57*z+1.0526913*w;
          a[i]=.14*(x+y+z+.1848*w);
        } else a[i]=w;
      }
      // Crossfade the tail into the first 80 ms and loop past that prefix.
      const n=Math.floor(rate*.08);
      for(let i=0;i<n;i++) a[a.length-n+i]=a[a.length-n+i]*(1-i/n)+a[i]*i/n;
    }
    buffers.set(kind,buffer);
    return buffer;
  }
  function voice(id) {
    const channel=strip(id),out=channel.input,sources=new Set();
    let retiring=false;
    let timeout, intensity=.5, tune=()=>{};
    function start(node,dest,when=ctx.currentTime) {
      node.connect(dest);
      sources.add(node);
      node.onended=()=>{sources.delete(node);node.disconnect();if(retiring&&!sources.size) channel.disconnect();};
      node.start(when);
      return node;
    }
    function osc(hz,dest,level,type='sine') {
      const o=source('tone');
      o.type=type;
      o.frequency.value=hz;
      return start(o,gain(dest,level));
    }
    function bed(kind,dest,level) {
      const s=source('noise');
      s.buffer=noise(kind);
      s.loop=true;
      s.loopStart=.08;
      return start(s,gain(dest,level));
    }
    function filter(type,hz,q,dest=out) {
      const f=ctx.createBiquadFilter();
      f.type=type;
      f.frequency.value=hz;
      f.Q.value=q;
      f.connect(dest);
      return f;
    }
    function patter(fire) {
      const white=noise('white');
      let next=ctx.currentTime;
      function schedule() {
        if(retiring || !ctx) return;
        next=Math.max(next,ctx.currentTime+.005);
        while(next<ctx.currentTime+.35) {
          const t=next, r=Math.random();
          const pan=ctx.createStereoPanner();
          pan.pan.value=Math.random()*1.6-.8;
          pan.connect(out);
          const f=filter('bandpass',fire?600+4200*r:750+1650*r,fire?1.3:4,pan);
          const env=gain(f,0), s=source('noise');
          s.buffer=white;
          target(env.gain,(fire?.45:.14)*(.25+Math.random())*(.3+intensity),.001,t);
          target(env.gain,0,fire?.003+.009*r:.014+.018*r,t+.003);
          target(f.frequency,f.frequency.value*.63,.025,t);
          s.connect(env);
          sources.add(s);
          s.onended=()=>{sources.delete(s);s.disconnect();env.disconnect();f.disconnect();pan.disconnect();if(retiring&&!sources.size) channel.disconnect();};
          s.start(t,Math.random()*10);
          s.stop(t+.25);
          next+=.014-Math.log(1-Math.random())/(fire?.6+4*intensity:6+22*intensity);
        }
        timeout=setTimeout(schedule,150);
      }
      schedule();
    }
    if (id==='brown') {
      const f=filter('lowpass',600,-3);
      bed('brown',filter('highpass',24,-3,f),.92);
      tune=v=>target(f.frequency,160*12**v);
    } else if (id==='rain') {
      const air=filter('lowpass',3800,-4);
      bed('pink',filter('highpass',240,-3,air),.74);
      const swells=gain(filter('bandpass',920,.7),.52);
      bed('pink',swells,1);
      osc(.123,swells.gain,.13);
      osc(.047,swells.gain,.11);
      patter(false);
      tune=v=>target(air.frequency,1800+4600*v);
    } else if (id==='drone') {
      const f=filter('lowpass',520,-3);
      for(const [hz,level] of [[110,.14],[110.23,.09],[164.81,.085],[165.12,.05],[220,.055],[219.65,.04]])
        osc(hz,f,level,'triangle');
      osc(.058,f.frequency,105);
      tune=v=>target(f.frequency,230+930*v,.16);
    } else if (id==='beats') {
      const pair=[-1,1].map(side=>{
        const pan=ctx.createStereoPanner();
        pan.pan.value=side;
        pan.connect(out);
        return osc(200+side*5,pan,.18);
      });
      tune=v=>pair.forEach((o,i)=>target(o.frequency,200+(i-.5)*v,.08));
    } else if (id==='fire') {
      bed('brown',filter('bandpass',105,.82),.95);
      bed('pink',filter('bandpass',350,.68),.31);
      patter(true);
    } else {
      const f=filter('bandpass',600,1.6);
      bed('white',f,1.48);
      osc(.064,f.frequency,145);
      osc(.103,f.frequency,83);
      tune=v=>target(f.frequency,330+730*v,.22);
    }
    return {
      update(c,tau) { intensity=c.tone; tune(c.tone); channel.update(c.volume,tau); },
      dispose(tau) {
        retiring=true;
        clearTimeout(timeout);
        target(out.gain,0,tau);
        for(const s of sources) {
          try { s.stop(ctx.currentTime+tau*8); } catch {}
        }
        if(!sources.size) channel.disconnect();
      }
    };
  }
  function renderAudio(tau=.045) {
    if (!ctx||!rack) return;
    try { applyAudio(tau); } catch { warn('Unable to apply an audio setting.'); }
  }
  function applyAudio(tau) {
    const a=data.audio;
    rack.update(a.rack);
    if(a.music.enabled) {
      if(!transport) {
        noise('white');
        transport=createTransport();
      }
      transport.update(a.music,tau);
    } else if(transport) { transport.stop();transport=null; }
    target(master.gain,a.muted?0:a.master);
    target(bus.gain,a.fade&&state==='paused'?0:1,.25);
    for(const id of channels) {
      const c=a.mix[id];
      if(c.enabled) {
        if(!voices.has(id)) voices.set(id,voice(id));
        voices.get(id).update(c,tau);
      } else {
        voices.get(id)?.dispose(tau);
        voices.delete(id);
      }
    }
  }
  async function unlockAudio(event) {
    if(exiting) {
      // A cancelled navigation may have fired beforeunload without pagehide.
      if(pageHidden || !event?.isTrusted) return;
      exiting=false;
    }
    let opening;
    try {
      if(!ctx) {
        ctx=new (window.AudioContext||window.webkitAudioContext)();
        try { rack=createRack(); }
        catch(error) {
          closeGraph();
          throw error;
        }
        renderAudio();
      }
      opening=ctx;
      if(opening.state!=='running') await opening.resume();
    } catch {
      if(!exiting&&(!opening||opening===ctx)) warn('Audio unavailable. Enable sound in your browser.');
    }
  }
  function chime(gentle=false) {
    try {
    if(!ctx||ctx.state!=='running') return;
    (gentle?[440,554.37]:[523.25,659.25,783.99]).forEach((hz,i)=>{
      const t=ctx.currentTime+i*.13, env=gain(rack.input,0), o=source('tone');
      o.frequency.value=hz;
      o.connect(env);
      target(env.gain,gentle?.055:.135,.009,t);
      target(env.gain,0,.21,t+.045);
      o.onended=()=>{o.disconnect();env.disconnect();};
      o.start(t);
      o.stop(t+2);
    });
    } catch {warn('Chime unavailable.');}
  }
  const scenes=()=>[...presets,...data.scenes].map(({name},i)=>({name,builtin:i<presets.length}));
  function audioChanged(tau,replace=false) {
    persist(replace);
    renderAudio(tau);
    emit('audio:change',copy(data.audio));
  }
  function setAudio(patch,tau=.045) {
    const a={...data.audio,...patch};
    validateAudio(a);
    check(range(tau,.001,2));
    data.audio=copy(a);
    audioChanged(tau);
  }
  function setChannel(id,patch) {
    check(channels.includes(id));
    setAudio({mix:{...data.audio.mix,[id]:{...data.audio.mix[id],...patch}}});
  }
  function saveScene(name) {
    name=name.trim();
    check(title(name,60)&&!scenes().some(p=>p.name===name),'Choose a unique scene name.');
    const {mix,music,positions,rack}=data.audio;
    data.scenes.push(copy({name,mix,music,positions,rack}));
    audioChanged();
  }
  function loadScene(name) { setAudio(scenePatch(name),.18); }
  function deleteScene(name) {
    const i=data.scenes.findIndex(p=>p.name===name);
    check(i>=0,'Only custom scenes can be deleted.');
    check(!data.rules.some(r=>r.scene===name),'Remove the linked rule first.');
    data.scenes.splice(i,1);
    audioChanged();
  }

  // Rules are declarative. Each trigger owns one optional scene, music
  // switch and tempo. Resuming a paused phase preserves manual edits.
  function setRule(trigger,patch) {
    const rule={trigger,scene:null,music:null,bpm:null,...patch};
    check(rule.trigger===trigger);
    validateRule(rule,new Set(scenes().map(s=>s.name)));
    data.rules=data.rules.filter(r=>r.trigger!==trigger).concat(rule);
    persist();
    emit('rules:change',copy(data.rules));
  }
  function removeRule(trigger) {
    data.rules=data.rules.filter(r=>r.trigger!==trigger);
    persist();
    emit('rules:change',copy(data.rules));
  }
  function scenePatch(name) {
    const p=[...presets,...data.scenes].find(s=>s.name===name);
    check(p,'Unknown scene');
    const {name:_,...patch}=p;
    return copy(patch);
  }
  function automate(m) {
    const trigger=m.endsWith('Break')?'break':m;
    const r=data.rules.find(r=>r.trigger===trigger);
    if(!r) return;
    const patch=r.scene?scenePatch(r.scene):{};
    patch.music={...(patch.music??data.audio.music)};
    if(r.music!==null) patch.music.enabled=r.music;
    if(r.bpm!==null) patch.music.bpm=r.bpm;
    setAudio(patch,.24);
    emit('rules:run',copy(r));
  }
  const rules=Object.freeze({list:()=>copy(data.rules),set:setRule,remove:removeRule});
  const registry=new Map();
  function register(id,label,run) {
    check(title(id)&&title(label)&&typeof run==='function'&&!registry.has(id)&&!id.startsWith('scene:'));
    registry.set(id,{id,label,run});
    return ()=>registry.delete(id);
  }
  function entries() {
    return [...registry.values(),...scenes().map(({name})=>({
      id:'scene:'+name,label:'Load scene '+name,run:()=>loadScene(name)
    }))];
  }
  function search(query='') {
    const q=query.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    function cost(label) {
      const str=label.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      let prev=-1,score=0;
      for(const c of q) {
        const i=str.indexOf(c,prev+1);
        if(i<0) return Infinity;
        score+=i-prev-1+(i===prev+1?0:3);
        prev=i;
      }
      return score;
    }
    return entries().map(({id,label})=>{
      const words=label.split(' ');
      const verb=words.shift();
      const score=Math.min(cost(id),cost(label),cost(words.join(' ')+verb)+2);
      return {id,label,score};
    })
      .filter(c=>Number.isFinite(c.score)).sort((a,b)=>a.score-b.score);
  }
  function execute(id) {
    const cmd=entries().find(c=>c.id===id);
    check(cmd,'Unknown command');
    return cmd.run();
  }
  const commands=Object.freeze({register,search,execute});
  register('timer.start','Start or resume timer',start);
  register('timer.pause','Pause timer',pause);
  register('timer.reset','Reset timer',()=>reset());
  register('timer.finish','Finish stopwatch',finish);
  for(const m of modes) register('mode.'+m,'Select '+m,()=>reset(m));
  register('audio.mute','Toggle master mute',()=>setAudio({muted:!data.audio.muted}));
  register('music.toggle','Toggle lo-fi music',()=>setMusic({enabled:!data.audio.music.enabled}));
  register('strict.toggle','Toggle strict mode',()=>configure({strict:!data.settings.strict}));
  for(const id of channels) register('channel.'+id,'Toggle '+id,()=>setChannel(id,{enabled:!data.audio.mix[id].enabled}));
  // Blur and hidden describe one absence until both conditions clear.
  let away=false, pendingNudge=false, audit;
  const focusing=()=>mode==='focus'||mode==='stopwatch';
  function freshAudit() {
    audit={since:null,flagged:false,awayMs:0,switches:0,distractions:[],spans:[],started:null};
  }
  function depart(t) {
    if(audit.since!==null||state!=='running'||!focusing()) return;
    audit.since=t;
    audit.flagged=false;
    audit.switches++;
  }
  function beginSpan(t) {
    audit.started=t;
    if(away) depart(t);
  }
  function endAbsence(t) {
    if(audit.since!==null) audit.awayMs+=Math.max(0,t-audit.since);
    audit.since=null;
  }
  function endSpan(t) {
    endAbsence(t);
    if(audit.started!==null&&t>audit.started) audit.spans.push([audit.started,t]);
    audit.started=null;
  }
  function metrics(now,ms) {
    const extra=audit.since===null?0:Math.max(0,now-audit.since);
    const awayMs=Math.min(ms,audit.awayMs+extra);
    // Percentage present minus two points per departure, capped at 20 points.
    const integrity=Math.max(0,Math.round(100*(1-awayMs/Math.max(1,ms))-Math.min(20,2*audit.switches)));
    return {integrity,awayMs,switches:audit.switches};
  }
  function presence(isAway) {
    const now=Date.now();
    sync(now);
    if(away===isAway) return;
    away=isAway;
    if(away) depart(now);
    else {
      endAbsence(now);
      if(pendingNudge) {
        pendingNudge=false;
        chime(true);
      }
    }
    tick(now);
  }
  function enforce(until) {
    const s=data.settings;
    if(!s.strict||audit.since===null||audit.flagged||state!=='running') return;
    const timestamp=audit.since+s.threshold*1000;
    if(until<=timestamp) return;
    audit.flagged=true;
    const event={timestamp,paused:s.autoPause};
    audit.distractions.push(event);
    pendingNudge||=s.nudge;
    if(s.autoPause) {
      endSpan(timestamp);
      held=Math.max(0,timestamp-anchor);
      state='paused';
      renderAudio();
    }
    emit('focus:distraction',{...event});
  }
  // Anchor is the real start time adjusted for accumulated pauses.
  let mode='focus', state='idle', anchor=0, held=0, duration=lengthOf(mode);
  function lengthOf(m) { return m==='stopwatch'?null:Math.round(data.settings[m]*60000); }
  function timer(now=Date.now()) {
    const elapsed=state==='running'?Math.max(0,now-anchor):held;
    return {mode,state,duration,elapsed,...metrics(now,elapsed),remaining:duration===null?null:Math.max(0,duration-elapsed),cycle:data.cycle};
  }
  function interval(m,start=null) {
    mode=m;
    duration=lengthOf(m);
    held=0;
    state=start===null?'idle':'running';
    anchor=start??0;
    freshAudit();
    if(start!==null) beginSpan(start);
  }
  function record(timestamp,ms) {
    const task=data.tasks[data.active];
    const entry={timestamp,duration:ms,mode,task:task?.title??null};
    if(mode==='focus'||mode==='stopwatch') {
      endSpan(timestamp);
      Object.assign(entry,metrics(timestamp,ms),{
        distractions:audit.distractions,spans:audit.spans,category:task?.category??'General',tags:task?.tags??[]
      });
      data.sessions.push(entry);
      if(task&&mode==='focus') task.count++;
    } else entry.task=null;
    return copy(entry);
  }
  function alertEnd(last) {
    if(data.settings.chime) chime();
    try {
      if(data.settings.notify&&Notification.permission==='granted')
        new Notification('Interval complete',{body:last.mode+' finished',tag:'focus-timer'});
    } catch {}
  }
  async function requestNotifications() {
    try {
      if(Notification.permission==='granted') return true;
      if(Notification.permission==='default'&&await Notification.requestPermission()==='granted') return true;
    } catch {}
    warn('Desktop notifications are unavailable or blocked.');
    return false;
  }
  function tick(now=Date.now()) { emit('timer:tick',timer(now)); }
  function changed() {
    renderAudio();
    emit('timer:modeChange',timer());
    tick();
  }
  function sync(now=Date.now()) {
    const completed=[];
    while(state==='running') {
      enforce(duration===null?now:Math.min(now,anchor+duration));
      if(state!=='running'||duration===null||now<anchor+duration) break;
      const end=anchor+duration;
      rollover(end);
      const entry=record(end,duration);
      let next='focus';
      if(mode==='focus') {
        data.cycle=(data.cycle+1)%data.settings.every;
        next=data.cycle===0?'longBreak':'shortBreak';
      }
      interval(next,data.settings.auto?end:null);
      completed.push([entry,timer(end)]);
      if(data.settings.auto) automate(next);
    }
    if(rollover(now)||completed.length) {
      persist();
      announceTasks();
      announceStats();
      for(const [entry,snapshot] of completed) {
        emit('timer:complete',entry);
        emit('timer:modeChange',snapshot);
      }
      if(completed.length) alertEnd(completed.at(-1)[0]);
    }
    tick(now);
    return completed.length;
  }
  function start() {
    const now=Date.now();
    if(sync(now)||state==='running') return;
    const first=state==='idle';
    anchor=now-held;
    state='running';
    beginSpan(now);
    renderAudio();
    if(first) automate(mode);
    tick(now);
  }
  function pause() {
    const now=Date.now();
    sync(now);
    if(state!=='running') return;
    endSpan(now);
    held=Math.max(0,now-anchor);
    state='paused';
    renderAudio();
    tick(now);
  }
  function reset(m=mode) {
    check(modes.includes(m));
    sync();
    pendingNudge=false;
    interval(m);
    changed();
  }
  function finish() {
    const now=Date.now();
    sync(now);
    const ms=timer(now).elapsed;
    check(mode==='stopwatch'&&ms>0,'Start the stopwatch first.');
    const entry=record(now,ms);
    interval(mode);
    persist();
    announceTasks();
    announceStats();
    emit('timer:complete',entry);
    alertEnd(entry);
    changed();
  }
  function configure(patch) {
    const s={...data.settings,...patch};
    validateSettings(s);
    sync();
    data.settings=s;
    data.cycle%=s.every;
    if(state==='idle') duration=lengthOf(mode);
    persist();
    tick();
  }
  function importJSON(raw) {
    const replacement=upgrade(JSON.parse(raw));
    data=replacement;
    pendingNudge=false;
    backend=db?'IndexedDB':'localStorage';
    rollover(Date.now());
    interval('focus');
    audioChanged(.045,true);
    emit('rules:change',copy(data.rules));
    announceTasks();
    announceStats();
    changed();
  }
  function ticker() {
    let worker,url,fallback=false,intervalId;
    function revoke() {
      try { if(url) URL.revokeObjectURL(url); } catch {}
      url=null;
    }
    function backup() {
      if(fallback) return;
      fallback=true;
      try { worker?.terminate(); } catch {}
      revoke();
      intervalId=setInterval(()=>sync(),250);
    }
    try {
      url=URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),250)'],{type:'text/javascript'}));
      worker=new Worker(url);
      worker.onerror=e=>{e.preventDefault();backup();};
      worker.onmessage=()=>{revoke();transport?.pump();sync();};
    } catch { backup(); }
    return ()=>{
      fallback=true;
      clearInterval(intervalId);
      release(()=>worker?.terminate());
      revoke();
    };
  }
  // A hidden tab is still a listening session. Only navigation tears it down.
  let pageHidden=false,stopTicker;
  function leavePage(event) {
    teardownMedia();
    if(event.type==='beforeunload') return;
    pageHidden=true;
    stopTicker?.();
    stopTicker=null;
  }
  window.addEventListener('beforeunload',leavePage,{capture:true});
  window.addEventListener('pagehide',leavePage,{capture:true});
  // Chromium can disallow legacy unload registration entirely.
  const policy=document.permissionsPolicy??document.featurePolicy;
  if(!policy?.features?.().includes('unload') || policy.allowsFeature('unload')) {
    window.addEventListener('unload',leavePage,{capture:true});
  }
  window.addEventListener('pageshow',()=>{
    if(!pageHidden)return;
    pageHidden=exiting=false;
    ready.then(()=>{if(!pageHidden)stopTicker??=ticker();});
  });
  freshAudit();
  const ready=restore().then(()=>{
    interval('focus');
    sync();
    if(!pageHidden)stopTicker=ticker();
  });
  // Await ready before the first read/write. flush() waits for the latest commit.
  const storage=Object.freeze({backend:()=>backend,flush:()=>pending});
  function stopPlayback() {
    if(exiting) return;
    try { teardownMedia(); }
    finally { exiting=false; } // The tray can start a new session without navigation.
  }
  const audio=Object.assign(()=>copy(data.audio),{stopPlayback,getFrequencyData,setPosition,setRack,setPart,setMusic,
    sampleRate:()=>ctx?.sampleRate??0});
  const music=Object.freeze({configure:setMusic,setPart,moods:[...moods],keys:[...tonics],
    start:()=>setMusic({enabled:true}),stop:()=>setMusic({enabled:false})});
  /**
   * Await AppEngine.ready before using the engine. No DOM dependencies.
   * audio() snapshots the graph settings. audio.setPosition(track,{x,y,z})
   * enables HRTF. Pass {spatial:false} for stereo. audio.setRack(patch)
   * takes gain in dB, frequency in Hz, wet and drive in [0,1].
   * audio.getFrequencyData([Uint8Array]) returns 1024 bins by default.
   * music.configure({enabled,bpm,key,mood,swing}) uses 50% for straight eighths.
   * music.setPart(id,{gain,muted}) targets piano, bass, kick, snare or hats.
   * presence(true) marks absence. Strict settings use threshold in seconds.
   * addTask(title,{category,tags,estimate}), updateTask(index,patch).
   * analytics.report() includes hourly, rolling, heatmap and category arrays.
   * rules.set('focus',{scene:'Deep Work',music:true,bpm:72}) replaces one
   * trigger. Other triggers are 'break' and 'stopwatch'. Null means keep.
   * commands.register(id,label,fn) returns an unregister function.
   * commands.search(query) returns ranked {id,label,score} for execute(id).
   * focus:distraction -> {timestamp,paused}, rules:change -> rules list,
   * rules:run -> rule. exportCSV(true) includes all records.
   * on(event, callback) returns an unsubscribe function. Payloads:
   * timer:tick / timer:modeChange -> timer snapshot (all times in ms)
   * timer:complete -> {timestamp,duration,mode,task} including breaks
   * tasks:change / stats:change / audio:change -> respective snapshots
   * warning -> string. All snapshots are detached from internal state.
   */
  return Object.freeze({
    ready,storage,analytics,rules,commands,audio,music,presence,updateTask,
    on,timer,stats,tasks,scenes,settings:()=>copy(data.settings),
    history:()=>copy(data.sessions),
    // start resumes, reset([mode]) discards progress, finish logs stopwatch only.
    start,pause,toggle:()=>state==='running'?pause():start(),reset,setMode:reset,finish,
    refresh:()=>sync(),configure, // partial settings, durations in minutes
    unlockAudio,requestNotifications, // invoke from a user gesture
    setAudio,setChannel, // partial audio patch or (id,{enabled,volume,tone}); beats tone in Hz
    saveScene,loadScene,deleteScene, // by unique name
    addTask,selectTask,toggleTask, // zero-based index, null clears selection
    resetDay:()=>{editTasks(()=>clearDay(dateKey()));tick();},
    exportJSON,exportCSV,importJSON // replaces saved data and resets timer
  });
})();
