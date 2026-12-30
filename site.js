// ───── הפרטים של המספרה: זה המקום היחיד שצריך לערוך ─────
const SHOP = {
  whatsapp: '972544597595', // קידומת בינלאומית, בלי + ובלי 0. ריק = ההודעה רק מוצגת
  phone: '054-459-7595',   // הטלפון כפי שיוצג באתר
  address: '',             // רחוב, מספר ועיר
  services: [
    { id: 'cut', name: 'תספורת', min: 40, price: 90 },
    { id: 'both', name: 'תספורת וזקן', min: 60, price: 130 },
    { id: 'beard', name: 'עיצוב זקן', min: 25, price: 60 },
    { id: 'shave', name: 'גילוח בסכין ומגבת חמה', min: 35, price: 80 },
    { id: 'kid', name: 'תספורת ילדים עד גיל 12', min: 30, price: 70 },
    { id: 'line', name: 'קו ועורף בין תספורות', min: 15, price: 40 },
  ],
  // ראשון עד שבת, שעת פתיחה וסגירה. null = סגור
  hours: [[10, 20], [10, 20], [10, 20], [10, 20], [10, 20], [9, 14], null],
};
{
  const $ = id => document.getElementById(id);
  const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  const hh = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  const key = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  let pick = { service: 'cut', day: '', time: '' };

  const service = () => SHOP.services.find(s => s.id === pick.service);
  function days() {
    const now = new Date();
    return Array.from({ length: 14 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
  }
  function slots(d) {
    const open = SHOP.hours[d.getDay()];
    if (!open) return [];
    const now = new Date(), from = key(d) === key(now) ? now.getHours() * 60 + now.getMinutes() + 30 : 0, out = [];
    for (let m = open[0] * 60; m + service().min <= open[1] * 60; m += 30) if (m >= from) out.push(hh(m));
    return out;
  }
  const chip = (group, val, on, html, off, label) =>
    `<button type="button" id="${group}-${val}" data-g="${group}" data-v="${val}" aria-pressed="${on}"${off ? ' disabled' : ''}${label ? ` aria-label="${label}"` : ''}>${html}</button>`;

  function draw() {
    const all = days();
    let day = all.find(d => key(d) === pick.day && slots(d).length) || all.find(d => slots(d).length);
    pick.day = key(day);
    const free = slots(day);
    if (!free.includes(pick.time)) pick.time = '';
    const focus = document.activeElement?.id, x = $('fDay').scrollLeft;

    $('menu').innerHTML = SHOP.services.map(s =>
      `<li><button type="button" id="menu-${s.id}" data-g="service" data-v="${s.id}" aria-pressed="${s.id === pick.service}"><b>${s.name}</b><i>${s.price} ₪</i><span>${s.min} דקות</span></button></li>`).join('');
    $('fService').innerHTML = SHOP.services.map(s => chip('service', s.id, s.id === pick.service, s.name)).join('');
    $('fDay').innerHTML = all.map((d, i) => {
      const name = i === 0 ? 'היום' : i === 1 ? 'מחר' : DAYS[d.getDay()], n = slots(d).length;
      return chip('day', key(d), key(d) === pick.day, `${name}<b>${d.getDate()}.${d.getMonth() + 1}</b>`, !n,
        `${name} ${d.getDate()}.${d.getMonth() + 1}${n ? '' : ', סגור'}`);
    }).join('');
    $('fTime').innerHTML = free.map(t => chip('time', t, t === pick.time, t)).join('');
    $('fDay').scrollLeft = x;
    if (focus) $(focus)?.focus({ preventScroll: true });
    const s = service();
    $('sum').textContent = `${s.name}, ${s.price} ₪. יום ${DAYS[day.getDay()]} ${day.getDate()}.${day.getMonth() + 1}` +
      (pick.time ? ` בשעה ${pick.time}.` : '. נשאר לבחור שעה.');
    return day;
  }
  function choose(e) {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    pick[b.dataset.g] = b.dataset.v;
    $('note').textContent = '';
    draw(); save();
  }
  $('menu').addEventListener('click', choose);
  $('form').addEventListener('click', choose);
  $('fName').addEventListener('input', () => save());

  $('form').addEventListener('submit', async e => {
    e.preventDefault();
    const note = $('note'), name = $('fName').value.trim();
    if (!pick.time) { note.textContent = 'צריך לבחור שעה.'; $('fTime').querySelector('button')?.focus(); return; }
    if (!name) { note.textContent = 'צריך למלא שם.'; $('fName').focus(); return; }
    if (!$('fAgree').checked) { note.textContent = 'צריך לאשר את מדיניות הפרטיות ותנאי השימוש.'; $('fAgree').focus(); return; }
    const d = draw(), s = service();
    const msg = `היי, כאן ${name}. אשמח לקבוע תור: ${s.name}, יום ${DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1} בשעה ${pick.time}.`;
    if (SHOP.whatsapp) {
      const a = document.createElement('a');
      a.href = `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(msg)}`; a.target = '_blank'; a.rel = 'noopener';
      a.click();
      note.textContent = 'ההודעה מחכה בוואטסאפ, ונשאר ללחוץ שם על שליחה. ';
      const again = document.createElement('a');
      again.href = a.href; again.target = '_blank'; again.rel = 'noopener'; again.textContent = 'לא נפתח? נוגעים כאן';
      note.append(again);
      return;
    }
    note.textContent = `ההודעה מוכנה, אבל לא נשלחה: מספר הוואטסאפ של המספרה עוד לא חובר.\n\n${msg}`;
  });

  // שעות והגעה
  const today = new Date().getDay();
  $('hours').innerHTML = SHOP.hours.map((h, i) =>
    `<li${i === today ? ' class="now"' : ''}><span>${DAYS[i]}${i === today ? ', היום' : ''}</span><span dir="ltr">${h ? `${h[0]}:00 – ${h[1]}:00` : 'סגור'}</span></li>`).join('');
  $('addr').textContent = SHOP.address || 'הכתובת תופיע כאן, עם כפתור ניווט.';
  const way = (href, text) => { const a = document.createElement('a'); a.className = 'btn'; a.href = href; a.textContent = text; $('ways').append(a); };
  if (SHOP.address) way(`https://waze.com/ul?q=${encodeURIComponent(SHOP.address)}&navigate=yes`, 'ניווט בוויז');
  if (SHOP.phone) way(`tel:${SHOP.phone.replace(/[^\d+]/g, '')}`, `חיוג ${SHOP.phone}`);

  // הכותרת העליונה לובשת את צבע המסך שמתחתיה, והכפתור הצף מופיע אחרי המסך הראשון
  const head = document.querySelector('header'), parts = [...document.querySelectorAll('main section, footer')];
  function paint() {
    const at = parts.find(p => { const r = p.getBoundingClientRect(); return r.top <= 33 && r.bottom > 33; });
    const c = at?.classList;
    head.className = !c || c.contains('hero') || c.contains('red') || at.tagName === 'FOOTER' ? '' : c.contains('blue') || c.contains('book') ? 'on-blue' : 'on-white';
    const b = $('book').getBoundingClientRect();
    $('dock').classList.toggle('show', $('heroBtn').getBoundingClientRect().bottom < 0 && !(b.top < innerHeight * .7 && b.bottom > 80));
  }
  addEventListener('scroll', paint, { passive: true });
  addEventListener('resize', paint);

  // עצירה והפעלה של תנועת העמוד
  $('pause').addEventListener('click', () => {
    const off = document.documentElement.classList.toggle('calm');
    $('pause').setAttribute('aria-pressed', off);
    dispatchEvent(new Event('scroll'));
  });

  // שומר את הבחירות אם הדף מתעדכן בזמן שהוא פתוח
  const hot = window.claude?.hot;
  function save() { hot?.snapshot?.(() => ({ pick, name: $('fName').value })); }
  function start(d) {
    if (d?.pick) pick = { ...pick, ...d.pick };
    if (!service()) pick.service = SHOP.services[0].id;
    if (d?.name) $('fName').value = d.name;
    draw(); paint();
  }
  hot?.ready ? hot.ready(start) : start(hot?.data);
}
