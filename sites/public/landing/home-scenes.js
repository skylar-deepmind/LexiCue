(() => {
  const header = document.querySelector('.lv-site-header');
  const opening = document.querySelector('.lv-opening');
  const sequence = document.querySelector('.lv-sequence');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = [...sequence.querySelectorAll('.lv-scene')].map((element) => ({
    element,
    id: element.id,
    title: element.querySelector('h2'),
    stage: element.querySelector('.lv-stage'),
  }));
  const chapterEdge = 14;
  const wheelPause = 540;
  const canPin = CSS.supports('grid-template-rows', 'subgrid');
  const anchors = scenes.map(() => {
    const marker = document.createElement('span');
    marker.className = 'lv-sequence-anchor';
    marker.hidden = true;
    marker.setAttribute('aria-hidden', 'true');
    sequence.append(marker);
    return marker;
  });
  let frame = 0;
  let current = 0;
  let pinned = false;
  let openingHeight = 0;
  let headerHeight = 0;
  let top = 0;
  let view = 0;
  let step = 0;
  let travel = 0;
  let wheelArrival;

  // Short windows keep the chapters in the document flow so the entire
  // example remains reachable, including at large browser text sizes.
  const inFlow = new IntersectionObserver((entries) => {
    if (pinned || reduced.matches) return;
    for (const { target, intersectionRatio } of entries) {
      if (intersectionRatio < .3) continue;
      target.setAttribute('data-playing', '');
      inFlow.unobserve(target);
    }
  }, { threshold: .3 });

  function show(index) {
    scenes[current].element.removeAttribute('data-current');
    current = index;
    const scene = scenes[current];
    scene.element.setAttribute('data-current', '');
    return scene.stage;
  }

  function chapterAt(y) {
    const distance = y - top;
    const chapter = (value) => Math.max(0, Math.min(scenes.length - 1, Math.floor(value / step)));
    if (distance >= (current + 1) * step + chapterEdge) return chapter(distance - chapterEdge);
    if (distance < current * step - chapterEdge) return chapter(distance + chapterEdge);
    return current;
  }

  function scrollRegionAt(y) {
    if (y < top) return -1;
    if (y >= top + travel) return scenes.length;
    return chapterAt(y);
  }

  function protectChapters(event) {
    if (!pinned || !event.cancelable || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    if (event.target instanceof Element && event.target.closest('.lv-options, video[controls]')) return;
    const unit = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? view : 1;
    const delta = event.deltaY * unit;
    if (!delta) return;

    const y = scrollY;
    const direction = Math.sign(delta);
    const origin = scrollRegionAt(y);
    const now = performance.now();
    const holding = wheelArrival?.chapter === origin && wheelArrival.direction === direction &&
      now - wheelArrival.time < wheelPause;
    const allowed = holding ? origin : origin + direction;
    if (allowed < 0 || allowed >= scenes.length) return;

    const first = allowed === 0 ? top : top + allowed * step - chapterEdge + 1;
    const last = allowed === scenes.length - 1 ? top + travel - 1
      : top + (allowed + 1) * step + chapterEdge - 1;
    const edge = direction > 0 ? last : first;
    const requested = y + delta;
    const crossesEdge = direction * (requested - edge) > 0;
    // A large wheel tick lands within the next chapter. Further ticks can
    // use its remaining distance, with the following chapter briefly held.
    const destination = crossesEdge ? (holding ? edge : (first + last) * .5) : requested;
    const arrived = scrollRegionAt(destination);
    if (arrived !== origin && arrived >= 0 && arrived < scenes.length) {
      wheelArrival = { chapter: arrived, direction, time: now };
    }
    if (!crossesEdge) return;

    event.preventDefault();
    if (direction * (destination - y) > 0) window.scrollTo({ top: destination, behavior: 'instant' });
  }

  function renderScroll() {
    frame = 0;
    const y = Math.max(0, scrollY);
    const progress = Math.min(y / (openingHeight * .8), 1);
    const eased = 1 - (1 - progress) ** 2;
    opening.style.setProperty('--hero-opacity', String(1 - .97 * eased));
    opening.style.setProperty('--hero-scale', String(1 - .085 * eased));
    opening.style.setProperty('--hero-lift', -28 * eased + 'px');
    opening.style.setProperty('--hero-fade', String(eased));

    if (!pinned) return;
    const next = chapterAt(y);
    const stage = next === current ? scenes[current].stage : show(next);

    if (stage.hasAttribute('data-playing')) return;
    const box = stage.getBoundingClientRect();
    const visible = Math.min(view + headerHeight, box.bottom) - Math.max(headerHeight, box.top);
    if (visible >= box.height * .4) stage.setAttribute('data-playing', '');
  }

  function queueFrame() {
    if (!reduced.matches && !frame) frame = requestAnimationFrame(renderScroll);
  }

  function configurePin(next) {
    if (pinned === next) return;
    pinned = next;
    wheelArrival = undefined;
    sequence.toggleAttribute('data-pinned', pinned);
    inFlow.disconnect();

    scenes.forEach(({ element, id, stage }, index) => {
      const marker = anchors[index];
      if (pinned) {
        element.removeAttribute('id');
        marker.id = id;
        marker.hidden = false;
      } else {
        marker.removeAttribute('id');
        marker.hidden = true;
        element.id = id;
        if (!reduced.matches && !stage.hasAttribute('data-playing')) inFlow.observe(stage);
      }
    });
    show(0);
  }

  function measure() {
    headerHeight = header.offsetHeight;
    view = Math.max(1, window.innerHeight - headerHeight);
    openingHeight = opening.offsetHeight;
    const tallestTitle = Math.max(...scenes.map(({ title }) =>
      title.offsetHeight + (parseFloat(getComputedStyle(title).marginBottom) || 0)
    ));
    const tallestStage = Math.max(...scenes.map(({ stage }) => stage.offsetHeight));
    const fits = view >= 380 && tallestTitle + tallestStage + 24 <= view;

    step = Math.round(Math.min(420, Math.max(245, view * .46)));
    travel = Math.round((scenes.length - .45) * step);
    sequence.style.setProperty('--sequence-top', headerHeight + 'px');
    sequence.style.setProperty('--sequence-view', view + 'px');
    sequence.style.setProperty('--sequence-travel', travel + 'px');
    anchors.forEach((marker, index) => {
      marker.style.setProperty('--scene-stop', (index * step + 22) + 'px');
    });
    configurePin(canPin && !reduced.matches && fits);
    top = scrollY + sequence.getBoundingClientRect().top - headerHeight;
    queueFrame();
  }

  function configureMotion() {
    inFlow.disconnect();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (reduced.matches) {
      configurePin(false);
      for (const property of ['--hero-opacity', '--hero-scale', '--hero-lift', '--hero-fade']) {
        opening.style.removeProperty(property);
      }
      for (const { stage } of scenes) stage.removeAttribute('data-playing');
      return;
    }
    measure();
    if (!pinned) {
      for (const { stage } of scenes) {
        if (!stage.hasAttribute('data-playing')) inFlow.observe(stage);
      }
    }
  }

  if ('ResizeObserver' in window) {
    const layout = new ResizeObserver(measure);
    layout.observe(header);
    layout.observe(opening);
    layout.observe(sequence);
    for (const { title, stage } of scenes) {
      layout.observe(title);
      layout.observe(stage);
    }
  }
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', queueFrame, { passive: true });
  window.addEventListener('wheel', protectChapters, { passive: false });
  reduced.addEventListener('change', configureMotion);
  configureMotion();
  const initialAnchor = anchors.find((marker) => location.hash === '#' + marker.id);
  if (pinned && initialAnchor) initialAnchor.scrollIntoView();
})();
