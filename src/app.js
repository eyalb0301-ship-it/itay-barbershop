import cfg from '../config.js';
import { check, dayInfo, isBusy, israelNow, message, minutes, notice, openTimes, upcomingDays } from './booking.js';
import { connect } from './booking-api.js';

const $ = id => document.getElementById(id);
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => reduced.matches || root.classList.contains('calm');

// ───── קביעת תור ─────
const api = connect(cfg.booking.api);
const whatsapp = cfg.contact.whatsapp.approved ? cfg.contact.whatsapp.value : '';
const pick = { service: cfg.services.items[0].id, day: '', time: '' };
let busy = {};           // טווחים תפוסים לפי יום, מהיומן. בהדגמה: רק מה שנבחר על המסך הזה
let sending = false, done = false, lastSent = '';

const service = () => cfg.services.items.find(s => s.id === pick.service);
const taken = (day, t) => isBusy(busy[day] || [], minutes(t), service().min);
const el = (tag, props, ...content) => { const e = Object.assign(document.createElement(tag), props); e.append(...content); return e; };

function option(group, value, label, off, ...content) {
  const b = el('button', { type: 'button', disabled: off }, ...content);
  b.dataset.g = group; b.dataset.v = value;
  b.setAttribute('aria-pressed', pick[group] === value);
  if (label) b.setAttribute('aria-label', label);
  return b;
}

const PARTS = [['בוקר', 0, 720], ['צהריים', 720, 1020], ['ערב', 1020, 1440]];

function draw() {
  const days = upcomingDays(cfg).map(d => {
    const all = openTimes(cfg, d.key, service());
    return { ...d, all, free: all.filter(t => !taken(d.key, t)) };
  });
  let day = days.find(d => d.key === pick.day && d.free.length) || days.find(d => d.free.length);
  pick.day = day?.key || '';
  if (!day?.free.includes(pick.time)) pick.time = '';

  const focused = document.activeElement?.dataset?.v, scroll = $('fDay').scrollLeft;
  $('fDay').replaceChildren(...days.map((d, i) => {
    const name = ['היום', 'מחר'][i] || d.name, off = !d.free.length, why = d.all.length ? 'מלא' : 'סגור';
    return option('day', d.key, '', off,
      el('span', {}, name), ' ', el('b', {}, String(d.date)), ' ', el('small', {}, off ? why : d.month));
  }));
  $('fTime').replaceChildren(...(day ? PARTS.map(([name, from, to]) => {
    const list = day.all.filter(t => minutes(t) >= from && minutes(t) < to);
    if (!list.length) return '';
    const box = el('div', { className: 'slots' }, ...list.map(t => {
      const no = taken(day.key, t);
      return option('time', t, no ? `${t}, תפוס` : '', no, t, ...(no ? [el('small', {}, 'תפוס')] : []));
    }));
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name);
    return el('div', { className: 'part' }, el('p', {}, name), box);
  }) : ['אין שעות פנויות בימים הקרובים.']));
  $('fDay').scrollLeft = scroll;
  if (focused) $('form').querySelector(`#fDay [data-v="${focused}"], #fTime [data-v="${focused}"]`)?.focus({ preventScroll: true });
  document.querySelectorAll('[data-g=service]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === pick.service));
  if (!done) ticket('התור שלך', pick);
}

function ticket(state, r) {
  const s = cfg.services.items.find(x => x.id === r.service), d = r.day && dayInfo(r.day);
  $('state').textContent = state;
  $('tWhat').textContent = s.name;
  $('tTime').textContent = r.time || 'בחרו שעה';
  $('tTime').classList.toggle('empty', !r.time);
  $('tWhen').textContent = d ? `יום ${d.name}, ${d.date} ב${d.month}` : 'בחרו יום';
  $('tMin').textContent = `כ־${s.min} דקות`;
  $('tPrice').textContent = `${s.price} ₪`;
}

// היומן מתעדכן מעצמו כל עוד אזור התורים על המסך, כדי שתור שמישהו אחר קבע יסומן תפוס
async function refresh() {
  if (!api || sending) return;
  const map = await api.busy(), before = pick.time;
  if (sending) return;
  if (map) busy = map;
  draw();
  if (map && before && !pick.time && !done) $('note').textContent = `השעה ${before} נתפסה עכשיו. בחרו שעה אחרת.`;
  $('timeNote').textContent = map ? 'שעות תפוסות מסומנות ואי אפשר לבחור אותן.' : 'לא הצלחנו לבדוק אילו שעות תפוסות. נבדוק שוב כשתקבעו.';
}

