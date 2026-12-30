import cfg from '../config.js';
import { check, dayInfo, israelNow, message, openTimes, upcomingDays } from './booking.js';
import { connect } from './booking-api.js';

const $ = id => document.getElementById(id);
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => reduced.matches || root.classList.contains('calm');

// ───── קביעת תור ─────
const api = connect(cfg.booking.api);
const whatsapp = cfg.contact.whatsapp.approved ? cfg.contact.whatsapp.value : '';
const pick = { service: cfg.services.items[0].id, day: '', time: '' };
const taken = new Map(); // רק כשמחוברת מערכת תורים
let sending = false, lastDone = '';

const service = () => cfg.services.items.find(s => s.id === pick.service);
const times = key => openTimes(cfg, key, service()).filter(t => !taken.get(`${key}/${pick.service}`)?.includes(t));

function chip(group, value, content, { off = false, label = '' } = {}) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.g = group; b.dataset.v = value; b.disabled = off;
  b.setAttribute('aria-pressed', pick[group] === value);
  if (label) b.setAttribute('aria-label', label);
  b.append(...content);
  return b;
}
const big = text => Object.assign(document.createElement('b'), { textContent: text });

function draw() {
  const days = upcomingDays(cfg), open = days.filter(d => times(d.key).length);
  if (!open.some(d => d.key === pick.day)) pick.day = open[0]?.key || '';
  const free = pick.day ? times(pick.day) : [];
  if (!free.includes(pick.time)) pick.time = '';

  const focused = document.activeElement?.dataset?.v, scroll = $('fDay').scrollLeft;
  $('fDay').replaceChildren(...days.map((d, i) => {
    const name = ['היום', 'מחר'][i] || d.name, off = !times(d.key).length;
    return chip('day', d.key, [name, ' ', big(d.short)], { off, label: off ? `${name} ${d.short}, אין שעות` : '' });
  }));
  $('fTime').replaceChildren(...(free.length ? free.map(t => chip('time', t, [t])) : ['אין שעות בימים הקרובים. אפשר לפנות למספרה ישירות.']));
  $('fDay').scrollLeft = scroll;
  if (focused) $('form').querySelector(`#fDay [data-v="${focused}"], #fTime [data-v="${focused}"]`)?.focus({ preventScroll: true });
  document.querySelectorAll('[data-g=service]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === pick.service));

  const s = service(), d = pick.day && dayInfo(pick.day);
  $('tWhat').textContent = s.name;
  $('tWhen').textContent = d ? `יום ${d.name} ${d.short}, ${pick.time || 'נשאר לבחור שעה'}` : 'נשאר לבחור יום';
  $('tMin').textContent = `כ־${s.min} דקות`;
  $('tPrice').textContent = `${s.price} ₪`;
}

async function refreshTaken() {
  if (!api || !pick.day) return;
  const key = `${pick.day}/${pick.service}`, list = await api.taken(pick.day, pick.service);
  if (list) { taken.set(key, list); draw(); }
}

function changed() {
  $('note').textContent = '';
  $('done').hidden = true;
  $('state').textContent = 'בקשה בהכנה';
}
function choose(e) {
  const b = e.target.closest('[data-g]');
  if (!b || sending) return;
  pick[b.dataset.g] = b.dataset.v;
  changed(); draw();
  if (b.dataset.g !== 'time') refreshTaken();
}
$('menu').addEventListener('click', choose);
$('form').addEventListener('click', choose);
$('form').addEventListener('input', e => { e.target.removeAttribute('aria-invalid'); changed(); });

const FIELD = { service: 'fService', day: 'fDay', time: 'fTime', name: 'fName', phone: 'fPhone', agree: 'fAgree' };

function finish(title, text, msg, link) {
  $('state').textContent = 'ממתין לאישור המספרה';
  $('doneTitle').textContent = title;
  $('doneText').textContent = text;
  $('doneMsg').textContent = msg;
  $('doneLink').hidden = !link;
  if (link) $('doneLink').href = link;
  $('done').hidden = false;
  $('done').focus({ preventScroll: true });
  $('done').scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if (sending) return;
  const r = { ...pick, name: $('fName').value, phone: $('fPhone').value, agree: $('fAgree').checked };
  const problem = check(cfg, r);
  document.querySelectorAll('#form [aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
  if (problem) {
    if (problem.field === 'day' || problem.field === 'time') draw();
    const field = $(FIELD[problem.field]);
    $('note').textContent = problem.text;
    if (field.matches('input')) field.setAttribute('aria-invalid', 'true');
    field.focus();
    return;
  }
  const msg = message(cfg, r), link = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(msg)}` : '';
  // אותה בקשה בדיוק לא נשלחת פעמיים. שינוי של פרט כלשהו פותח בקשה חדשה.
  if (lastDone === msg) {
    $('done').hidden = false;
    $('done').focus();
    $('note').textContent = 'הבקשה הזאת כבר הוכנה. כדי לשלוח בקשה אחרת, משנים את אחד הפרטים.';
    return;
  }
  sending = true;
  $('send').setAttribute('aria-disabled', 'true');
  $('note').textContent = '';
  try {
    if (api) {
      const res = await api.create({ requestId: await requestId(msg), service: r.service, day: r.day, time: r.time, name: r.name.trim(), phone: r.phone });
      if (res.status === 'taken') {
        await refreshTaken();
        $('note').textContent = 'השעה הזאת נתפסה בינתיים. בחרו שעה אחרת.';
        $('fTime').focus();
        return;
      }
      if (res.status !== 'pending') throw new Error('unexpected status');
      finish('הבקשה התקבלה', 'היא נשמרה וממתינה לאישור. התור נקבע רק כשהמספרה מאשרת.', msg, link);
    } else if (link) {
      window.open(link, '_blank', 'noopener,noreferrer');
      finish('נשאר לשלוח בוואטסאפ', 'ההודעה מוכנה, אבל עוד לא נשלחה. לוחצים בוואטסאפ על שליחה ומחכים לאישור.', msg, link);
    } else {
      finish('כך תיראה הבקשה', 'זו הדגמה: שום דבר לא נשלח ולא נשמר, ואין תור.', msg, '');
      $('state').textContent = 'הדגמה, לא נשלח';
    }
    lastDone = msg;
  } catch {
    $('note').textContent = 'הבקשה לא נשלחה. בדקו את החיבור ונסו שוב.';
  } finally {
    sending = false;
    $('send').removeAttribute('aria-disabled');
  }
});

// מזהה קבוע לאותה בקשה, כדי שניסיון חוזר אחרי תקלה לא ייצור שתי בקשות
async function requestId(text) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(h)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ───── חלונות: תפריט ותמונה בגדול ─────
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close], a')) d.close(); });
}
$('menuOpen').addEventListener('click', () => $('panel').showModal());

// ───── גלריה ─────
const looks = cfg.gallery.items;
let look = 0;
const src = (p, small) => `photos/${p}${small ? '-480' : ''}.webp`;

function show(i) {
  i = (i + looks.length) % looks.length;
  if (i !== look) {
    const from = $('frame').lastElementChild, to = from.cloneNode();
    to.srcset = `${src(looks[i].photo, true)} 480w, ${src(looks[i].photo)} 900w`;
    to.src = src(looks[i].photo); to.alt = looks[i].alt; to.loading = 'eager';
    look = i;
    // התמונה החדשה נכנסת באלכסון, כמו פס בעמוד הספרים, ורק אחרי שנטענה
    to.decode().catch(() => {}).then(() => {
      if (look !== i) return;
      $('frame').append(to);
      const clear = () => { while ($('frame').children.length > 1 && $('frame').lastElementChild === to) $('frame').firstElementChild.remove(); };
      if (calm()) return clear();
      to.animate({ clipPath: ['polygon(100% 0,100% 0,140% 100%,140% 100%)', 'polygon(-40% 0,100% 0,140% 100%,0 100%)'] },
        { duration: 620, easing: 'cubic-bezier(.7,0,.2,1)' }).finished.then(clear, clear);
    });
    document.querySelectorAll('[data-look]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.look === i));
  }
  if ($('light').open) fillLight();
}
function fillLight() {
  const g = looks[look], im = $('lightImg');
  im.src = src(g.photo); im.alt = g.alt;
  $('lightName').textContent = g.name; $('lightText').textContent = g.text;
  if (!calm()) im.animate({ opacity: [0, 1], transform: ['scale(.97)', 'none'] }, { duration: 260, easing: 'ease-out' });
}
$('lookList').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (b) show(+b.dataset.look); });
$('look').addEventListener('click', () => { $('light').showModal(); fillLight(); });
$('light').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) show(look + +b.dataset.step); });
$('light').addEventListener('keydown', e => {
  const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
  if (step) { e.preventDefault(); show(look + step); }
});
for (const el of [$('look'), $('light')]) {
  let x = 0, y = 0;
  el.addEventListener('touchstart', e => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) { e.preventDefault(); show(look + (dx > 0 ? 1 : -1)); }
  });
}

// ───── שעות פתיחה ─────
{
  const now = israelNow(), row = document.querySelector(`#hours [data-dow="${dayInfo(now.key).dow}"]`);
  row.classList.add('now');
  row.firstElementChild.textContent += ', היום';
}

// ───── כותרת עליונה, כפתור צף וכניסת אלמנטים ─────
const head = document.querySelector('header'), dock = $('dock'), blocks = [...document.querySelectorAll('main section, footer')];
const THEMES = ['white', 'blue', 'ink'];
let queued = false;
function paint() {
  queued = false;
  const line = head.getBoundingClientRect().bottom + 1, slope = parseFloat(getComputedStyle(blocks.at(-1)).paddingTop) - 44;
  const at = blocks.findLast(p => { const r = p.getBoundingClientRect(), s = p.matches('.slant') ? slope : 0; return r.top + s <= line && r.bottom > line; });
  const red = !at || at.matches('.hero, .red, footer');
  head.className = red ? '' : `on-${THEMES.find(t => at.classList.contains(t)) || 'white'}`;
  const b = $('book').getBoundingClientRect();
  dock.classList.toggle('show', $('heroBtn').getBoundingClientRect().bottom < 0 && !(b.top < innerHeight * .7 && b.bottom > 80));
}
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', queue);

if (!reduced.matches) {
  root.classList.add('motion');
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.band h2, .step h2, .wipe').forEach(el => seen.observe(el));
}

$('pause').addEventListener('click', () => {
  $('pause').setAttribute('aria-pressed', root.classList.toggle('calm'));
  dispatchEvent(new Event('scroll')); // מעיר את העמוד התלת־ממדי
});

draw(); paint(); refreshTaken();
// דף שנשאר פתוח מתעדכן כשחוזרים אליו
document.addEventListener('visibilitychange', () => { if (!document.hidden && !sending) draw(); });

// ───── עמוד הספרים התלת־ממדי, רק אחרי שהדף מוכן ─────
// ציור בלי מאיץ גרפי תוקע את הדף, ולכן שם נשארת התמונה והספרייה הכבדה לא נטענת
function hasGpu() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|software|basic render/i.test(name);
}
function pole() {
  if (navigator.connection?.saveData || !hasGpu()) return;
  import(POLE).then(m => m.mount($('stage'), $('story'))).catch(() => {}); // בלי WebGL נשארת התמונה
}
const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
if (document.readyState === 'complete') idle(pole); else addEventListener('load', () => idle(pole), { once: true });
