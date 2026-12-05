(() => {
  const root = document.documentElement;
  const themeToggle = document.querySelector('[data-theme-toggle]');
  const menuToggle = document.querySelector('[data-menu-toggle]');
  const navigation = document.querySelector('[data-nav]');
  const themeColor = document.querySelector('meta[name="theme-color"]');

  const isDark = () => root.dataset.theme === 'dark';

  const refreshThemeControl = () => {
    if (!themeToggle) return;
    const next = isDark() ? 'light' : 'dark';
    themeToggle.setAttribute('aria-label', `Switch to ${next} theme`);
    if (themeColor) {
      themeColor.content = getComputedStyle(root).getPropertyValue('--bg').trim();
    }
  };

  themeToggle?.addEventListener('click', () => {
    if (isDark()) delete root.dataset.theme;
    else root.dataset.theme = 'dark';
    try {
      localStorage.setItem('medivasc-color-scheme', isDark() ? 'dark' : 'light');
      localStorage.removeItem('naviga-color-scheme');
    } catch (error) {
      // Theme still applies for this visit when storage is unavailable.
    }
    refreshThemeControl();
  });
  refreshThemeControl();

  const navScrim = document.querySelector('[data-nav-scrim]');
  const menuClose = document.querySelector('[data-menu-close]');

  // iOS Safari ignores html{overflow:hidden} for TOUCH scrolling, so the CSS-only
  // lock let drags on the drawer chain through to the page behind. Pin the body with
  // position:fixed (the same technique the lightboxes use) — the one reliable lock on
  // iOS. Restore the exact scroll offset on close. Chrome was already fine; this
  // doesn't change what it renders.
  let menuLockedY = 0;
  const lockPageForMenu = () => {
    menuLockedY = window.scrollY || window.pageYOffset || 0;
    const sbw = window.innerWidth - document.documentElement.clientWidth;
    const b = document.body;
    b.style.position = 'fixed';
    b.style.top = `-${menuLockedY}px`;
    b.style.left = '0';
    b.style.right = '0';
    b.style.width = '100%';
    if (sbw > 0) b.style.paddingRight = `${sbw}px`;
  };
  const unlockPageForMenu = () => {
    const b = document.body;
    b.style.position = '';
    b.style.top = '';
    b.style.left = '';
    b.style.right = '';
    b.style.width = '';
    b.style.paddingRight = '';
    window.scrollTo({ top: menuLockedY, left: 0, behavior: 'instant' });
  };

  const setMenu = (open) => {
    navigation?.classList.toggle('is-open', open);
    navScrim?.classList.toggle('is-open', open);
    menuToggle?.setAttribute('aria-expanded', String(open));
    root.classList.toggle('nav-open', open); // belt-and-suspenders lock for non-iOS
    if (open) lockPageForMenu();
    else unlockPageForMenu();
  };
  const closeMenu = () => setMenu(false);

  menuToggle?.addEventListener('click', () => {
    setMenu(!navigation?.classList.contains('is-open'));
  });
  menuClose?.addEventListener('click', closeMenu);
  navScrim?.addEventListener('click', closeMenu);
  // Tapping a destination link closes the drawer; the brand (span) and close
  // control (button) aren't links, so only real nav links trigger this.
  navigation?.addEventListener('click', (event) => {
    if (event.target.closest('a')) closeMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && navigation?.classList.contains('is-open')) closeMenu();
  });

  const header = document.querySelector('[data-header]');
  const refreshHeader = () => header?.classList.toggle('is-scrolled', window.scrollY > 8);
  document.addEventListener('scroll', refreshHeader, { passive: true });
  refreshHeader();

  const revealItems = [...document.querySelectorAll('[data-reveal]')];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
    revealItems.forEach((item) => item.classList.add('is-visible'));
  } else {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -7% 0px', threshold: 0.08 },
    );
    revealItems.forEach((item) => observer.observe(item));
  }

  // Hero counters ease up to their target the first time they scroll into view.
  // The authored text (e.g. "500+", "7.5k+", "1,00,000+") is parsed into
  // prefix/number/suffix so any admin-entered value animates without hard-coding
  // the format. The last frame is the authored text itself, never a reformat,
  // and the frames before it group digits the way the owner did: lakh grouping
  // (1,00,000) counts up in en-IN, anything else in en-US.
  // Scoped to the homepage hero stats: a bare [data-count] selector once
  // rewrote blog gallery counters to "0".
  const counters = [...document.querySelectorAll('.hero__stat-value[data-count]')];
  if (counters.length) {
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const parse = (text) => {
      const match = text.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/s);
      if (!match) return null;
      const value = Number(match[2].replace(/,/g, ''));
      if (!Number.isFinite(value)) return null;
      const fraction = match[2].includes('.') ? match[2].split('.')[1].length : 0;
      const whole = match[2].split('.')[0];
      const locale = /^\d{1,2}(,\d{2})+,\d{3}$/.test(whole) ? 'en-IN' : 'en-US';
      return { text, prefix: match[1], suffix: match[3], value, fraction, group: match[2].includes(','), locale };
    };
    const format = (n, spec) =>
      spec.prefix +
      n.toLocaleString(spec.locale, {
        minimumFractionDigits: spec.fraction,
        maximumFractionDigits: spec.fraction,
        useGrouping: spec.group,
      }) +
      spec.suffix;
    const specs = counters.map((element) => {
      const spec = parse(element.textContent.trim());
      if (spec && !reduceMotion) element.textContent = format(0, spec);
      return spec;
    });
    const countUp = (element, spec) => {
      const duration = 2000;
      const start = performance.now();
      const step = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = spec.fraction ? spec.value * eased : Math.round(spec.value * eased);
        element.textContent = format(current, spec);
        if (progress < 1) requestAnimationFrame(step);
        else element.textContent = spec.text;
      };
      requestAnimationFrame(step);
    };
    if (!reduceMotion && 'IntersectionObserver' in window) {
      const counterObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const index = counters.indexOf(entry.target);
            counterObserver.unobserve(entry.target);
            if (specs[index]) countUp(entry.target, specs[index]);
          });
        },
        { threshold: 0.6 },
      );
      counters.forEach((element, index) => {
        if (specs[index]) counterObserver.observe(element);
      });
    }
  }

  // Expandable recoveries — the non-featured case cards collapse to the first
  // three; the toggle animates the rest open/closed. The resting collapsed state
  // hides the extras via CSS (display:none on :nth-child(n+4)), so it is immune
  // to reflow and late image loads; we only measure heights during the max-height
  // transition itself, then hand back to the CSS resting states.
  const recoveryList = document.querySelector('[data-recovery-list]');
  const recoveryToggle = document.querySelector('[data-recovery-toggle]');
  if (recoveryList && recoveryToggle) {
    const toggleLabel = recoveryToggle.querySelector('[data-recovery-toggle-label]');
    const labelMore = recoveryToggle.dataset.labelMore || 'View more';
    const labelLess = recoveryToggle.dataset.labelLess || 'View less';
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animating = false;

    const setExpandedState = (expanded) => {
      recoveryToggle.setAttribute('aria-expanded', String(expanded));
      if (toggleLabel) toggleLabel.textContent = expanded ? labelLess : labelMore;
    };

    // Bottom edge of the third card, relative to the row — the collapsed clip line.
    const collapsedHeight = () => {
      const cards = [...recoveryList.children];
      if (cards.length <= 3) return recoveryList.scrollHeight;
      const top = recoveryList.getBoundingClientRect().top;
      return Math.round(cards[2].getBoundingClientRect().bottom - top);
    };

    // Run `done` once the max-height transition ends, with a timeout fallback so a
    // dropped transitionend can never leave the row stuck mid-animation.
    const afterTransition = (done) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        recoveryList.removeEventListener('transitionend', onEnd);
        done();
      };
      const onEnd = (event) => {
        if (event.target === recoveryList && event.propertyName === 'max-height') finish();
      };
      recoveryList.addEventListener('transitionend', onEnd);
      setTimeout(finish, 620);
    };

    const expand = () => {
      if (animating) return;
      const startHeight = recoveryList.getBoundingClientRect().height;
      recoveryList.classList.remove('is-collapsed'); // extras take their natural space
      [...recoveryList.children].slice(3).forEach((card) => card.classList.add('is-visible'));
      setExpandedState(true);
      if (reduceMotion) return;
      const endHeight = recoveryList.scrollHeight;
      animating = true;
      recoveryList.style.overflow = 'hidden';
      recoveryList.style.maxHeight = `${startHeight}px`;
      void recoveryList.offsetHeight; // reflow so the start height is committed
      afterTransition(() => {
        recoveryList.style.maxHeight = '';
        recoveryList.style.overflow = '';
        animating = false;
      });
      recoveryList.style.maxHeight = `${endHeight}px`;
    };

    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

    // Instant re-centre of the toggle (used only on the reduced-motion path).
    const centreToggle = () => {
      const rect = recoveryToggle.getBoundingClientRect();
      const target = window.scrollY + rect.top + rect.height / 2 - window.innerHeight / 2;
      window.scrollTo({ top: Math.max(0, target), behavior: 'instant' });
    };

    // Collapse and re-centre as one synchronised motion: a single rAF loop clips the
    // row shut and scrolls the page on the same easing curve, so the toggle glides to
    // the viewport centre exactly as the extra cards close. (Animating the height and
    // then scrolling afterwards read as two disconnected steps.)
    const collapse = () => {
      if (animating) return;
      setExpandedState(false);
      if (reduceMotion) {
        recoveryList.classList.add('is-collapsed');
        centreToggle();
        return;
      }
      const startHeight = recoveryList.getBoundingClientRect().height;
      const targetHeight = collapsedHeight();
      const deltaHeight = startHeight - targetHeight; // how far content below rises as the row closes
      const startScroll = window.scrollY;
      const rect = recoveryToggle.getBoundingClientRect();
      // Scroll offset that lands the button's centre at the viewport centre once the
      // row is fully closed (the button rises by deltaHeight along the way).
      const endScroll = Math.max(
        0,
        startScroll + rect.top + rect.height / 2 - deltaHeight - window.innerHeight / 2,
      );
      const duration = 480;
      const startTime = performance.now();
      const rootStyle = document.documentElement.style;
      const prevAnchor = rootStyle.overflowAnchor;
      rootStyle.overflowAnchor = 'none'; // keep scroll-anchoring from fighting our per-frame scroll
      recoveryList.style.transition = 'none'; // this direction is hand-driven, not the CSS transition
      recoveryList.style.overflow = 'hidden';
      recoveryList.style.maxHeight = `${startHeight}px`;
      animating = true;
      const step = (now) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = easeOutCubic(progress);
        recoveryList.style.maxHeight = `${startHeight + (targetHeight - startHeight) * eased}px`;
        // behavior:'instant' overrides the page's CSS scroll-behavior:smooth so each
        // frame positions immediately — rAF (not the browser) drives the motion.
        window.scrollTo({ top: startScroll + (endScroll - startScroll) * eased, behavior: 'instant' });
        if (progress < 1) {
          requestAnimationFrame(step);
          return;
        }
        recoveryList.classList.add('is-collapsed'); // hand back to the display:none rest state
        recoveryList.style.maxHeight = '';
        recoveryList.style.overflow = '';
        recoveryList.style.transition = '';
        rootStyle.overflowAnchor = prevAnchor;
        animating = false;
      };
      requestAnimationFrame(step);
    };

    recoveryToggle.addEventListener('click', () => {
      if (recoveryList.classList.contains('is-collapsed')) expand();
      else collapse();
    });
  }
})();

