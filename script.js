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


// GRP live server status
const grpServerStatusUrl = "https://vlskzejpxxfocgwpphaj.supabase.co/functions/v1/grp-player-count";
async function refreshGrpServerStatus(section) {
  const state = section.querySelector("[data-server-state]");
  const count = section.querySelector("[data-player-count]");
  const updated = section.querySelector("[data-last-updated]");
  const indicator = section.querySelector("[data-status-indicator]");
  const message = section.querySelector("[data-status-message]");
  try {
    const response = await fetch(grpServerStatusUrl, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error("Status unavailable");
    const online = String(data.status).toLowerCase() === "online";
    if (state) state.textContent = online ? "ONLINE" : "OFFLINE";
    if (count) count.textContent = String(data.currentPlayers ?? 0);
    if (updated) updated.textContent = data.updatedTime || "—";
    if (indicator) indicator.classList.toggle("is-online", online);
    if (message) message.textContent = online ? "The GRP server is currently listed as online." : "The GRP server is not currently listed as online.";
  } catch (error) {
    if (state) state.textContent = "STATUS UNAVAILABLE";
    if (count) count.textContent = "—";
    if (updated) updated.textContent = "—";
    if (indicator) indicator.classList.remove("is-online");
    if (message) message.textContent = "Live status could not be retrieved right now. Please try again shortly.";
  }
}
document.querySelectorAll("[data-server-status]").forEach(section => {
  refreshGrpServerStatus(section);
  window.setInterval(() => refreshGrpServerStatus(section), 60000);
});

// GRP announcements feed, including permanent serial numbers
const grpAnnouncementsUrl = "https://vlskzejpxxfocgwpphaj.supabase.co/functions/v1/grp-announcements";
function renderGrpAnnouncement(item) {
  const article = document.createElement("article");
  article.className = "card news-card";
  if (item.image_url && /^https:\/\//i.test(item.image_url)) {
    const image = document.createElement("img");
    image.className = "news-image";
    image.src = item.image_url;
    image.alt = item.title || "GRP announcement";
    image.loading = "lazy";
    article.appendChild(image);
  }
  const metaTop = document.createElement("div");
  metaTop.className = "news-topline";
  const serial = document.createElement("span");
  serial.className = "news-serial";
  serial.textContent = "#" + String(item.serial_no ?? "—").padStart(3, "0");
  metaTop.appendChild(serial);
  const category = document.createElement("span");
  category.className = "tag";
  category.textContent = item.category || "Announcement";
  metaTop.appendChild(category);
  article.appendChild(metaTop);
  const title = document.createElement("h3");
  title.textContent = item.title || "GRP Announcement";
  article.appendChild(title);
  const body = document.createElement("p");
  body.className = "news-body";
  body.textContent = item.body || "";
  article.appendChild(body);
  const meta = document.createElement("div");
  meta.className = "news-meta";
  const date = item.created_at ? new Date(item.created_at) : null;
  const dateText = date && !Number.isNaN(date.getTime()) ? date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "";
  meta.textContent = [item.author_name || "GRP Staff", dateText].filter(Boolean).join(" · ");
  article.appendChild(meta);
  return article;
}
async function loadGrpAnnouncements(list) {
  const status = list.parentElement?.querySelector("[data-news-status]");
  try {
    const response = await fetch(grpAnnouncementsUrl, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || !data.success || !Array.isArray(data.announcements)) throw new Error("News feed unavailable");
    const items = data.announcements.slice(0, Number(list.dataset.limit || 30));
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement("article");
      empty.className = "card news-empty";
      const heading = document.createElement("h3");
      heading.textContent = "No announcements yet";
      const text = document.createElement("p");
      text.className = "muted";
      text.textContent = "New GRP announcements will appear here when published by staff.";
      empty.append(heading, text);
      list.appendChild(empty);
    } else {
      items.forEach(item => list.appendChild(renderGrpAnnouncement(item)));
    }
    if (status) status.textContent = items.length ? "Showing the latest GRP announcements." : "The news feed is ready for its first announcement.";
  } catch (error) {
    list.replaceChildren();
    const failed = document.createElement("article");
    failed.className = "card";
    const heading = document.createElement("h3");
    heading.textContent = "News temporarily unavailable";
    const text = document.createElement("p");
    text.className = "muted";
    text.textContent = "Please refresh the page in a moment.";
    failed.append(heading, text);
    list.appendChild(failed);
    if (status) status.textContent = "Could not connect to the GRP news feed.";
  }
}
document.querySelectorAll("[data-announcements-list]").forEach(loadGrpAnnouncements);
