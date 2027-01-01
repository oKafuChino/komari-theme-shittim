/* Host adapter for unmodified upstream ba-click-fx v1.3.9.
   Only mount, input, focus, scrolling, lifecycle and official visual options are configured here. */
const FX_PRESETS = {
  whisper: { scale: 0.38, opacity: 0.24, overlayAlphaLimit: 0.4, clickTimeScale: 1.45, trailTimeScale: 1.5, trailEnabled: false },
  subtle: { scale: 0.52, opacity: 0.36, overlayAlphaLimit: 0.56, clickTimeScale: 1.3, trailTimeScale: 1.35, trailEnabled: true },
  standard: { scale: 0.78, opacity: 0.65, overlayAlphaLimit: 0.85, clickTimeScale: 1.1, trailTimeScale: 1.1, trailEnabled: true },
};
const instances = new WeakMap();
export function install(options = {}) {
  const root = options.root || document;
  if (instances.has(root)) return instances.get(root);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let presetName = options.preset && FX_PRESETS[options.preset] ? options.preset : 'subtle';
  let enabled = options.enabled !== false, dead = false, engine = null, host = null, loading = null, revision = 0;
  const listeners = [], observe = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); listeners.push(() => target.removeEventListener(type, fn, opts)); };
  const active = () => enabled && !dead && !motion.matches && !document.hidden;
  const clear = () => { engine?.clear(); if (host?.matches(':popover-open')) host.hidePopover(); };
  const raise = () => { if (host?.showPopover) { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover(); } };
  const getPreset = () => FX_PRESETS[presetName] || FX_PRESETS.subtle;
  function release() { revision++; engine?.destroy(); engine = null; host?.remove(); host = null; }
  async function ready() {
    if (!active()) return null;
    if (engine) return engine;
    if (loading) { await loading; return active() ? (engine || ready()) : null; }
    const ticket = revision;
    loading = (async () => {
      const { BAClickFX } = await import('./vendor/ba-click-fx/fx.js');
      if (!active() || ticket !== revision) return null;
      host = document.createElement('div'); host.className = 'ba-fx-host'; host.setAttribute('aria-hidden', 'true');
      Object.assign(host.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', padding: '0', margin: '0', border: '0', background: 'transparent', pointerEvents: 'none', zIndex: '2147483647', overflow: 'hidden' });
      if (typeof host.showPopover === 'function') host.setAttribute('popover', 'manual');
      document.body.append(host); raise();
      try {
        const preset = getPreset();
        engine = new BAClickFX({
          target: host,
          inputSource: 'manual',
          outputCompositing: 'browser-overlay',
          hostCompositing: 'screen',
          hostCompositingSurface: 'dom-backdrop',
          ...preset,
          ...(options.effectBackend ? { effectBackend: options.effectBackend } : {}),
          ...(options.bloomBackend ? { bloomBackend: options.bloomBackend } : {}),
        });
        engine.canvas.classList.add('ba-fx-canvas');
        if (host.matches(':popover-open')) host.hidePopover();
        return engine;
      } catch (error) { release(); throw error; }
    })();
    try { return await loading; } finally { loading = null; }
  }
  const scoped = el => el instanceof Element && el.isConnected && el.closest('.ba-theme') && !el.closest('[data-ba-fx="off"]');
  let pointer = null, last = null, sequence = 0;
  function input(event) { return { x: event.clientX, y: event.clientY, pointerId: event.pointerId }; }
  async function down(event) {
    const target = event.composedPath().find(el => el instanceof Element);
    if (event.button !== 0 || event.isPrimary === false || !scoped(target) || !active()) return;
    const token = ++sequence, p = input(event); pointer = p.pointerId; last = p;
    const fx = await ready(); if (!fx || !active() || token !== sequence || !scoped(target)) return;
    raise(); fx.pointerDown(p);
    if (pointer !== p.pointerId) fx.pointerUp(p.pointerId);
  }
  function move(event) { if (active() && engine && event.pointerId === pointer && event.buttons) { last = input(event); engine.pointerMove(last); } }
  function up(event) { if (event.pointerId === pointer) { engine?.pointerUp(event.pointerId); pointer = null; last = null; } }
  function cancel() { sequence++; if (pointer !== null) engine?.pointerCancel(pointer); pointer = null; last = null; }
  function escape(event) { if (event.key === 'Escape') clear(); }
  function sync() { if (!active()) { cancel(); release(); } else ready().catch(error => console.error('BA click effect initialization failed', error)); }
  observe(root, 'pointerdown', down, { capture: true, passive: true });
  observe(root, 'pointermove', move, { capture: true, passive: true });
  observe(window, 'pointerup', up, { capture: true, passive: true });
  observe(window, 'pointercancel', cancel, { capture: true, passive: true });
  observe(window, 'blur', cancel);
  observe(root, 'click', () => { if (engine && active()) queueMicrotask(() => { if (engine && active() && engine.waves.length) raise(); }); }, true);
  observe(root, 'keydown', escape, { capture: true, passive: true });
  observe(document, 'visibilitychange', sync);
  observe(motion, 'change', sync);
  const api = {
    ready,
    clear,
    async emit(x, y) { if (!Number.isFinite(x) || !Number.isFinite(y) || !active()) return; const fx = await ready(); if (!fx || !active()) return; raise(); fx.boom(x, y); },
    setEnabled(value) { enabled = Boolean(value); sync(); },
    setPreset(name) {
      if (!FX_PRESETS[name]) return;
      presetName = name;
      if (engine) engine.updateConfig(getPreset());
    },
    getPreset() { return presetName; },
    get engine() { return engine; },
    get canvas() { return engine?.canvas || null; },
    getConfig() { return engine?.getConfig() || null; },
    destroy() { dead = true; cancel(); release(); listeners.forEach(off => off()); instances.delete(root); },
  };
  instances.set(root, api); sync(); return api;
}
window.BAUpstreamEffects = { install };
if (document.querySelector('[data-ba-effects="3"]')) {
  window.baEffects = install({ preset: 'subtle' });
}
