(function () {
  'use strict';

  const Nimbus = window.Nimbus;
  const SETTINGS_KEY = 'nimbus.settings.v1';
  const defaults = { theme: 'dark', wallpaper: 'aurora', clockFormat: '24', reduceMotion: false };

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      return {
        theme: ['dark', 'light', 'pink'].includes(saved.theme) ? saved.theme : defaults.theme,
        wallpaper: ['aurora', 'dunes', 'ocean', 'mono'].includes(saved.wallpaper) ? saved.wallpaper : defaults.wallpaper,
        clockFormat: ['12', '24'].includes(saved.clockFormat) ? saved.clockFormat : defaults.clockFormat,
        reduceMotion: typeof saved.reduceMotion === 'boolean' ? saved.reduceMotion : defaults.reduceMotion
      };
    } catch (_) { return { ...defaults }; }
  }

  let settings = loadSettings();
  Nimbus.settings = {
    get() { return { ...settings }; },
    update(patch) {
      settings = { ...settings, ...patch };
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
      catch (_) { Nimbus.ui.toast('Preferences could not be saved on this device.', 'error'); }
      applySettings();
      window.dispatchEvent(new CustomEvent('nimbus:settingschange', { detail: { ...settings } }));
    },
    setTheme(theme) {
      if (!['dark', 'light', 'pink'].includes(theme)) return;
      this.update({ theme });
    },
    setWallpaper(wallpaper) {
      if (!['aurora', 'dunes', 'ocean', 'mono'].includes(wallpaper)) return;
      this.update({ wallpaper });
    }
  };

  function applySettings() {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.wallpaper = settings.wallpaper;
    if (settings.reduceMotion) root.dataset.motion = 'reduced';
    else delete root.dataset.motion;
    const colors = { dark: '#0b0e17', light: '#e9edf6', pink: '#f8e7ef' };
    Nimbus.$('meta[name="theme-color"]').content = colors[settings.theme];
    const themeButton = Nimbus.$('#theme-cycle');
    themeButton.innerHTML = Nimbus.icon(settings.theme === 'light' ? 'sun' : settings.theme === 'pink' ? 'palette' : 'moon');
    themeButton.title = `${settings.theme[0].toUpperCase() + settings.theme.slice(1)} theme · click to change`;
    themeButton.setAttribute('aria-label', `${settings.theme} theme. Change color theme`);
    updateClock();
  }

  Nimbus.wm = new Nimbus.WindowManager(Nimbus.$('#windows-layer'), Nimbus.$('#taskbar-apps'));
  const startMenu = Nimbus.$('#start-menu');
  const launcherButton = Nimbus.$('#launcher-button');
  const launcherInput = Nimbus.$('#launcher-search-input');
  const calendarPopover = Nimbus.$('#calendar-popover');
  const clockButton = Nimbus.$('#clock-button');
  let calendarDate = new Date();

  function openApp(appId, options = {}) {
    closeLauncher();
    closeCalendar();
    return Nimbus.wm.open(appId, options);
  }
  Nimbus.openApp = openApp;

  function openLauncher() {
    closeCalendar();
    startMenu.hidden = false;
    launcherButton.setAttribute('aria-expanded', 'true');
    launcherInput.value = '';
    renderLauncher();
    setTimeout(() => launcherInput.focus(), 30);
  }

  function closeLauncher() {
    startMenu.hidden = true;
    launcherButton.setAttribute('aria-expanded', 'false');
  }

  function toggleLauncher() {
    if (startMenu.hidden) openLauncher(); else closeLauncher();
  }

  function renderLauncher() {
    const query = launcherInput.value.trim().toLowerCase();
    const apps = Nimbus.listApps().filter((app) => `${app.title} ${app.id}`.toLowerCase().includes(query));
    const grid = Nimbus.$('#launcher-apps');
    grid.innerHTML = '';
    for (const app of apps) {
      const button = document.createElement('button');
      button.className = 'launcher-app';
      button.dataset.app = app.id;
      button.innerHTML = `<span class="launcher-app-icon">${Nimbus.icon(app.icon)}</span><span></span>`;
      Nimbus.$('span:last-child', button).textContent = app.title;
      button.addEventListener('click', () => openApp(app.id));
      grid.appendChild(button);
    }
    Nimbus.$('#launcher-count').textContent = `${apps.length} available`;
    Nimbus.$('#launcher-empty').hidden = apps.length > 0;
  }

  function renderDesktop() {
    const desktop = Nimbus.$('#desktop-icons');
    desktop.innerHTML = '';
    for (const app of Nimbus.listApps()) {
      const button = document.createElement('button');
      button.className = 'desktop-shortcut';
      button.dataset.kind = 'app';
      button.title = `Open ${app.title}`;
      button.innerHTML = `<span class="desktop-shortcut-icon">${Nimbus.icon(app.icon)}</span><span class="desktop-shortcut-label"></span>`;
      Nimbus.$('.desktop-shortcut-label', button).textContent = app.title;
      button.addEventListener('click', () => openApp(app.id));
      desktop.appendChild(button);
    }
    try {
      for (const entry of Nimbus.fs.list(`${Nimbus.HOME}/Desktop`)) {
        if (entry.name.startsWith('.')) continue;
        const button = document.createElement('button');
        button.className = 'desktop-shortcut';
        button.dataset.kind = entry.type;
        button.dataset.path = entry.path;
        button.title = `Open ${entry.name}`;
        button.innerHTML = `<span class="desktop-shortcut-icon">${Nimbus.icon(entry.type === 'folder' ? 'folder' : 'file-text')}</span><span class="desktop-shortcut-label"></span>`;
        Nimbus.$('.desktop-shortcut-label', button).textContent = entry.name;
        button.addEventListener('click', () => openApp(entry.type === 'folder' ? 'files' : 'editor', { path: entry.path }));
        button.addEventListener('contextmenu', (event) => {
          event.preventDefault();
          Nimbus.ui.menu(event.clientX, event.clientY, [
            { label: 'Open', icon: 'external', action: () => openApp(entry.type === 'folder' ? 'files' : 'editor', { path: entry.path }) },
            { label: 'Show in Files', icon: 'folder', action: () => openApp('files', { path: `${Nimbus.HOME}/Desktop` }) },
            { separator: true },
            { label: 'Delete', icon: 'trash', danger: true, action: async () => {
              const confirmed = await Nimbus.ui.confirm({ title: `Delete ${entry.type}?`, message: `“${entry.name}” will be permanently removed from the Desktop.`, confirmText: 'Delete', cancelText: 'Keep item', danger: true });
              if (confirmed) {
                try { Nimbus.fs.remove(entry.path, Nimbus.HOME, { recursive: true }); Nimbus.ui.toast(`“${entry.name}” deleted.`, 'info'); }
                catch (error) { Nimbus.ui.toast(error.message, 'error'); }
              }
            } }
          ]);
        });
        desktop.appendChild(button);
      }
    } catch (_) { /* The Desktop folder can be removed by the user. */ }
  }

  function updateClock() {
    const now = new Date();
    const use12Hour = settings.clockFormat === '12';
    const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: use12Hour }).format(now);
    Nimbus.$('#hero-time').textContent = time;
    Nimbus.$('#taskbar-time').textContent = time;
    Nimbus.$('#hero-date').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
    Nimbus.$('#taskbar-date').textContent = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(now);
    clockButton.title = new Intl.DateTimeFormat(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(now);
  }

  function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    Nimbus.$('#calendar-title').textContent = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(calendarDate);
    const grid = Nimbus.$('#calendar-days');
    grid.innerHTML = '';
    const first = new Date(year, month, 1);
    const mondayOffset = (first.getDay() + 6) % 7;
    const start = new Date(year, month, 1 - mondayOffset);
    const today = new Date();
    for (let index = 0; index < 42; index += 1) {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const day = document.createElement('span');
      day.className = 'calendar-day';
      if (date.getMonth() !== month) day.classList.add('outside');
      if (date.toDateString() === today.toDateString()) day.classList.add('today');
      day.textContent = date.getDate();
      if (date.toDateString() === today.toDateString()) day.setAttribute('aria-current', 'date');
      grid.appendChild(day);
    }
  }

  function closeCalendar() {
    calendarPopover.hidden = true;
    clockButton.setAttribute('aria-expanded', 'false');
  }

  launcherButton.addEventListener('click', toggleLauncher);
  launcherInput.addEventListener('input', renderLauncher);
  launcherInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') Nimbus.$('.launcher-app', Nimbus.$('#launcher-apps'))?.click();
    if (event.key === 'Escape') { closeLauncher(); launcherButton.focus(); }
  });
  Nimbus.$('#launcher-settings').addEventListener('click', () => openApp('settings'));
  Nimbus.$('#launcher-files').addEventListener('click', () => openApp('files'));
  clockButton.addEventListener('click', () => {
    const opening = calendarPopover.hidden;
    closeLauncher();
    if (opening) {
      calendarDate = new Date();
      renderCalendar();
      calendarPopover.hidden = false;
      clockButton.setAttribute('aria-expanded', 'true');
    } else closeCalendar();
  });
  Nimbus.$('#calendar-prev').addEventListener('click', () => { calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1); renderCalendar(); });
  Nimbus.$('#calendar-next').addEventListener('click', () => { calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1); renderCalendar(); });
  Nimbus.$('#calendar-today').addEventListener('click', () => { calendarDate = new Date(); renderCalendar(); });
  Nimbus.$('#theme-cycle').addEventListener('click', () => {
    const themes = ['dark', 'light', 'pink'];
    const next = themes[(themes.indexOf(settings.theme) + 1) % themes.length];
    Nimbus.settings.setTheme(next);
    Nimbus.ui.toast(`${next[0].toUpperCase() + next.slice(1)} theme enabled.`, 'info', 1800);
  });

  document.addEventListener('pointerdown', (event) => {
    if (!startMenu.hidden && !event.target.closest('#start-menu') && !event.target.closest('#launcher-button')) closeLauncher();
    if (!calendarPopover.hidden && !event.target.closest('#calendar-popover') && !event.target.closest('#clock-button')) closeCalendar();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
      closeLauncher();
      closeCalendar();
    }
    if (event.ctrlKey && event.altKey && event.key.toLowerCase() === 't') { event.preventDefault(); openApp('terminal'); }
    if (event.ctrlKey && event.altKey && event.key.toLowerCase() === 'e') { event.preventDefault(); openApp('files'); }
  });

  Nimbus.$('#desktop').addEventListener('contextmenu', (event) => {
    if (event.target.closest('.app-window, .taskbar, .popover, .desktop-shortcut, .nimbus-dialog')) return;
    event.preventDefault();
    Nimbus.ui.menu(event.clientX, event.clientY, [
      { label: 'New folder on Desktop', icon: 'folder-plus', action: () => createDesktopItem('folder') },
      { label: 'New file on Desktop', icon: 'file-plus', action: () => createDesktopItem('file') },
      { separator: true },
      { label: 'Open Terminal here', icon: 'terminal', action: () => openApp('terminal', { path: `${Nimbus.HOME}/Desktop` }) },
      { label: 'Personalize desktop', icon: 'palette', action: () => openApp('settings', { section: 'appearance' }) }
    ]);
  });

  async function createDesktopItem(type) {
    const folder = type === 'folder';
    const desktopPath = `${Nimbus.HOME}/Desktop`;
    try {
      if (!Nimbus.fs.get(desktopPath)) Nimbus.fs.mkdir(desktopPath, Nimbus.HOME, { parents: true });
      const suggestion = Nimbus.fs.uniquePath(Nimbus.fs.join(desktopPath, folder ? 'New folder' : 'Untitled.txt'));
      const name = await Nimbus.ui.prompt({ title: folder ? 'New Desktop folder' : 'New Desktop file', label: 'Name', value: Nimbus.fs.basename(suggestion), confirmText: 'Create', selectStem: !folder });
      if (!name) return;
      const path = Nimbus.fs.join(desktopPath, name);
      if (folder) Nimbus.fs.mkdir(path);
      else Nimbus.fs.writeFile(path, '', Nimbus.HOME, { exclusive: true });
      Nimbus.ui.toast(`${folder ? 'Folder' : 'File'} created on Desktop.`);
    } catch (error) { Nimbus.ui.toast(error.message, 'error'); }
  }

  Nimbus.fs.addEventListener('change', renderDesktop);
  applySettings();
  renderLauncher();
  renderDesktop();
  updateClock();
  setInterval(updateClock, 1000);
  setTimeout(() => Nimbus.$('#boot-screen').classList.add('finished'), 650);
  setTimeout(() => Nimbus.$('#boot-screen').remove(), 1300);
})();
