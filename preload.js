'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('DesktopBridge',{
  setAlwaysOnTop:value=>ipcRenderer.invoke('desktop:setAlwaysOnTop',value),
  updateTray:state=>ipcRenderer.invoke('desktop:updateTray',state),
  setAutoLaunch:value=>ipcRenderer.invoke('desktop:setAutoLaunch',value),
  exportFile:(name,text)=>ipcRenderer.invoke('desktop:exportFile',name,text),
  onCommand(callback) {
    const listener=(_,name)=>callback(name);
    ipcRenderer.on('desktop:command',listener);
    return ()=>ipcRenderer.removeListener('desktop:command',listener);
  }
});
