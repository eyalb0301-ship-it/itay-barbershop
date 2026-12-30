import cfg from '../config.js';
import { DAYS, check, dayInfo, isBusy, israelNow, message, minutes, mobile, openState, openTimes, upcomingDays, waNumber } from './booking.js';
import { connect } from './booking-api.js';

const $ = id => document.getElementById(id);
const root = document.documentElement, head = document.querySelector('header');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => reduced.matches || root.classList.contains('calm');

// ───── קביעת תור ─────
const api = connect(cfg.booking.api);
const whatsapp = waNumber(cfg);
const pick = { service: cfg.services.items[0].id, day: '', time: '' };
let busy = {};           // טווחים תפוסים לפי יום, מהיומן. בהדגמה: רק מה שנבחר על המסך הזה
let step = 1;
let sending = false, done = false, lastSent = '', doneAt = 0;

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
  marks();
  document.querySelectorAll('[data-g=service]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === pick.service));
  if (!done) ticket('סיכום הבקשה', pick);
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
  $('form').classList.remove('over');
  $('note').textContent = '';
  $('done').hidden = true;
}

// ───── שלושת השלבים ─────
const TITLE = { 1: 'fService', 2: 'fDayTitle', 3: 'fWho' };
const reach = () => (pick.day && pick.time ? 3 : 2); // השלב הרחוק ביותר שאפשר לפתוח

function go(n, focus = true) {
  const moved = n !== step;
  step = n;
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = +p.dataset.panel !== n;
  $('next').hidden = n === 3; $('send').hidden = n !== 3; $('back').hidden = n === 1;
  marks();
  if (moved && !calm()) document.querySelector(`[data-panel="${n}"]`).animate({ opacity: [0, 1], transform: ['translateY(14px)', 'none'] }, { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
  if (!focus) return;
  $(TITLE[n]).focus({ preventScroll: true });
  if ($('form').getBoundingClientRect().top < head.getBoundingClientRect().bottom) $('form').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
}
function marks() {
  for (const b of $('steps').querySelectorAll('button')) {
    const n = +b.dataset.go;
    b.disabled = n > reach();
    b.classList.toggle('past', n < step);
    if (n === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  }
}
$('steps').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && !sending) { $('note').textContent = ''; go(+b.dataset.go); } });
$('back').addEventListener('click', () => { if (!sending) { $('note').textContent = ''; go(step - 1); } });
$('next').addEventListener('click', () => {
  if (step === 2 && !pick.time) { $('note').textContent = pick.day ? 'צריך לבחור שעה.' : 'צריך לבחור יום ושעה.'; $('fTime').focus(); return; }
  $('note').textContent = '';
  go(step + 1);
});
$('again').addEventListener('click', () => {
  if (performance.now() - doneAt < 700) return; // הלחיצה השנייה של לחיצה כפולה על השליחה
  changed(); $('fAgree').checked = false; draw(); go(1); });
$('soonest').addEventListener('click', () => {
  if (sending) return;
  const d = upcomingDays(cfg).map(x => ({ key: x.key, t: openTimes(cfg, x.key, service()).find(t => !taken(x.key, t)) })).find(x => x.t);
  if (!d) return;
  changed(); pick.day = d.key; pick.time = d.t; draw();
  $('fTime').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
});
function choose(e) {
  const b = e.target.closest('[data-g]');
  if (!b || sending) return;
  changed();
  pick[b.dataset.g] = b.dataset.v;
  draw();
  if (b.closest('#menu')) { go(2, false); $('form').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }); }
}
$('menu').addEventListener('click', choose);
$('form').addEventListener('click', choose);
$('form').addEventListener('input', e => { fault(e.target, ''); $('note').textContent = ''; });
// בדיקה ידידותית כשיוצאים מהשדה, וסידור המספר לצורה מוכרת
$('fPhone').addEventListener('blur', () => {
  const v = $('fPhone').value, n = mobile(v);
  if (n) $('fPhone').value = `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}`;
  else if (v.trim()) fault($('fPhone'), 'המספר לא נראה תקין. נייד ישראלי הוא 10 ספרות, ומתחיל ב־05.');
});
function fault(input, text) {
  if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  const err = $(`${input.id}Err`);
  if (err) err.textContent = text;
}