function changed() {
  done = false;
  $('done').parentElement.classList.remove('over');
  $('note').textContent = '';
  $('done').hidden = true;
}
function choose(e) {
  const b = e.target.closest('[data-g]');
  if (!b || sending) return;
  changed();
  if (b.closest('#menu')) hold(b);
  pick[b.dataset.g] = b.dataset.v;
  draw();
}
$('menu').addEventListener('click', choose);
$('form').addEventListener('click', choose);
$('form').addEventListener('input', e => { e.target.removeAttribute('aria-invalid'); if (done) { changed(); draw(); } $('note').textContent = ''; });

// פס שנסגר למעלה לא מזיז את הפס שנגעו בו מתחת לאצבע
function hold(b) {
  const top = b.getBoundingClientRect().top, until = performance.now() + 520;
  let on = true;
  const free = () => { on = false; };
  addEventListener('wheel', free, { once: true, passive: true });
  addEventListener('touchstart', free, { once: true, passive: true });
  (function keep() {
    if (!on) return;
    scrollBy({ top: b.getBoundingClientRect().top - top, behavior: 'instant' });
    if (performance.now() < until) requestAnimationFrame(keep);
  })();
}

const FIELD = { service: 'fService', day: 'fDay', time: 'fTime', name: 'fName', phone: 'fPhone', agree: 'fAgree' };

function finish(r, state, title, text, lines, link) {
  done = true;
  pick.time = '';
  draw();
  ticket(state, r);
  $('doneTitle').textContent = title;
  $('doneText').textContent = text;
  $('doneMsg').textContent = lines;
  $('doneMsg').hidden = !lines;
  $('doneLink').hidden = !link;
  if (link) $('doneLink').href = link;
  $('done').parentElement.classList.add('over');
  $('done').hidden = false;
  $('done').focus({ preventScroll: true });
  $('done').scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
}
const block = r => (busy[r.day] ||= []).push([minutes(r.time), minutes(r.time) + service().min]);

const REFUSED = {
  taken: 'מישהו הקדים אותך: השעה הזאת נתפסה. בחרו שעה אחרת.',
  limit: 'אי אפשר לקבוע כרגע עוד תורים מהטלפון הזה. אפשר לפנות למספרה.',
  invalid: 'השעה או הפרטים כבר לא מתאימים. רעננו את הדף ונסו שוב.',
};

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if (sending) return;
  if (done) { $('done').focus(); return; } // לחיצה כפולה, או תור שכבר נקבע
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
  if (lastSent === msg) { $('note').textContent = 'הבקשה הזאת כבר הוכנה. כדי לשלוח בקשה אחרת, משנים את אחד הפרטים.'; return; }
  sending = true;
  $('send').setAttribute('aria-disabled', 'true');
  $('note').textContent = api ? 'קובעים את התור…' : '';
  try {
    if (api) {
      const { status } = await api.create({ ...r, requestId: await requestId(msg) });
      if (REFUSED[status]) {
        sending = false;
        if (status === 'taken') { block(r); draw(); refresh(); $('fTime').focus(); }
        $('note').textContent = REFUSED[status];
        return;
      }
      if (status !== 'booked') throw new Error('unexpected status');
      block(r);
      finish(r, 'התור נקבע', 'נתראה!', `התור רשום ביומן של המספרה, ו${cfg.owner} מקבל על זה הודעה.`, '', '');
    } else if (link) {
      window.open(link, '_blank', 'noopener,noreferrer');
      finish(r, 'ממתין לאישור המספרה', 'נשאר לשלוח בוואטסאפ', 'ההודעה מוכנה, אבל עוד לא נשלחה. לוחצים בוואטסאפ על שליחה ומחכים לאישור.', msg, link);
      lastSent = msg;
    } else {
      block(r);
      const n = notice(cfg, r);
      finish(r, 'הדגמה, לא נשמר', 'כך זה יעבוד', `השעה סומנה עכשיו כתפוסה, אבל רק על המסך שלך ועד שמרעננים. שום דבר לא נשמר ולא נשלח. זו ההודעה ש${cfg.owner} יקבל:`, [n.title, ...n.lines].join('\n'), '');
    }
    $('note').textContent = '';
  } catch {
    $('note').textContent = 'לא הצלחנו לקבוע את התור. בדקו את החיבור ונסו שוב.';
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
  document.querySelectorAll('.band h2, .step h2, .wipe, .stripes').forEach(el => seen.observe(el));
}

$('pause').addEventListener('click', () => {
  $('pause').setAttribute('aria-pressed', root.classList.toggle('calm'));
  dispatchEvent(new Event('scroll')); // מעיר את העמוד התלת־ממדי
});

draw(); paint(); refresh();
// דף שנשאר פתוח מתעדכן כשחוזרים אליו
document.addEventListener('visibilitychange', () => { if (!document.hidden && !sending) { draw(); refresh(); } });
if (api) {
  let near = false;
  new IntersectionObserver(e => { near = e[0].isIntersecting; }).observe($('book'));
  setInterval(() => { if (near && !document.hidden) refresh(); }, 45000);
}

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
