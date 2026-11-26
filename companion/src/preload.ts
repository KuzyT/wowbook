import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("wowbook", {
  state: () => ipcRenderer.invoke("library:state"),
  choose: () => ipcRenderer.invoke("library:choose"),
  switchClient: (client: string) => ipcRenderer.invoke("library:switch", client),
  importSource: (length: number) => ipcRenderer.invoke("library:import", length),
});
