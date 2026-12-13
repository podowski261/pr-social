const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("prDesktop", {
  isDesktop: true,
  open: (url, account) => ipcRenderer.invoke("browser:open", { url, account }),
  bounds: (b) => ipcRenderer.send("browser:bounds", { x: b.x, y: b.y, width: b.width, height: b.height }),
  nav: (action) => ipcRenderer.send("browser:nav", String(action)),
  close: () => ipcRenderer.send("browser:close"),
  onState: (cb) => {
    const f = (_e, s) => cb(s);
    ipcRenderer.on("browser:state", f);
    return () => ipcRenderer.removeListener("browser:state", f);
  },
});
