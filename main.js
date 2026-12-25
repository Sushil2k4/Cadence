'use strict';
const { app, BrowserWindow, Menu, Tray, nativeImage, globalShortcut, ipcMain, dialog } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { writeFile } = require('node:fs/promises');
const page = path.join(__dirname, 'index.html');
const mac = process.platform === 'darwin';
let win, tray, quitting = false, ready = false;
let running = false, muted = false;

function icon() {
  const n = mac ? 18 : 32;
  const pixels = Buffer.alloc(n*n*4);
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const dx=(x+.5)/n-.5, dy=(y+.5)/n-.5;
    const r=Math.hypot(dx,dy);
    if (r>.47) continue;
    const hand=(Math.abs(dx)<.045 && dy>=-.3 && dy<=0) ||
      (Math.abs(dy-dx*.65)<.055 && dx>=0 && dx<.24);
    const i=(y*n+x)*4;
    if (mac && r<.37 && !hand) continue;
    pixels.writeUInt32LE(mac ? 0xff000000 : hand || r>.39 ? 0xffffffff : 0xff2452ac,i);
  }
  const image=nativeImage.createFromBitmap(pixels,{width:n,height:n});
  if (mac) image.setTemplateImage(true);
  return image;
}

function show() {
  if (!win) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
function toggleWindow() {
  if (win?.isVisible() && !win.isMinimized()) win.hide();
  else show();
}
function command(name) {
  if (ready && win) win.webContents.send('desktop:command',name);
}
function menu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    {label:win?.isVisible() && !win.isMinimized() ? 'Hide' : 'Show',click:toggleWindow},
    {label:running?'Pause':'Start',enabled:ready,click:()=>command('toggle')},
    {label:'Mute',type:'checkbox',checked:muted,enabled:ready,click:()=>command('mute')},
    {label:'Always on Top',type:'checkbox',checked:!!win?.isAlwaysOnTop(),enabled:!!win,
      click:item=>win?.setAlwaysOnTop(item.checked)},
    {type:'separator'}, {label:'Quit',click:()=>app.quit()}
  ]));
}
function createWindow() {
  win=new BrowserWindow({width:1050,height:800,webPreferences:{
    preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,
    sandbox:true,backgroundThrottling:false
  }});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  win.webContents.on('did-start-loading',()=>{ready=false;menu();});
  for (const event of ['show','hide','minimize','restore','always-on-top-changed']) win.on(event,menu);
  win.on('close',event=>{
    if (!quitting && tray) {
      event.preventDefault();
      // Hide keeps the renderer alive, so no browser unload event fires.
      command('close-to-tray');
      win.hide();
    }
  });
  win.on('closed',()=>{win=null;ready=false;menu();});
  win.loadFile(page);
}
function handle(name,fn) {
  ipcMain.handle('desktop:'+name,(event,...args)=>{
    if (!win || event.sender!==win.webContents || event.senderFrame!==win.webContents.mainFrame ||
        event.senderFrame.url!==pathToFileURL(page).href) throw Error('Untrusted sender');
    return fn(...args);
  });
}
function flag(value) {
  if (typeof value!=='boolean') throw Error('Expected boolean');
  return value;
}
function setup() {
  if (!mac) app.setAppUserModelId('com.cadence.focusos');
  handle('setAlwaysOnTop',value=>win.setAlwaysOnTop(flag(value)));
  handle('updateTray',state=>{
    const changed=!ready || running!==state.running || muted!==state.muted;
    running=flag(state.running);
    muted=flag(state.muted);
    ready=true;
    tray.setToolTip('Cadence | '+String(state.text).slice(0,90));
    if (changed) menu();
  });
  handle('setAutoLaunch',value=>{
    if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_FILE) throw Error('Install Cadence before enabling login launch.');
    app.setLoginItemSettings({openAtLogin:flag(value)});
    return app.getLoginItemSettings().openAtLogin;
  });
  handle('exportFile',async (name,content)=>{
    if (typeof name!=='string'||!/^focus-[\d-]+(?:\.all)?\.(json|csv)$/.test(name)||typeof content!=='string')
      throw Error('Invalid export');
    const ext=path.extname(name).slice(1);
    const result=await dialog.showSaveDialog(win,{defaultPath:name,filters:[{name:ext.toUpperCase(),extensions:[ext]}]});
    if (result.canceled) return false;
    if (path.extname(result.filePath).toLowerCase()!=='.'+ext) throw Error('Keep the .'+ext+' extension.');
    await writeFile(result.filePath,content,'utf8');
    return true;
  });
  tray=new Tray(icon());
  tray.setToolTip('Cadence');
  if (!mac) tray.on('click',toggleWindow);
  createWindow();
  menu();
  for (const [key,id] of [['Space','toggle'],['M','mute']]) {
    if (!globalShortcut.register('CommandOrControl+Shift+'+key,()=>command(id)))
      console.warn('Shortcut unavailable:',key);
  }
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>app.whenReady().then(show));
  app.on('activate',()=>{if (app.isReady()) show();});
  app.on('before-quit',()=>{quitting=true;});
  app.on('window-all-closed',()=>{if (!mac) app.quit();});
  app.on('will-quit',()=>{globalShortcut.unregisterAll();tray?.destroy();});
  app.whenReady().then(setup);
}
