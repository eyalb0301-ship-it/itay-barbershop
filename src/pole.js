// עמוד הספרים התלת־ממדי: כרום, זכוכית ופסים מסתובבים. מגיב לגלילה.
import * as T from 'three';

const RED = '#d3122b', WHITE = '#ffffff', BLUE = '#15309c';

function stripes() {
  const s = 1024, c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = WHITE;
  g.fillRect(0, 0, s, s);
  const band = (from, to, col) => {
    g.fillStyle = col;
    for (let k = -1; k <= 1; k++) {
      g.beginPath();
      g.moveTo(0, (from + k) * s); g.lineTo(s, (from + k + 1) * s);
      g.lineTo(s, (to + k + 1) * s); g.lineTo(0, (to + k) * s);
      g.fill();
    }
  };
  band(0.02, 0.32, RED);
  band(0.52, 0.82, BLUE);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 16;
  return t;
}

// אולפן צילום: סופטבוקסים עם דעיכה רכה וקירות במעבר גוונים, כדי שלכרום יהיה מה לשקף
function studio(renderer) {
  const s = new T.Scene();
  const soft = (w, h, paint) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  };
  const wall = soft(8, 512, (g, w, h) => {
    const k = g.createLinearGradient(0, 0, 0, h);
    [[0, '#f4f6fa'], [0.3, '#b9bfca'], [0.47, '#7c8391'], [0.53, '#23262f'], [0.72, '#4a4f5b'], [1, '#8d94a1']].forEach(x => k.addColorStop(...x));
    g.fillStyle = k; g.fillRect(0, 0, w, h);
  });
  s.add(new T.Mesh(new T.SphereGeometry(30, 48, 32), new T.MeshBasicMaterial({ map: wall, side: T.BackSide })));
  const glow = soft(256, 256, (g, w, h) => {
    g.filter = 'blur(26px)'; g.fillStyle = '#fff'; g.fillRect(58, 40, w - 116, h - 80);
  });
  const card = (col, power, w, h, x, y, z) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({
      color: new T.Color(col).multiplyScalar(power), alphaMap: glow, map: glow, transparent: true, side: T.DoubleSide, depthWrite: false }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  card('#ffffff', 11, 4, 18, -8, 2, 5);
  card('#ffffff', 6, 2.4, 18, 8, 1, 6);
  card('#ffffff', 5, 16, 9, 0, 11, 3);
  card(RED, 1.5, 6, 12, 10, -2, -1);
  card(BLUE, 2.2, 6, 12, -10, -2, -2);
  card('#ffffff', 3, 8, 14, 0, 0, -12);
  const p = new T.PMREMGenerator(renderer);
  const env = p.fromScene(s, 0.035).texture;
  p.dispose();
  return env;
}

// זכוכית: שקופה במרכז, מתעבה בשוליים, עם שני פסי אור
const glassMaterial = () => new T.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec3 n,v;varying float y;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);y=uv.y;gl_Position=projectionMatrix*p;}',
  fragmentShader: `varying vec3 n,v;varying float y;
    float strip(float x,float c,float w){return smoothstep(w,w*.25,abs(x-c));}
    void main(){
      float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.4), x=normalize(n).x, ends=smoothstep(0.,.05,y)*smoothstep(1.,.95,y);
      float hi=(strip(x,-.62,.13)*.62+strip(x,-.4,.03)*.3+strip(x,.7,.07)*.42)*ends;
      vec3 rim=mix(vec3(.62,.67,.76),vec3(.2,.23,.32),smoothstep(.5,1.,f));
      float a=max(hi,f*.72);
      gl_FragColor=vec4(mix(rim,vec3(1.),hi/max(a,.001)),a);
    }`,
});

const lathe = (pts, seg = 96) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg);
const arc = (cx, cy, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + (a1 - a0) * i / n;
  return [Math.max(0, cx + Math.cos(a) * r), cy + Math.sin(a) * r];
});