// Condition photo carousels + patient-message lightbox. One controller drives every
// [data-carousel] (the two solution cards): swipe/scroll on touch, arrows on desktop,
// with a live "NN / NN" fraction and a progress bar synced to the nearest slide. The
// voices rail opens each screenshot full-resolution in a <dialog> lightbox.
(() => {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('[data-carousel]').forEach((carousel) => {
    const track = carousel.querySelector('[data-carousel-track]');
    if (!track) return;
    const slides = [...track.children];
    if (!slides.length) return;
    const prev = carousel.querySelector('[data-carousel-prev]');
    const next = carousel.querySelector('[data-carousel-next]');
    const indexEl = carousel.querySelector('[data-carousel-index]');
    const progress = carousel.querySelector('[data-carousel-progress]');
    // Multi-card rails (#treatment): a thumb sized to the visible share of the
    // rail, and the range of whole cards in view ("1–3 / 6").
    const thumb = carousel.querySelector('[data-carousel-thumb]');
    const rangeEl = carousel.querySelector('[data-carousel-range]');
    const base = () => slides[0].offsetLeft; // slides share an offset parent; cancels it out
    let index = 0;

    // The slide whose centre is closest to the viewport centre (survives manual swipes).
    const nearest = () => {
      const center = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestDist = Infinity;
      slides.forEach((slide, i) => {
        const dist = Math.abs(slide.offsetLeft - base() + slide.clientWidth / 2 - center);
        if (dist < bestDist) { bestDist = dist; best = i; }
      });
      return best;
    };

    const maxScroll = () => track.scrollWidth - track.clientWidth;

    // The offsets the arrows step between: each slide start-aligned to the
    // scrollport (matching the desktop-only scroll-snap-align:start — arrows only
    // exist there), clamped to the scrollable range and de-duped so the clamped
    // trailing cards collapse to a single end stop. Measured with rects from the
    // track's own box so the offsets include the track's padding and land exactly
    // where the snap engine rests — offsetLeft relative to slide 0 was short by
    // that padding, so the rail rested 2px past pts[0] and the prev arrow's
    // "at the start" disable test never tripped.
    const snapPoints = () => {
      const max = maxScroll();
      const origin = track.getBoundingClientRect().left - track.scrollLeft;
      const raw = slides
        .map((s) => Math.max(0, Math.min(Math.round(s.getBoundingClientRect().left - origin), max)))
        .sort((a, b) => a - b);
      const out = [];
      raw.forEach((p) => { if (!out.length || p - out[out.length - 1] > 8) out.push(p); });
      return out;
    };

    const render = () => {
      if (indexEl) indexEl.textContent = String(index + 1);
      if (progress) progress.style.transform = `scaleX(${(index + 1) / slides.length})`;
      if (thumb) {
        const share = track.clientWidth / track.scrollWidth;
        thumb.style.setProperty('--thumb-w', `${share * 100}%`);
        thumb.style.setProperty('--thumb-x', `${(track.scrollLeft / track.clientWidth) * 100}%`);
      }
      if (rangeEl) {
        const box = track.getBoundingClientRect();
        const seen = slides
          .map((s, i) => [s.getBoundingClientRect(), i + 1])
          .filter(([r]) => r.left >= box.left - 2 && r.right <= box.right + 2)
          .map(([, n]) => n);
        if (seen.length) {
          const a = seen[0];
          const z = seen[seen.length - 1];
          rangeEl.textContent = `${a === z ? a : `${a}–${z}`} / ${slides.length}`;
        }
      }
      // Disable arrows by real scroll position vs. the snap extremes: the voices
      // rail's leading/trailing card can never sit dead-centre, so an index test
      // would wrongly keep an arrow live (or dead).
      const pts = snapPoints();
      const left = track.scrollLeft;
      if (prev) prev.disabled = left <= pts[0] + 1;
      if (next) next.disabled = left >= pts[pts.length - 1] - 1;
    };

    // Scroll to a snap offset without letting scroll-snap fight the animation.
    // A native scrollTo({behavior:'smooth'}) on a snap container can be canceled
    // by the snap engine and reverted to the origin (this is why the prev arrow
    // looked dead), so we suspend snapping and tween scrollLeft ourselves,
    // restoring snapping once we land. `tweenTarget` remembers where an in-flight
    // animation is headed so a quick second click steps on from there instead of
    // restarting from the barely-moved current position (which made rapid clicks
    // crawl). Snapping is restored by clearing our inline 'none' override, never
    // by saving a value a rapid click could capture as 'none' and leave stuck off.
    let tween = 0;
    let tweenTarget = null;
    const animateTo = (left) => {
      if (!tween && Math.abs(left - track.scrollLeft) < 1) return;
      tweenTarget = left;
      track.style.scrollSnapType = 'none';
      if (reduceMotion) {
        track.scrollLeft = left;
        tween = 0;
        tweenTarget = null;
        track.style.scrollSnapType = '';
        return;
      }
      const start = track.scrollLeft;
      const delta = left - start;
      const startTime = performance.now();
      const duration = 320;
      const ease = (t) => 1 - (1 - t) ** 3;
      if (tween) cancelAnimationFrame(tween);
      const step = (now) => {
        const t = Math.min(1, (now - startTime) / duration);
        track.scrollLeft = start + delta * ease(t);
        if (t < 1) { tween = requestAnimationFrame(step); return; }
        tween = 0;
        tweenTarget = null;
        track.style.scrollSnapType = '';
      };
      tween = requestAnimationFrame(step);
    };

    // Step one snap offset in the swipe direction. We step from the snap point
    // nearest where we are (or, mid-animation, where we are headed) rather than by
    // a pixel threshold: the rail can rest a couple of px off a computed offset
    // (its 2px padding), and a threshold test would strand the arrow on a 2px
    // move that the snap engine reverts. Nearest-index also lets mashing advance.
    const nudge = (dir) => {
      const pts = snapPoints();
      if (!pts.length) return;
      const from = (tween && tweenTarget != null) ? tweenTarget : track.scrollLeft;
      let i = 0;
      for (let k = 1; k < pts.length; k += 1) {
        if (Math.abs(pts[k] - from) < Math.abs(pts[i] - from)) i = k;
      }
      const targetIndex = Math.max(0, Math.min(i + dir, pts.length - 1));
      if (targetIndex === i) return;
      animateTo(pts[targetIndex]);
    };

    let raf = 0;
    track.addEventListener('scroll', () => {
      // First scroll of any kind retires the one-time "Swipe" cue (CSS fades it).
      carousel.classList.add('is-scrolled');
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        index = nearest();
        render();
      });
    }, { passive: true });

    prev?.addEventListener('click', () => nudge(-1));
    next?.addEventListener('click', () => nudge(1));
    // A resize can change how many cards fit (the #treatment rail's --k), so
    // refresh the thumb, range and arrows when the rail's width changes.
    if (thumb || rangeEl) new ResizeObserver(() => requestAnimationFrame(render)).observe(track);
    render();
  });

  const rail = document.querySelector('[data-voice-rail]');
  const lightbox = document.querySelector('[data-voice-lightbox]');
  if (rail && lightbox && typeof lightbox.showModal === 'function') {
    const cards = [...rail.querySelectorAll('[data-voice]')];
    const imgEl = lightbox.querySelector('[data-voice-lightbox-img]');
    const closeBtn = lightbox.querySelector('[data-voice-close]');
    const prevBtn = lightbox.querySelector('[data-voice-prev]');
    const nextBtn = lightbox.querySelector('[data-voice-next]');
    const counter = lightbox.querySelector('[data-voice-counter]');
    let current = 0;

    const show = (i) => {
      current = (i + cards.length) % cards.length;
      const card = cards[current];
      imgEl.src = card.dataset.voiceFull;
      imgEl.alt = card.getAttribute('aria-label') || 'Patient message';
      if (counter) counter.textContent = `${current + 1} / ${cards.length}`;
    };
    // showModal() makes the rest of the page inert but leaves it scrollable via
    // wheel/touch behind the backdrop; pin the body so it stays put (both
    // breakpoints), restoring the exact scroll offset on close.
    let lockedY = 0;
    const lockPage = () => {
      lockedY = window.scrollY || window.pageYOffset || 0;
      const sbw = window.innerWidth - document.documentElement.clientWidth;
      const b = document.body;
      b.style.position = 'fixed';
      b.style.top = `-${lockedY}px`;
      b.style.left = '0';
      b.style.right = '0';
      b.style.width = '100%';
      if (sbw > 0) b.style.paddingRight = `${sbw}px`;
    };
    const unlockPage = () => {
      const b = document.body;
      b.style.position = '';
      b.style.top = '';
      b.style.left = '';
      b.style.right = '';
      b.style.width = '';
      b.style.paddingRight = '';
      // Restore instantly — a plain scrollTo obeys html{scroll-behavior:smooth}
      // and would visibly animate the page back to where it was on close.
      window.scrollTo({ top: lockedY, left: 0, behavior: 'instant' });
    };

    const openAt = (i) => {
      show(i);
      if (!lightbox.open) { lightbox.showModal(); lockPage(); }
    };

    cards.forEach((card, i) => card.addEventListener('click', () => openAt(i)));
    closeBtn?.addEventListener('click', () => lightbox.close());
    prevBtn?.addEventListener('click', () => show(current - 1));
    nextBtn?.addEventListener('click', () => show(current + 1));
    // Click anywhere except the image or a control (i.e. the backdrop) closes it.
    lightbox.addEventListener('click', (event) => {
      if (event.target === imgEl || event.target.closest('.voice-lightbox__nav, .voice-lightbox__close')) return;
      lightbox.close();
    });
    lightbox.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') { event.preventDefault(); show(current + 1); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); show(current - 1); }
    });
    // Drop the (large) screenshot once closed so it isn't held decoded in memory.
    lightbox.addEventListener('close', () => { unlockPage(); imgEl.removeAttribute('src'); });
  }
})();

