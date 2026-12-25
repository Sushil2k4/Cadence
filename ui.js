'use strict';
(async () => {
  const app=window.AppEngine, $=id=>document.getElementById(id);
  let timeout;
  const message=s=>{
    clearTimeout(timeout);
    $('status').textContent=s;
    timeout=setTimeout(()=>$('status').textContent='',4800);
  };
  const icon=id=>'<svg class="ico" aria-hidden="true"><use href="#i-'+id+'"/></svg>';
  const make=(tag,cls='',text='')=>{
    const el=document.createElement(tag);
    el.className=cls;el.textContent=text;
    return el;
  };
  const all=selector=>[...document.querySelectorAll(selector)];
  const put=(id,text)=>{if($(id).textContent!==text) $(id).textContent=text;};
  const pressed=(el,value)=>el.setAttribute('aria-pressed',String(value));
  const percent=n=>Math.round(n*100)+'%';
  const pad=n=>String(n).padStart(2,'0');
  const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
  const names={focus:'Focus',shortBreak:'Short break',longBreak:'Long break',stopwatch:'Stopwatch'};
  const tracks={brown:'Brown noise',rain:'Rain',drone:'Drone',beats:'Binaural',fire:'Fireplace',wind:'Wind',piano:'Piano',bass:'Bass',kick:'Kick',snare:'Snare',hats:'Hats'};
  const paletteColor=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  const sliders=()=>all('input[type=range]').forEach(el=>el.style.setProperty('--pct',percent((el.value-el.min)/(el.max-el.min))));

  app.on('warning',message);
  await app.ready;
  $('loading').remove();
  document.body.inert=false;
  $('backend').textContent='Storage: '+app.storage.backend();
  const run=fn=>{try { fn(); } catch(e) { const out=document.querySelector('dialog[open] .error'); if(out) out.textContent=e.message;else message(e.message); }};
  const button=(id,fn)=>$(id).onclick=()=>run(fn);
  function form(id,fn) {
    $(id).onsubmit=e=>{e.preventDefault();run(()=>fn(e.target.elements));};
  }
  function control(type,name,fn) {
    const el=document.createElement('input');
    el.type=type;
    el.setAttribute('aria-label',name);
    if(type==='range') {el.min=0;el.max=1;el.step=.01;}
    el.oninput=()=>run(()=>fn(el));
    return el;
  }

  for(const el of all('[data-close]')) el.onclick=()=>el.closest('dialog').close();
  for(const el of all('dialog')) el.addEventListener('click',e=>{
    if(e.target!==el) return;
    const r=el.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) el.close();
  });
  function tab(name) {
    for(const node of all('[data-tab]')) {
      const current=node.dataset.tab===name;
      node.setAttribute('aria-current',String(current));
      $(node.dataset.tab).hidden=!current;
    }
    window.scrollTo(0,0);
    if(name==='studio') drawRadar();
    updateSpectrum();
  }
  for(const node of all('[data-tab],[data-go]')) node.onclick=()=>tab(node.dataset.tab||node.dataset.go);
  for(const view of ['focus','studio','analytics'])
    app.commands.register('view.'+view,'Open '+(view==='studio'?'Sound Studio':cap(view)),()=>tab(view));
  // The scale is fixed. Only the progress stroke and its marker move.
  $('ticks').innerHTML=Array.from({length:120},(_,index)=>{
    const major=index%10===0, length=major?13:index%2===0?8:4;
    return '<path transform="rotate('+index*3+' 200 200)" d="M200 5v'+length+'" class="'+(major?'major':'minor')+'"/>';
  }).join('');
  function dots(count,current,active=false) {
    return Array.from({length:Math.min(count,12)},(_,i)=>'<i class="'+(i<current?'past':active&&i===current?'current':'')+'"></i>').join('');
  }
  let previous='';
  function drawTime(t) {
    const sw=t.mode==='stopwatch', focus=t.mode==='focus', playing=t.state==='running';
    const sec=sw?Math.floor(t.elapsed/1000):Math.ceil(t.remaining/1000);
    const time=pad(Math.floor(sec/60))+':'+pad(sec%60);
    if($('clock').value!==time) $('clock').value=time;
    const title=time+' | '+names[t.mode]+' | '+t.state+' · Cadence';
    if(document.title!==title) document.title=title;
    const portion=sw?(t.elapsed%60000)/60000:t.remaining/t.duration;
    $('progress').style.strokeDashoffset=1-portion;
    $('handle').setAttribute('transform','rotate('+360*portion+' 200 200)');
    put('score',t.integrity+'%');
    const absence=t.switches+(t.switches===1?' absence':' absences')+' · '+Math.floor(t.awayMs/1000)+' seconds away';
    put('absence',absence);
    $('integrity').title='Focus integrity · '+absence;
    $('finish').disabled=!t.elapsed;
    const total=app.settings().every;
    const key=[t.mode,t.state,t.cycle,total,time.length].join();
    if(key===previous) return;
    previous=key;
    $('clock').style.fontSize=Math.min(24,122/time.length)+'cqw';

    for(const el of all('.modes button')) pressed(el,el.dataset.mode===t.mode);
    $('play').innerHTML=icon(playing?'pause':'play')+(playing?'Pause':t.state==='paused'?'Resume':focus?'Start focus':sw?'Start':'Start break');
    $('skip').hidden=sw;
    $('finish').hidden=!sw;
    $('skip').title=focus?'Skip to break':'Skip to focus';
    $('skip').setAttribute('aria-label',$('skip').title);
    put('phase',t.state==='paused'?'Paused':focus?'Focus session':names[t.mode]);
    put('cycle',sw?'Free focus':focus?'Session '+(1+t.cycle)+' of '+total:'Recovery time');
    $('pips').innerHTML=focus&&total<=12?dots(total,t.cycle,true):'';
  }
  function changeMode(mode) {
    const t=app.timer();
    if(t.mode===mode)return;
    if(t.state==='idle'||confirm('Discard this interval and switch to '+names[mode]+'?')) app.setMode(mode);
  }
  for(const el of all('.modes button')) el.onclick=()=>changeMode(el.dataset.mode);
  button('skip',()=>changeMode(app.timer().mode==='focus'?'shortBreak':'focus'));
  function settings() {
    drawSettings();
    $('drawer').showModal();
  }
  button('settingsButton',settings);
  button('integrity',settings);
  app.commands.register('view.settings','Open settings',settings);
  function drawSettings() {
    for(const [k,v] of Object.entries(app.settings())) {
      const el=$('settings').elements[k];
      if(el.type==='checkbox') el.checked=v;
      else el.value=v;
    }
  }
  form('settings',f=>{
    const patch={};
    for(const k of Object.keys(app.settings()))
      patch[k]=f[k].type==='checkbox'?f[k].checked:f[k].valueAsNumber;
    app.configure(patch);
    $('drawer').close();
    message('Settings saved.');
    if(patch.notify) app.requestNotifications();
  });
  button('play',app.toggle);
  button('reset',()=>app.reset());
  button('finish',app.finish);

  function drawTasks({items,active}) {
    const root=$('tasks');
    root.replaceChildren();
    root.hidden=!items.length;
    $('empty').hidden=!!items.length;
    $('addOpen').hidden=items.length>=3;
    put('taskCount',items.length+' / 3');
    items.forEach((t,i)=>{
      const row=make('div','task row'+(active===i?' active':'')+(t.done?' done':''));
      const done=control('checkbox','Complete '+t.title,()=>app.toggleTask(i));
      done.checked=t.done;
      const select=make('button','selectTask grow');
      select.disabled=t.done;
      pressed(select,i===active);
      select.title=(i===active?'Unlink ':'Select ')+t.title+' '+t.tags.map(tag=>'#'+tag).join(' ');
      select.onclick=()=>app.selectTask(i===active?null:i);
      const meta=make('span','flex');
      const progress=make('span','dots');
      if(t.estimate<=8)progress.innerHTML=dots(t.estimate,t.count);
      meta.append(make('span','tag ellipsis',t.category),progress,make('small','',t.count+'/'+t.estimate));
      select.append(make('span','title',t.title),meta);
      const edit=make('button','icon');
      edit.innerHTML=icon('edit');
      edit.title='Edit '+t.title;
      edit.onclick=()=>openTask(i);
      row.append(done,select,edit);
      root.append(row);
    });
  }
  let editing=null;
  function openTask(i=null) {
    editing=i;
    const t=app.tasks().items[i],f=$('add').elements;
    $('add').reset();
    $('add').querySelector('.error').textContent='';
    if(t) {
      f.task.value=t.title; f.category.value=t.category;
      f.estimate.value=t.estimate; f.tags.value=t.tags.join(', ');
    }
    put('taskHeading',t?'Edit task':'Add task');
    put('taskSubmit',t?'Save changes':'Add task');
    $('taskDialog').showModal();
    f.task.focus();
  }
  button('addOpen',()=>openTask());
  form('add',f=>{
    const options={category:f.category.value.trim(),estimate:f.estimate.valueAsNumber,tags:f.tags.value.split(',').map(v=>v.trim()).filter(Boolean)};
    if(editing===null)app.addTask(f.task.value,options);
    else app.updateTask(editing,{...options,title:f.task.value.trim()});
    $('taskDialog').close();
  });
  button('day',()=>{if(confirm('Clear today’s tasks and cycle count? Session history will be kept.')) app.resetDay();});
  const bindings=[];
  function field(root,name,get,set,spec) {
    const wrap=document.createElement('label');
    const el=document.createElement(Array.isArray(spec)&&typeof spec[0]==='string'?'select':'input');
    wrap.append(make('span','',name),el);
    root.append(wrap);
    const numeric=spec&&el.tagName==='INPUT';
    el.setAttribute('aria-label',(root.classList.contains('strip')?root.firstChild.textContent+' ':'')+(name||'gain'));
    if(numeric) {
      el.type='range';
      [el.min,el.max,el.step]=spec;
    } else if(spec) for(const value of spec) el.add(new Option(value,value));
    else el.type='checkbox';
    const out=document.createElement('output');
    if(numeric) wrap.append(out,' ');
    el.oninput=()=>run(()=>set(numeric?el.valueAsNumber:spec?el.value:el.checked));
    bindings.push(a=>{
      const value=get(a);
      if(spec) el.value=value;
      else el.checked=value;
      if(numeric) out.value=spec[1]===1?percent(value):value;
    });
  }
  function line(root,id) {
    const p=make('div','strip stack');
    p.append(make('h3','',cap(id)));
    $(root).append(p);
    return p;
  }
  for(const [key,label,spec] of [['enabled','Music'],['bpm','BPM',[60,95,1]],
    ['mood','Mood',app.music.moods],['key','Key',app.music.keys],['swing','Swing %',[50,75,1]]])
    field($('music'),label,a=>a.music[key],v=>app.music.configure({[key]:v}),spec);
  for(const id of Object.keys(app.audio().music.parts)) {
    const p=line('parts',id);
    field(p,'Mute',a=>a.music.parts[id].muted,muted=>app.music.setPart(id,{muted}));
    field(p,'',a=>a.music.parts[id].gain,gain=>app.music.setPart(id,{gain}),[0,1,.01]);
  }

  let selected='rain',drag=null;
  const radar=$('radar'),trackButtons={};
  const point=(p)=>[205+p.x*17,205+p.z*17];
  function drawRadar(a=app.audio()) {
    if($('studio').hidden)return;
    const ctx=radar.getContext('2d');
    const scale=Math.min(3,window.devicePixelRatio||1);
    radar.width=radar.height=Math.round(410*scale);
    ctx.scale(scale,scale);
    function circle(x,y,r,fill,stroke) {
      ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
    }
    circle(205,205,170,'#141516');
    for(let i=1;i<=5;i++)circle(205,205,i*34,null,'#3c3e40');
    ctx.strokeStyle='#555658';ctx.setLineDash([4,5]);ctx.beginPath();
    ctx.moveTo(35,205);ctx.lineTo(375,205);ctx.moveTo(205,35);ctx.lineTo(205,375);ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle='#adaeb0';ctx.font='12px system-ui';ctx.textAlign='center';
    for(const [s,x,y] of [['FRONT',205,18],['BACK',205,398],['L',15,209],['R',395,209]])ctx.fillText(s,x,y);
    circle(205,205,13,'#242527','#cdcdce');
    circle(191,205,3,'#cdcdce');circle(219,205,3,'#cdcdce');
    ctx.beginPath();ctx.moveTo(200,193);ctx.lineTo(205,185);ctx.lineTo(210,193);ctx.fill();
    const ordered=Object.keys(tracks).filter(id=>id!==selected&&a.positions[id].spatial).concat(selected);
    for(const id of ordered) {
      const [x,y]=point(a.positions[id]),active=id===selected;
      const color=active?paletteColor:'#c3c4c5';
      if(active) {
        circle(x,y,16,color+'25',color);
        ctx.fillStyle=color;
        ctx.fillText(tracks[id],x,y<50?y+32:y-23);
      }
      circle(x,y,active?9:7,color,'#111213');
    }
  }
  function selectTrack(id) {
    selected=id;
    drawAudio(app.audio());
  }
  for(const id of Object.keys(tracks)) {
    const b=make('button');
    b.append(make('i'),tracks[id]);
    b.onclick=()=>selectTrack(id);
    $('positions').append(b);
    trackButtons[id]=b;
  }
  for(const [key,name] of [['spatial','3D enabled'],['x','X · right'],['z','Z · back'],['y','Y · up']])
    field($('axis'),name,a=>a.positions[selected][key],
      v=>app.audio.setPosition(selected,{[key]:v}),key==='spatial'?null:[-10,10,.1]);
  function locationOnRadar(e) {
    const r=radar.getBoundingClientRect();
    return [(e.clientX-r.left)*410/r.width,(e.clientY-r.top)*410/r.height];
  }
  function moveTrack(e) {
    if(drag!==e.pointerId)return;
    const [x,z]=locationOnRadar(e).map(n=>Math.max(-10,Math.min(10,Math.round((n-205)/1.7)/10)));
    const p=app.audio().positions[selected];
    if(x!==p.x||z!==p.z||!p.spatial) app.audio.setPosition(selected,{x,z});
  }
  radar.onpointerdown=e=>{
    if(drag!==null)return;
    const [x,y]=locationOnRadar(e),a=app.audio();
    const hit=[selected,...Object.keys(tracks)].find(id=>{
      const [u,v]=point(a.positions[id]);
      return (a.positions[id].spatial||id===selected)&&Math.hypot(x-u,y-v)<13;
    });
    drag=e.pointerId;
    radar.setPointerCapture(drag);
    if(hit)selectTrack(hit);else moveTrack(e);
  };
  radar.onpointermove=moveTrack;
  radar.onlostpointercapture=()=>{drag=null;};
  for(const [id,name,min,max,step] of [
    ['low','Low shelf dB',-12,12,.5],['lowHz','Low Hz',40,400,1],
    ['mid','Mid peak dB',-12,12,.5],['midHz','Mid Hz',200,6000,1],['q','Mid Q',.2,8,.1],
    ['high','High shelf dB',-12,12,.5],['highHz','High Hz',2000,16000,1],
    ['wet','Reverb mix',0,1,.01],['drive','Tape drive',0,1,.01]
  ]) field($('rack'),name,a=>a.rack[id],v=>app.audio.setRack({[id]:v}),[min,max,step]);
  form('rule',f=>app.rules.set(f.trigger.value,{
    scene:f.scene.value||null,music:f.music.value?f.music.value==='on':null,bpm:f.bpm.valueAsNumber||null
  }));
  function drawRules(rules) {
    $('rules').replaceChildren();
    for(const r of rules) {
      const li=document.createElement('li'), remove=document.createElement('button');
      remove.textContent='Remove';
      remove.onclick=()=>app.rules.remove(r.trigger);
      li.className='between';
      li.append([cap(r.trigger),r.scene??'Keep scene',r.music===null?'Keep music':r.music?'Start music':'Stop music',r.bpm??'Keep tempo'].join(' / ')+' ',remove);
      $('rules').append(li);
    }
  }
  app.on('rules:change',drawRules);
  drawRules(app.rules.list());

  let cursor=0;
  function highlight(index) {
    const options=all('#results button');
    if(!options.length){$('query').removeAttribute('aria-activedescendant');return;}
    cursor=(index+options.length)%options.length;
    options.forEach((b,i)=>b.setAttribute('aria-selected',String(i===cursor)));
    $('query').setAttribute('aria-activedescendant',options[cursor].id);
    options[cursor].scrollIntoView({block:'nearest'});
  }
  function searchCommands() {
    const results=$('results');
    results.replaceChildren();
    app.commands.search($('query').value).forEach((cmd,i)=>{
      const b=make('button');
      b.id='choice'+i;
      b.setAttribute('role','option');
      b.tabIndex=-1;
      b.innerHTML=icon(({music:'piano',channel:'studio',scene:'mixer',timer:'clock',audio:'volume',strict:'shield',login:'power'})[cmd.id.split('.')[0]]||'command');
      b.append(cmd.label.replace('shortBreak','short break').replace('longBreak','long break'));
      b.onclick=()=>run(()=>{$('commands').close();app.commands.execute(cmd.id);});
      b.onpointermove=()=>{if(cursor!==i)highlight(i);};
      results.append(b);
    });
    if(!results.childElementCount)results.append(make('p','','No matching commands'));
    highlight(0);
  }
  function palette() {
    if(document.querySelector('dialog[open]'))return;
    $('query').value='';
    $('commands').showModal();
    searchCommands();
    $('query').focus();
  }
  button('palette',palette);
  $('query').oninput=searchCommands;
  $('query').onkeydown=e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp') { e.preventDefault();highlight(cursor+(e.key==='ArrowDown'?1:-1)); }
    if(e.key==='Enter') {e.preventDefault();$('results').querySelector('[aria-selected=true]')?.click();}
  };
  const rows={};
  for(const [id,name,toneName] of [
    ['brown','Deep brown noise','Brightness'],['rain','Organic rain','Intensity'],
    ['drone','Warm ambient drone','Brightness'],['beats','Binaural beats','Frequency'],
    ['fire','Fireplace','Crackle'],['wind','Soft wind','Pitch']
  ]) {
    const row=make('div','channel stack');
    const quick=make('button');
    quick.innerHTML=icon(id);
    quick.append(tracks[id]);
    quick.onclick=()=>app.setChannel(id,{enabled:!app.audio().mix[id].enabled});
    $('quick').append(quick);
    const set=patch=>app.setChannel(id,patch);
    const enabled=control('checkbox',name,e=>set({enabled:e.checked}));
    const volume=control('range',name+' volume',e=>set({volume:+e.value}));
    let tone;
    if(id==='beats') {
      tone=document.createElement('select');
      for(const [hz,band] of [[10,'Alpha'],[16,'Beta'],[6,'Theta']])
        tone.add(new Option(band+' '+hz+' Hz',hz));
      tone.onchange=()=>set({tone:+tone.value});
    } else tone=control('range',name+' '+toneName,e=>set({tone:+e.value}));
    const heading=make('div','between'),h=make('h3');
    h.innerHTML=icon(id);
    h.append(name);
    heading.append(h,enabled);
    function channelField(text,el) {
      const l=make('label');
      l.append(make('span','',text),el);
      if(el.type==='range')l.append(make('output'));
      return l;
    }
    rows[id]={enabled,volume,tone,quick};
    row.append(heading,channelField('Volume',volume),channelField(toneName,tone));
    $('channels').append(row);
  }
  const select=$('scenes');
  select.onchange=()=>$('delete').disabled=!!app.scenes().find(s=>s.name===select.value)?.builtin;
  function drawAudio(a) {
    bindings.forEach(draw=>draw(a));
    $('master').value=a.master;
    $('fade').checked=a.fade;
    $('studioMaster').value=a.master;
    for(const id of ['mute','studioMute']) {
      $(id).innerHTML=icon(a.muted?'muted':'volume');
      $(id).title=(a.muted?'Unmute':'Mute')+' (M)';
      $(id).setAttribute('aria-label',$(id).title);
      pressed($(id),a.muted);
    }
    $('volumeVal').value=$('studioVol').value=percent(a.master);
    for(const [id,b] of Object.entries(trackButtons)){
      pressed(b,id===selected);
      b.classList.toggle('placed',a.positions[id].spatial);
    }
    drawRadar(a);
    for(const [id,c] of Object.entries(a.mix)) {
      rows[id].enabled.checked=c.enabled;
      rows[id].volume.value=c.volume;
      rows[id].tone.value=c.tone;
      pressed(rows[id].quick,c.enabled);
      rows[id].volume.nextElementSibling.value=percent(c.volume);
      if(id!=='beats')rows[id].tone.nextElementSibling.value=percent(c.tone);
    }
    const old=select.value, scenes=app.scenes();
    sliders();
    if(scenes.length===select.length&&scenes.every((p,i)=>select.options[i].value===p.name))return;
    const previous=$('ruleScene').value;
    $('ruleScene').replaceChildren(new Option('Keep',''),...scenes.map(p=>new Option(p.name,p.name)));
    if(scenes.some(p=>p.name===previous)) $('ruleScene').value=previous;
    select.replaceChildren(...scenes.map(p=>new Option(p.name,p.name)));
    if(scenes.some(p=>p.name===old)) select.value=old;
    select.onchange();
  }
  const mute=()=>app.setAudio({muted:!app.audio().muted});
  button('mute',mute);
  button('studioMute',mute);
  $('studioMaster').oninput=e=>app.setAudio({master:+e.target.value});
  $('master').oninput=e=>app.setAudio({master:+e.target.value});
  $('fade').onchange=e=>app.setAudio({fade:e.target.checked});
  button('load',()=>app.loadScene(select.value));
  button('delete',()=>app.deleteScene(select.value));
  form('save',f=>{
    app.saveScene(f.scene.value);
    select.value=f.scene.value.trim();
    select.onchange();
    f.scene.value='';
  });
  const levels=['#2c2e30','#623b29','#975133','#d86935',paletteColor];
  $('legend').append(make('small','','Less'),...levels.map(color=>{
    const i=make('i');i.style.background=color;return i;
  }),make('small','','More'));
  const mins=n=>n>0&&n<.05?'<0.1 min':Number(n.toFixed(1))+' min';
  let visible=50;
  function drawHistory() {
    const items=app.history();
    $('history').replaceChildren();
    if(!items.length)$('history').append(make('li','muted','Complete a focus session or finish a stopwatch to see it here.'));
    for(const entry of items.slice(-visible).reverse()) {
      const li=make('li','historyItem stack');
      const title=make('div','between');
      title.append(make('strong','',entry.task??'Unlinked session'),make('span','pill',mins(entry.duration/60000)));
      const info=[new Date(entry.timestamp).toLocaleString(),names[entry.mode],entry.category,...entry.tags.map(v=>'#'+v),
        entry.integrity===null?'Unscored':entry.integrity+'% integrity',entry.switches+(entry.switches===1?' absence':' absences'),entry.awayMs/1000+' s away',entry.distractions.length+' strict events'];
      li.append(title,make('small','',info.join(' · ')));
      $('history').append(li);
    }
    $('more').hidden=items.length<=visible;
  }
  button('more',()=>{visible+=50;drawHistory();});
  function bars(id,items,name) {
    const root=$(id);root.replaceChildren();
    if(!items.length)root.append(make('p','','Your categories will appear after your first session.'));
    const max=items.reduce((n,i)=>Math.max(n,i.minutes),1);
    for(const item of items) {
      const row=make('div','barRow'),bar=make('meter');
      bar.max=max;bar.value=item.minutes;bar.setAttribute('aria-label',name(item));
      const caption=make('span','ellipsis',name(item));caption.title=caption.textContent;
      row.append(caption,bar,make('small','',mins(item.minutes)+(item.integrity!=null?' · '+item.integrity+'%':'')));
      root.append(row);
    }
  }
  function drawStats(s) {
    const {peakHour,bestIntegrity,rolling,categories,heatmap,hourly}=app.analytics.report();
    const hour=h=>h?pad(h.hour)+':00':'—';
    const today=heatmap.at(-1);
    $('summary').replaceChildren();
    for(const [id,text] of [['clock',mins(s.today)+' focused'],['focus',today.count+' session'+(today.count===1?'':'s')],['fire',s.streak+' day streak']]) {
      const stat=make('span','stat');stat.innerHTML=icon(id);stat.append(text);$('summary').append(stat);
    }
    $('metrics').replaceChildren();
    for(const [id,name,value] of [['clock',"Today's minutes",Number(s.today.toFixed(1))],['fire','Day streak',s.streak],['analytics','Peak hour',hour(peakHour)],['shield','Best integrity hour',hour(bestIntegrity)]]) {
      const card=make('div','metric'),top=make('div','stat muted');
      top.innerHTML=icon(id);top.append(name);card.append(top,make('strong','',value));$('metrics').append(card);
    }
    put('insights','365 days · Rolling 7-day average of '+mins(rolling.at(-1).minutesPerDay)+' per day');
    const heat=$('heat'),months=$('months');
    heat.replaceChildren();months.replaceChildren();
    const start=new Date(heatmap[0].date+'T12:00').getDay();
    const cols=Math.ceil((365+start)/7);
    months.style.gridTemplateColumns='repeat('+cols+',1fr)';
    for(let i=0;i<start;i++)heat.append(make('span'));
    heatmap.forEach((d,i)=>{
      const cell=make('i'),col=Math.floor((i+start)/7)+1;
      cell.style.setProperty('--color',levels[d.level]);
      cell.title=d.date+' · '+mins(d.minutes)+' · '+d.count+' sessions';
      cell.setAttribute('aria-label',cell.title);
      heat.append(cell);
      if(d.date.endsWith('-01')&&col<=cols-1) {
        const m=make('span','',new Date(d.date+'T12:00').toLocaleDateString(undefined,{month:'short'}));
        m.style.gridColumn=col+' / span 2';months.append(m);
      }
    });
    bars('week',s.week,d=>new Date(d.date+'T12:00').toLocaleDateString(undefined,{weekday:'short',day:'numeric'}));
    bars('categoriesChart',categories,c=>c.category);
    bars('hourly',hourly,hour);
    drawHistory();
  }
  const wave=$('wave'), pen=wave.getContext('2d'), fft=new Uint8Array(1024);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let frameId=0, lastPaint=0, leaving=false;
  function paintSpectrum() {
    const w=wave.clientWidth,h=wave.clientHeight;
    if(!w||!h) return;
    const ratio=Math.min(2,devicePixelRatio||1);
    if(wave.width!==Math.round(w*ratio)||wave.height!==Math.round(h*ratio)) {
      wave.width=Math.round(w*ratio);
      wave.height=Math.round(h*ratio);
      pen.setTransform(ratio,0,0,ratio,0,0);
    }
    app.audio.getFrequencyData(fft);
    pen.clearRect(0,0,w,h);
    const span=(w-document.querySelector('.dial').clientWidth)/2-12;
    for(let x=2;x<span;x+=5) {
      const t=x/span;
      const power=fft[Math.round(650**(1-t))]/255;
      const idle=3+Math.pow(Math.sin(t*8.1),2)*Math.pow(Math.cos(t*17.1),2)*h*.24;
      const size=Math.min(h,idle+power*h*.65);
      pen.fillStyle=power>.03?paletteColor:'#777a7e';
      pen.globalAlpha=Math.sin(t*Math.PI)*(.47+.53*power);
      for(const pos of [x,w-x]) pen.fillRect(pos-1,(h-size)/2,2,size);
    }
  }
  function frame(now) {
    if(now-lastPaint>50) {lastPaint=now;paintSpectrum();}
    frameId=requestAnimationFrame(frame);
  }
  function updateSpectrum() {
    cancelAnimationFrame(frameId);
    if(leaving||document.hidden||$('focus').hidden)return;
    paintSpectrum();
    const a=app.audio();
    if(!reduce.matches&&!a.muted&&(a.music.enabled||Object.values(a.mix).some(c=>c.enabled))) {
      frameId=requestAnimationFrame(frame);
    }
  }
  const observer=new ResizeObserver(updateSpectrum);
  observer.observe(wave);
  reduce.addEventListener('change',updateSpectrum);
  document.addEventListener('visibilitychange',updateSpectrum);
  window.addEventListener('pagehide',()=>{
    leaving=true;
    observer.disconnect();
    cancelAnimationFrame(frameId);
    clearTimeout(timeout);
    $('status').textContent='';
  });
  window.addEventListener('pageshow',()=>{
    leaving=false;
    observer.observe(wave);
    updateSpectrum();
  });
  app.on('audio:change',updateSpectrum);
  function download(ext,content,type) {
    if(window.DesktopBridge) {
      const name='focus-'+app.tasks().day+'.'+ext;
      return window.DesktopBridge.exportFile(name,content).catch(e=>message(e.message));
    }
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([content],{type}));
    a.download='focus-'+app.tasks().day+'.'+ext;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  button('export',()=>download('json',app.exportJSON(),'application/json'));
  button('fullcsv',()=>download('all.csv',app.exportCSV(true),'text/csv'));
  button('csv',()=>download('csv',app.exportCSV(),'text/csv'));
  $('import').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(!file) return;
    try {
      const raw=await file.text();
      if(confirm('Replace all saved data and reset the timer?')) {
        message('Backup imported.');
        app.importJSON(raw);
        drawSettings();
      }
    } catch {message('Import failed. Choose a valid focus backup.');}
  };
  document.addEventListener('pointerdown',app.unlockAudio);
  document.addEventListener('keydown',e=>{
    app.unlockAudio(e);
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k') {e.preventDefault();palette();return;}
    if(document.querySelector('dialog[open]')||e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.target.isContentEditable||
       e.target.matches('input,textarea,select')) return;
    if(e.key===' '&&e.target.closest('summary,button')&&e.target.matches(':focus-visible'))return;
    const fn=({' ':app.toggle,r:()=>app.reset(),m:mute})[e.key.toLowerCase()];
    if(typeof fn==='function') {e.preventDefault();fn();}
  });
  const presence=()=>app.presence(document.hidden||!document.hasFocus());
  document.addEventListener('visibilitychange',presence);
  window.addEventListener('blur',()=>app.presence(true));
  window.addEventListener('focus',()=>app.presence(document.hidden));
  presence();
  app.on('focus:distraction',e=>message(e.paused?'Away limit reached. Timer paused.':'Away limit reached. Distraction logged.'));
  app.on('rules:run',r=>message('Applied '+r.trigger+' automation.'));
  window.addEventListener('pageshow',app.refresh);
  app.on('timer:tick',drawTime);
  app.on('audio:change',drawAudio);
  app.on('tasks:change',drawTasks);
  app.on('stats:change',drawStats);
  drawSettings();
  drawTime(app.timer());
  drawTasks(app.tasks());
  drawAudio(app.audio());
  drawStats(app.stats());
})();