function buildPole(map) {
  const pole = new T.Group(), H = 5.2, R = 0.62, P = Math.PI;
  const chrome = new T.MeshStandardMaterial({ color: '#eef1f6', metalness: 1, roughness: 0.1 });
  const satin = new T.MeshStandardMaterial({ color: '#c9ced6', metalness: 1, roughness: 0.32 });

  map.repeat.set(1, H / (2 * P * R) * 0.82);
  const paint = new T.MeshStandardMaterial({ map, roughness: 0.55, envMapIntensity: 0.7 });
  // השוליים מתכהים, כדי שהגליל ירגיש עגול
  paint.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight *= mix(1., .3, pow(1. - abs(dot(normal, normalize(vViewPosition))), 1.7)); \n#include <opaque_fragment>');
  };
  const core = new T.Mesh(new T.CylinderGeometry(R, R, H, 96, 1, true), paint);
  pole.add(core);

  const glass = new T.Mesh(new T.CylinderGeometry(R + 0.09, R + 0.09, H, 96, 1, true), glassMaterial());
  glass.renderOrder = 2;
  pole.add(glass);

  const cap = (round) => {
    const g = new T.Group(), r = R + 0.1;
    g.add(new T.Mesh(lathe([
      [r - 0.06, 0], [r + 0.04, 0], ...arc(r + 0.05, 0.07, 0.07, -P / 2, P / 2), [r + 0.02, 0.15],
      [r + 0.02, 0.44], ...arc(r + 0.08, 0.54, 0.1, -P / 2, P / 2), [r + 0.02, 0.66],
      ...arc(r - 0.12, 0.7, 0.13, 0, P / 2, 8),
      ...(round
        ? [[0.56, 0.86], [0.5, 0.95], [0.36, 1.03], [0.22, 1.1], [0.17, 1.2], [0.17, 1.26], ...arc(0.17, 1.31, 0.055, -P / 2, P / 2, 8), [0.12, 1.38]]
        : [[0.58, 0.86], [0.54, 1.0], [0.42, 1.16], [0.26, 1.28], [0.2, 1.4], ...arc(0.2, 1.46, 0.06, -P / 2, P / 2, 8), [0.1, 1.54], [0, 1.56]]),
    ]), chrome));
    // טבעת מחורצת
    const n = 72, knurl = new T.InstancedMesh(new T.CylinderGeometry(0.016, 0.016, 0.2, 8), satin, n), m = new T.Matrix4();
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * P;
      m.makeTranslation(Math.cos(a) * (r + 0.022), 0.3, Math.sin(a) * (r + 0.022));
      knurl.setMatrixAt(i, m);
    }
    g.add(knurl);
    if (round) {
      const ball = new T.Mesh(new T.SphereGeometry(0.36, 64, 48), chrome);
      ball.position.y = 1.68; g.add(ball);
    }
    return g;
  };
  const top = cap(true); top.position.y = H / 2; pole.add(top);
  const bottom = cap(false); bottom.position.y = -H / 2; bottom.rotation.x = P; pole.add(bottom);
  return pole;
}

// תחנות הגלילה. x,y ביחס לחצי המסך, s = גובה העמוד ביחס לגובה המסך
const PHONE = [
  { x: -0.6, y: 0.35, s: 0.42, z: -0.2, t: 0.16 },
  // קצת מחוץ למסך, כדי שהעמוד לא ייכנס מתחת לטקסט של השלבים
  { x: -1.08, y: -0.34, s: 1.3, z: 0.08, t: 0.3 },
  { x: -1.12, y: 0.0, s: 1.65, z: -0.06, t: 0.0 },
  { x: -1.1, y: 0.4, s: 1.3, z: 0.08, t: -0.3 },
];
const WIDE = [
  { x: -0.66, y: -0.1, s: 0.86, z: -0.2, t: 0.16 },
  { x: -0.42, y: -0.6, s: 2.0, z: 0.2, t: 0.34 },
  { x: -0.42, y: 0.0, s: 2.5, z: -0.24, t: 0.0 },
  { x: -0.42, y: 0.62, s: 2.0, z: 0.22, t: -0.34 },
];