// Condition-severity clips: tapping a poster opens a full-screen carousel of the
// portrait videos in a <dialog>. Slides sit in a flex track that translates by
// -index*100%; a finger-drag follows the track and snaps on release, and prev/next
// arrows plus the arrow keys step between clips with an animated slide. Each clip's
// bytes are only fetched once its slide is activated, and every src is torn down on
// close — the same lazy discipline as the voice lightbox above.
(() => {
  const lb = document.querySelector('[data-film-lightbox]');
  const openers = [...document.querySelectorAll('.condition-film')];
  const track = lb && lb.querySelector('[data-film-track]');
  const slides = track ? [...track.querySelectorAll('[data-film-slide]')] : [];
  if (!lb || !openers.length || !slides.length || typeof lb.showModal !== 'function') return;

  const videos = slides.map((s) => s.querySelector('[data-film-video]'));
  const closeBtn = lb.querySelector('[data-film-close]');
  const prevBtn = lb.querySelector('[data-film-prev]');
  const nextBtn = lb.querySelector('[data-film-next]');
  const counter = lb.querySelector('[data-film-counter]');
  const n = slides.length;
  const single = n < 2;
  if (single) {
    if (prevBtn) prevBtn.hidden = true;
    if (nextBtn) nextBtn.hidden = true;
  }

  let lockedY = 0;
  const lockPage = () => {
    lockedY = window.scrollY || window.pageYOffset || 0;
    const sbw = window.innerWidth - document.documentElement.clientWidth;
    const b = document.body;
    b.style.position = 'fixed';
    b.style.top = `-${lockedY}px`;
    b.style.left = '0';
    b.style.right = '0';
    b.style.width = '100%';
    if (sbw > 0) b.style.paddingRight = `${sbw}px`;
  };
  const unlockPage = () => {
    const b = document.body;
    b.style.position = '';
    b.style.top = '';
    b.style.left = '';
    b.style.right = '';
    b.style.width = '';
    b.style.paddingRight = '';
    window.scrollTo({ top: lockedY, left: 0, behavior: 'instant' });
  };

  const EASE = 'transform .34s cubic-bezier(.22,.61,.36,1)';
  let current = 0;

  // Slide width == viewport width, so a live px drag offset adds cleanly to the
  // per-slide 100% steps — the track follows the finger 1:1.
  const place = (dx, animate) => {
    track.style.transition = animate ? EASE : 'none';
    track.style.transform = `translate3d(calc(${-current * 100}% + ${dx}px),0,0)`;
  };
  const play = (v) => {
    const p = v.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  };
  // Make slide i active: fetch its clip the first time, give it the native controls,
  // and play it; pause every other clip (their posters keep showing during a drag).
  const activate = (i) => {
    videos.forEach((v, k) => {
      if (k === i) {
        if (!v.getAttribute('src')) v.src = v.dataset.filmSrc;
        v.setAttribute('controls', '');
        play(v);
      } else {
        v.removeAttribute('controls');
        v.pause();
      }
    });
  };
  const updateArrows = () => {
    if (prevBtn) prevBtn.disabled = current === 0;
    if (nextBtn) nextBtn.disabled = current === n - 1;
  };
  // Move to clip i, clamped to the ends (no wrap) so the slide direction always
  // matches the arrow pressed. `animate` off = an instant jump (used on open).
  const goTo = (i, animate = true) => {
    current = Math.max(0, Math.min(n - 1, i));
    place(0, animate);
    activate(current);
    if (counter) { counter.textContent = `${current + 1} / ${n}`; counter.hidden = single; }
    updateArrows();
  };
  const openAt = (i) => {
    if (!lb.open) { lb.showModal(); lockPage(); }
    goTo(i, false);
  };

  openers.forEach((btn, i) => btn.addEventListener('click', () => openAt(i)));
  closeBtn?.addEventListener('click', () => lb.close());
  prevBtn?.addEventListener('click', () => goTo(current - 1));
  nextBtn?.addEventListener('click', () => goTo(current + 1));
  // Tap on the backdrop (anything but a video or a control) closes it.
  lb.addEventListener('click', (event) => {
    if (event.target.closest('.film-lightbox__video, .film-lightbox__nav, .film-lightbox__close')) return;
    lb.close();
  });
  lb.addEventListener('keydown', (event) => {
    if (single) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); goTo(current + 1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(current - 1); }
  });

  // Finger-drag the track. Two guards keep it from fighting the native controls:
  // ignore gestures that start on the active video's bottom control strip (the
  // scrubber), and ones where vertical motion dominates (a scroll intent). The
  // axis is decided once, on the first meaningful movement, then held.
  let sx = 0, sy = 0, dragging = false, decided = false, horizontal = false;
  lb.addEventListener('touchstart', (event) => {
    if (single || event.touches.length !== 1) { dragging = false; return; }
    const t = event.touches[0];
    const r = videos[current].getBoundingClientRect();
    const controlZone = Math.min(Math.max(r.height * 0.15, 48), 90);
    if (t.clientY > r.bottom - controlZone && t.clientX > r.left && t.clientX < r.right) { dragging = false; return; }
    sx = t.clientX; sy = t.clientY; dragging = true; decided = false; horizontal = false;
  }, { passive: true });
  lb.addEventListener('touchmove', (event) => {
    if (!dragging || event.touches.length !== 1) return;
    const t = event.touches[0];
    let dx = t.clientX - sx;
    const dy = t.clientY - sy;
    if (!decided) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      decided = true;
      horizontal = Math.abs(dx) > Math.abs(dy);
    }
    if (!horizontal) { dragging = false; place(0, true); return; }
    // Rubber-band past the first/last clip so it reads as an edge, not a stall.
    if ((current === 0 && dx > 0) || (current === n - 1 && dx < 0)) dx *= 0.35;
    place(dx, false);
  }, { passive: true });
  const endDrag = (event) => {
    if (!dragging) return;
    dragging = false;
    if (!horizontal) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - sx;
    const threshold = Math.min((lb.clientWidth || window.innerWidth) * 0.2, 80);
    if (Math.abs(dx) > threshold) goTo(current + (dx < 0 ? 1 : -1));
    else place(0, true); // not far enough — settle back onto the current clip
  };
  lb.addEventListener('touchend', endDrag, { passive: true });
  lb.addEventListener('touchcancel', endDrag, { passive: true });

  // Free every clip's bytes on close and reset the track for the next open.
  lb.addEventListener('close', () => {
    unlockPage();
    videos.forEach((v) => { v.pause(); v.removeAttribute('controls'); v.removeAttribute('src'); v.load(); });
    current = 0;
    place(0, false);
    if (counter) counter.hidden = true;
  });
})();