const FIELD = { service: 'fService', day: 'fDay', time: 'fTime', name: 'fName', phone: 'fPhone', agree: 'fAgree' };

function finish(r, state, title, text, lines, link) {
  done = true; doneAt = performance.now();
  pick.time = '';
  draw();
  ticket(state, r);
  $('doneTitle').textContent = title;
  $('doneText').textContent = text;
  $('doneMsg').textContent = lines;
  $('doneMsg').hidden = !lines;
  if (link) $('doneLink').href = link; // בלי מספר בהגדרות אין כאן קישור, רק כפתור כבוי
  $('form').classList.add('over');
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
  for (const x of ['fName', 'fPhone', 'fAgree']) fault($(x), '');
  if (problem) {
    if (problem.field === 'day' || problem.field === 'time') draw();
    const field = $(FIELD[problem.field]), at = { service: 1, day: 2, time: 2 }[problem.field];
    if (at) go(at);
    if (field.matches('input')) fault(field, problem.text);
    if (!$(`${field.id}Err`)) $('note').textContent = problem.text;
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
        if (status === 'taken') { block(r); draw(); refresh(); go(2); $('fTime').focus(); }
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
      finish(r, 'הדגמה, לא נשמר', 'כך זה יעבוד', 'זו ההודעה שתגיע למספרה, והתור ייקבע סופית רק כשהיא תאשר. כרגע זו הדגמה: שום דבר לא נשמר ולא נשלח, והשעה סומנה כתפוסה רק על המסך שלך.', msg, '');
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

// ───── לוקבוק ─────
const looks = cfg.gallery.items;
let look = 0;
const src = (p, small) => `photos/${p}${small ? '-480' : ''}.webp`;

function details() {
  const g = looks[look];
  $('lookText').textContent = g.text; $('lookFits').textContent = g.fits; $('lookCare').textContent = g.careText;
  [...$('lookMeter').children].forEach((x, n) => x.classList.toggle('on', n < g.care));
}
function show(i) {
  i = (i + looks.length) % looks.length;
  if (i === look) return;
  const to = $('frame').lastElementChild.cloneNode();
  to.srcset = `${src(looks[i].photo, true)} 480w, ${src(looks[i].photo)} 900w`;
  to.src = src(looks[i].photo); to.alt = looks[i].alt; to.loading = 'eager';
  look = i;
  // התמונה החדשה עולה מעל הישנה בעמעום, ורק אחרי שנטענה
  to.decode().catch(() => {}).then(() => {
    if (look !== i) return;
    $('frame').append(to);
    const clear = () => { while ($('frame').children.length > 1 && $('frame').lastElementChild === to) $('frame').firstElementChild.remove(); };
    if (calm()) return clear();
    to.animate({ opacity: [0, 1], transform: ['scale(1.05)', 'none'] }, { duration: 650, easing: 'cubic-bezier(.2,.7,.2,1)' }).finished.then(clear, clear);
  });
  document.querySelectorAll('[data-look]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.look === i));
  details();
  if (!calm()) document.querySelector('.info').animate({ opacity: [0, 1] }, { duration: 450 });
}
$('lookList').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (b) show(+b.dataset.look); });
details();

// ───── תמונה בגדול: אותו חלון ללוקבוק ול"העבודה מקרוב" ─────
let album = looks, at = 0, big = null; // התמונה נוצרת רק בפתיחה הראשונה
function light(i) {
  at = (i + album.length) % album.length;
  const g = album[at], im = big ||= new Image(900, 1125);
  im.src = src(g.photo); im.alt = g.alt;
  if (!im.isConnected) $('lightBox').prepend(im);
  $('lightName').textContent = g.name; $('lightName').lang = album === looks ? 'en' : 'he';
  $('lightText').textContent = g.text || '';
  $('lightCount').textContent = `${at + 1}/${album.length}`;
  if (album === looks) show(at);
  if (!calm()) im.animate({ opacity: [0, 1], transform: ['scale(.97)', 'none'] }, { duration: 300, easing: 'ease-out' });
}
$('look').addEventListener('click', () => { album = looks; light(look); $('light').showModal(); });
$('strip').addEventListener('click', e => { const b = e.target.closest('[data-close-up]'); if (b) { album = cfg.closeups; light(+b.dataset.closeUp); $('light').showModal(); } });
$('light').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) light(at + +b.dataset.step); });
$('light').addEventListener('keydown', e => {
  const to = { ArrowLeft: at + 1, ArrowRight: at - 1, Home: 0, End: album.length - 1 }[e.key];
  if (to !== undefined) { e.preventDefault(); light(to); }
});
for (const [box, step] of [[$('look'), n => show(look + n)], [$('light'), n => light(at + n)]]) {
  let x = 0, y = 0;
  box.addEventListener('touchstart', e => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) { e.preventDefault(); step(dx > 0 ? 1 : -1); }
  });
}

