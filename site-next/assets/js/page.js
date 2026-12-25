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

  /* Shrink heading font just enough so long words never break mid-word. */
  const headingEls = [...doc.querySelectorAll('.hero h1, .hub-section-head h2, .article h2')];
  function fitHeadings() {
    for (const el of headingEls) {
      el.style.fontSize = '';
      const start = parseFloat(window.getComputedStyle(el).fontSize);
      if (!start) continue;
      const min = start * 0.6;
      let size = start;
      let guard = 0;
      while (el.scrollWidth > el.clientWidth + 1 && size > min && guard < 48) {
        size -= 1;
        el.style.fontSize = `${size}px`;
        guard += 1;
      }
    }
  }

  if (headingEls.length) {
    fitHeadings();
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fitHeadings);
    let fitTimer = 0;
    window.addEventListener('resize', () => {
      window.clearTimeout(fitTimer);
      fitTimer = window.setTimeout(fitHeadings, 120);
    });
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

  /* Desktop dropdown navigation (hover/focus also opens via CSS; click pins it open). */
  const navItems = [...doc.querySelectorAll('[data-nav-item]')];
  function closeNavDropdowns(except) {
    for (const item of navItems) {
      if (item === except) continue;
      item.classList.remove('is-open');
      item.querySelector('.nav-trigger')?.setAttribute('aria-expanded', 'false');
    }
  }
  for (const item of navItems) {
    const trigger = item.querySelector('.nav-trigger');
    if (!trigger) continue;
    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      const willOpen = !item.classList.contains('is-open');
      closeNavDropdowns(item);
      item.classList.toggle('is-open', willOpen);
      trigger.setAttribute('aria-expanded', String(willOpen));
    });
    item.querySelectorAll('.nav-dropdown a').forEach((link) => {
      link.addEventListener('click', () => {
        item.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
      });
    });
  }
  if (navItems.length) {
    doc.addEventListener('click', (event) => {
      if (!event.target.closest('[data-nav-item]')) closeNavDropdowns();
    });
    doc.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const open = navItems.find((item) => item.classList.contains('is-open'));
      if (!open) return;
      closeNavDropdowns();
      open.querySelector('.nav-trigger')?.focus();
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
      if (window.innerWidth > 980 && !mobileNav.hidden) setMenu(false);
    });
  }

  /* Close the mobile table of contents after choosing a section. */
  const mobileToc = doc.querySelector('.mobile-toc');
  if (mobileToc) {
    mobileToc.addEventListener('click', (event) => {
      if (event.target.closest('a')) mobileToc.open = false;
    });
  }

  /* Content image lightbox: click a photo to open it large; arrows switch photos. */
  const zoomable = [];
  const zoomSkip = '.author-card, .org-chip, .hub-row, .fate-card, .tip-card, .guide-card, .fashion-card, .hero, .scene-stage, [data-no-zoom]';
  const imageHref = /\.(avif|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i;
  for (const img of doc.querySelectorAll('.article img, .hub-main img')) {
    if (img.closest(zoomSkip)) continue;
    if (Number(img.getAttribute('width')) && Number(img.getAttribute('width')) < 200) continue;
    const link = img.closest('a');
    if (link && !imageHref.test(link.getAttribute('href') || '')) continue;
    zoomable.push(img);
  }

  if (zoomable.length && typeof HTMLDialogElement === 'function' && 'showModal' in HTMLDialogElement.prototype) {
    const lightbox = doc.createElement('dialog');
    lightbox.className = 'image-lightbox';
    lightbox.setAttribute('aria-label', 'Просмотр изображения');
    lightbox.innerHTML = `
      <button type="button" class="lightbox-btn lightbox-close" aria-label="Закрыть">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
      <button type="button" class="lightbox-btn lightbox-nav lightbox-prev" aria-label="Предыдущее изображение">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button type="button" class="lightbox-btn lightbox-nav lightbox-next" aria-label="Следующее изображение">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <figure class="lightbox-figure">
        <div class="lightbox-view">
          <img class="lightbox-image" alt="" decoding="async">
        </div>
        <figcaption class="lightbox-info">
          <span class="lightbox-caption" aria-live="polite"></span>
          <span class="lightbox-meta">
            <span class="lightbox-zoom-hint" hidden></span>
            <a class="lightbox-original" href="#" target="_blank" rel="noopener noreferrer">Оригинал ↗</a>
            <span class="lightbox-counter" aria-live="polite"></span>
          </span>
        </figcaption>
      </figure>`;
    const lightboxImage = lightbox.querySelector('.lightbox-image');
    const lightboxView = lightbox.querySelector('.lightbox-view');
    const lightboxCaption = lightbox.querySelector('.lightbox-caption');
    const lightboxZoomHint = lightbox.querySelector('.lightbox-zoom-hint');
    const lightboxOriginal = lightbox.querySelector('.lightbox-original');
    const lightboxCounter = lightbox.querySelector('.lightbox-counter');
    const closeBtn = lightbox.querySelector('.lightbox-close');
    const prevBtn = lightbox.querySelector('.lightbox-prev');
    const nextBtn = lightbox.querySelector('.lightbox-next');
    const ZOOM_FIT_TEXT = 'Нажмите на фото для 100%';
    const ZOOM_ACTIVE_TEXT = 'Нажмите на фото, чтобы вписать';
    let current = 0;
    let lastTrigger = null;

    const resetZoom = () => {
      lightboxView.classList.remove('is-zoomed');
      lightboxView.removeAttribute('aria-pressed');
      lightboxView.scrollLeft = 0;
      lightboxView.scrollTop = 0;
      lightboxZoomHint.textContent = ZOOM_FIT_TEXT;
    };

    const syncZoomState = () => {
      resetZoom();
      const canZoom = lightboxImage.naturalWidth > 0 && (
        lightboxImage.naturalWidth > lightboxImage.clientWidth + 1 ||
        lightboxImage.naturalHeight > lightboxImage.clientHeight + 1
      );
      lightboxView.classList.toggle('can-zoom', canZoom);
      lightboxZoomHint.hidden = !canZoom;
      if (canZoom) {
        lightboxView.tabIndex = 0;
        lightboxView.setAttribute('role', 'button');
        lightboxView.setAttribute('aria-label', `Увеличить изображение до 100%: ${lightboxImage.alt || 'фото'}`);
      } else {
        lightboxView.removeAttribute('tabindex');
        lightboxView.removeAttribute('role');
        lightboxView.removeAttribute('aria-label');
      }
    };

    const toggleZoom = () => {
      if (!lightboxView.classList.contains('can-zoom')) return;
      const zoomed = lightboxView.classList.toggle('is-zoomed');
      lightboxView.setAttribute('aria-pressed', String(zoomed));
      lightboxView.setAttribute('aria-label', `${zoomed ? 'Показать изображение целиком' : 'Увеличить изображение до 100%'}: ${lightboxImage.alt || 'фото'}`);
      lightboxZoomHint.textContent = zoomed ? ZOOM_ACTIVE_TEXT : ZOOM_FIT_TEXT;
      if (zoomed) {
        window.requestAnimationFrame(() => {
          lightboxView.scrollLeft = Math.max(0, (lightboxView.scrollWidth - lightboxView.clientWidth) / 2);
          lightboxView.scrollTop = Math.max(0, (lightboxView.scrollHeight - lightboxView.clientHeight) / 2);
        });
      } else {
        lightboxView.scrollLeft = 0;
        lightboxView.scrollTop = 0;
      }
    };

    const show = (index) => {
      const total = zoomable.length;
      current = ((index % total) + total) % total;
      const source = zoomable[current];
      const caption = source.closest('figure')?.querySelector('figcaption')?.textContent.trim();
      const src = source.currentSrc || source.src;
      resetZoom();
      lightboxView.classList.remove('can-zoom');
      lightboxZoomHint.hidden = true;
      lightboxImage.src = src;
      lightboxImage.alt = source.alt || '';
      lightboxCaption.textContent = caption || source.alt || '';
      lightboxCaption.hidden = !lightboxCaption.textContent;
      lightboxOriginal.href = src;
      lightboxCounter.textContent = `${current + 1} / ${total}`;
      const single = total < 2;
      prevBtn.hidden = single;
      nextBtn.hidden = single;
      lightboxCounter.hidden = single;
      if (lightboxImage.complete && lightboxImage.naturalWidth) syncZoomState();
    };

    const openAt = (index, trigger) => {
      lastTrigger = trigger || zoomable[index];
      const scrollbar = window.innerWidth - root.clientWidth;
      root.style.setProperty('--lightbox-pad', scrollbar > 0 ? `${scrollbar}px` : '0px');
      root.classList.add('has-lightbox');
      show(index);
      if (!lightbox.open) lightbox.showModal();
      closeBtn.focus({ preventScroll: true });
    };

    lightboxImage.addEventListener('load', syncZoomState);
    lightboxView.addEventListener('click', toggleZoom);
    lightboxView.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      toggleZoom();
    });
    lightbox.addEventListener('click', (event) => {
      if (event.target !== lightbox) return;
      lightbox.close();
    });
    lightbox.addEventListener('keydown', (event) => {
      if (zoomable.length < 2) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        show(current - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        show(current + 1);
      }
    });
    lightbox.addEventListener('close', () => {
      resetZoom();
      root.classList.remove('has-lightbox');
      root.style.removeProperty('--lightbox-pad');
      if (lastTrigger && lastTrigger.isConnected) lastTrigger.focus({ preventScroll: true });
    });
    closeBtn.addEventListener('click', () => lightbox.close());
    prevBtn.addEventListener('click', () => show(current - 1));
    nextBtn.addEventListener('click', () => show(current + 1));
    doc.body.appendChild(lightbox);

    zoomable.forEach((img, index) => {
      img.classList.add('is-zoomable');
      const link = img.closest('a');
      if (link) {
        link.setAttribute('aria-haspopup', 'dialog');
        link.addEventListener('click', (event) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          openAt(index, link);
        });
      } else {
        img.tabIndex = 0;
        img.setAttribute('role', 'button');
        img.setAttribute('aria-haspopup', 'dialog');
        img.setAttribute('aria-label', `Увеличить изображение: ${img.alt || 'фото'}`);
        img.addEventListener('click', () => openAt(index, img));
        img.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          openAt(index, img);
        });
      }
    });
  }
})();
