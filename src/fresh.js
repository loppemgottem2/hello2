// Phones and the app keep an old copy of the page. On the start screen the game asks the site which build is the newest, and opens that one if it is not this one.
const MINE = '%BUILD%'; let busy = false;
export async function fresh(free) { // free(): nobody is playing right now
  if (busy || !free() || document.hidden || !/^https?:$/.test(location.protocol) || !/\.github\.io$|^127\.0\.0\.1$/.test(location.hostname)) return; busy = true;
  try {
    const r = await fetch('build.txt?t=' + Date.now(), { cache: 'no-store' }), n = r.ok ? (await r.text()).trim() : '', q = new URLSearchParams(location.search);
    if (!/^[0-9a-f]{12}$/.test(n) || n === MINE || q.get('v') === n) return; // same build, or already tried: never round and round
    q.set('v', n); const to = location.pathname + '?' + q, p = await fetch(to); if (!p.ok || !(await p.text()).includes(n)) return; // all of it is here first, so opening it takes no time
    if (free() && !document.hidden) location.replace(to);
  } catch { /* offline: play what is here */ } finally { busy = false; }
}
