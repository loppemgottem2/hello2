// Keyboard and mouse (with drag-look when pointer lock is unavailable) plus touch.
const $ = (id) => document.getElementById(id);
export class Input {
  constructor(canvas) {
    Object.assign(this, { cv: canvas, k: {}, mx: 0, mz: 0, lookX: 0, lookY: 0, run: false, jump: false, crouch: false, use: false, press: false, active: false, sens: 2.5, touch: false, cursor: false, on: {}, cTog: false, prone: false, pTog: false });
    this.lockOk = true; const fire = (n, ...a) => this.on[n]?.(...a);
    addEventListener('keydown', (e) => {
      if (!this.active) { if ((e.code === 'Escape' || e.code === 'KeyP') && performance.now() - (this.pausedAt || 0) > 350) fire('resume'); return; }
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.k[e.code] = true;
      if (e.code === 'KeyF') fire('light'); if (e.code === 'KeyQ') fire('stow'); if (e.code === 'KeyG') fire('throw'); if (e.code === 'KeyV') fire('drop'); if (e.code === 'KeyM') fire('mute'); if (e.code === 'KeyX') fire('note'); if (e.code === 'KeyZ') this.pTog = !this.pTog; if (e.code === 'KeyC' || e.code === 'Space') this.pTog = false; if (e.code === 'KeyT') fire('reload'); if (e.code === 'KeyP') fire('pause'); if (e.code === 'Escape') fire('pause');
      if (e.code === 'Tab') { this.cursor = !this.cursor; if (this.cursor) document.exitPointerLock?.(); else this.lock(); fire('cursor', this.cursor); } if (e.code === 'KeyB') fire('bag'); if (/^Digit[1-9]$/.test(e.code)) { const n = +e.code[5] - 1; fire('slot', n); }
    });
    addEventListener('keyup', (e) => { this.k[e.code] = false; }); addEventListener('blur', () => { this.k = {}; this.use = this.press = this.hold = false; if (this.active) fire('pause'); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.active) fire('pause'); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (!this.active) return; if (document.pointerLockElement === canvas) this.look(e.movementX, e.movementY, 0.0021); else if (this.drag && !this.touch) { this.drag.m += Math.abs(e.movementX) + Math.abs(e.movementY); this.look(e.movementX, e.movementY, 0.004); } });
    canvas.addEventListener('mousedown', (e) => { if (!this.active || this.touch) return; if (document.pointerLockElement === canvas) { if (e.button === 0) { this.hold = true; fire('hit'); } if (e.button === 2) this.press = true; } else if (this.lockOk && e.button === 0) { this.cursor = false; fire('cursor', false); this.lock(true); this.drag = { m: 0, t: performance.now() }; } else if (e.button === 2) this.press = true; else { this.hold = true; this.drag = { m: 0, t: performance.now() }; } });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.press = false; if (e.button === 0 && this.drag) { if (!this.lockOk && this.drag.m < 5 && performance.now() - this.drag.t < 350) fire('hit'); this.drag = null; } if (e.button === 0) this.hold = false; });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === canvas) { this.wasLocked = this.everLocked = true; } else if (this.wasLocked) { this.wasLocked = false; if (this.active && !this.cursor) fire('pause'); } });
    document.addEventListener('pointerlockerror', () => this.noLock()); this.initTouch(fire);
  }
  // How the phone is held, for the blood in the health bar. iPhones only allow this after a tap asks.
  motion() {
    if (this.moOn) return; this.moOn = true; this.tilt = 0; this.jolt = 0; let last = null;
    const on = () => addEventListener('devicemotion', (e) => { const a = e.accelerationIncludingGravity; if (!a || a.x == null) return; const o = ((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180, x = a.x * Math.cos(o) + a.y * Math.sin(o), y = a.y * Math.cos(o) - a.x * Math.sin(o); this.tilt += (Math.max(-1, Math.min(1, x / 9.8)) - this.tilt) * 0.25; if (last) this.jolt += Math.max(-1.5, Math.min(1.5, (x - last[0] + (y - last[1]) * 0.5) * 0.09)); last = [x, y]; });
    const D = window.DeviceMotionEvent; if (!D) return; if (D.requestPermission) D.requestPermission().then((r) => r === 'granted' && on()).catch(() => {}); else on();
  }
  noLock() { if (this.lockOk && this.byClick && !this.everLocked) { this.lockOk = false; this.on.nolock?.(); } }
  lock(byClick = false) { this.byClick = byClick; if (this.touch || !this.lockOk) return; try { const p = this.cv.requestPointerLock?.(); if (p?.catch) p.catch((e) => { if (e?.name !== 'InvalidStateError' && !/exited the lock|cooldown/i.test(e?.message || '')) this.noLock(); }); if (!this.cv.requestPointerLock) this.noLock(); } catch { this.noLock(); } }
  look(x, y, k) { this.lookX += x * k * this.sens; this.lookY += y * k * this.sens; }
  initTouch(fire) {
    let mv = null, lk = null; if (matchMedia('(pointer: coarse)').matches) { this.touch = true; document.body.classList.add('touch'); } const st = $('stick'), nub = $('nub'); addEventListener('touchstart', () => { if (!this.touch) { this.touch = true; document.body.classList.add('touch'); } }, { passive: true, capture: true });
    this.cv.addEventListener('touchstart', (e) => { e.preventDefault(); if (!this.active) return; for (const t of e.changedTouches) { (this.taps ??= {})[t.identifier] = { x: t.clientX, y: t.clientY, t: performance.now() }; if (t.clientX < innerWidth * 0.42 && !mv) { mv = { id: t.identifier, x: t.clientX, y: t.clientY }; st.style.left = t.clientX + 'px'; st.style.top = t.clientY + 'px'; st.classList.add('on'); } else if (!lk) lk = { id: t.identifier, x: t.clientX, y: t.clientY }; } }, { passive: false });
    this.cv.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) { if (mv?.id === t.identifier) { let x = (t.clientX - mv.x) / 52, y = (t.clientY - mv.y) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.tx = x; this.tz = y; nub.style.transform = `translate(${x * 34}px,${y * 34}px)`; } else if (lk?.id === t.identifier) { this.look(t.clientX - lk.x, t.clientY - lk.y, 0.0052); lk.x = t.clientX; lk.y = t.clientY; } } }, { passive: false });
    const end = (e) => { for (const t of e.changedTouches) { if (mv?.id === t.identifier) { mv = null; this.tx = this.tz = 0; nub.style.transform = ''; st.classList.remove('on'); } if (lk?.id === t.identifier) lk = null; const q = this.taps?.[t.identifier]; if (q) { delete this.taps[t.identifier]; if (e.type === 'touchend' && performance.now() - q.t < 320 && Math.hypot(t.clientX - q.x, t.clientY - q.y) < 14) fire('tap', (t.clientX / innerWidth) * 2 - 1, 1 - (t.clientY / innerHeight) * 2); } } }; this.cv.addEventListener('touchend', end); this.cv.addEventListener('touchcancel', end);
    const hold = (id, k) => { const b = $(id); b.addEventListener('touchstart', (e) => { e.preventDefault(); this['t_' + k] = true; b.classList.add('on'); }, { passive: false }); for (const v of ['touchend', 'touchcancel']) b.addEventListener(v, () => { this['t_' + k] = false; b.classList.remove('on'); }); }; hold('bUse', 'use'); hold('bJump', 'jump'); hold('bPress', 'press');
    const tap = (id, f) => $(id).addEventListener('touchstart', (e) => { e.preventDefault(); f($(id)); }, { passive: false }); { const b = $('bHit'); b.addEventListener('touchstart', (e) => { e.preventDefault(); this.hold = true; fire('hit'); }, { passive: false }); for (const v of ['touchend', 'touchcancel']) b.addEventListener(v, () => { this.hold = false; }); } tap('bDrop', () => fire('drop')); tap('bThrow', () => fire('throw')); tap('bStow', () => fire('stow')); tap('bPause', () => fire('pause')); tap('bCrouch', (b) => { if (this.pTog) this.pTog = this.cTog = false; else if (this.cTog) this.pTog = true; else this.cTog = true; b.classList.toggle('on', this.cTog); b.textContent = this.pTog ? 'Stand' : this.cTog ? 'Crawl' : 'Crouch'; }); tap('bRun', (b) => { this.rTog = !this.rTog; b.classList.toggle('on', this.rTog); });
  }
  poll(dt) {
    const k = this.k; this.mx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + (this.tx || 0); this.mz = (k.KeyS ? 1 : 0) - (k.KeyW ? 1 : 0) + (this.tz || 0);
    const l = 1.9 * dt; this.lookX += ((k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0)) * l; this.lookY += ((k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0)) * l;
    this.run = !!(k.ShiftLeft || k.ShiftRight || this.rTog); this.jump = !!(k.Space || this.t_jump); this.crouch = !!(k.KeyC || k.ControlLeft || this.cTog); this.prone = !!this.pTog; this.use = !!(k.KeyE || this.t_use); this.pressing = !!(k.KeyR || this.press || this.t_press);
  }
}
