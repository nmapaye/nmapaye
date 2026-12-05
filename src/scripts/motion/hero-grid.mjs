export function mountHeroGrid({ window, scheduler, signal, observerFactory }) {
  const hero = window?.document?.querySelector('[data-motion-hero]');
  const canvas = hero?.querySelector('[data-hero-grid]');
  const context = canvas?.getContext('2d');
  if (!context) return null;

  let visible = false;
  let policy;
  let width = 0;
  let height = 0;
  let columns = 0;
  let rows = 0;
  let points = new Float32Array();
  let target = null;
  let touchPointer = null;
  let x = 0;
  let y = 0;
  let pull = 0;
  let previousTime = null;
  let resolution;
  const ink = window.getComputedStyle(canvas).color;

  function draw() {
    const radius = Math.min(190, Math.max(100, width * 0.22));
    const spacingX = width / columns;
    const spacingY = height / rows;
    let offset = 0;
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const gridX = column * spacingX;
        const gridY = row * spacingY;
        const dx = x - gridX;
        const dy = y - gridY;
        const distance = (dx * dx + dy * dy) / (radius * radius);
        const falloff = Math.max(0, 1 - distance);
        const bend = pull * falloff * falloff * 0.68;
        points[offset++] = gridX + dx * bend;
        points[offset++] = gridY + dy * bend;
      }
    }

    context.clearRect(0, 0, width, height);
    context.beginPath();
    for (let row = 1; row < rows; row++) {
      let index = 2 * row * (columns + 1);
      context.moveTo(points[index], points[index + 1]);
      for (let column = 1; column <= columns; column++) {
        index += 2;
        context.lineTo(points[index], points[index + 1]);
      }
    }
    for (let column = 1; column < columns; column++) {
      let index = 2 * column;
      context.moveTo(points[index], points[index + 1]);
      for (let row = 1; row <= rows; row++) {
        index += 2 * (columns + 1);
        context.lineTo(points[index], points[index + 1]);
      }
    }
    context.stroke();
  }

  function resize() {
    if (!visible || policy?.hidden) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    width = rect.width;
    height = rect.height;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    context.strokeStyle = ink;
    context.lineWidth = 0.75;
    columns = Math.max(2, Math.min(44, Math.round(width / 28)));
    rows = Math.max(2, Math.min(32, Math.round(height / 28)));
    points = new Float32Array((columns + 1) * (rows + 1) * 2);
    draw();
  }

  function watchResolution() {
    resolution?.removeEventListener('change', watchResolution);
    resolution = window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`);
    resolution?.addEventListener('change', watchResolution, { once: true, signal });
    resize();
  }

  function canAnimate() {
    return visible && width > 0 && policy?.motionAllowed && !policy.forcedColors;
  }

  function setPolicy(next) {
    policy = next;
    if (!canAnimate()) {
      scheduler.cancel(controller);
      target = null;
      pull = 0;
      previousTime = null;
    }
    resize();
  }

  const controller = {
    setPolicy,
    update(time) {
      if (!canAnimate()) return false;
      const elapsed = previousTime === null ? 16.7 : time - previousTime;
      const ease = 1 - Math.exp(-elapsed / 70);
      if (target) {
        x += (target.x - x) * ease;
        y += (target.y - y) * ease;
      }
      pull += ((target ? 1 : 0) - pull) * ease;
      const moving = target
        ? 1 - pull > 0.005 || Math.hypot(target.x - x, target.y - y) > 0.25
        : pull > 0.005;
      if (!moving) {
        if (target) {
          ({ x, y } = target);
          pull = 1;
        } else {
          pull = 0;
        }
      }
      draw();
      previousTime = moving ? time : null;
      return moving;
    },
    destroy() {
      observer?.disconnect();
      resizeObserver?.disconnect();
    },
  };

  function followPointer(event) {
    if (!canAnimate()) return;
    const rect = canvas.getBoundingClientRect();
    target = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    if (pull === 0) ({ x, y } = target);
    scheduler.request(controller);
  }

  function releasePointer(event) {
    if (event.pointerType === 'touch') {
      if (event.pointerId !== touchPointer) return;
      touchPointer = null;
    }
    target = null;
    if (canAnimate() && pull > 0) scheduler.request(controller);
  }

  const pointerOptions = { passive: true, signal };
  hero.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || !event.isPrimary || !canAnimate()) return;
    touchPointer = event.pointerId;
    followPointer(event);
  }, pointerOptions);

  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' && event.pointerId !== touchPointer) return;
    followPointer(event);
  }, pointerOptions);

  hero.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch') releasePointer(event);
  }, pointerOptions);
  hero.addEventListener('pointerleave', releasePointer, pointerOptions);
  hero.addEventListener('pointercancel', releasePointer, pointerOptions);
  window.addEventListener('resize', resize, { signal });
  const resizeObserver = window.ResizeObserver ? new window.ResizeObserver(resize) : null;
  resizeObserver?.observe(canvas);
  const observer = observerFactory(([entry]) => {
    visible = entry.isIntersecting;
    setPolicy(policy);
  });
  visible = !observer;
  observer?.observe(canvas);
  watchResolution();
  return controller;
}
