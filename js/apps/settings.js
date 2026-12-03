(function () {
  'use strict';

  const Nimbus = window.Nimbus;

  Nimbus.registerApp({
    id: 'settings',
    title: 'Settings',
    icon: 'settings',
    width: 790,
    height: 590,
    minWidth: 470,
    minHeight: 360,
    singleton: true,
    mount(container, win) {
      container.innerHTML = `
        <div class="settings">
          <header class="settings-header"><div class="settings-heading-icon">${Nimbus.icon('settings')}</div><div><span class="eyebrow">NIMBUS OS</span><h2>Settings</h2><p>Make this workspace feel like yours.</p></div></header>
          <div class="settings-body">
            <section class="settings-section" id="appearance-settings">
              <div class="settings-section-heading"><div><h3>Appearance</h3><p>Color themes are applied instantly and saved on this device.</p></div>${Nimbus.icon('palette')}</div>
              <div class="theme-options" role="radiogroup" aria-label="Color theme">
                <button class="theme-option" data-theme="light" role="radio"><span class="theme-preview preview-light"><i></i><b></b><em></em></span><span><strong>Light</strong><small>Clean and bright</small></span><span class="theme-check">${Nimbus.icon('check')}</span></button>
                <button class="theme-option" data-theme="dark" role="radio"><span class="theme-preview preview-dark"><i></i><b></b><em></em></span><span><strong>Dark</strong><small>Easy on the eyes</small></span><span class="theme-check">${Nimbus.icon('check')}</span></button>
                <button class="theme-option" data-theme="pink" role="radio"><span class="theme-preview preview-pink"><i></i><b></b><em></em></span><span><strong>Pink</strong><small>Soft and playful</small></span><span class="theme-check">${Nimbus.icon('check')}</span></button>
              </div>
              <label class="settings-subtitle">Wallpaper</label>
              <div class="wallpaper-options" role="radiogroup" aria-label="Desktop wallpaper">
                <button class="wallpaper-option wallpaper-aurora" data-wallpaper="aurora" role="radio"><span>Aurora</span></button>
                <button class="wallpaper-option wallpaper-dunes" data-wallpaper="dunes" role="radio"><span>Dunes</span></button>
                <button class="wallpaper-option wallpaper-ocean" data-wallpaper="ocean" role="radio"><span>Ocean</span></button>
                <button class="wallpaper-option wallpaper-mono" data-wallpaper="mono" role="radio"><span>Monochrome</span></button>
              </div>
            </section>

            <section class="settings-section" id="preferences-settings">
              <div class="settings-section-heading"><div><h3>Preferences</h3><p>Small details for a comfortable desktop.</p></div>${Nimbus.icon('clock')}</div>
              <label class="setting-row"><span><strong>Clock format</strong><small>Choose how time appears on the desktop.</small></span><select class="input clock-format"><option value="24">24 hour</option><option value="12">12 hour</option></select></label>
              <label class="setting-row"><span><strong>Reduce motion</strong><small>Minimize window and interface animations.</small></span><input class="switch reduce-motion" type="checkbox" role="switch"></label>
            </section>

            <section class="settings-section" id="storage-settings">
              <div class="settings-section-heading"><div><h3>Storage & data</h3><p>Your virtual drive never leaves this browser.</p></div>${Nimbus.icon('drive')}</div>
              <div class="storage-summary"><div class="storage-summary-icon">${Nimbus.icon('drive')}</div><div><strong>Nimbus Drive</strong><span class="storage-usage"></span><div class="storage-track large"><span></span></div></div></div>
              <div class="storage-actions"><button class="button secondary export-data">${Nimbus.icon('download')}Export backup</button><button class="button secondary import-data">${Nimbus.icon('upload')}Import backup</button><button class="button secondary open-storage">${Nimbus.icon('folder')}Open Files</button><input class="import-file" type="file" accept="application/json,.json" hidden></div>
              <div class="danger-zone"><div><strong>Reset virtual filesystem</strong><p>Restore the original folders and documents. This cannot be undone.</p></div><button class="button danger reset-data">Reset drive</button></div>
            </section>

            <section class="settings-section" id="about-settings">
              <div class="settings-section-heading"><div><h3>About & shortcuts</h3><p>Nimbus OS 1.0 · Vanilla HTML, CSS, and JavaScript</p></div>${Nimbus.icon('info')}</div>
              <div class="shortcut-row"><span>Open Terminal</span><span><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>T</kbd></span></div>
              <div class="shortcut-row"><span>Open Files</span><span><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>E</kbd></span></div>
              <div class="shortcut-row"><span>Switch windows</span><span><kbd>Alt</kbd><kbd>Tab</kbd></span></div>
              <div class="shortcut-row"><span>Save in Editor</span><span><kbd>Ctrl</kbd><kbd>S</kbd></span></div>
            </section>
          </div>
        </div>`;
      const $ = (selector) => Nimbus.$(selector, container);

      function sync() {
        const settings = Nimbus.settings.get();
        Nimbus.$$('.theme-option', container).forEach((button) => {
          const active = button.dataset.theme === settings.theme;
          button.classList.toggle('active', active);
          button.setAttribute('aria-checked', String(active));
        });
        Nimbus.$$('.wallpaper-option', container).forEach((button) => {
          const active = button.dataset.wallpaper === settings.wallpaper;
          button.classList.toggle('active', active);
          button.setAttribute('aria-checked', String(active));
        });
        $('.clock-format').value = settings.clockFormat;
        $('.reduce-motion').checked = settings.reduceMotion;
        updateStorage();
      }

      function updateStorage() {
        const bytes = Nimbus.fs.usage();
        $('.storage-usage').textContent = `${Nimbus.formatBytes(bytes)} used · LocalStorage`;
        $('.storage-track.large span').style.width = `${Math.max(2, Math.min(100, bytes / 5242880 * 100))}%`;
      }

      Nimbus.$$('.theme-option', container).forEach((button) => button.addEventListener('click', () => Nimbus.settings.setTheme(button.dataset.theme)));
      Nimbus.$$('.wallpaper-option', container).forEach((button) => button.addEventListener('click', () => Nimbus.settings.setWallpaper(button.dataset.wallpaper)));
      $('.clock-format').addEventListener('change', () => Nimbus.settings.update({ clockFormat: $('.clock-format').value }));
      $('.reduce-motion').addEventListener('change', () => Nimbus.settings.update({ reduceMotion: $('.reduce-motion').checked }));
      $('.export-data').addEventListener('click', () => {
        Nimbus.download(`nimbus-backup-${new Date().toISOString().slice(0, 10)}.json`, Nimbus.fs.export(), 'application/json');
        Nimbus.ui.toast('Filesystem backup downloaded.');
      });
      $('.import-data').addEventListener('click', () => $('.import-file').click());
      $('.import-file').addEventListener('change', async () => {
        const file = $('.import-file').files[0];
        if (!file) return;
        try {
          const serialized = await file.text();
          const confirmed = await Nimbus.ui.confirm({ title: 'Import filesystem backup?', message: 'Importing will replace the current virtual drive. Export a backup first if you want to keep it.', confirmText: 'Import & replace', cancelText: 'Cancel', danger: true });
          if (!confirmed) return;
          Nimbus.fs.import(serialized);
          Nimbus.ui.toast('Filesystem backup imported.');
        } catch (error) { Nimbus.ui.toast(`Import failed: ${error.message}`, 'error', 5000); }
        finally { $('.import-file').value = ''; }
      });
      $('.open-storage').addEventListener('click', () => Nimbus.wm.open('files'));
      $('.reset-data').addEventListener('click', async () => {
        const confirmed = await Nimbus.ui.confirm({ title: 'Reset your virtual drive?', message: 'All files and folders you created will be deleted and the original Nimbus documents will be restored.', confirmText: 'Reset everything', cancelText: 'Keep my files', danger: true });
        if (!confirmed) return;
        Nimbus.fs.reset();
        Nimbus.ui.toast('Virtual drive restored to its original state.', 'info');
      });
      const themeChanged = sync;
      const fsChanged = updateStorage;
      window.addEventListener('nimbus:settingschange', themeChanged);
      Nimbus.fs.addEventListener('change', fsChanged);
      sync();

      return {
        reuse(options) { if (options.section) Nimbus.$(`#${options.section}-settings`, container)?.scrollIntoView({ block: 'start' }); },
        destroy() {
          window.removeEventListener('nimbus:settingschange', themeChanged);
          Nimbus.fs.removeEventListener('change', fsChanged);
        }
      };
    }
  });
})();
