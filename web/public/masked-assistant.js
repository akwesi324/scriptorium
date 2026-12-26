/* Masked Group assistant. One script tag puts an app's own assistant in the corner of the page:
     <script src="/masked-assistant.js" data-bot="certpilot" defer></script>
   data-side="left"   other corner        data-lift="84"   pixels up, to clear a bottom bar
   data-hide="css"    hidden while something on the page matches (a game in progress, for example)
   data-off="/test/,#/read"   hidden on these pages (starts of the path or of the #)
   The chat is kept in this tab's memory only and is gone when the page closes. © Masked Group 2026. All rights reserved. */
(() => {
  const tag = document.currentScript; if (!tag || window.__maskedAssistant || self !== top) return; window.__maskedAssistant = true;
  const id = tag.dataset.bot, api = tag.dataset.api || (/^(masked-ops\.vercel\.app|localhost|127\.0\.0\.1)$/.test(location.hostname) ? '/api/assistant' : 'https://masked-ops.vercel.app/api/assistant');
  const el = (name, props = {}, ...kids) => { const n = document.createElement(name); for (const [k, v] of Object.entries(props)) k in n && k !== 'list' ? n[k] = v : n.setAttribute(k, v); n.append(...kids); return n; };
  const svg = (d, box = '0 0 24 24') => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', box); s.setAttribute('aria-hidden', 'true'); for (const x of [d].flat()) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', x); s.append(p); } return s; };
  const CSS = `
:host{all:initial;position:fixed;z-index:2147482000;bottom:calc(18px + var(--lift,0px) + env(safe-area-inset-bottom));right:18px;--bg:#fff;--fg:#17181c;--mut:#5c5f69;--line:#dcdde3;--soft:#f1f1f5;font:400 15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--fg)}
:host([side=left]){right:auto;left:18px}:host([dark]){--bg:#17181d;--fg:#f0f0f4;--mut:#a9acb8;--line:#33353f;--soft:#24262e}:host([away]){display:none}
*{box-sizing:border-box}button,textarea,a{font:inherit;color:inherit}button{cursor:pointer}svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;width:20px;height:20px;flex:none}
:focus-visible{outline:3px solid var(--ac);outline-offset:2px}
.open{display:flex;align-items:center;gap:9px;min-height:48px;padding:0 18px 0 14px;border:0;border-radius:24px;background:var(--ac);color:var(--on);font-weight:650;box-shadow:0 8px 24px -8px #0009}
.open svg{width:22px;height:22px}.box[hidden],.open[hidden]{display:none}
.box{display:flex;flex-direction:column;width:min(380px,calc(100vw - 24px));height:min(580px,calc(100dvh - 40px - var(--lift,0px)));background:var(--bg);border:1px solid var(--line);border-radius:18px;overflow:hidden;box-shadow:0 24px 60px -20px #000a}
.top{display:flex;align-items:center;gap:10px;padding:10px 8px 10px 16px;border-bottom:1px solid var(--line)}.top b{display:block;font-size:16px;line-height:1.25}.top span{display:block;font-size:12.5px;color:var(--mut)}.top div{flex:1;min-width:0}
.ic{display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:12px;background:none}.ic:hover{background:var(--soft)}
.log{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px;overscroll-behavior:contain}
.m{max-width:88%;overflow-wrap:anywhere}.m p{margin:0 0 8px}.m p:last-child,.m ul:last-child{margin-bottom:0}.m ul{margin:0 0 8px;padding-left:20px}
.me{align-self:flex-end;padding:9px 13px;border-radius:15px 15px 4px 15px;background:var(--ac);color:var(--on);white-space:pre-wrap}.it{align-self:flex-start;padding:10px 13px;border-radius:15px 15px 15px 4px;background:var(--soft)}
.row{display:flex;flex-wrap:wrap;gap:8px}.chip,.go{min-height:44px;padding:9px 14px;border-radius:22px;border:1px solid var(--line);background:var(--bg);text-align:left;text-decoration:none;display:inline-flex;align-items:center;gap:8px}.chip:hover,.go:hover{border-color:var(--ac)}.go{font-weight:600}
.line{display:flex;flex-direction:column;padding:11px 14px;border:2px solid var(--ac);border-radius:14px;text-decoration:none;color:var(--fg)}.line b{font-size:19px}.line small{color:var(--mut);font-size:13px}
.how{display:flex;align-items:center;gap:2px;font-size:12px;color:var(--mut)}.how span{margin-right:auto}.how .ic{width:36px;height:36px}.how .ic svg{width:16px;height:16px}.how .ic[aria-pressed=true]{color:var(--ac)}
.dots{display:inline-flex;gap:4px;padding:5px 0}.dots i{width:7px;height:7px;border-radius:50%;background:var(--mut);animation:b 1.1s infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}@keyframes b{30%{opacity:.25}}
form{display:flex;gap:8px;align-items:flex-end;padding:10px 12px 6px;border-top:1px solid var(--line)}textarea{flex:1;min-height:44px;max-height:120px;resize:none;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--bg);font-size:16px;line-height:1.4}
.send{display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:12px;background:var(--ac);color:var(--on)}.send:disabled{opacity:.45;cursor:default}
.fine{margin:0;padding:0 14px 11px;font-size:12px;line-height:1.4;color:var(--mut)}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(max-width:480px){.box{position:fixed;inset:auto 0 0 0;width:100%;height:min(88dvh,640px);border-radius:18px 18px 0 0;padding-bottom:env(safe-area-inset-bottom)}.open.round{padding:0;width:52px;height:52px;justify-content:center;border-radius:50%}.open.round span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}}
@media(prefers-reduced-motion:no-preference){.box{animation:up .22s cubic-bezier(.2,.8,.3,1)}@keyframes up{from{opacity:0;transform:translateY(14px)}}}@media(prefers-reduced-motion:reduce){.dots i{animation:none}}@media print{:host{display:none}}`;

  const start = async () => {
    let bot; try { const r = await fetch(`${api}?bot=${encodeURIComponent(id)}`, { credentials: 'omit' }); if (!r.ok) return; bot = await r.json(); } catch { return; } // no network, no button
    const host = el('div'); host.id = 'masked-assistant'; const root = host.attachShadow({ mode: api[0] === '/' ? 'open' : 'closed' }); // closed in other apps, so their code and tests never find our buttons
    const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet];
    // Dark or light words on the accent, whichever reads better.
    const lum = bot.accent.match(/\w\w/g).map(h => parseInt(h, 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
    host.style.setProperty('--ac', bot.accent); host.style.setProperty('--on', lum > .179 ? '#101114' : '#fff'); host.style.setProperty('--lift', `${Number(tag.dataset.lift) || 0}px`);
    if (tag.dataset.side) host.setAttribute('side', tag.dataset.side); if (bot.dark) host.setAttribute('dark', '');

    const log = el('div', { className: 'log', tabIndex: 0, role: 'log', ariaLabel: `Chat with ${bot.name}` }), live = el('div', { className: 'sr', role: 'status' });
    const input = el('textarea', { rows: 1, maxLength: bot.max, placeholder: `Ask ${bot.name}…`, ariaLabel: `Message ${bot.name}` }), sendBtn = el('button', { className: 'send', type: 'submit', ariaLabel: 'Send', disabled: true }, svg('M12 19V5M6 11l6-6 6 6'));
    const form = el('form', {}, input, sendBtn);
    const close = el('button', { className: 'ic', type: 'button', ariaLabel: 'Close the assistant' }, svg('M6 6l12 12M18 6L6 18')), fresh = el('button', { className: 'ic', type: 'button', ariaLabel: 'Start again', title: 'Start again' }, svg(['M4 12a8 8 0 1 0 2.5-5.8', 'M4 4v4h4']));
    const box = el('section', { className: 'box', hidden: true, role: 'dialog', ariaLabel: `${bot.name}, the ${bot.app} assistant` },
      el('div', { className: 'top' }, el('div', {}, el('b', { textContent: bot.name }), el('span', { textContent: `${bot.app} assistant · a program` })), fresh, close), log, live, form,
      el('p', { className: 'fine', textContent: `${bot.sensitive ? 'Not a counsellor, and not an encrypted room. ' : ''}Answers can be wrong. What you type is sent to our server to be answered, may be read by an AI service, and isn’t saved by us. Leave out private details.` }));
    const opener = el('button', { className: 'open round', type: 'button', ariaExpanded: 'false' }, svg('M4 5h16v11H10l-5 4v-4H4z'), el('span', { textContent: `Ask ${bot.name}` }));
    root.append(opener, box); document.body.append(host);

    let chat = [], busy = null;
    const bottom = () => { log.scrollTop = log.scrollHeight; };
    // Text only: nothing an answer says can become markup or a link.
    const write = (node, text) => { node.replaceChildren(); let ul = null;
      const line = (into, s) => s.split(/\*\*(.+?)\*\*/g).forEach((part, i) => into.append(i % 2 ? el('b', { textContent: part }) : part));
      for (const raw of text.split('\n')) { const s = raw.trim(); if (!s) { ul = null; continue; } const li = s.match(/^(?:[-*•]|\d+[.)])\s+(.*)/);
        if (li) { ul ??= node.appendChild(el('ul')); const n = el('li'); line(n, li[1]); ul.append(n); } else { ul = null; const p = el('p'); line(p, s); node.append(p); } } };
    const chips = list => { const row = el('div', { className: 'row' }); for (const q of list) row.append(el('button', { className: 'chip', type: 'button', textContent: q, onclick: () => { if (!busy) { row.remove(); ask(q); } } })); log.append(row); };
    const hello = () => { busy?.abort(); busy = null; chat = []; log.replaceChildren(); const m = el('div', { className: 'm it' }); write(m, bot.hello); log.append(m); chips(bot.ask); };

    async function ask(q) {
      q = q.trim(); if (!q || busy) return; const stop = busy = new AbortController(); sendBtn.disabled = true;
      log.append(el('div', { className: 'm me', textContent: q })); chat.push({ role: 'user', content: q });
      const m = el('div', { className: 'm it' }, el('span', { className: 'dots', role: 'img', ariaLabel: 'Thinking' }, el('i'), el('i'), el('i'))); log.append(m); bottom();
      let text = '', after = [], done = null, cut = '';
      const timer = setTimeout(() => stop.abort(), 50_000);
      try {
        const r = await fetch(api, { method: 'POST', credentials: 'omit', signal: stop.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ bot: id, messages: chat.slice(-10) }) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'I can’t answer right now. Please try again.');
        const read = r.body.pipeThrough(new TextDecoderStream()).getReader();
        for (;;) { const { value, done: end } = await read.read(); if (end) break; cut += value; const rows = cut.split('\n'); cut = rows.pop();
          for (const row of rows) { if (!row) continue; const e = JSON.parse(row);
            if (e.t === 'text') { text += e.v; const near = log.scrollHeight - log.scrollTop - log.clientHeight < 80; write(m, text); if (near) bottom(); } else if (e.t === 'done') done = e; else if (e.t === 'error') throw new Error(e.v); else after.push(e); } }
        if (!text) throw new Error('I can’t answer right now. Please try again.');
      } catch (e) { if (busy !== stop) { clearTimeout(timer); return; } const say = e.name === 'AbortError' ? 'That took too long. Please try again.' : e instanceof TypeError ? 'I can’t reach the server. Check your connection and try again.' : e.message; text = text ? `${text}\n\n${say}` : say; write(m, text); }
      clearTimeout(timer); if (busy !== stop) return; busy = null; chat.push({ role: 'assistant', content: text }); live.textContent = text.replaceAll('**', '');
      for (const e of after) {
        if (e.t === 'link' && /^\/(?!\/)/.test(e.url)) log.append(el('div', { className: 'row' }, el('a', { className: 'go', href: e.url, textContent: e.label })));
        if (e.t === 'lines') { for (const l of e.v) log.append(el('a', { className: 'line', href: `tel:${l.number.replace(/\s/g, '')}` }, el('b', { textContent: l.number }), el('small', { textContent: `${l.name}. ${l.note}` })));
          if (/^https:\/\/findahelpline\.com/.test(e.directory)) log.append(el('div', { className: 'row' }, el('a', { className: 'go', href: e.directory, target: '_blank', rel: 'noopener noreferrer', textContent: 'Helplines in every country' }))); } }
      if (done && done.engine !== 'fixed') { const rate = up => { const b = el('button', { className: 'ic', type: 'button', ariaLabel: up ? 'Good answer' : 'Bad answer', ariaPressed: 'false' }, svg(up ? 'M7 11v9H4v-9zM7 11l4-8a2.5 2.5 0 0 1 2.5 2.5V9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7' : 'M17 13V4h3v9zM17 13l-4 8a2.5 2.5 0 0 1-2.5-2.5V15H5a2 2 0 0 1-2-2.3l1.2-7A2 2 0 0 1 6.2 4H17'));
          b.onclick = () => { how.querySelectorAll('button').forEach(x => { x.disabled = true; }); b.setAttribute('aria-pressed', 'true'); fetch(api, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ bot: id, id: done.id, rate: up ? 'up' : 'down' }) }).catch(() => {}); live.textContent = 'Thank you.'; }; return b; };
        const how = el('div', { className: 'how' }, el('span', { textContent: done.engine === 'ai' ? 'Written by AI' : `From the ${bot.app} guide` }), rate(true), rate(false)); log.append(how); }
      for (const e of after) if (e.t === 'ask') chips(e.v);
      sendBtn.disabled = !input.value.trim(); bottom();
    }

    const show = on => { box.hidden = !on; opener.hidden = on; opener.ariaExpanded = String(on); if (on) { if (!log.childElementCount) hello(); input.focus(); } else opener.focus(); };
    opener.onclick = () => show(true); close.onclick = () => show(false); fresh.onclick = () => { hello(); input.focus(); };
    form.onsubmit = e => { e.preventDefault(); const q = input.value; if (!q.trim() || busy) return; input.value = ''; input.style.height = ''; ask(q); };
    input.oninput = () => { sendBtn.disabled = !input.value.trim() || !!busy; input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight + 2, 120)}px`; };
    input.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
    // Keys typed here stay here, so W A S D in a question never moves a player. Escape closes, but is still passed on: some apps use it to leave quickly.
    for (const type of ['keydown', 'keyup', 'keypress']) root.addEventListener(type, e => { if (e.key === 'Escape') { if (type === 'keydown' && !box.hidden) show(false); } else if (!box.hidden) e.stopPropagation(); });
    for (const type of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) root.addEventListener(type, e => e.stopPropagation(), { passive: true });
    const { hide, off } = tag.dataset;
    if (hide || off) { let due = 0; const check = () => { due = 0; const away = !!(hide && document.querySelector(hide)) || !!off?.split(',').some(x => (x[0] === '#' ? location.hash : location.pathname).startsWith(x)); if (away !== host.hasAttribute('away')) host.toggleAttribute('away', away); }; check(); new MutationObserver(() => { due ||= setTimeout(check, 250); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] }); addEventListener('hashchange', check); addEventListener('popstate', check); }
    document.addEventListener('pointerlockchange', () => host.toggleAttribute('away', !!document.pointerLockElement));
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start();
})();
