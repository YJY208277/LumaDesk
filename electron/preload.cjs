'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('lumaDesktop', {
  isDesktop: true,
  platform: process.platform,
  readStore: () => ipcRenderer.invoke('store:read'),
  writeStore: (data) => ipcRenderer.invoke('store:write', data),
  exportStore: (data) => ipcRenderer.invoke('store:export', data),
  importStore: () => ipcRenderer.invoke('store:import'),
  revealData: () => ipcRenderer.invoke('store:reveal'),
  appInfo: () => ipcRenderer.invoke('app:info'),
  notify: (title, body) => ipcRenderer.invoke('notify:show', { title, body }),
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  toggleFullscreen: () => ipcRenderer.send('window:toggle-fullscreen'),
  onMaximized: (callback) => subscribe('window:maximized', callback),
  onFullscreen: (callback) => subscribe('window:fullscreen', callback)
});
