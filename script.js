const root=document.documentElement;
try{if(localStorage.getItem('grp-theme')==='light')root.classList.add('light')}catch(e){}
const theme=document.getElementById('themeToggle');
theme?.addEventListener('click',()=>{root.classList.toggle('light');try{localStorage.setItem('grp-theme',root.classList.contains('light')?'light':'dark')}catch(e){}});
const menu=document.getElementById('menuToggle'),panel=document.getElementById('mobilePanel');
menu?.addEventListener('click',()=>{panel?.classList.toggle('open');menu.textContent=panel?.classList.contains('open')?'✕':'☰';menu.setAttribute('aria-expanded',panel?.classList.contains('open')?'true':'false')});
panel?.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{panel.classList.remove('open');menu.textContent='☰';menu.setAttribute('aria-expanded','false')}));
document.querySelectorAll('[data-copy]').forEach(button=>button.addEventListener('click',async()=>{const value=button.dataset.copy;const status=document.getElementById(button.dataset.status||'copyStatus');try{await navigator.clipboard.writeText(value);if(status)status.textContent='Copied to clipboard.'}catch(e){if(status)status.textContent='Copy unavailable. You can copy this manually: '+value}}));
const year=document.getElementById('year');if(year)year.textContent=new Date().getFullYear();
const current=(location.pathname.split('/').pop()||'index.html').toLowerCase();
document.querySelectorAll('.links a,.mobile-panel a').forEach(link=>{const href=(link.getAttribute('href')||'').toLowerCase();if(href===current)link.classList.add('active')});
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if(!reduceMotion&&'IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('visible');observer.unobserve(entry.target)}}),{threshold:.12});document.querySelectorAll('.reveal').forEach(el=>observer.observe(el))}
else document.querySelectorAll('.reveal').forEach(el=>el.classList.add('visible'));