export function mount(holder, story) {
  const canvas = document.createElement('canvas');
  const renderer = new T.WebGLRenderer({
    canvas, alpha: true, antialias: true, powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: true, // בלי מאיץ גרפי נשארת התמונה
  });
  let sharp = Math.min(devicePixelRatio || 1, 2), slow = 0, stuck = 0, dead = false;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.1, 100);
  scene.environment = studio(renderer);
  const key = new T.DirectionalLight('#ffffff', 1.6); key.position.set(-4, 5, 6); scene.add(key);
  const map = stripes(), pole = buildPole(map), TALL = 9.2;
  scene.add(pole);

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0, h = 0, half = 1, aspect = 1, visible = true, raf = 0, last = 0, lastY = scrollY, boost = 0, px = 0, py = 0, cur = null;

  function size() {
    w = holder.clientWidth; h = holder.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(sharp);
    renderer.setSize(w, h, false);
    aspect = w / h; cam.aspect = aspect; cam.position.z = 22; cam.updateProjectionMatrix();
    half = Math.tan(cam.fov * Math.PI / 360) * cam.position.z;
    kick();
  }
  const ease = u => u * u * (3 - 2 * u);
  function target() {
    const box = story.getBoundingClientRect(), set = aspect < 0.95 ? PHONE : WIDE;
    const p = Math.min(set.length - 1, Math.max(0, -box.top * (set.length - 1) / (box.height - innerHeight * 0.55)));
    const i = Math.min(set.length - 2, Math.floor(p)), u = ease(p - i), a = set[i], b = set[i + 1], o = {};
    for (const k in a) o[k] = a[k] + (b[k] - a[k]) * u;
    return o;
  }
  function frame(now) {
    raf = 0;
    const gap = now - last, dt = Math.min(0.05, gap / 1000 || 0.016); last = now;
    // מכשיר שלא עומד בקצב מקבל רזולוציה נמוכה יותר, כדי שהגלילה תישאר חלקה
    stuck = gap > 90 && gap < 1500 ? stuck + 1 : 0;
    if (stuck > 8) return stop();
    slow = gap > 24 && gap < 200 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 40 && sharp > 1.25) { sharp = Math.max(1.25, sharp - 0.4); slow = 0; size(); }
    const want = target(), calm = still.matches || document.documentElement.classList.contains('calm');
    if (!cur || calm) cur = want;
    else for (const k in cur) cur[k] += (want[k] - cur[k]) * (1 - Math.exp(-dt * 9));
    // גלילה למטה מאיצה את הפסים, גלילה למעלה הופכת את הכיוון
    boost += (Math.max(-1.6, Math.min(1.6, (scrollY - lastY) / 60)) - boost) * 0.1; lastY = scrollY;
    if (!calm) { map.offset.y -= dt * (0.11 + boost * 0.55); }
    const sc = cur.s * half * 2 / TALL, float = calm ? 0 : Math.sin(now / 1700) * 0.012;
    pole.scale.setScalar(sc);
    pole.position.set(cur.x * half * aspect, (cur.y + float) * half, 0);
    pole.rotation.set(cur.t + py * 0.08, px * 0.2, cur.z + px * 0.03);
    renderer.render(scene, cam);
    if (visible && !calm) kick();
  }
  // כבד מדי למכשיר הזה: חוזרים לתמונה
  function stop() {
    dead = true; seen.disconnect(); sized.disconnect();
    canvas.remove(); holder.classList.remove('live'); renderer.dispose();
  }
  function kick() { if (!dead && !raf) raf = requestAnimationFrame(frame); }

  const seen = new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) { last = 0; kick(); } });
  seen.observe(story);
  const sized = new ResizeObserver(size); sized.observe(holder);
  addEventListener('scroll', () => visible && kick(), { passive: true });
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1;
  }, { passive: true });
  size();
  cancelAnimationFrame(raf); // size כבר ביקש ציור. בלי הביטול היו רצות שתי לולאות במקביל
  frame(performance.now());
  holder.append(canvas);
  holder.classList.add('live');
}