// ───── שאלות: פתיחה חלקה, וחצים בין השאלות ─────
const asks = [...document.querySelectorAll('summary')];
for (const [n, s] of asks.entries()) {
  const d = s.parentElement, a = s.nextElementSibling;
  let run = null;
  s.addEventListener('click', e => {
    if (calm()) return;
    e.preventDefault();
    const closing = d.open && !d.classList.contains('closing'), from = d.open ? a.offsetHeight : 0;
    run?.cancel();
    d.open = true; d.classList.toggle('closing', closing);
    run = a.animate({ height: [`${from}px`, closing ? '0px' : `${a.offsetHeight}px`], opacity: closing ? [1, 0] : [0, 1] }, { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
    run.onfinish = () => { run = null; if (closing) { d.open = false; d.classList.remove('closing'); } };
  });
  s.addEventListener('keydown', e => {
    const to = { ArrowDown: n + 1, ArrowUp: n - 1, Home: 0, End: asks.length - 1 }[e.key];
    if (to !== undefined && asks[to]) { e.preventDefault(); asks[to].focus(); }
  });
}

// ───── שעות פתיחה ─────
function clock() {
  const dow = dayInfo(israelNow().key).dow, state = openState(cfg);
  for (const row of document.querySelectorAll('#hours [data-dow]')) {
    const now = +row.dataset.dow === dow;
    row.classList.toggle('now', now);
    row.firstElementChild.textContent = DAYS[row.dataset.dow] + (now ? ', היום' : '');
  }
  if ($('openNow').textContent !== state.text) $('openNow').textContent = state.text;
  $('openNow').classList.toggle('yes', state.open);
  $('openNow').hidden = false;
}
clock();
setInterval(clock, 30000);

// ───── כותרת עליונה, כפתור צף וכניסת אלמנטים ─────
const dock = $('dock'), blocks = [...document.querySelectorAll('main section, footer')];
let queued = false;
function paint() {
  queued = false;
  const line = head.getBoundingClientRect().bottom - 8;
  const at = blocks.findLast(p => { const r = p.getBoundingClientRect(); return r.top <= line && r.bottom > line; });
  head.classList.toggle('light-on', Boolean(at) && !at.closest('.dark'));
  head.classList.toggle('stuck', scrollY > 24);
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
  document.querySelectorAll('.band h2, .rise, .wipe, .stripes').forEach(el => seen.observe(el));
}

$('pause').addEventListener('click', () => {
  $('pause').setAttribute('aria-pressed', root.classList.toggle('calm'));
  dispatchEvent(new Event('scroll')); // מעיר את העמוד התלת־ממדי
});

draw(); go(1, false); paint(); refresh();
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
