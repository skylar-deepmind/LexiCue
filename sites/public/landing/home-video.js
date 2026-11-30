(() => {
  function load(video) {
    if (!video.getAttribute('src')) video.src = video.dataset.source;
  }
  const motion = document.querySelector('.lv-motion-screen');
  if (motion) {
    const short = motion.querySelector('video');
    const phoneFrames = [...motion.closest('figure').querySelectorAll('[data-phone-cue]')];
    const cues = phoneFrames.map((frame) => Number(frame.dataset.phoneCue));
    let currentFrame = phoneFrames[0];
    let pendingFrame = null;

    function showPhoneAt(time) {
      const index = cues.findLastIndex((cue) => cue <= time + 0.001);
      const frame = phoneFrames[index];
      if (!frame || frame === currentFrame) return;
      currentFrame.removeAttribute('data-active');
      frame.setAttribute('data-active', '');
      currentFrame = frame;
    }

    function watchPhoneFrame() {
      if (pendingFrame !== null || !short.requestVideoFrameCallback) return;
      pendingFrame = short.requestVideoFrameCallback((_now, { mediaTime }) => {
        pendingFrame = null;
        showPhoneAt(mediaTime);
        if (!short.paused) watchPhoneFrame();
      });
    }

    short.addEventListener('playing', watchPhoneFrame);
    short.addEventListener('seeked', () => showPhoneAt(short.currentTime));
    if (!short.requestVideoFrameCallback) {
      short.addEventListener('timeupdate', () => showPhoneAt(short.currentTime));
    }

    const reduction = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;

    function reconcile() {
      if (reduction.matches || !visible || document.hidden) {
        short.pause();
        return;
      }
      load(short);
      short.play().catch(() => {});
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.45;
      reconcile();
    }, { threshold: [0, 0.45] });
    observer.observe(motion);
    reduction.addEventListener('change', reconcile);
    document.addEventListener('visibilitychange', reconcile);
  }

})();
