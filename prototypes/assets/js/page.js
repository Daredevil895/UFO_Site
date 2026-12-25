(() => {
  const doc = document;
  const root = doc.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const header = doc.querySelector('.site-header');
  const progress = doc.querySelector('.read-progress span');
  const sections = [...doc.querySelectorAll('.article .section[id]')];
  const tocLinks = [...doc.querySelectorAll('.toc a[href^="#"]')];
  const reveals = [...doc.querySelectorAll('.reveal')];
  const parallaxItems = [...doc.querySelectorAll('.hero [data-parallax]')];
  const hero = doc.querySelector('.hero');
  const menuToggle = doc.querySelector('.menu-toggle');
  const mobileNav = doc.querySelector('#mobile-nav');
  const themeButtons = [...doc.querySelectorAll('[data-theme-choice]')];
  const themeMeta = doc.querySelector('meta[name="theme-color"]');
  const THEME_KEY = 'ufo-reading-theme';

  /* Reading theme switch (light paper / dark paper). Hero and header stay dark. */
  function applyTheme(theme, persist) {
    const next = theme === 'dark' ? 'dark' : 'light';
    root.dataset.theme = next;
    for (const button of themeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === next));
    }
    if (themeMeta) themeMeta.setAttribute('content', next === 'dark' ? '#0A101A' : '#090C14');
    if (persist) {
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {
        /* Storage can be unavailable (private mode, file://); the switch still works for this page. */
      }
    }
  }

  if (themeButtons.length) {
    applyTheme(root.dataset.theme === 'dark' ? 'dark' : 'light', false);
    for (const button of themeButtons) {
      button.addEventListener('click', () => applyTheme(button.dataset.themeChoice, true));
    }
  }

  /* Scroll-linked UI: reading progress, active TOC item, subtle hero parallax. */
  let ticking = false;

  const updateOnScroll = () => {
    ticking = false;
    const scrollY = window.scrollY || window.pageYOffset;
    const maxScroll = root.scrollHeight - window.innerHeight;

    if (progress) {
      const ratio = maxScroll > 0 ? Math.min(Math.max(scrollY / maxScroll, 0), 1) : 0;
      progress.style.transform = `scaleX(${ratio})`;
    }

    const headerOffset = (header ? header.offsetHeight : 72) + 130;
    let activeId = sections.length ? sections[0].id : '';
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= headerOffset) activeId = section.id;
    }
    for (const link of tocLinks) {
      const isActive = link.getAttribute('href') === `#${activeId}`;
      link.classList.toggle('is-active', isActive);
      if (isActive) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }

    if (hero && !reduceMotion.matches && window.innerWidth >= 900) {
      const heroHeight = hero.offsetHeight;
      const offset = Math.min(scrollY, heroHeight);
      for (const item of parallaxItems) {
        const factor = parseFloat(item.dataset.parallax || '0');
        item.style.setProperty('--parallax-y', `${(offset * factor).toFixed(1)}px`);
      }
    } else {
      for (const item of parallaxItems) item.style.removeProperty('--parallax-y');
    }
  };

  const requestScrollUpdate = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(updateOnScroll);
  };

  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', requestScrollUpdate);
  updateOnScroll();

  reduceMotion.addEventListener?.('change', () => {
    if (reduceMotion.matches) {
      for (const item of parallaxItems) item.style.removeProperty('--parallax-y');
    }
    requestScrollUpdate();
  });

  /* Reveal sections once as they enter the viewport. */
  if ('IntersectionObserver' in window && !reduceMotion.matches) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -7% 0px' }
    );
    for (const el of reveals) revealObserver.observe(el);
  } else {
    for (const el of reveals) el.classList.add('is-visible');
  }

  /* Copy-to-clipboard for macro blocks. */
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const helper = doc.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    doc.body.appendChild(helper);
    helper.select();
    const ok = doc.execCommand('copy');
    helper.remove();
    if (!ok) throw new Error('copy failed');
  }

  for (const button of doc.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      const source = doc.querySelector(button.dataset.copy);
      if (!source) return;
      const originalLabel = button.dataset.label || button.textContent;
      button.dataset.label = originalLabel;
      try {
        await copyText(source.textContent.trim());
        button.textContent = 'Скопировано';
        button.classList.add('is-copied');
      } catch {
        button.textContent = 'Не удалось';
      }
      window.clearTimeout(Number(button.dataset.timer || 0));
      button.dataset.timer = String(
        window.setTimeout(() => {
          button.textContent = originalLabel;
          button.classList.remove('is-copied');
        }, 1700)
      );
    });
  }

  /* Mobile navigation. */
  function setMenu(open) {
    if (!menuToggle || !mobileNav) return;
    mobileNav.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    const label = menuToggle.querySelector('span:last-child');
    if (label) label.textContent = open ? 'Закрыть' : 'Меню';
  }

  if (menuToggle && mobileNav) {
    menuToggle.addEventListener('click', () => setMenu(mobileNav.hidden));
    mobileNav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setMenu(false);
    });
    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !mobileNav.hidden) {
        setMenu(false);
        menuToggle.focus();
      }
    });
    doc.addEventListener('click', (event) => {
      if (mobileNav.hidden) return;
      if (!mobileNav.contains(event.target) && !menuToggle.contains(event.target)) setMenu(false);
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && !mobileNav.hidden) setMenu(false);
    });
  }

  /* Close the mobile table of contents after choosing a section. */
  const mobileToc = doc.querySelector('.mobile-toc');
  if (mobileToc) {
    mobileToc.addEventListener('click', (event) => {
      if (event.target.closest('a')) mobileToc.open = false;
    });
  }
})();
