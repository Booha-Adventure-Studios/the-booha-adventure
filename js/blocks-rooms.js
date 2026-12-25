/* ── SLOW THEME ── */
const THEMES=[
  {c0:'#7dd3fc',c1:'#c084fc'},{c0:'#f472b6',c1:'#fb7185'},
  {c0:'#34d399',c1:'#4ade80'},{c0:'#a855f7',c1:'#e879f9'},
  {c0:'#f97316',c1:'#facc15'},{c0:'#06b6d4',c1:'#7dd3fc'},
  {c0:'#ffd166',c1:'#fb923c'},{c0:'#c084fc',c1:'#818cf8'},
];
function applyTheme(lvl){
  const t=THEMES[(lvl-1)%THEMES.length];
  document.documentElement.style.setProperty('--c0',t.c0);
  document.documentElement.style.setProperty('--c1',t.c1);
}
