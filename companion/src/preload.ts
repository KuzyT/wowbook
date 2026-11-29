import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";

contextBridge.exposeInMainWorld("wowbook", {
  language: () => ipcRenderer.invoke("language:get"),
  setLanguage: (language: string) => ipcRenderer.invoke("language:set", language),
  state: () => ipcRenderer.invoke("library:state"),
  choose: () => ipcRenderer.invoke("library:choose"),
  switchClient: (client: string) => ipcRenderer.invoke("library:switch", client),
  importSource: async (length: number, onProgress: (processed: number, total: number) => void) => {
    const report = (_event: IpcRendererEvent, processed: number, total: number) => onProgress(processed, total);
    ipcRenderer.on("library:import-progress", report);
    try {
      return await ipcRenderer.invoke("library:import", length);
    } finally {
      ipcRenderer.removeListener("library:import-progress", report);
    }
  },
  coverPreview: (id: string) => ipcRenderer.invoke("library:cover-read", id),
  renameBook: (id: string, title: string) => ipcRenderer.invoke("library:rename", id, title),
  setCover: (id: string, action: string) => ipcRenderer.invoke("library:cover-set", id, action),
  connectShelf: (url: string, key: string, allowHttp: boolean, autoSync: boolean) =>
    ipcRenderer.invoke("shelf:connect", url, key, allowHttp, autoSync),
  disconnectShelf: () => ipcRenderer.invoke("shelf:disconnect"),
  shelfBooks: (id: string) => ipcRenderer.invoke("shelf:books", id),
  bindShelf: (id: string, item: string | null) => ipcRenderer.invoke("shelf:bind", id, item),
  syncShelf: (id?: string) => ipcRenderer.invoke("shelf:sync", id),
  onSyncStatus: (callback: (message: string) => void) => {
    ipcRenderer.on("shelf:sync-status", (_event, message: string) => callback(message));
  },
});
