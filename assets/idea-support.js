/* IDEA LAB Support launcher — Telegram-first initial release.
 * No chat messages or credentials are stored in the browser.
 */
(() => {
  "use strict";
  if (document.getElementById("il-support-root")) return;

  const style = document.createElement("style");
  style.textContent = `
    #il-support-root{position:fixed;right:22px;bottom:22px;z-index:12000;font-family:Inter,ui-sans-serif,system-ui,sans-serif}
    #il-support-toggle{width:58px;height:58px;border:0;border-radius:50%;display:grid;place-items:center;background:linear-gradient(145deg,#675cf0,#4035c8);color:#fff;box-shadow:0 12px 32px rgba(64,53,200,.32);cursor:pointer}
    #il-support-toggle svg{width:25px;height:25px}
    #il-support-panel{position:absolute;right:0;bottom:72px;width:min(360px,calc(100vw - 32px));overflow:hidden;background:#fff;border:1px solid #e5e7f1;border-radius:20px;box-shadow:0 22px 65px rgba(20,25,55,.2);color:#18223a}
    #il-support-panel[hidden]{display:none}
    .il-support-head{padding:18px 20px;background:linear-gradient(120deg,#5146e5,#332a9f);color:#fff}
    .il-support-head strong{display:block;font-size:16px}.il-support-head span{font-size:12px;opacity:.86}
    .il-support-body{padding:18px 20px}
    .il-support-message{padding:13px 14px;border-radius:13px;background:#f4f5fb;color:#48536b;font-size:13px;line-height:1.6}
    .il-support-actions{display:grid;gap:9px;margin-top:15px}
    .il-support-telegram{display:flex;align-items:center;justify-content:center;gap:9px;min-height:44px;padding:10px 14px;border-radius:11px;background:#229ed9;color:#fff;text-decoration:none;font-size:13px;font-weight:750}
    .il-support-telegram:hover{background:#168ac2}
    .il-support-note{margin:12px 0 0;color:#8992a5;font-size:11px;line-height:1.5}
    .il-support-close{float:right;border:0;background:transparent;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:0 0 4px 10px}
    #il-support-toggle:focus-visible,#il-support-panel a:focus-visible,#il-support-panel button:focus-visible{outline:3px solid #f4b740;outline-offset:3px}
    @media(max-width:640px){#il-support-root{right:14px;bottom:14px}#il-support-toggle{width:54px;height:54px}}
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "il-support-root";
  root.innerHTML = `
    <section id="il-support-panel" role="dialog" aria-label="IDEA LAB Support" aria-modal="false" hidden>
      <div class="il-support-head">
        <button class="il-support-close" type="button" aria-label="Yopish">×</button>
        <strong>IDEA LAB Support</strong>
        <span>Yordam va murojaatlar markazi</span>
      </div>
      <div class="il-support-body">
        <div class="il-support-message">Assalomu alaykum! Platforma bo‘yicha savol yoki muammo bo‘lsa, Support Telegram botimizga yozing. Murojaatingizni administrator ko‘rib chiqadi.</div>
        <div class="il-support-actions">
          <a class="il-support-telegram" href="https://t.me/IdeaLabControlBot" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M21.7 3.3a1.5 1.5 0 0 0-1.55-.25L2.8 9.7a1.5 1.5 0 0 0 .1 2.82l4.2 1.38 1.57 5.04a1.5 1.5 0 0 0 2.63.48l2.36-2.9 4.1 3.02a1.5 1.5 0 0 0 2.36-.9l2.1-13.8a1.5 1.5 0 0 0-.52-1.54ZM9.2 13.2l8.3-6.1-6.75 7.3-.28 3.05L9.2 13.2Z"/></svg>
            Telegram orqali murojaat
          </a>
        </div>
        <p class="il-support-note">Hozircha murojaatlar Telegram bot orqali qabul qilinadi. Sayt ichidagi yozishmalar va admin javob paneli keyingi bosqichda ulanadi. Maxfiy kod, parol yoki karta ma’lumotlarini yubormang.</p>
      </div>
    </section>
    <button id="il-support-toggle" type="button" aria-label="Support chatni ochish" aria-expanded="false" aria-controls="il-support-panel">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg>
    </button>`;
  document.body.appendChild(root);

  const toggle = root.querySelector("#il-support-toggle");
  const panel = root.querySelector("#il-support-panel");
  const close = root.querySelector(".il-support-close");
  const setOpen = (open) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Support chatni yopish" : "Support chatni ochish");
    if (open) close.focus();
    else toggle.focus();
  };
  toggle.addEventListener("click", () => setOpen(panel.hidden));
  close.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) setOpen(false);
  });
})();