// Mobile "View full case" popup: the desktop case note (the .condition-case
// figure) is hidden on phones, so a button under the featured clip opens the same
// copy in a <dialog>. Same lazy/lock discipline as the lightboxes above.
(() => {
  const lb = document.querySelector('[data-case-lightbox]');
  const openers = [...document.querySelectorAll('[data-case-open]')];
  if (!lb || !openers.length || typeof lb.showModal !== 'function') return;
  const closeBtn = lb.querySelector('[data-case-close]');

  let lockedY = 0;
  const lockPage = () => {
    lockedY = window.scrollY || window.pageYOffset || 0;
    const sbw = window.innerWidth - document.documentElement.clientWidth;
    const b = document.body;
    b.style.position = 'fixed';
    b.style.top = `-${lockedY}px`;
    b.style.left = '0';
    b.style.right = '0';
    b.style.width = '100%';
    if (sbw > 0) b.style.paddingRight = `${sbw}px`;
  };
  const unlockPage = () => {
    const b = document.body;
    b.style.position = '';
    b.style.top = '';
    b.style.left = '';
    b.style.right = '';
    b.style.width = '';
    b.style.paddingRight = '';
    window.scrollTo({ top: lockedY, left: 0, behavior: 'instant' });
  };

  openers.forEach((btn) => btn.addEventListener('click', () => {
    if (!lb.open) { lb.showModal(); lockPage(); }
  }));
  closeBtn?.addEventListener('click', () => lb.close());
  lb.addEventListener('click', (event) => {
    if (event.target.closest('.case-lightbox__card, .case-lightbox__close')) return;
    lb.close();
  });
  lb.addEventListener('close', unlockPage);
})();

