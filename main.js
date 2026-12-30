// בלי WebGL נשארת התמונה הקבועה
import('./pole.js')
  .then(m => m.mount(document.getElementById('stage'), document.getElementById('story')))
  .catch(() => {});
