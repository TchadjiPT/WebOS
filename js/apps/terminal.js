(function () {
  'use strict';

  const Nimbus = window.Nimbus;

  function tokenize(input) {
    const tokens = [];
    let token = '';
    let quote = null;
    let escaped = false;
    let started = false;
    for (const character of input) {
      if (escaped) { token += character; escaped = false; started = true; continue; }
      if (character === '\\' && quote !== "'") { escaped = true; started = true; continue; }
      if (quote) {
        if (character === quote) quote = null;
        else token += character;
        started = true;
        continue;
      }
      if (character === '"' || character === "'") { quote = character; started = true; continue; }
      if (/\s/.test(character)) {
        if (started) { tokens.push(token); token = ''; started = false; }
      } else { token += character; started = true; }
    }
    if (escaped) token += '\\';
    if (quote) throw new Error(`Unclosed ${quote} quote.`);
    if (started) tokens.push(token);
    return tokens;
  }

  Nimbus.registerApp({
    id: 'terminal',
    title: 'Terminal',
    icon: 'terminal',
    width: 760,
    height: 480,
    minWidth: 400,
    minHeight: 280,
    singleton: false,
    mount(container, win, options) {
      let cwd = Nimbus.HOME;
      const commandHistory = [];
      let historyIndex = 0;
      container.innerHTML = `
        <div class="terminal">
          <div class="terminal-output" role="log" aria-live="polite" aria-label="Terminal output"></div>
          <form class="terminal-form"><label class="terminal-prompt" for="terminal-input-${win.id}"></label><input id="terminal-input-${win.id}" class="terminal-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Terminal command"><button type="submit" class="terminal-submit" aria-label="Run command">${Nimbus.icon('arrow-right')}</button></form>
        </div>`;
      const $ = (selector) => Nimbus.$(selector, container);
      const output = $('.terminal-output');
      const input = $('.terminal-input');
      const prompt = $('.terminal-prompt');

      function updatePrompt() {
        prompt.textContent = `nimbus@web:${Nimbus.displayPath(cwd)}$`;
        prompt.title = cwd;
      }

      function scroll() { output.scrollTop = output.scrollHeight; }
      function write(text = '', type = '') {
        const line = document.createElement('div');
        line.className = `terminal-line ${type}`.trim();
        line.textContent = text;
        output.appendChild(line);
        scroll();
        return line;
      }

      function writeCommand(command) {
        const line = document.createElement('div');
        line.className = 'terminal-line terminal-command';
        const promptSpan = document.createElement('span');
        promptSpan.className = 'terminal-inline-prompt';
        promptSpan.textContent = `nimbus@web:${Nimbus.displayPath(cwd)}$ `;
        line.append(promptSpan, document.createTextNode(command));
        output.appendChild(line);
        scroll();
      }

      function writeEntries(entries, long = false) {
        if (!entries.length) return write('');
        if (long) {
          for (const entry of entries) write(`${entry.type === 'folder' ? 'd' : '-'}  ${entry.type === 'folder' ? String(entry.size).padStart(4) : Nimbus.formatBytes(entry.size).padStart(7)}  ${Nimbus.formatModified(entry.modified).padEnd(12)}  ${entry.name}${entry.type === 'folder' ? '/' : ''}`);
          return;
        }
        const line = document.createElement('div');
        line.className = 'terminal-line terminal-listing';
        entries.forEach((entry, index) => {
          const span = document.createElement('span');
          span.className = entry.type === 'folder' ? 'terminal-folder' : 'terminal-file';
          span.textContent = entry.name + (entry.type === 'folder' ? '/' : '');
          line.appendChild(span);
          if (index < entries.length - 1) line.appendChild(document.createTextNode('  '));
        });
        output.appendChild(line);
        scroll();
      }

      function targets(args) {
        const paths = args.filter((arg) => !arg.startsWith('-'));
        return paths.length ? paths : ['.'];
      }

      const commands = {
        help(args) {
          const topics = {
            cd: 'cd [folder] — Change the current folder. Supports ~, .., and absolute paths.',
            ls: 'ls [-a] [-l] [path] — List folder contents. -a includes hidden files; -l shows details.',
            mkdir: 'mkdir [-p] <folder…> — Create folders. -p also creates missing parents.',
            touch: 'touch <file…> — Create empty files or update modification times.',
            rm: 'rm [-r] [-f] <path…> — Remove files. -r removes folders recursively; -f ignores missing paths.',
            cat: 'cat <file…> — Print file contents.',
            echo: 'echo [text] [> file] — Print text or write/append it to a file with > or >>.',
            open: 'open <path> — Open a folder in Files or a file in Editor.',
            theme: 'theme [dark|light|pink] — Show or change the desktop theme.'
          };
          if (args[0]) {
            if (!topics[args[0]]) throw new Error(`help: no help topic for “${args[0]}”.`);
            return write(topics[args[0]]);
          }
          write('NIMBUS TERMINAL — available commands', 'terminal-accent');
          write('  cd       Change folder             pwd      Print current folder');
          write('  ls       List folder contents       mkdir    Create folders');
          write('  touch    Create or update files     rm       Remove files or folders');
          write('  cat      Read files                 echo     Print or write text');
          write('  tree     Show a folder tree         open     Open a path in an app');
          write('  clear    Clear the screen           history  Show command history');
          write('  theme    Change color theme         date     Show date and time');
          write('  whoami   Print current user         exit     Close this terminal');
          write('\nType “help <command>” for details. Tab completes paths; ↑ and ↓ recall history.', 'terminal-muted');
        },
        pwd() { write(cwd); },
        cd(args) {
          if (args.length > 1) throw new Error('cd: too many arguments.');
          const path = Nimbus.fs.resolve(args[0] || '~', cwd);
          const node = Nimbus.fs.get(path);
          if (!node) throw new Error(`cd: ${args[0]}: No such file or folder.`);
          if (node.type !== 'folder') throw new Error(`cd: ${args[0]}: Not a folder.`);
          cwd = path;
          updatePrompt();
        },
        ls(args) {
          const showHidden = args.includes('-a') || args.includes('-la') || args.includes('-al');
          const long = args.includes('-l') || args.includes('-la') || args.includes('-al');
          const requested = targets(args);
          requested.forEach((target, index) => {
            const path = Nimbus.fs.resolve(target, cwd);
            const stat = Nimbus.fs.stat(path);
            if (requested.length > 1) {
              if (index) write('');
              write(`${target}:`, 'terminal-accent');
            }
            if (stat.type === 'file') write(stat.name);
            else {
              const entries = Nimbus.fs.list(path).filter((entry) => showHidden || !entry.name.startsWith('.'));
              writeEntries(entries, long);
            }
          });
        },
        mkdir(args) {
          const parents = args.includes('-p');
          const paths = args.filter((arg) => arg !== '-p');
          if (!paths.length) throw new Error('mkdir: missing folder name.');
          for (const path of paths) {
            const created = Nimbus.fs.mkdir(path, cwd, { parents });
            write(`Created ${Nimbus.displayPath(created)}`, 'terminal-muted');
          }
        },
        touch(args) {
          if (!args.length) throw new Error('touch: missing file name.');
          for (const path of args) Nimbus.fs.touch(path, cwd);
        },
        rm(args) {
          const recursive = args.some((arg) => /^-[a-z]*r[a-z]*$/i.test(arg));
          const force = args.some((arg) => /^-[a-z]*f[a-z]*$/i.test(arg));
          const paths = args.filter((arg) => !arg.startsWith('-'));
          if (!paths.length) throw new Error('rm: missing path.');
          for (const path of paths) {
            const resolved = Nimbus.fs.resolve(path, cwd);
            Nimbus.fs.remove(resolved, Nimbus.HOME, { recursive, force });
            if (!force) write(`Removed ${Nimbus.displayPath(resolved)}`, 'terminal-muted');
          }
        },
        cat(args) {
          if (!args.length) throw new Error('cat: missing file name.');
          for (const path of args) write(Nimbus.fs.readFile(path, cwd).replace(/\n$/, ''));
        },
        echo(args) {
          const redirectIndex = args.findIndex((arg) => arg === '>' || arg === '>>');
          if (redirectIndex === -1) return write(args.join(' '));
          const target = args[redirectIndex + 1];
          if (!target || args.length > redirectIndex + 2) throw new Error('echo: use echo text > file or echo text >> file.');
          const path = Nimbus.fs.resolve(target, cwd);
          const text = args.slice(0, redirectIndex).join(' ') + '\n';
          const previous = args[redirectIndex] === '>>' && Nimbus.fs.get(path) ? Nimbus.fs.readFile(path) : '';
          Nimbus.fs.writeFile(path, previous + text);
        },
        clear() { output.innerHTML = ''; },
        date() { write(new Date().toString()); },
        whoami() { write('nimbus'); },
        history() { commandHistory.forEach((command, index) => write(`${String(index + 1).padStart(4)}  ${command}`)); },
        theme(args) {
          if (!args.length) return write(`Current theme: ${Nimbus.settings.get().theme}`);
          if (!['dark', 'light', 'pink'].includes(args[0])) throw new Error('theme: choose dark, light, or pink.');
          Nimbus.settings.setTheme(args[0]);
          write(`Theme changed to ${args[0]}.`, 'terminal-success');
        },
        open(args) {
          if (args.length !== 1) throw new Error('open: specify one file or folder path.');
          const path = Nimbus.fs.resolve(args[0], cwd);
          const stat = Nimbus.fs.stat(path);
          Nimbus.wm.open(stat.type === 'folder' ? 'files' : 'editor', { path });
          write(`Opening ${Nimbus.displayPath(path)}…`, 'terminal-muted');
        },
        tree(args) {
          const path = Nimbus.fs.resolve(args[0] || '.', cwd);
          const stat = Nimbus.fs.stat(path);
          if (stat.type !== 'folder') throw new Error('tree: not a folder.');
          write(stat.name === '/' ? '/' : stat.name, 'terminal-accent');
          const walk = (folderPath, prefix = '') => {
            const entries = Nimbus.fs.list(folderPath);
            entries.forEach((entry, index) => {
              const last = index === entries.length - 1;
              write(`${prefix}${last ? '└── ' : '├── '}${entry.name}${entry.type === 'folder' ? '/' : ''}`);
              if (entry.type === 'folder') walk(entry.path, `${prefix}${last ? '    ' : '│   '}`);
            });
          };
          walk(path);
        },
        exit() { win.close(); }
      };

      function run(raw) {
        if (!raw.trim()) return;
        try {
          const tokens = tokenize(raw);
          if (!tokens.length) return;
          const command = tokens.shift();
          if (!Object.prototype.hasOwnProperty.call(commands, command)) throw new Error(`${command}: command not found. Type “help” for available commands.`);
          commands[command](tokens);
        } catch (error) { write(error.message || String(error), 'terminal-error'); }
        scroll();
      }

      function completePath() {
        const beforeCursor = input.value.slice(0, input.selectionStart);
        const match = beforeCursor.match(/(?:^|\s)([^\s]*)$/);
        if (!match) return;
        const token = match[1];
        const slash = token.lastIndexOf('/');
        const directoryPart = slash >= 0 ? token.slice(0, slash + 1) : '';
        const fragment = slash >= 0 ? token.slice(slash + 1) : token;
        try {
          const directory = Nimbus.fs.resolve(directoryPart || '.', cwd);
          const matches = Nimbus.fs.list(directory).filter((entry) => entry.name.startsWith(fragment));
          if (!matches.length) return;
          if (matches.length === 1) {
            const entry = matches[0];
            let completion = `${directoryPart}${entry.name}${entry.type === 'folder' ? '/' : ''}`;
            if (/\s/.test(completion)) completion = `"${completion}"`;
            const start = input.selectionStart - token.length;
            input.setRangeText(completion, start, input.selectionStart, 'end');
          } else {
            writeCommand(input.value);
            writeEntries(matches);
          }
        } catch (_) { /* No completion when the parent path is invalid. */ }
      }

      $('.terminal-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const raw = input.value;
        writeCommand(raw);
        input.value = '';
        if (raw.trim()) {
          commandHistory.push(raw);
          historyIndex = commandHistory.length;
        }
        run(raw);
      });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          if (historyIndex > 0) historyIndex -= 1;
          input.value = commandHistory[historyIndex] || '';
          requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
        } else if (event.key === 'ArrowDown') {
          event.preventDefault();
          if (historyIndex < commandHistory.length) historyIndex += 1;
          input.value = commandHistory[historyIndex] || '';
        } else if (event.key === 'Tab') {
          event.preventDefault();
          completePath();
        } else if (event.ctrlKey && event.key.toLowerCase() === 'l') {
          event.preventDefault();
          output.innerHTML = '';
        } else if (event.ctrlKey && event.key.toLowerCase() === 'c') {
          event.preventDefault();
          writeCommand(`${input.value}^C`);
          input.value = '';
        }
      });
      $('.terminal').addEventListener('click', (event) => {
        if (!window.getSelection().toString() && !event.target.closest('button')) input.focus();
      });
      if (options.path) {
        const path = Nimbus.fs.resolve(options.path);
        if (Nimbus.fs.get(path)?.type === 'folder') cwd = path;
      }
      updatePrompt();
      write('Nimbus Terminal 1.0 · local session', 'terminal-accent');
      write('Files are stored on this device. Type “help” to see what you can do.\n', 'terminal-muted');
      setTimeout(() => input.focus(), 80);

      return {
        reuse(nextOptions) {
          if (nextOptions.path && Nimbus.fs.get(nextOptions.path)?.type === 'folder') cwd = Nimbus.fs.resolve(nextOptions.path);
          updatePrompt();
          input.focus();
        },
        execute(command) { writeCommand(command); run(command); }
      };
    }
  });
})();
