'use strict';

// Windows owns projector placement. HTML fullscreen needs a gesture in a
// different window and cannot reliably be started from a phone.
const fs = require('node:fs');

function windowBounds(display) {
  const { x, y, width, height } = display.workArea;
  const w = Math.round(width * .76), h = Math.round(height * .76);
  return { x:x + Math.round((width-w)/2), y:y + Math.round((height-h)/2), width:w, height:h };
}

function createProjector({ screen, operator, createWindow, settingsPath, onChange }) {
  const outputs = new Map();
  let saved = null, all = false, local = false, wantsFullscreen = true;
  let timer, disposed = false, saveFailed = false, serial = 0;
  try {
    const config = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    if (Number.isInteger(config.id)) saved = config;
    all = config.all === true;
  } catch {}

  function save() {
    try {
      fs.writeFileSync(settingsPath + '.tmp', JSON.stringify({ ...saved, all }));
      fs.renameSync(settingsPath + '.tmp', settingsPath);
      saveFailed = false;
    } catch { saveFailed = true; }
  }

  function displays() {
    const list = screen.getAllDisplays();
    const home = screen.getDisplayMatching(operator.getBounds()).id;
    const others = list.filter(d => d.id !== home);
    // IDs follow rearrangements. With a new port, only use a unique label.
    const matches = saved?.label ? others.filter(d => d.label === saved.label) : [];
    const preferred = others.find(d => d.id === saved?.id) ||
      (matches.length === 1 ? matches[0] : null);
    const external = preferred || others.find(d => !d.internal) || others[0];
    const here = list.find(d => d.id === home);
    return { list, home, others, preferred, external, here };
  }

  function state() {
    const { list, home, preferred, others } = displays();
    const active = [...outputs.values()].filter(o => !o.win.isDestroyed());
    const full = active.filter(o => o.win.isFullScreen()).length;
    return {
      screens: list.map((d,i) => ({
        id: d.id, name: d.label || 'Display ' + (i+1), here: d.id === home,
        saved: !all && d.id === preferred?.id, active: outputs.has(d.id),
      })),
      all, saveFailed, open: active.length > 0, extended: others.length > 0,
      mode: !active.length ? 'closed' : !full ? 'window' : full === active.length ? 'fullscreen' : 'mixed',
    };
  }
  function notify() {
    if (!disposed && !operator.isDestroyed()) onChange(state());
  }

  function drop(id) {
    const entry = outputs.get(id);
    outputs.delete(id);
    if (entry && !entry.win.isDestroyed()) entry.win.destroy();
  }
  function fit(entry, display, full, reposition) {
    const { win } = entry;
    if (win.isMinimized()) win.restore();
    const moved = screen.getDisplayMatching(win.getBounds()).id !== display.id;
    if (win.isFullScreen() && (!full || moved || reposition)) win.setFullScreen(false);
    if (moved || reposition) {
      if (win.isMaximized()) win.unmaximize();
      win.setBounds(windowBounds(display));
    }
    if (full && !win.isFullScreen()) win.setFullScreen(true);
    if (entry.ready && !win.isVisible()) win.showInactive();
  }

  function openDisplay(display, fullscreen, reposition) {
    const id = display.id;
    let entry = outputs.get(id);
    if (!entry || entry.win.isDestroyed()) {
      const win = createWindow(windowBounds(display), ++serial);
      entry = { win, ready: false };
      outputs.set(id, entry);
      win.once('ready-to-show', () => {
        if (outputs.get(id) !== entry || win.isDestroyed()) return;
        entry.ready = true;
        const current = displays();
        const target = current.list.find(d => d.id === id);
        if (!target) return reconcile();
        fit(entry, target, wantsFullscreen && current.home !== id, false);
        notify();
      });
      win.once('closed', () => {
        if (outputs.get(id) !== entry) return;
        outputs.delete(id);
        notify();
      });
      win.on('enter-full-screen', notify);
      win.on('leave-full-screen', notify);
      win.webContents.on('before-input-event', (event, input) => {
        if (input.type !== 'keyDown' || input.isAutoRepeat) return;
        if (input.key === 'Escape' && win.isFullScreen()) {
          event.preventDefault();
          command('restore');
        } else if (input.key === 'F11') {
          event.preventDefault();
          if (win.isFullScreen() || displays().others.length) command(win.isFullScreen() ? 'restore' : 'fullscreen');
        }
      });
    }
    fit(entry, display, fullscreen, reposition);
  }

  function reconcile(resize = false) {
    const { others, here, external, home } = displays();
    const targets = all && others.length ? others : [(!local && external) || here].filter(Boolean);
    for (const id of outputs.keys()) if (!targets.some(d => d.id === id)) drop(id);
    for (const target of targets) openDisplay(target, target.id !== home && wantsFullscreen, resize);
    notify();
  }

  function command(action, id) {
    if (disposed) throw Error('Projector is closed.');
    const { list, home, external } = displays();
    if (action === 'state') return state();
    if (action === 'close') {
      for (const key of outputs.keys()) drop(key);
      notify();
      return state();
    }
    if (action === 'restore') {
      wantsFullscreen = false;
      for (const {win} of outputs.values()) {
        if (win.isFullScreen()) win.setFullScreen(false);
        if (win.isMaximized()) win.unmaximize();
      }
      notify();
      return state();
    }
    if (action === 'select') {
      const chosen = list.find(d => d.id === id);
      if (!chosen) throw Error('Display disconnected. Select another screen.');
      local = chosen.id === home;
      all = false;
      if (!local) {
        saved = { id: chosen.id, label: chosen.label || '' };
        save();
      }
    } else if (action === 'fullscreen' || action === 'all') {
      if (!external) throw Error('Connect another display and choose Extend in Windows.');
      local = false;
      if (action === 'all') { all = true; save(); }
    } else if (action !== 'open') {
      throw Error('Unknown projector command.');
    }
    wantsFullscreen = true;
    reconcile();
    return state();
  }

  let previousHome = displays().home;
  function topologyChanged() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (disposed || operator.isDestroyed()) return;
      previousHome = displays().home;
      if (outputs.size) reconcile(true);
      else notify();
    }, 160);
  }
  function moved() {
    if (displays().home !== previousHome) topologyChanged();
  }
  const events = ['display-added','display-removed','display-metrics-changed'];
  for (const event of events) screen.on(event, topologyChanged);
  operator.on('moved', moved);
  function dispose() {
    disposed = true;
    clearTimeout(timer);
    for (const event of events) screen.removeListener(event, topologyChanged);
    operator.removeListener('moved', moved);
    for (const id of outputs.keys()) drop(id);
  }
  return { command, dispose };
}
module.exports = { createProjector, windowBounds };