// MediVasc Assistant — the conversational lead form at bottom-right. Walks the visitor
// through name -> condition -> city one message at a time, then hands off to
// WhatsApp (or email) with the case prefilled. Server-rendered shell in
// template.js; this only runs when that shell (and its JSON config) is present.
(() => {
  const root = document.querySelector('[data-mvbot]');
  if (!root) return;
  const panel = root.querySelector('[data-mvbot-panel]');
  const toggle = root.querySelector('[data-mvbot-toggle]');
  const closeBtn = root.querySelector('[data-mvbot-close]');
  const log = root.querySelector('[data-mvbot-log]');
  const form = root.querySelector('[data-mvbot-form]');
  const input = root.querySelector('[data-mvbot-input]');
  const sendBtn = root.querySelector('[data-mvbot-send]');
  const quick = root.querySelector('[data-mvbot-quick]');
  const nudge = root.querySelector('[data-mvbot-nudge]');
  const configEl = root.querySelector('[data-mvbot-config]');
  if (!panel || !toggle || !log || !form || !input || !sendBtn || !quick) return;

  let config = {};
  try {
    config = JSON.parse(configEl.textContent);
  } catch (error) {
    config = {};
  }
  // Every word the bot says comes from data/content.json (chat) via this config.
  // It is copy, not markup: escaped before it reaches innerHTML, and the only tag
  // ever added is the <strong> around the first whole-word match of `bold`.
  // wholeWordMatch is a verbatim copy of admin/content-rules.js wholeWordMatch
  // (the test accentMatches() runs), so a bold part the admin accepts is one the
  // bot bolds — change both together.
  const text = (value) => (typeof value === 'string' ? value : '');
  const escapeHtml = (value) =>
    text(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  const wholeWordMatch = (text, word) => {
    const target = String(word);
    if (!target) return null;
    const edge = /[\p{L}\p{M}\p{N}_]/u;
    const chars = Array.from(target);
    const source = target.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const re = new RegExp(
      (edge.test(chars[0]) ? '(?<![\\p{L}\\p{M}\\p{N}_])' : '') + source + (edge.test(chars[chars.length - 1]) ? '(?![\\p{L}\\p{M}\\p{N}_])' : ''),
      'iu',
    );
    const match = re.exec(String(text));
    return match ? { index: match.index, length: match[0].length } : null;
  };
  const emphasize = (value, bold) => {
    const raw = text(value);
    const match = wholeWordMatch(raw, text(bold).trim());
    if (!match) return escapeHtml(raw);
    const end = match.index + match.length;
    return escapeHtml(raw.slice(0, match.index)) + '<strong>' + escapeHtml(raw.slice(match.index, end)) + '</strong>' + escapeHtml(raw.slice(end));
  };
  const conditions = Array.isArray(config.conditions) ? config.conditions.filter((label) => text(label).trim()) : [];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const AVATAR = 'assets/brand/icon-192.png';
  const WA_ICON =
    '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413"/></svg>';
  const SPARK =
    '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.7 5.5L19 9.2l-5.3 1.7L12 16l-1.7-5.1L5 9.2l5.3-1.7L12 2Z"/></svg>';

  const answers = { name: '', age: '', condition: '', city: '' };
  // The four questions are fixed (name, age, condition, city — the content rules
  // pin them); their wording is copy. The condition question offers the chips.
  const BEHAVIOUR = { condition: { chips: true, rotate: true } };
  const steps = (Array.isArray(config.questions) ? config.questions : [])
    .filter((question) => question && Object.prototype.hasOwnProperty.call(answers, question.key))
    .map((question) => ({
      key: question.key,
      prompt: emphasize(question.prompt, question.bold),
      placeholder: text(question.placeholder),
      required: true,
      ...BEHAVIOUR[question.key],
    }));
  if (!steps.length) return;
  let stepIndex = -1;
  let started = false;
  let busy = false;
  let rotateTimer = null;

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reduceMotion ? Math.min(ms, 120) : ms));
  const scrollDown = () => { log.scrollTop = log.scrollHeight; };

  const botRow = (inner, extraClass = '') => {
    const row = document.createElement('div');
    row.className = `mvbot__msg mvbot__msg--bot${extraClass ? ` ${extraClass}` : ''}`;
    row.innerHTML = `<span class="mvbot__msg-avatar" aria-hidden="true"><img src="${AVATAR}" alt="" width="30" height="30"></span>${inner}`;
    log.appendChild(row);
    scrollDown();
    return row;
  };
  const addBot = (html) => botRow(`<div class="mvbot__bubble">${html}</div>`);
  const addUser = (text) => {
    const row = document.createElement('div');
    row.className = 'mvbot__msg mvbot__msg--user';
    const bubble = document.createElement('div');
    bubble.className = 'mvbot__bubble';
    bubble.textContent = text; // untrusted input — never innerHTML
    row.appendChild(bubble);
    log.appendChild(row);
    scrollDown();
  };
  const botSay = async (html, delay = 680) => {
    const typing = botRow('<div class="mvbot__bubble mvbot__typing"><span></span><span></span><span></span></div>', 'mvbot__msg--typing');
    typing.setAttribute('aria-hidden', 'true');
    await wait(delay);
    typing.remove();
    addBot(html);
  };

  const stopRotate = () => { if (rotateTimer) { clearTimeout(rotateTimer); rotateTimer = null; } };
  // The owner's answer hint, with one trailing ellipsis (never doubled when the
  // hint already ends in "…" or "..."). The condition question shows example
  // conditions from the chips instead (owner call: keep the live behaviour).
  const hint = (step) => {
    if (step.key === 'condition' && conditions.length) return `e.g. ${conditions.slice(0, 3).join(', ')}…`;
    const value = step.placeholder.trim();
    return !value || /(…|\.\.\.)$/.test(value) ? value : `${value}…`;
  };
  const startRotate = (step) => {
    stopRotate();
    if (!step.rotate || reduceMotion || !conditions.length) return;
    let i = 0;
    const cycle = () => {
      if (!(document.activeElement === input && input.value)) {
        input.placeholder = `e.g. ${conditions[i % conditions.length]}`;
        i += 1;
      }
      rotateTimer = setTimeout(cycle, 2200);
    };
    rotateTimer = setTimeout(cycle, 1600);
  };

  const updateSend = () => {
    const step = steps[stepIndex];
    sendBtn.disabled = input.value.trim() === '' && (!step || step.required);
  };

  const clearQuick = () => { quick.innerHTML = ''; quick.hidden = true; };
  const buildQuick = (step) => {
    quick.innerHTML = '';
    if (step.chips) {
      conditions.forEach((label) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'mvbot__chip';
        chip.textContent = label;
        chip.addEventListener('click', () => submitValue(label));
        quick.appendChild(chip);
      });
    }
    if (step.skip) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'mvbot__chip mvbot__chip--ghost';
      chip.textContent = 'Skip';
      chip.addEventListener('click', () => submitValue('', true));
      quick.appendChild(chip);
    }
    quick.hidden = quick.children.length === 0;
  };

  const openComposer = (step) => {
    form.hidden = false;
    input.value = '';
    input.disabled = false;
    input.placeholder = hint(step);
    updateSend();
    buildQuick(step);
    startRotate(step);
    // The composer + quick-reply chips just claimed vertical space; re-pin the
    // log to the bottom so the question we just asked isn't left half-hidden.
    scrollDown();
    requestAnimationFrame(scrollDown);
    if (root.dataset.mvbotState === 'open') {
      requestAnimationFrame(() => input.focus());
    }
  };
  const closeComposer = () => {
    stopRotate();
    clearQuick();
    input.blur(); // dismiss the keyboard once we're done collecting input
    form.hidden = true;
  };

  const nudgeInput = () => {
    input.classList.remove('mvbot__input--shake');
    void input.offsetWidth;
    input.classList.add('mvbot__input--shake');
    input.focus();
  };

  const waHref = () => {
    const lines = [
      text(config.messageOpening),
      '',
      `Patient: ${answers.name}`,
    ];
    if (answers.age) lines.push(`Age: ${answers.age}`);
    lines.push(`Condition: ${answers.condition}`);
    if (answers.city) lines.push(`City: ${answers.city}`);
    lines.push('', text(config.messageClosing));
    const encoded = encodeURIComponent(lines.join('\n'));
    if (config.wa) return `https://wa.me/${config.wa}?text=${encoded}`;
    if (config.email) {
      return `mailto:${config.email}?subject=${encodeURIComponent(`Solution request: ${answers.name}`)}&body=${encoded}`;
    }
    return '#contact';
  };

  const addSummary = () => {
    const rows = [
      ['Patient', answers.name],
    ];
    if (answers.age) rows.push(['Age', answers.age]);
    rows.push(['Condition', answers.condition]);
    if (answers.city) rows.push(['City', answers.city]);
    const card = document.createElement('div');
    card.className = 'mvbot__card';
    card.innerHTML =
      `<div class="mvbot__card-title">${SPARK}Your request</div>` +
      `<dl class="mvbot__summary">${rows.map(() => '<div><dt></dt><dd></dd></div>').join('')}</dl>` +
      `<a class="mvbot__cta" href="${waHref()}" target="_blank" rel="noreferrer">${WA_ICON}${config.wa ? 'Request Solution' : 'Email your request'}</a>` +
      '<button type="button" class="mvbot__restart" data-mvbot-restart>Edit details</button>';
    card.querySelectorAll('dt').forEach((dt, i) => { dt.textContent = rows[i][0]; });
    card.querySelectorAll('dd').forEach((dd, i) => { dd.textContent = rows[i][1]; });
    log.appendChild(card);
    scrollDown();
    card.querySelector('[data-mvbot-restart]').addEventListener('click', restart);
  };

  // Persist a completed request across the WhatsApp round-trip. On phones, tapping
  // the WhatsApp CTA backgrounds the tab; iOS often discards + reloads it on the way
  // back, which would otherwise wipe the conversation and reopen the bot empty. We
  // stash the finished request in sessionStorage (tab-scoped, gone when the tab
  // closes — no long-lived copy of the patient's name) and rehydrate the summary on
  // load, so reopening shows the request + CTA again instead of a blank restart.
  const STORE_KEY = 'mvbot-request';
  const persist = () => {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, answers })); }
    catch (error) { /* storage unavailable — non-fatal */ }
  };
  const clearStore = () => {
    try { sessionStorage.removeItem(STORE_KEY); } catch (error) { /* ignore */ }
  };
  const restoreCompleted = () => {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null'); }
    catch (error) { saved = null; }
    if (!saved || saved.v !== 1 || !saved.answers || !saved.answers.name || !saved.answers.condition) return;
    answers.name = saved.answers.name;
    answers.age = saved.answers.age || '';
    answers.condition = saved.answers.condition;
    answers.city = saved.answers.city || '';
    started = true;
    stepIndex = steps.length;
    form.hidden = true;
    addBot(escapeHtml(config.welcomeBack));
    addSummary();
    root.classList.add('mvbot--engaged');
  };

  const askStep = async (i) => {
    stepIndex = i;
    await botSay(steps[i].prompt, i === 0 ? 520 : 760);
    openComposer(steps[i]);
  };

  const finish = async () => {
    stepIndex = steps.length;
    closeComposer();
    await botSay(escapeHtml(config.done), 820);
    addSummary();
    root.classList.add('mvbot--engaged');
    persist();
  };

  async function submitValue(raw, isSkip = false) {
    if (busy) return;
    const step = steps[stepIndex];
    if (!step) return;
    const value = (raw != null ? raw : input.value).trim();
    if (!value && step.required) { nudgeInput(); return; }
    busy = true;
    stopRotate();
    clearQuick();
    if (!value && (isSkip || step.skip)) {
      answers[step.key] = '';
      addUser('Skip');
    } else {
      answers[step.key] = value;
      addUser(value);
    }
    input.value = '';
    updateSend();
    if (stepIndex < steps.length - 1) await askStep(stepIndex + 1);
    else await finish();
    busy = false;
  }

  async function restart() {
    stopRotate();
    clearStore();
    answers.name = '';
    answers.age = '';
    answers.condition = '';
    answers.city = '';
    stepIndex = -1;
    log.innerHTML = '';
    root.classList.remove('mvbot--engaged');
    await botSay(escapeHtml(config.restart), 420);
    await askStep(0);
  }

  const runIntro = async () => {
    await botSay(emphasize(config.greeting, config.greetingBold), 620);
    await askStep(0);
  };

  const dismissNudge = (remember) => {
    root.classList.remove('mvbot--nudge');
    if (nudge) nudge.hidden = true;
    if (remember) { try { sessionStorage.setItem('mvbot-nudge', '1'); } catch (error) { /* ignore */ } }
  };

  // ── Mobile keyboard + scroll handling ──────────────────────────────────
  // On phones the panel is a bottom sheet. iOS keeps the layout viewport (and
  // dvh) full-height when the keyboard is up, so a fixed bottom:0 sheet gets
  // shoved behind the keyboard and its header/log scroll out of view. We track
  // visualViewport to lift the sheet above the keyboard and cap its height to
  // the visible area, and we lock the page behind it so scrolling the chat log
  // can't move the site underneath. Desktop (floating card) is untouched.
  const mqMobile = matchMedia('(max-width:560px)');
  const vv = window.visualViewport;
  const clearViewportVars = () => {
    root.style.removeProperty('--mvbot-kb');
    root.style.removeProperty('--mvbot-h');
    root.style.removeProperty('--mvbot-maxh');
  };
  const syncViewport = () => {
    if (!vv) return;
    if (root.dataset.mvbotState !== 'open' || !mqMobile.matches) {
      clearViewportVars();
      return;
    }
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    if (kb > 40) {
      root.style.setProperty('--mvbot-kb', `${kb}px`);
      root.style.setProperty('--mvbot-h', 'auto'); // hug content above the keyboard
      root.style.setProperty('--mvbot-maxh', `${Math.round(vv.height - 8)}px`);
      scrollDown();
    } else {
      clearViewportVars();
    }
  };
  if (vv) {
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
  }

  let scrollLockY = 0;
  let scrollLocked = false;
  const lockScroll = () => {
    if (scrollLocked || !mqMobile.matches) return;
    scrollLocked = true;
    scrollLockY = window.scrollY || window.pageYOffset || 0;
    const b = document.body;
    b.style.top = `-${scrollLockY}px`;
    b.style.position = 'fixed';
    b.style.left = '0';
    b.style.right = '0';
    b.style.width = '100%';
    document.documentElement.classList.add('mvbot-locked');
  };
  const unlockScroll = () => {
    if (!scrollLocked) return;
    scrollLocked = false;
    const b = document.body;
    b.style.position = '';
    b.style.top = '';
    b.style.left = '';
    b.style.right = '';
    b.style.width = '';
    document.documentElement.classList.remove('mvbot-locked');
    window.scrollTo({ top: scrollLockY, left: 0, behavior: 'instant' });
  };
  mqMobile.addEventListener?.('change', () => { if (!mqMobile.matches) unlockScroll(); syncViewport(); });

  const open = () => {
    root.dataset.mvbotState = 'open';
    toggle.setAttribute('aria-expanded', 'true');
    panel.setAttribute('aria-hidden', 'false');
    dismissNudge(true);
    lockScroll();
    syncViewport();
    if (!started) {
      started = true;
      runIntro();
    } else if (!form.hidden) {
      requestAnimationFrame(() => input.focus());
    } else {
      requestAnimationFrame(() => closeBtn.focus());
    }
  };
  const close = () => {
    root.dataset.mvbotState = 'closed';
    toggle.setAttribute('aria-expanded', 'false');
    panel.setAttribute('aria-hidden', 'true');
    stopRotate();
    unlockScroll();
    syncViewport();
    toggle.focus();
  };

  toggle.addEventListener('click', () => {
    if (root.dataset.mvbotState === 'open') close();
    else open();
  });
  closeBtn.addEventListener('click', close);
  form.addEventListener('submit', (event) => { event.preventDefault(); submitValue(); });
  input.addEventListener('input', updateSend);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && root.dataset.mvbotState === 'open') close();
  });

  if (nudge) {
    const nudgeX = nudge.querySelector('[data-mvbot-nudge-x]');
    nudgeX?.addEventListener('click', (event) => { event.stopPropagation(); dismissNudge(true); });
    nudge.addEventListener('click', () => { open(); });
    let seen = false;
    try { seen = sessionStorage.getItem('mvbot-nudge') === '1'; } catch (error) { seen = false; }
    if (!seen) {
      setTimeout(() => {
        if (root.dataset.mvbotState !== 'open') {
          nudge.hidden = false;
          root.classList.add('mvbot--nudge');
          setTimeout(() => { if (root.dataset.mvbotState !== 'open') dismissNudge(false); }, 9000);
        }
      }, 2800);
    }
  }

  // Rehydrate a completed request if the tab was reloaded after the WhatsApp handoff.
  restoreCompleted();

  requestAnimationFrame(() => root.classList.add('mvbot--ready'));
})();

