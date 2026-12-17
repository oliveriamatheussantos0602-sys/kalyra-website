(function () {
  const cfg = window.KALYRA || {};

  // Invite links
  const configured = cfg.clientId && cfg.clientId !== 'YOUR_CLIENT_ID';
  const invite = configured
    ? 'https://discord.com/oauth2/authorize?' +
      new URLSearchParams({
        client_id: cfg.clientId,
        permissions: cfg.permissions || '0',
        scope: 'bot applications.commands',
      })
    : '';
  document.querySelectorAll('[data-invite]').forEach((a) => {
    if (invite) a.href = invite;
    else {
      a.href = '#';
      a.title = 'Set clientId in config.js';
    }
  });

  // Optional footer links
  document.querySelectorAll('[data-config-link]').forEach((a) => {
    const url = cfg[a.dataset.configLink];
    if (url) a.href = url;
    else a.remove();
  });

  // Intro: plays once per session, skippable (button, Esc or click); hidden entirely for reduced motion (CSS).
  const intro = document.getElementById('intro');
  if (intro) {
    const seen = (() => { try { return sessionStorage.getItem('kalyra-intro') === '1'; } catch { return false; } })();
    const done = () => { intro.remove(); try { sessionStorage.setItem('kalyra-intro', '1'); } catch { /* ignore */ } };
    if (seen || matchMedia('(prefers-reduced-motion: reduce)').matches) intro.remove();
    else {
      document.getElementById('intro-skip').addEventListener('click', done);
      intro.addEventListener('click', done);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(); }, { once: true });
      setTimeout(done, 2800);
    }
  }

  // Real stat only: number of servers that have KALYRA installed (counted by the API from its database).
  const strip = document.getElementById('stat-strip');
  if (strip) {
    fetch('/api/stats', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j && Number.isInteger(j.guilds) && j.guilds > 0) { strip.textContent = 'Running in ' + j.guilds.toLocaleString() + ' server' + (j.guilds === 1 ? '' : 's'); strip.hidden = false; } })
      .catch(() => { /* hide on failure: never show unverified numbers */ });
  }

  // Mobile menu
  const header = document.querySelector('.header');
  const toggle = document.querySelector('.nav-toggle');
  if (header && toggle) {
    toggle.addEventListener('click', () => {
      const open = header.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    header.querySelectorAll('.nav a').forEach((a) =>
      a.addEventListener('click', () => {
        header.classList.remove('nav-open');
        toggle.setAttribute('aria-expanded', 'false');
      }),
    );
  }

  // API connection badge (goes site -> Pages Function -> InjectCloud API)
  const badge = document.getElementById('api-status');
  if (badge) {
    const set = (state, text) => {
      badge.dataset.state = state;
      badge.querySelector('.status-text').textContent = text;
    };
    fetch('/api/status', { cache: 'no-store' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => set(ok ? 'up' : 'degraded', ok ? 'Platform online' : j.error ? 'Platform unavailable' : 'Degraded'))
      .catch(() => set('down', 'Platform unreachable'));
  }
})();
