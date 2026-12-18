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

  // Intro: plays once per session, skippable (button, Esc or click); hidden for reduced motion.
  const intro = document.getElementById('intro');
  if (intro) {
    const seen = (() => {
      try {
        return sessionStorage.getItem('kalyra-intro') === '1';
      } catch {
        return false;
      }
    })();
    const done = () => {
      intro.classList.add('is-done');
      intro.setAttribute('aria-hidden', 'true');
      setTimeout(() => intro.remove(), 750);
      try {
        sessionStorage.setItem('kalyra-intro', '1');
      } catch {
        /* ignore */
      }
    };
    if (seen || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      intro.remove();
    } else {
      const skipBtn = document.getElementById('intro-skip');
      if (skipBtn) skipBtn.addEventListener('click', (e) => { e.stopPropagation(); done(); });
      intro.addEventListener('click', done);
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') done();
      }, { once: true });
      setTimeout(done, 3000);
    }
  }

  // Real stat only: number of servers that have KALYRA installed.
  const strip = document.getElementById('stat-strip');
  if (strip) {
    fetch('/api/stats', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && Number.isInteger(j.guilds) && j.guilds > 0) {
          strip.textContent =
            'Running in ' +
            j.guilds.toLocaleString() +
            ' server' +
            (j.guilds === 1 ? '' : 's');
          strip.hidden = false;
          const fg = document.getElementById('fact-guilds');
          if (fg) fg.hidden = false;
          const g = document.getElementById('sig-guilds');
          if (g) {
            if (reduce) g.textContent = j.guilds.toLocaleString();
            else {
              const t0 = performance.now();
              const tick = (t) => {
                const p = Math.min(1, (t - t0) / 1200);
                g.textContent = Math.round(j.guilds * (1 - Math.pow(1 - p, 3))).toLocaleString();
                if (p < 1) requestAnimationFrame(tick);
              };
              requestAnimationFrame(tick);
            }
          }
        }
      })
      .catch(() => {
        /* hide on failure */
      });
  }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Header gains a stronger edge after scrolling.
  const hdr = document.querySelector('.header');
  if (hdr) {
    const onScroll = () => hdr.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
  }

  // Count-up for the fact numbers when they scroll into view.
  const counters = document.querySelectorAll('[data-count]');
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        const end = Number(e.target.dataset.count), t0 = performance.now();
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / 900);
          e.target.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.6 });
    counters.forEach((c) => io.observe(c));
  }

  // Hero: illustrative live feed.
  const feed = document.getElementById('feed');
  if (feed) {
    const events = [['warn', 'Invite link removed'], ['timeout', 'Spam in #general'], ['claimed', 'Ticket #0043 claimed'], ['open', 'Ticket #0044 opened'], ['ban', 'Raid account banned'], ['warn', 'Mass mention blocked'], ['claimed', 'Ticket #0041 claimed'], ['timeout', 'Flood in #media']];
    let i = 0;
    const add = () => {
      const [k, t] = events[i++ % events.length];
      const li = document.createElement('li');
      const chip = document.createElement('em');
      chip.className = 'chip' + (k === 'ban' ? ' on' : '');
      chip.textContent = k;
      li.append(chip, document.createTextNode(t));
      feed.prepend(li);
      while (feed.children.length > 5) feed.lastElementChild.remove();
    };
    for (let n = 0; n < 4; n++) add();
    if (!reduce) setInterval(add, 2800);
  }

  // Architect demo: deterministic templates, preview, confirm or cancel (no request is made).
  const plan = document.getElementById('plan');
  if (plan) {
    const TPL = {
      community: { areas: [['Welcome', ['rules', 'announcements', 'introductions']], ['Community', ['general', 'media', 'events']], ['Voice', ['lounge', 'stage']]], roles: ['Admin', 'Moderator', 'Member'] },
      gaming: { areas: [['Recruitment', ['apply-here', 'requirements']], ['Squads', ['squad-chat', 'scrims', 'clips', 'highlights']], ['Voice', ['squad-1', 'squad-2']]], roles: ['Leader', 'Officer', 'Member', 'Recruit'] },
      store: { areas: [['Store', ['catalog', 'announcements']], ['Orders', ['order-status', 'reviews']], ['Voice', ['lounge']]], roles: ['Owner', 'Staff', 'Customer'] },
    };
    const tree = document.getElementById('plan-tree'), state = document.getElementById('plan-state');
    const count = document.getElementById('plan-count'), okBtn = document.getElementById('plan-confirm'), noBtn = document.getElementById('plan-cancel');
    let timers = [];
    const row = (mark, text, cls) => {
      const li = document.createElement('li');
      if (cls) li.className = cls;
      const b = document.createElement('b');
      b.textContent = mark;
      li.append(b, document.createTextNode(text));
      return li;
    };
    const render = () => {
      timers.forEach(clearTimeout); timers = [];
      const tpl = TPL[(document.querySelector('input[name="tpl"]:checked') || {}).value || 'community'];
      const areas = tpl.areas.slice(), roles = tpl.roles.slice();
      if (document.getElementById('opt-support').checked) { areas.push(['Support', ['open-a-ticket', 'faq']]); roles.push('Staff'); }
      tree.replaceChildren();
      areas.forEach(([cat, chans]) => {
        tree.append(row('+', 'Category: ' + cat));
        chans.forEach((c) => tree.append(row('+', 'Channel: #' + c, 'l2')));
      });
      roles.forEach((r) => tree.append(row('+', 'Role: ' + r)));
      count.textContent = tree.children.length + ' operations';
      plan.dataset.state = 'pending';
      state.textContent = 'Sample preview only. No Discord server has been changed.';
      okBtn.disabled = noBtn.disabled = false;
    };
    document.querySelectorAll('input[name="tpl"], #opt-support').forEach((el) => el.addEventListener('change', render));
    okBtn.addEventListener('click', () => {
      okBtn.disabled = noBtn.disabled = true;
      plan.dataset.state = 'running';
      state.textContent = 'Simulating this sample plan…';
      const items = [...tree.children], step = reduce ? 0 : Math.min(110, 2000 / items.length);
      items.forEach((li, n) => timers.push(setTimeout(() => li.classList.add('done'), n * step)));
      timers.push(setTimeout(() => {
        plan.dataset.state = 'confirmed';
        state.textContent = 'Simulation complete: ' + items.length + ' sample operations. No Discord server was changed.';
        noBtn.disabled = false;
        noBtn.textContent = 'Reset';
      }, items.length * step + 50));
    });
    noBtn.addEventListener('click', () => {
      if (plan.dataset.state !== 'pending') { noBtn.textContent = 'Cancel'; render(); return; }
      plan.dataset.state = 'cancelled';
      state.textContent = 'Cancelled. The server was not changed.';
      okBtn.disabled = true;
      noBtn.textContent = 'Start over';
    });
    render();
  }

  // Dashboard showcase tabs.
  const ctabs = document.querySelectorAll('.ctab');
  ctabs.forEach((t) => t.addEventListener('click', () => {
    ctabs.forEach((x) => { const on = x === t; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
    document.querySelectorAll('.cshot').forEach((im) => im.classList.toggle('on', im.dataset.shot === t.dataset.tab));
  }));

  // Mobile menu
  const header = document.querySelector('.header');
  const toggle = document.querySelector('.nav-toggle');
  if (header && toggle) {
    const closeMenu = () => {
      header.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
    };
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = header.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    header.querySelectorAll('.nav a').forEach((a) => a.addEventListener('click', closeMenu));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMenu();
    });
    document.addEventListener('click', (e) => {
      if (header.classList.contains('nav-open') && !header.contains(e.target)) closeMenu();
    });
  }

  // API connection badge
  const badges = ['api-status', 'sig-status'].map((id) => document.getElementById(id)).filter(Boolean);
  if (badges.length) {
    const set = (state, text) => badges.forEach((badge) => {
      badge.dataset.state = state;
      const t = badge.querySelector('.status-text');
      if (t) t.textContent = text;
    });
    fetch('/api/status', { cache: 'no-store' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) =>
        set(ok ? 'up' : 'degraded', ok ? 'Platform online' : j.error ? 'Platform unavailable' : 'Degraded'),
      )
      .catch(() => set('down', 'Platform unreachable'));
  }
})();
