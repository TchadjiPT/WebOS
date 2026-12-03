(function () {
  'use strict';

  const Nimbus = window.Nimbus;
  const ui = Nimbus.ui = {};

  ui.toast = (message, type = 'success', duration = 3200) => {
    const region = Nimbus.$('#toast-region');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const iconName = type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check';
    toast.innerHTML = `${Nimbus.icon(iconName)}<span></span><button class="toast-close" aria-label="Dismiss notification">${Nimbus.icon('close')}</button>`;
    Nimbus.$('span', toast).textContent = message;
    const remove = () => {
      toast.classList.add('toast-leaving');
      setTimeout(() => toast.remove(), 180);
    };
    Nimbus.$('.toast-close', toast).addEventListener('click', remove);
    region.appendChild(toast);
    while (region.children.length > 4) region.firstElementChild.remove();
    setTimeout(remove, duration);
    return toast;
  };

  function buildDialog({ title, message = '', label = '', value = '', placeholder = '', confirmText = 'Confirm', cancelText = 'Cancel', danger = false, input = false }) {
    const dialog = document.createElement('dialog');
    dialog.className = 'nimbus-dialog';
    dialog.innerHTML = `
      <form class="dialog-card">
        <div class="dialog-symbol">${Nimbus.icon(danger ? 'alert' : input ? 'edit' : 'info')}</div>
        <h2></h2>
        <p class="dialog-message"></p>
        <label class="dialog-field" ${input ? '' : 'hidden'}><span></span><input type="text" autocomplete="off" spellcheck="false"></label>
        <div class="dialog-error" role="alert" hidden></div>
        <div class="dialog-actions"><button type="button" class="button secondary dialog-cancel"></button><button type="submit" class="button ${danger ? 'danger' : 'primary'} dialog-confirm"></button></div>
      </form>`;
    Nimbus.$('h2', dialog).textContent = title;
    Nimbus.$('.dialog-message', dialog).textContent = message;
    Nimbus.$('.dialog-message', dialog).hidden = !message;
    Nimbus.$('.dialog-field span', dialog).textContent = label;
    const field = Nimbus.$('.dialog-field input', dialog);
    field.value = value;
    field.placeholder = placeholder;
    Nimbus.$('.dialog-cancel', dialog).textContent = cancelText;
    Nimbus.$('.dialog-confirm', dialog).textContent = confirmText;
    Nimbus.$('#dialog-root').appendChild(dialog);
    return { dialog, field };
  }

  ui.prompt = (options) => new Promise((resolve) => {
    const { dialog, field } = buildDialog({ ...options, input: true });
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
      dialog.remove();
    };
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      dialog.close();
      finish(null);
    });
    Nimbus.$('.dialog-cancel', dialog).addEventListener('click', () => {
      dialog.close();
      finish(null);
    });
    Nimbus.$('form', dialog).addEventListener('submit', (event) => {
      event.preventDefault();
      const result = field.value.trim();
      if (!result) {
        const error = Nimbus.$('.dialog-error', dialog);
        error.textContent = 'Please enter a value.';
        error.hidden = false;
        field.focus();
        return;
      }
      dialog.close();
      finish(result);
    });
    dialog.showModal();
    field.focus();
    field.select();
    if (options.selectStem && field.value.includes('.')) field.setSelectionRange(0, field.value.lastIndexOf('.'));
  });

  ui.confirm = (options) => new Promise((resolve) => {
    const { dialog } = buildDialog({ ...options, input: false });
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
      dialog.remove();
    };
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      dialog.close();
      finish(false);
    });
    Nimbus.$('.dialog-cancel', dialog).addEventListener('click', () => {
      dialog.close();
      finish(false);
    });
    Nimbus.$('form', dialog).addEventListener('submit', (event) => {
      event.preventDefault();
      dialog.close();
      finish(true);
    });
    dialog.showModal();
    Nimbus.$('.dialog-confirm', dialog).focus();
  });

  ui.menu = (x, y, items) => {
    const menu = Nimbus.$('#context-menu');
    menu.innerHTML = '';
    menu.hidden = false;
    for (const item of items) {
      if (item.separator) {
        const separator = document.createElement('div');
        separator.className = 'context-separator';
        menu.appendChild(separator);
        continue;
      }
      const button = document.createElement('button');
      button.className = `context-item${item.danger ? ' danger-text' : ''}`;
      button.innerHTML = `${Nimbus.icon(item.icon || 'chevron-right')}<span></span>`;
      Nimbus.$('span', button).textContent = item.label;
      button.disabled = Boolean(item.disabled);
      button.addEventListener('click', () => {
        ui.closeMenu();
        item.action?.();
      });
      menu.appendChild(button);
    }
    const width = 220;
    const height = Math.min(items.length * 38 + 12, window.innerHeight - 16);
    menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
    Nimbus.$('button:not(:disabled)', menu)?.focus();
  };

  ui.closeMenu = () => {
    const menu = Nimbus.$('#context-menu');
    menu.hidden = true;
    menu.innerHTML = '';
  };

  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('#context-menu')) ui.closeMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') ui.closeMenu();
  });
  window.addEventListener('blur', ui.closeMenu);

  Nimbus.fs.addEventListener('storageerror', () => {
    ui.toast('Storage is full or unavailable. Your latest change may not persist.', 'error', 6000);
  });
})();
