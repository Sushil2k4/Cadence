(async (bridge,engine)=>{
  if(!bridge) return;
  await engine.ready;
  for(const [id,method] of [['pin','setAlwaysOnTop'],['launch','setAutoLaunch']]) {
    const el=document.getElementById(id);
    el.hidden=false;
    el.setAttribute('aria-pressed','false');
    if(id==='launch') {
      try {el.setAttribute('aria-pressed',localStorage.getItem('cadence.ui.launch')==='true');} catch {}
    }
    el.onclick=async()=>{
      const value=el.getAttribute('aria-pressed')!=='true';
      el.disabled=true;
      try {
        const result=await bridge[method](value);
        const active=result??value;
        el.setAttribute('aria-pressed',active);
        if(id==='launch') {
          try {localStorage.setItem('cadence.ui.launch',String(active));} catch {}
        }
        errorMessage(el.title+(active?' enabled':' disabled'));
      } catch(e) {errorMessage(e.message);}
      finally {el.disabled=false;}
    };
  }
  let last='';
  function errorMessage(message){document.getElementById('status').textContent=message;}
  const error=e=>errorMessage(e.message);
  function update() {
    const running=engine.timer().state==='running', muted=engine.audio().muted;
    const text=document.title+(muted?' | Muted':'');
    if(text===last) return;
    last=text;
    bridge.updateTray({text,running,muted}).catch(error);
  }
  engine.on('timer:tick',update);
  engine.on('audio:change',update);
  bridge.onCommand(id=>{
    if(id==='close-to-tray') return engine.audio.stopPlayback();
    engine.unlockAudio();
    if(id==='toggle') engine.toggle();
    if(id==='mute') engine.commands.execute('audio.mute');
  });
  for(const enabled of [true,false]) {
    engine.commands.register('login.'+(enabled?'on':'off'),(enabled?'Enable':'Disable')+' launch at login',
      ()=>bridge.setAutoLaunch(enabled).catch(error));
  }
  update();
})(window.DesktopBridge,window.AppEngine);
