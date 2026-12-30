// נוצר אוטומטית מ־src/server.js. מדביקים את כל הקובץ ב־Apps Script.
var Shop = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/server.js
  var server_exports = {};
  __export(server_exports, {
    doGet: () => doGet,
    doPost: () => doPost,
    setup: () => setup
  });

  // src/booking.js
  var DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
  var MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
  var pad = (n) => String(n).padStart(2, "0");
  var time = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  function israelNow(date = /* @__PURE__ */ new Date()) {
    const clock = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jerusalem",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
    const p = Object.fromEntries(clock.formatToParts(date).map((x) => [x.type, x.value]));
    return { key: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
  }
  function dayInfo(key) {
    const [y, m, d] = key.split("-").map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return { key, dow, name: DAYS[dow], short: `${d}.${m}`, date: d, month: MONTHS[m - 1] };
  }
  function upcomingDays(cfg, now2 = israelNow()) {
    const [y, m, d] = now2.key.split("-").map(Number);
    return Array.from({ length: cfg.booking.daysAhead }, (_, i) => dayInfo(new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10)));
  }
  function openTimes(cfg, key, service, now2 = israelNow()) {
    const open = cfg.hours.week[dayInfo(key).dow];
    if (!open || key < now2.key || cfg.hours.closedDates.includes(key)) return [];
    const from = key === now2.key ? now2.minutes + cfg.booking.noticeMinutes : 0, out = [];
    for (let m = open[0] * 60; m + service.min <= open[1] * 60; m += cfg.booking.stepMinutes) {
      if (m >= from) out.push(time(m));
    }
    return out;
  }
  var minutes = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
  var isBusy = (busy, start, length) => busy.some(([from, to]) => start < to && start + length > from);
  function mobile(text) {
    const n = text.replace(/[\s\-().]/g, "").replace(/^(\+|00)?972/, "0").replace(/^00/, "0");
    return /^05\d{8}$/.test(n) ? n : "";
  }
  var cleanName = (text) => text.replace(/[^\p{L}\p{M}\p{N}\s'"׳״-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  function check(cfg, r, now2 = israelNow()) {
    const service = cfg.services.items.find((s) => s.id === r.service);
    if (!service) return { field: "service", text: "צריך לבחור שירות." };
    if (!upcomingDays(cfg, now2).some((d) => d.key === r.day)) return { field: "day", text: "היום שנבחר כבר לא זמין. בחרו יום אחר." };
    if (!r.time) return { field: "time", text: "צריך לבחור שעה." };
    if (!openTimes(cfg, r.day, service, now2).includes(r.time)) return { field: "time", text: "השעה הזאת כבר לא מתאימה. בחרו שעה אחרת." };
    if (cleanName(r.name).length < 2) return { field: "name", text: "צריך למלא שם." };
    if (!mobile(r.phone)) return { field: "phone", text: "צריך למלא מספר נייד תקין, 10 ספרות שמתחילות ב־05." };
    if (!r.agree) return { field: "agree", text: "צריך לאשר את מדיניות הפרטיות ותנאי השימוש." };
    return null;
  }
  function notice(cfg, r) {
    const s = cfg.services.items.find((x) => x.id === r.service), d = dayInfo(r.day), start = minutes(r.time);
    return {
      title: `תור חדש: ${cleanName(r.name)}, יום ${d.name} ${d.short} בשעה ${r.time}`,
      lines: [`${s.name}, ${r.time} עד ${time(start + s.min)}`, `טלפון: ${mobile(r.phone)}`]
    };
  }

  // src/server.js
  var ZONE = "Asia/Jerusalem";
  var MAX_PER_PHONE = 2;
  var MAX_PER_HOUR = 20;
  var at = (day, hhmm) => Utilities.parseDate(`${day} ${hhmm}`, ZONE, "yyyy-MM-dd HH:mm");
  var format = (date, pattern) => Utilities.formatDate(date, ZONE, pattern);
  var now = () => {
    const d = /* @__PURE__ */ new Date();
    return { key: format(d, "yyyy-MM-dd"), minutes: minutes(format(d, "HH:mm")) };
  };
  var json = (data) => ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
  function rules() {
    const cache = CacheService.getScriptCache(), saved = cache.get("rules");
    if (saved) return JSON.parse(saved);
    const text = UrlFetchApp.fetch(`${"https://eyalb0301-ship-it.github.io/itay-barbershop/"}booking-rules.json`).getContentText();
    cache.put("rules", text, 300);
    return JSON.parse(text);
  }
  function upcoming(cfg) {
    const from = at(now().key, "00:00");
    return CalendarApp.getDefaultCalendar().getEvents(from, new Date(from.getTime() + (cfg.booking.daysAhead + 1) * 864e5));
  }
  function busyMap(events) {
    const map = {}, add = (day, range) => (map[day] = map[day] || []).push(range);
    for (const e of events) {
      if (e.isAllDayEvent()) {
        if (!/סגור|חופש/.test(e.getTitle())) continue;
        for (let d = e.getAllDayStartDate().getTime() + 432e5; d < e.getAllDayEndDate().getTime(); d += 864e5) add(format(new Date(d), "yyyy-MM-dd"), [0, 1440]);
        continue;
      }
      if (e.getTransparency() === CalendarApp.EventTransparency.TRANSPARENT) continue;
      const start = e.getStartTime(), end = e.getEndTime();
      const first = format(start, "yyyy-MM-dd"), last = format(end, "yyyy-MM-dd");
      if (first === last) {
        add(first, [minutes(format(start, "HH:mm")), minutes(format(end, "HH:mm"))]);
        continue;
      }
      add(first, [minutes(format(start, "HH:mm")), 1440]);
      for (let d = at(first, "12:00").getTime() + 864e5; format(new Date(d), "yyyy-MM-dd") < last; d += 864e5) add(format(new Date(d), "yyyy-MM-dd"), [0, 1440]);
      add(last, [0, minutes(format(end, "HH:mm"))]);
    }
    return map;
  }
  function doGet() {
    try {
      return json({ busy: busyMap(upcoming(rules())) });
    } catch (e) {
      console.error(e);
      return json({ error: true });
    }
  }
  function doPost(e) {
    try {
      const raw = e.postData.contents;
      if (raw.length > 2e3) return json({ status: "invalid" });
      const b = JSON.parse(raw), cfg = rules(), text = (k) => String(b[k] ?? "");
      const r = { service: text("service"), day: text("day"), time: text("time"), name: text("name"), phone: text("phone"), agree: b.agree === true };
      const requestId = text("requestId");
      if (!/^[0-9a-f]{32}$/.test(requestId) || !/^\d{4}-\d\d-\d\d$/.test(r.day) || check(cfg, r, now())) return json({ status: "invalid" });
      const lock = LockService.getScriptLock();
      if (!lock.tryLock(15e3)) return json({ status: "error" });
      try {
        return json(book(cfg, r, requestId));
      } finally {
        lock.releaseLock();
      }
    } catch (err) {
      console.error(err);
      return json({ status: "error" });
    }
  }
  function book(cfg, r, requestId) {
    const events = upcoming(cfg), cache = CacheService.getScriptCache();
    if (events.some((e) => e.getTag("requestId") === requestId)) return { status: "booked" };
    const service = cfg.services.items.find((s) => s.id === r.service), start = minutes(r.time), phone = mobile(r.phone);
    const recent = JSON.parse(cache.get("recent") || "[]");
    const busy = (busyMap(events)[r.day] || []).concat(recent.filter((x) => x[0] === r.day).map((x) => [x[1], x[2]]));
    if (isBusy(busy, start, service.min)) return { status: "taken" };
    if (events.filter((e) => e.getTag("phone") === phone && e.getEndTime() > /* @__PURE__ */ new Date()).length >= MAX_PER_PHONE) return { status: "limit" };
    const hour = `count-${format(/* @__PURE__ */ new Date(), "yyyyMMddHH")}`, count = +(cache.get(hour) || 0);
    if (count >= MAX_PER_HOUR) return { status: "limit" };
    const n = notice(cfg, r);
    const event = CalendarApp.getDefaultCalendar().createEvent(
      `${cleanName(r.name)}, ${service.name}`,
      at(r.day, r.time),
      new Date(at(r.day, r.time).getTime() + service.min * 6e4),
      { description: `טלפון: ${phone}
נקבע דרך האתר` }
    );
    event.setTag("requestId", requestId).setTag("phone", phone).addPopupReminder(30);
    cache.put("recent", JSON.stringify(recent.concat([[r.day, start, start + service.min]]).slice(-50)), 120);
    cache.put(hour, String(count + 1), 3600);
    try {
      const d = dayInfo(r.day);
      const hello = `היי ${cleanName(r.name)}, התור שלך ב${cfg.name.replace(/^ה/, "")} נקבע: ${service.name}, יום ${d.name} ${d.short} בשעה ${r.time}.`;
      MailApp.sendEmail(
        Session.getEffectiveUser().getEmail(),
        n.title,
        [...n.lines, "", "לשליחת אישור ללקוח בוואטסאפ:", `https://wa.me/972${phone.slice(1)}?text=${encodeURIComponent(hello)}`, "", "לביטול התור מוחקים אותו מהיומן, והשעה מתפנה באתר."].join("\n")
      );
    } catch (e) {
      console.error(e);
    }
    return { status: "booked" };
  }
  function setup() {
    const cfg = rules();
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "היומן של האתר מחובר", `נמצאו ${cfg.services.items.length} שירותים ו־${upcoming(cfg).length} אירועים בשבועיים הקרובים.`);
  }
  return __toCommonJS(server_exports);
})();
function doGet() { return Shop.doGet(); }
function doPost(e) { return Shop.doPost(e); }
function setup() { Shop.setup(); }
