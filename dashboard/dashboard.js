(function () {
  const $ = (id) => document.getElementById(id);
  const views = ['loading', 'login', 'guilds', 'guild'];
  const show = (name) => views.forEach((v) => ($('view-' + v).hidden = v !== name));
  const MODULES = ['moderation', 'security', 'tickets', 'economy', 'social', 'rpg', 'community', 'automation', 'architect', 'backup'];
  let canUseArchitect = false; // from /auth/me; the API still enforces it on every request

  // Everything is rendered with textContent / value — never innerHTML (API data contains user input).
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'value') node.value = v;
      else if (k === 'checked') node.checked = !!v;
      else if (v !== false && v != null) node.setAttribute(k, v);
    });
    children.flat().forEach((c) => c != null && node.append(c));
    return node;
  }
  const clear = (n) => n.replaceChildren();

  function notice(text, kind) {
    const n = $('notice');
    n.textContent = text;
    n.dataset.kind = kind || 'info';
    n.hidden = !text;
    if (text) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function api(path, options) {
    let res;
    try {
      const init = { credentials: 'same-origin', cache: 'no-store', ...options };
      if (init.body && typeof init.body !== 'string') {
        init.body = JSON.stringify(init.body);
        init.headers = { 'Content-Type': 'application/json', ...(init.headers || {}) };
      }
      res = await fetch(path, init);
    } catch {
      const e = new Error('Cannot reach the KALYRA API. Try again in a moment.');
      e.code = 'network';
      throw e;
    }
    let body = null;
    try { body = await res.json(); } catch { /* non-JSON */ }
    if (!res.ok) {
      const e = new Error((body && body.error) || 'Request failed (' + res.status + ')');
      e.status = res.status;
      // Session expired while using the dashboard: go back to the login screen.
      if (res.status === 401 && !path.startsWith('/auth/')) {
        show('login');
        notice('Your session expired. Please log in again.', 'error');
      }
      throw e;
    }
    return body;
  }

  const ERRORS = {
    access_denied: 'Login was cancelled.',
    invalid_state: 'Login session expired. Please try again.',
    missing_code: 'Discord did not return a login code. Please try again.',
    oauth_failed: 'Discord login failed. Please try again.',
  };
  const fmt = (d) => new Date(d).toLocaleString();
  const card = (title, ...rows) => el('article', { class: 'card' }, el('h3', { text: title }), ...rows);
  const line = (t) => el('p', { text: t });
  const muted = (t) => el('p', { class: 'muted', text: t });

  // ── generic settings form ───────────────────────────────────────
  // field: { key, label, type: text|number|bool|select|domains, options?, min?, max?, nullable? }
  function form(title, fields, data, save) {
    const inputs = {};
    const rows = fields.map((f) => {
      const v = data[f.key];
      let input;
      if (f.type === 'bool') input = el('input', { type: 'checkbox', checked: v });
      else if (f.type === 'select') input = el('select', {}, f.options.map((o) => el('option', { value: o, text: o })));
      else if (f.type === 'number') input = el('input', { type: 'number', min: f.min, max: f.max });
      else input = el('input', { type: 'text', maxlength: f.max || 500 });
      if (f.type === 'select') input.value = v;
      else if (f.type === 'number') input.value = v ?? '';
      else if (f.type === 'domains') input.value = (v || []).join(', ');
      else if (f.type !== 'bool') input.value = v ?? '';
      inputs[f.key] = input;
      return el('label', { class: 'field' }, el('span', { text: f.label }), input);
    });
    const status = el('p', { class: 'muted' });
    const btn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save' });
    btn.addEventListener('click', async () => {
      const body = {};
      for (const f of fields) {
        const i = inputs[f.key];
        if (f.type === 'bool') body[f.key] = i.checked;
        else if (f.type === 'number') { if (i.value !== '') body[f.key] = Number(i.value); }
        else if (f.type === 'domains') body[f.key] = i.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
        else if (f.nullable) body[f.key] = i.value.trim() === '' ? null : i.value.trim();
        else body[f.key] = i.value;
      }
      btn.disabled = true; status.textContent = 'Saving…';
      try { await save(body); status.textContent = 'Saved ✓'; }
      catch (err) { status.textContent = err.message; }
      finally { btn.disabled = false; }
    });
    return el('article', { class: 'card' }, el('h3', { text: title }), ...rows, el('div', { class: 'row' }, btn, status));
  }

  // ── tabs ────────────────────────────────────────────────────────
  const TABS = ['Overview', 'Analytics', 'Settings', 'Tickets', 'Moderation', 'Backups', 'Security', 'Audit'];
  let current = null;
  let forceSecurityRefresh = false;

  function setSide(open) {
    const side = $('side'), bd = $('side-backdrop'), btn = $('side-open');
    if (!side) return;
    side.classList.toggle('is-open', open);
    bd.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  }
  const TAB_GROUPS = [
    ['General', ['Overview', 'Analytics', 'Settings']],
    ['Operations', ['Tickets', 'Moderation', 'Security']],
    ['Data', ['Backups', 'Audit', 'Architect']],
  ];
  function renderTabs(active) {
    const bar = $('tabs');
    clear(bar);
    TAB_GROUPS.forEach(([label, names]) => {
      const list = names.filter((t) => t !== 'Architect' || canUseArchitect);
      if (!list.length) return;
      bar.append(el('p', { class: 'side-label', text: label }));
      list.forEach((t) => {
        const b = el('button', { class: 'tab' + (t === active ? ' active' : ''), type: 'button', role: 'tab', 'aria-selected': String(t === active), text: t });
        b.addEventListener('click', () => openTab(t));
        bar.append(b);
      });
    });
    const title = $('tab-title');
    if (title) title.textContent = active;
  }

  async function openTab(tab) {
    setSide(false);
    renderTabs(tab);
    const box = $('guild-cards');
    clear(box);
    box.append(muted('Loading…'));
    notice('');
    const id = encodeURIComponent(current.id);
    const base = '/api/guilds/' + id;
    try {
      const out = [];
      if (tab === 'Overview') {
        const [config, stats] = await Promise.all([api(base + '/config'), api(base + '/stats')]);
        // An empty list means "everything on" (the default for a new server).
        const mods = new Set(config.modulesEnabled && config.modulesEnabled.length ? config.modulesEnabled : MODULES);
        const checks = MODULES.map((m) => {
          const c = el('input', { type: 'checkbox', checked: mods.has(m), id: 'mod-' + m });
          return el('label', { class: 'check' }, c, el('span', { text: m }));
        });
        const status = el('p', { class: 'muted' });
        const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save modules' });
        save.addEventListener('click', async () => {
          const chosen = MODULES.filter((m) => $('mod-' + m).checked);
          if (!chosen.length) { status.textContent = 'Keep at least one module enabled.'; return; }
          status.textContent = 'Saving…';
          try {
            // All modules on is stored as an empty list, so modules added later are on by default too.
            await api(base + '/modules', { method: 'PATCH', body: { modulesEnabled: chosen.length === MODULES.length ? [] : chosen } });
            status.textContent = 'Saved ✓ (applies to slash commands within ~30 seconds)';
          } catch (e) { status.textContent = e.message; }
        });
        const mod7 = Object.entries(stats.moderationLast7d).map(([k, v]) => k + ': ' + v).join(', ') || 'none';
        out.push(
          card('Server', line('Language: ' + (config.locale || 'en-US'))),
          card('Numbers', line('Tickets: ' + stats.tickets.open + ' open / ' + stats.tickets.total + ' total'), line('Moderation (7d): ' + mod7), line('Active warnings: ' + stats.activeWarnings), line('Economy accounts: ' + stats.economy.accounts), line('XP-tracked users: ' + stats.social.trackedUsers)),
          card('Modules', el('div', { class: 'checks' }, checks), el('div', { class: 'row' }, save, status)),
        );
      } else if (tab === 'Analytics') {
        const stats = await api(base + '/stats');
        const modEntries = Object.entries(stats.moderationLast7d || {}).sort((a, b) => b[1] - a[1]);
        const modTotal = modEntries.reduce((sum, entry) => sum + Number(entry[1] || 0), 0);
        const topUsers = (stats.social.top || []).map((user, index) => line((index + 1) + '. ' + user.userId + ' · nível ' + user.level + ' · ' + user.xp + ' XP'));
        out.push(
          card('Support', line('Tickets opened: ' + stats.tickets.total), line('Tickets currently open: ' + stats.tickets.open)),
          card('Moderation', line('Actions in the last 7 days: ' + modTotal), ...(modEntries.length ? modEntries.map(([name, count]) => line(name + ': ' + count)) : [muted('No moderation actions recorded in this period.')]), line('Active warnings: ' + stats.activeWarnings)),
          card('Community', line('Active giveaways: ' + stats.community.activeGiveaways), line('Open suggestions: ' + stats.community.openSuggestions)),
          card('Engagement', line('Tracked XP accounts: ' + stats.social.trackedUsers), ...(topUsers.length ? topUsers : [muted('No XP ranking data yet.')])) ,
          card('Economy', line('Accounts: ' + stats.economy.accounts), line('Wallet total: ' + stats.economy.inWallets), line('Bank total: ' + stats.economy.inBanks)),
        );
      } else if (tab === 'Security') {
        const endpoint = base + '/security/audit' + (forceSecurityRefresh ? '?refresh=1' : '');
        forceSecurityRefresh = false;
        const report = await api(endpoint);
        const findings = report.findings || [];
        const critical = findings.filter((item) => item.severity === 'critical').length;
        const warnings = findings.filter((item) => item.severity === 'warning').length;
        const info = findings.filter((item) => item.severity === 'info').length;
        const refresh = el('button', { class: 'btn btn-primary', type: 'button', text: 'Run again' });
        refresh.addEventListener('click', () => { forceSecurityRefresh = true; openTab('Security'); });
        out.push(card('Live security review',
          line('Generated: ' + fmt(report.generatedAt)),
          line('Critical: ' + critical + ' · Warnings: ' + warnings + ' · Informational: ' + info),
          line('Detected structure: ' + report.inventory.roles + ' roles · ' + report.inventory.channels + ' channels'),
          el('div', { class: 'row' }, refresh),
          muted('This is a read-only automated review. It does not change roles, channels or permissions.'),
        ));
        findings.forEach((finding) => {
          const prefix = finding.severity === 'critical' ? '🔴 ' : finding.severity === 'warning' ? '🟠 ' : '🟢 ';
          out.push(card(prefix + finding.title, line(finding.detail), muted('Recommendation: ' + finding.recommendation)));
        });
      } else if (tab === 'Architect') {
        const data = await api(base + '/architect/plans');
        if (!data.items.length) {
          out.push(card('KALYRA Architect', muted('No plans found. Start a creation or editing workflow with /architect in the Discord server.')));
        }
        data.items.forEach((plan) => {
          const preview = plan.preview || {};
          const result = plan.result || {};
          const resultSummary = typeof result.succeeded === 'number'
            ? ' · ' + result.succeeded + ' successful step(s), ' + (result.failed || 0) + ' failed'
            : '';
          out.push(card((plan.mode || 'plan').toUpperCase() + ' · ' + (plan.status || 'unknown'),
            line(plan.request || 'No request text stored.'),
            line(preview.summary || 'Preview summary unavailable.'),
            line('Created: ' + fmt(plan.createdAt) + ' · Operations: ' + ((preview.creates || 0) + (preview.updates || 0) + (preview.deletes || 0)) + ' · Deletes: ' + (preview.deletes || 0) + resultSummary),
            muted(plan.expiresAt ? 'Preview expiration: ' + fmt(plan.expiresAt) : 'No expiration stored.'),
          ));
        });
        const latestAnalysis = data.items[0] && data.items[0].analysis;
        if (latestAnalysis && Array.isArray(latestAnalysis.channels)) {
          const channels = latestAnalysis.channels;
          const categories = channels.filter((channel) => channel.kind === 'category');
          const structureRows = categories.slice(0, 12).map((category) => {
            const children = channels.filter((channel) => channel.parentId === category.id && channel.kind !== 'category');
            return line('📁 ' + category.name + (children.length ? '  ·  ' + children.map((channel) => (channel.kind === 'voice' ? '🔊 ' : '# ') + channel.name).join('  ') : '  ·  empty'));
          });
          const orphanChannels = channels.filter((channel) => channel.kind !== 'category' && !channel.parentId);
          orphanChannels.slice(0, 10).forEach((channel) => structureRows.push(line((channel.kind === 'voice' ? '🔊 ' : '# ') + channel.name + '  ·  uncategorized')));
          const roles = Array.isArray(latestAnalysis.roles) ? latestAnalysis.roles.slice(0, 20).map((role) => line('◆ ' + role.name)) : [];
          out.push(card('Structure snapshot · ' + (latestAnalysis.guildName || current.name),
            muted('Read-only snapshot captured when the latest Architect plan was created.'),
            ...(structureRows.length ? structureRows : [muted('No channel snapshot available.')]),
            ...(roles.length ? [muted('Roles'), ...roles] : []),
          ));
        }
        out.push(card('Execution controls', muted('For safety, planning, preview, redo, confirmation and resume continue inside Discord. The dashboard shows plan history and its latest structure snapshot only.')));
      } else if (tab === 'Settings') {
        const [config, sec] = await Promise.all([api(base + '/config'), api(base + '/security')]);
        const eco = config.economy || {};
        const soc = config.social || {};
        const com = config.community || {};
        out.push(
          form('Economy', [
            { key: 'currencyName', label: 'Currency name', type: 'text', max: 20 },
            { key: 'currencySymbol', label: 'Symbol', type: 'text', max: 8 },
            { key: 'startingBalance', label: 'Starting balance', type: 'number', min: 0, max: 1000000 },
            { key: 'dailyAmount', label: 'Daily reward', type: 'number', min: 1, max: 1000000 },
            { key: 'workMin', label: 'Work minimum', type: 'number', min: 1 },
            { key: 'workMax', label: 'Work maximum', type: 'number', min: 1 },
          ], { currencyName: 'coins', currencySymbol: '🪙', startingBalance: 100, dailyAmount: 100, workMin: 10, workMax: 50, ...eco }, (b) => api(base + '/economy', { method: 'PUT', body: b })),
          form('Social / XP', [
            { key: 'xpPerMessage', label: 'XP per message', type: 'number', min: 1, max: 100 },
            { key: 'xpCooldown', label: 'Cooldown (seconds)', type: 'number', min: 10, max: 3600 },
            { key: 'levelUpChannelId', label: 'Level-up channel ID (empty = same channel)', type: 'text', nullable: true, max: 25 },
          ], { xpPerMessage: 15, xpCooldown: 60, ...soc }, (b) => api(base + '/social', { method: 'PUT', body: b })),
          form('Security / AutoMod', [
            { key: 'antiSpam', label: 'Anti-spam', type: 'bool' },
            { key: 'antiFlood', label: 'Anti-flood', type: 'bool' },
            { key: 'antiInvite', label: 'Block invites', type: 'bool' },
            { key: 'linkFilter', label: 'Link filter', type: 'bool' },
            { key: 'antiRaid', label: 'Anti-raid', type: 'bool' },
            { key: 'watchPermissions', label: 'Watch admin permissions', type: 'bool' },
            { key: 'action', label: 'Action', type: 'select', options: ['delete', 'timeout', 'kick'] },
            { key: 'spamMessages', label: 'Spam: messages…', type: 'number', min: 3, max: 20 },
            { key: 'spamWindowSec', label: '…within seconds', type: 'number', min: 3, max: 60 },
            { key: 'raidJoins', label: 'Raid: joins…', type: 'number', min: 3, max: 50 },
            { key: 'raidWindowSec', label: '…within seconds', type: 'number', min: 5, max: 120 },
            { key: 'timeoutSeconds', label: 'Timeout (seconds)', type: 'number', min: 60, max: 604800 },
            { key: 'modLogChannelId', label: 'Mod-log channel ID', type: 'text', nullable: true, max: 25 },
            { key: 'alertChannelId', label: 'Alert channel ID', type: 'text', nullable: true, max: 25 },
            { key: 'allowedDomains', label: 'Allowed domains (comma separated)', type: 'domains' },
          ], sec, (b) => api(base + '/security', { method: 'PUT', body: b })),
          form('Welcome / goodbye', [
            { key: 'welcomeChannelId', label: 'Welcome channel ID', type: 'text', nullable: true, max: 25 },
            { key: 'welcomeMessage', label: 'Welcome message ({user} {username} {server} {count})', type: 'text', max: 500 },
            { key: 'goodbyeChannelId', label: 'Goodbye channel ID', type: 'text', nullable: true, max: 25 },
            { key: 'goodbyeMessage', label: 'Goodbye message', type: 'text', max: 500 },
            { key: 'suggestionChannelId', label: 'Suggestions channel ID', type: 'text', nullable: true, max: 25 },
          ], { welcomeMessage: 'Welcome {user} to **{server}**!', goodbyeMessage: '{user} left **{server}**.', ...com }, (b) => api(base + '/community', { method: 'PUT', body: b })),
        );
      } else if (tab === 'Tickets') {
        const t = await api(base + '/tickets');
        if (!t.items.length) out.push(card('Tickets', muted('No tickets yet.')));
        t.items.forEach((x) => {
          const link = el('a', { href: base + '/tickets/' + encodeURIComponent(x.id) + '/transcript', target: '_blank', rel: 'noopener', text: 'Transcript' });
          out.push(card('#' + x.id.slice(-6) + ' · ' + (x.category ? x.category.name : ''), line('State: ' + x.state), line('Created: ' + fmt(x.createdAt)), el('p', {}, link)));
        });
      } else if (tab === 'Moderation') {
        const m = await api(base + '/moderation/logs?limit=50');
        out.push(card('Latest actions', ...(m.items.length ? m.items.map((x) => line(fmt(x.createdAt) + ' — ' + x.action + (x.reason ? ': ' + x.reason : ''))) : [muted('Nothing yet.')])));
      } else if (tab === 'Backups') {
        const b = await api(base + '/backups');
        const list = b.items.length ? b.items.map((x) => line(x.id + ' · ' + (x.name || '') + ' · ' + fmt(x.createdAt) + ' · ' + x.roles + ' roles, ' + x.channels + ' channels')) : [muted('No backups yet. Create one in Discord with /backup create.')];
        out.push(card('Backups', ...list, muted('Restore stays in Discord (/backup restore): owner only, with preview and confirmation.')));
        if (b.items.length >= 2) {
          const selA = el('select', {}, b.items.map((x) => el('option', { value: x.id, text: (x.name || x.id) + ' · ' + fmt(x.createdAt) })));
          const selB = el('select', {}, b.items.map((x) => el('option', { value: x.id, text: (x.name || x.id) + ' · ' + fmt(x.createdAt) })));
          selB.selectedIndex = 1;
          const result = el('div');
          const go = el('button', { class: 'btn btn-primary', type: 'button', text: 'Compare' });
          go.addEventListener('click', async () => {
            clear(result);
            try {
              const d = await api(base + '/backups/compare?a=' + encodeURIComponent(selA.value) + '&b=' + encodeURIComponent(selB.value));
              [['Roles', d.roles], ['Channels', d.channels]].forEach(([n, x]) => result.append(line(n + ' — added ' + x.added.length + ', removed ' + x.removed.length + ', changed ' + x.changed.length), muted([].concat(x.added.slice(0, 5).map((v) => '+' + v), x.removed.slice(0, 5).map((v) => '−' + v), x.changed.slice(0, 5).map((v) => '~' + v)).join('  '))));
            } catch (e) { result.append(muted(e.message)); }
          });
          out.push(card('Compare', el('label', { class: 'field' }, el('span', { text: 'From' }), selA), el('label', { class: 'field' }, el('span', { text: 'To' }), selB), el('div', { class: 'row' }, go), result));
        }
      } else if (tab === 'Audit') {
        const a = await api(base + '/audit');
        out.push(card('Audit log', ...(a.items.length ? a.items.map((x) => line(fmt(x.createdAt) + ' — ' + x.action)) : [muted('Nothing yet.')])));
      }
      clear(box);
      out.forEach((n) => box.append(n));
    } catch (err) {
      clear(box);
      notice(err.message, 'error');
    }
  }

  function openGuild(guild) {
    current = guild;
    show('guild');
    $('guild-title').textContent = guild.name || guild.id;
    openTab('Overview');
  }

  async function init() {
    const params = new URLSearchParams(location.search);
    if (params.get('error')) {
      notice(ERRORS[params.get('error')] || 'Something went wrong. Please try again.', 'error');
      history.replaceState(null, '', location.pathname);
    }
    let me;
    try {
      me = await api('/auth/me');
    } catch (err) {
      show('login');
      if (err.status !== 401) notice(err.message, 'error');
      return;
    }
    canUseArchitect = me.architect === true;
    $('user-name').textContent = me.username;
    if (me.avatar) {
      const img = $('user-avatar');
      img.src = 'https://cdn.discordapp.com/avatars/' + encodeURIComponent(me.id) + '/' + encodeURIComponent(me.avatar) + '.png?size=48';
      img.hidden = false;
    }
    $('user-box').hidden = false;
    try {
      const data = await api('/api/guilds');
      const list = $('guild-list');
      list.replaceChildren(...data.items.map((g) => {
        const btn = el('button', { class: 'card card-button', type: 'button' }, el('h3', { text: g.name || g.id }), el('p', { class: 'muted', text: 'Manage →' }));
        btn.addEventListener('click', () => openGuild(g));
        return btn;
      }));
      $('guilds-lead').textContent = data.items.length ? 'Choose a server to manage.' : '';
      $('guilds-empty').hidden = data.items.length > 0;
      show('guilds');
    } catch (err) {
      show('login');
      if (err.status !== 401) notice(err.message, 'error');
    }
  }

  $('side-open').addEventListener('click', () => setSide(true));
  $('side-backdrop').addEventListener('click', () => setSide(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setSide(false); });
  $('back').addEventListener('click', () => { setSide(false); notice(''); show('guilds'); });
  $('logout').addEventListener('click', async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    location.reload();
  });
  init();
})();