/* Content-copy friction (owner directive): block image drag + right-click /
   long-press "save image". Deterrent only — text selection is handled in CSS.
   Scoped to images so links, contact details, and form fields stay usable. */
(() => {
  const overImage = (event) =>
    event.target instanceof Element && event.target.closest('img');
  document.addEventListener('dragstart', (event) => {
    if (overImage(event)) event.preventDefault();
  });
  document.addEventListener('contextmenu', (event) => {
    if (overImage(event)) event.preventDefault();
  });
})();

// Traffic counting (traffic/worker.js classifies + tallies; the admin's Traffic tab
// reads it). One ping per visit (per tab session) and one for its first enquiry tap. Sends
// only the utm_source tag and the referring host; no cookie, no identifier. Counts
// only on the live domain, never on devices that have unlocked the admin
// ('medivasc-staff'), and on localhost only when 'medivasc-traffic-dev' names a
// local worker URL. Blog pages (and only those) also send their own path as `b`, so
// the Traffic tab can say which posts are read: the first view of each blog page per
// tab session, and the visit's enquiry when its tap happens on a blog page.
(() => {
  try {
    const host = location.hostname;
    const live = host === 'medivasc.in' || host === 'www.medivasc.in';
    const endpoint = live ? 'https://medivasc-api.puranjai1210.workers.dev/p' : localStorage.getItem('medivasc-traffic-dev');
    if (!endpoint || localStorage.getItem('medivasc-staff')) return;
    // '/changes/blog/x/index.html' -> 'blog/x/'; '' on every non-blog page.
    const blogPath = (() => {
      let path = location.pathname.replace(/^\/changes\//, '/').replace(/\/index\.html$/, '/').replace(/^\/+/, '');
      if (!/^blog(\/|$)/.test(path)) return '';
      if (!path.endsWith('/')) path += '/';
      return path.length <= 125 ? path : '';
    })();
    const session = {
      get: (key) => { try { return sessionStorage.getItem(key); } catch (error) { return null; } },
      set: (key, value) => { try { sessionStorage.setItem(key, value); } catch (error) { /* private mode */ } },
    };
    const send = (kind, signal, blog) => {
      const body = JSON.stringify(blog ? { k: kind, u: signal.u, r: signal.r, b: blog } : { k: kind, u: signal.u, r: signal.r });
      let queued = false;
      try { queued = navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain' })); } catch (error) { queued = false; }
      if (!queued) fetch(endpoint, { method: 'POST', body, keepalive: true, mode: 'no-cors' }).catch(() => {});
    };
    let signal = null;
    try { signal = JSON.parse(sessionStorage.getItem('medivasc-source')); } catch (error) { signal = null; }
    if (!signal) {
      let referrer = '';
      try { referrer = new URL(document.referrer).hostname; } catch (error) { referrer = ''; }
      if (referrer === host) referrer = '';
      signal = { u: (new URLSearchParams(location.search).get('utm_source') || '').slice(0, 40), r: referrer.slice(0, 80) };
      try { sessionStorage.setItem('medivasc-source', JSON.stringify(signal)); } catch (error) { /* private mode: may recount on reload */ }
      send('v', signal, blogPath);
      if (blogPath) session.set('medivasc-blog-read', JSON.stringify([blogPath]));
    } else if (blogPath) {
      // A later page of a visit already counted: 'b' counts this blog page once per
      // tab session and never adds a visit.
      let read = [];
      try { read = JSON.parse(session.get('medivasc-blog-read')) || []; } catch (error) { read = []; }
      if (!Array.isArray(read)) read = [];
      if (!read.includes(blogPath)) {
        send('b', signal, blogPath);
        session.set('medivasc-blog-read', JSON.stringify(read.concat(blogPath).slice(-50)));
      }
    }
    // One enquiry per visit: only the first contact tap of the tab session is sent, so
    // the Traffic tab's "visits that enquired" is a true share (a second WhatsApp tap,
    // or WhatsApp then Call, must not count the same visitor twice or exceed 100%).
    let enquired = false;
    try { enquired = sessionStorage.getItem('medivasc-enquired') === '1'; } catch (error) { enquired = false; }
    document.addEventListener('click', (event) => {
      if (enquired) return;
      const link = event.target instanceof Element && event.target.closest('a[href]');
      if (!link) return;
      const href = link.getAttribute('href') || '';
      const kind = /^https:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(href) ? 'w' : /^tel:/i.test(href) ? 'c' : /^mailto:/i.test(href) ? 'e' : '';
      if (!kind) return;
      enquired = true;
      try { sessionStorage.setItem('medivasc-enquired', '1'); } catch (error) { /* private mode: in-page flag still holds */ }
      send(kind, signal, blogPath); // credited to the blog page it happened on, if any
    }, true);
  } catch (error) { /* counting must never break the page */ }
})();
