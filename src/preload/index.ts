// Sandboxed preload: the ONLY bridge between the UI and the backend.
// It exposes a fixed, typed set of functions. No ipcRenderer, no Node APIs leak to the page.
import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { BlazmaApi, TaskProgress, UpdateProgress } from '../shared/api';

const invoke = (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args);

const api: BlazmaApi = {
  app: {
    info: () => invoke('app:info'),
    openDataFolder: () => invoke('app:openDataFolder'),
    openLink: (url) => invoke('app:openLink', url),
    checkUpdates: () => invoke('app:checkUpdates'),
    openReleasePage: () => invoke('app:openReleasePage'),
    installUpdate: () => invoke('app:installUpdate'),
    onUpdateProgress: (cb) => {
      const listener = (_e: unknown, p: UpdateProgress) => cb(p);
      ipcRenderer.on('app:updateProgress', listener);
      return () => ipcRenderer.removeListener('app:updateProgress', listener);
    },
    bundledEngines: () => invoke('app:bundledEngines'),
  },
  settings: {
    get: () => invoke('settings:get'),
    update: (patch) => invoke('settings:update', patch),
  },
  system: {
    snapshot: () => invoke('system:snapshot'),
    security: () => invoke('system:security'),
  },
  files: {
    pathForFile: (file) => webUtils.getPathForFile(file),
    pickFile: () => invoke('files:pick'),
    pickFolder: () => invoke('files:pickFolder'),
    analyze: (path, taskId) => invoke('files:analyze', path, taskId),
    hash: (path, taskId) => invoke('files:hash', path, taskId),
    cancel: (taskId) => invoke('files:cancel', taskId),
    onProgress: (cb) => {
      const listener = (_e: unknown, p: TaskProgress) => cb(p);
      ipcRenderer.on('files:progress', listener);
      return () => ipcRenderer.removeListener('files:progress', listener);
    },
  },
  privacy: {
    networkActivity: () => invoke('privacy:networkActivity'),
    clear: (target) => invoke('privacy:clear', target),
    publicIp: () => invoke('privacy:publicIp'),
  },
  activity: {
    recent: (limit) => invoke('activity:recent', limit),
  },
  quarantine: {
    list: () => invoke('quarantine:list'),
    add: (path, reason) => invoke('quarantine:add', path, reason),
    restore: (id) => invoke('quarantine:restore', id),
    restoreTo: (id) => invoke('quarantine:restoreTo', id),
    remove: (id) => invoke('quarantine:remove', id),
    rescan: (id, taskId) => invoke('quarantine:rescan', id, taskId),
  },
  defender: {
    scan: (kind, target, taskId) => invoke('defender:scan', kind, target, taskId),
    history: () => invoke('defender:history'),
  },
  yara: {
    engine: () => invoke('yara:engine'),
    pickEngine: () => invoke('yara:pickEngine'),
    clearEngine: () => invoke('yara:clearEngine'),
    rules: () => invoke('yara:rules'),
    validate: () => invoke('yara:validate'),
    setEnabled: (id, enabled) => invoke('yara:setEnabled', id, enabled),
    source: (id) => invoke('yara:source', id),
    save: (name, source) => invoke('yara:save', name, source),
    importFile: () => invoke('yara:importFile'),
    remove: (id) => invoke('yara:remove', id),
    scan: (target, recursive, taskId) => invoke('yara:scan', target, recursive, taskId),
  },
  qr: {
    pick: () => invoke('qr:pick'),
    readImage: (path) => invoke('qr:readImage', path),
    clipboardImage: () => invoke('qr:clipboardImage'),
  },
  email: {
    pick: () => invoke('email:pick'),
    analyzeFile: (path) => invoke('email:analyzeFile', path),
    analyzeText: (source) => invoke('email:analyzeText', source),
    extractAttachment: (token, index) => invoke('email:extractAttachment', token, index),
  },
  password: {
    checkPwned: (password) => invoke('password:checkPwned', password),
  },
  downloads: {
    state: () => invoke('downloads:state'),
    onState: (cb) => {
      const listener = (_e: unknown, s: Parameters<typeof cb>[0]) => cb(s);
      ipcRenderer.on('downloads:state', listener);
      return () => ipcRenderer.removeListener('downloads:state', listener);
    },
    onOpen: (cb) => {
      const listener = (_e: unknown, ev: Parameters<typeof cb>[0]) => cb(ev);
      ipcRenderer.on('downloads:open', listener);
      return () => ipcRenderer.removeListener('downloads:open', listener);
    },
  },
  extensions: {
    audit: () => invoke('extensions:audit'),
  },
  device: {
    security: (force) => invoke('device:security', force === true),
    tamper: () => invoke('device:tamper'),
    openSettings: (link) => invoke('device:openSettings', link),
  },
  checkup: {
    last: () => invoke('checkup:last'),
    save: (summary) => invoke('checkup:save', summary),
    report: (input, language, format) => invoke('checkup:report', input, language, format),
    takeScheduled: () => invoke('checkup:takeScheduled'),
    onScheduled: (cb) => {
      const listener = () => cb();
      ipcRenderer.on('checkup:scheduled', listener);
      return () => ipcRenderer.removeListener('checkup:scheduled', listener);
    },
    schedule: () => invoke('checkup:schedule'),
    setSchedule: (cfg) => invoke('checkup:setSchedule', cfg),
    removeSchedule: () => invoke('checkup:removeSchedule'),
  },
  fim: {
    list: () => invoke('fim:list'),
    presets: () => invoke('fim:presets'),
    create: (folder, name, taskId) => invoke('fim:create', folder, name, taskId),
    check: (id, taskId) => invoke('fim:check', id, taskId),
    accept: (id, taskId) => invoke('fim:accept', id, taskId),
    remove: (id) => invoke('fim:remove', id),
    resolve: (id, path) => invoke('fim:resolve', id, path),
  },
  wifi: {
    report: () => invoke('wifi:report'),
    openLocationSettings: () => invoke('wifi:openLocationSettings'),
  },
  intel: {
    ip: (ip, options) => invoke('intel:ip', ip, options),
    domain: (domain, options) => invoke('intel:domain', domain, options),
    reputation: (kind, value, services) => invoke('intel:reputation', kind, value, services),
  },
  forensics: {
    collect: (module) => invoke('forensics:collect', module),
    signatures: (paths, taskId) => invoke('forensics:signatures', paths, taskId),
  },
  reports: {
    list: () => invoke('reports:list'),
    open: (id) => invoke('reports:open', id),
    reveal: (id) => invoke('reports:reveal', id),
    remove: (id) => invoke('reports:remove', id),
  },
  net: {
    ping: (target, count, taskId) => invoke('net:ping', target, count, taskId),
    traceroute: (target, taskId) => invoke('net:traceroute', target, taskId),
    dns: (name) => invoke('net:dns', name),
    reverse: (ip) => invoke('net:reverse', ip),
    portCheck: (target, ports, taskId) => invoke('net:portCheck', target, ports, taskId),
    adapters: () => invoke('net:adapters'),
    routes: () => invoke('net:routes'),
    neighbors: () => invoke('net:neighbors'),
    subnets: () => invoke('net:subnets'),
    discover: (cidr, taskId) => invoke('net:discover', cidr, taskId),
    knownDevices: () => invoke('net:knownDevices'),
    trustDevices: (macs) => invoke('net:trustDevices', macs),
    renameDevice: (mac, name) => invoke('net:renameDevice', mac, name),
    forgetDevice: (mac) => invoke('net:forgetDevice', mac),
  },
  secrets: {
    status: () => invoke('secrets:status'),
    set: (service, value) => invoke('secrets:set', service, value),
    remove: (service) => invoke('secrets:remove', service),
  },
};

contextBridge.exposeInMainWorld('blazma', api);
