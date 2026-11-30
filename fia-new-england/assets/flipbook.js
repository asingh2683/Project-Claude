/* FIA-Chronicles: publication library and flip book reader.
   Publications are managed at /admin and stored in chronicles/library.json.
   PDF.js draws the pages; StPageFlip provides the page-turn effect. */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const monthYear = d => d ? new Date(d + "T12:00").toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "";
  const year = p => String(p.date || "").slice(0, 4);
  const dpr = () => Math.min(devicePixelRatio || 1, 2);
  const ZOOMS = [1, 1.5, 2, 3];
  let pubs = [];

  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const r = await fetch("chronicles/library.json", { cache: "no-cache" });
      pubs = (await r.json()).publications || [];
    } catch { pubs = []; }
    pubs = pubs.filter(p => p.title && p.pdf).sort((a, b) => String(b.date).localeCompare(a.date));
    pubs.forEach((p, i) => { p.id ||= "pub-" + i; });
    setUpLibrary();
    Reader.init();
    const q = new URLSearchParams(location.search);
    const want = pubs.find(p => p.id === (q.get("read") || q.get("issue")));
    if (want) Reader.open(want, +q.get("page") || 1);
  });

  /* ---------- Library ---------- */

  function setUpLibrary() {
    const years = [...new Set(pubs.map(year).filter(Boolean))];
    $("#lib-count").textContent = pubs.length
      ? `${pubs.length} publication${pubs.length > 1 ? "s" : ""}${years.length > 1 ? `, ${years.at(-1)} to ${years[0]}` : ""}`
      : "";
    if (!pubs.length) {
      $("#filters").hidden = true;
      $("#shelves").innerHTML = `<p class="empty-note">Publications will appear here soon.</p>`;
      return;
    }
    const fill = (sel, values) => $(sel).insertAdjacentHTML("beforeend", values.map(v => `<option>${esc(v)}</option>`).join(""));
    fill("#f-year", years);
    fill("#f-cat", [...new Set(pubs.map(p => p.category).filter(Boolean))].sort());
    const events = [...new Set(pubs.map(p => p.event).filter(Boolean))].sort();
    fill("#f-event", events);
    $("#f-event").parentElement.hidden = !events.length;

    const f = pubs[0];
    $("#feature-section").hidden = false;
    $("#feature").innerHTML = `<article class="chron-feature">
      <button class="cover-btn" type="button" data-read="${esc(f.id)}" aria-label="Read ${esc(f.title)}">${coverHTML(f)}</button>
      <div><p class="eyebrow-tag">Latest publication</p><h2>${esc(f.title)}</h2>
        <p class="pub-meta">${esc([f.category, monthYear(f.date), f.event].filter(Boolean).join(" · "))}</p>
        ${f.description ? `<p class="lead">${esc(f.description)}</p>` : ""}
        <div class="actions"><button class="btn" type="button" data-read="${esc(f.id)}">Read now</button><a class="btn btn-ghost" href="${esc(f.pdf)}" download>Download PDF</a></div></div>
    </article>`;

    document.addEventListener("click", e => {
      const b = e.target.closest("[data-read]");
      if (b) Reader.open(pubs.find(p => p.id === b.dataset.read), 1, b);
    });
    let t;
    $("#q").addEventListener("input", () => { clearTimeout(t); t = setTimeout(draw, 150); });
    ["#f-year", "#f-cat", "#f-event"].forEach(s => $(s).addEventListener("change", draw));
    $("#filters").addEventListener("reset", () => setTimeout(draw));
    draw();
    Covers.watch();
  }

  function draw() {
    const words = $("#q").value.toLowerCase().split(/\s+/).filter(Boolean);
    const y = $("#f-year").value, c = $("#f-cat").value, ev = $("#f-event").value;
    const hits = pubs.filter(p => {
      if ((y && year(p) !== y) || (c && p.category !== c) || (ev && p.event !== ev)) return false;
      const text = [p.title, p.description, p.category, p.event, p.keywords, year(p), monthYear(p.date)].join(" ").toLowerCase();
      return words.every(w => text.includes(w));
    });
    const filtered = words.length || y || c || ev;
    $("#results").textContent = filtered ? `Showing ${hits.length} of ${pubs.length} publications` : "";
    if (!hits.length) { $("#shelves").innerHTML = `<p class="empty-note">No publications match. Try another word or clear the filters.</p>`; return; }
    const byYear = {};
    hits.forEach(p => (byYear[year(p) || "Undated"] ||= []).push(p));
    $("#shelves").innerHTML = Object.entries(byYear).sort((a, b) => b[0].localeCompare(a[0])).map(([yr, list]) => `
      <section class="shelf-year" aria-labelledby="y-${esc(yr)}"><h3 id="y-${esc(yr)}">${esc(yr)}</h3>
      <div class="pub-grid">${list.map(card).join("")}</div></section>`).join("");
    Covers.watch();
  }

  function card(p) {
    return `<article class="pub">
      <button class="cover-btn" type="button" data-read="${esc(p.id)}" aria-label="Read ${esc(p.title)}">${coverHTML(p)}</button>
      <div class="pub-body">
        <p class="pub-meta">${esc([p.category, monthYear(p.date)].filter(Boolean).join(" · "))}</p>
        <h4>${esc(p.title)}</h4>
        ${p.event ? `<p class="pub-event">${esc(p.event)}</p>` : ""}
        ${p.description ? `<p class="pub-desc">${esc(p.description)}</p>` : ""}
        <div class="pub-actions"><button class="link" type="button" data-read="${esc(p.id)}">Read<span class="sr-only"> ${esc(p.title)}</span></button>
        <a class="link" href="${esc(p.pdf)}" download>Download PDF<span class="sr-only">: ${esc(p.title)}</span></a></div>
      </div></article>`;
  }

  function coverHTML(p) {
    return `<span class="cover" data-pdf="${esc(p.pdf)}">${p.cover ? `<img src="${esc(p.cover)}" alt="" loading="lazy">` : ""}</span>`;
  }

  /* ---------- Covers drawn from page 1 when no cover image was uploaded ---------- */

  const Covers = {
    made: {}, queue: [], busy: false,
    watch() {
      if (!window.pdfjsLib) return;
      this.io ||= new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting) { this.io.unobserve(e.target); this.queue.push(e.target); this.pump(); }
      }), { rootMargin: "300px" });
      document.querySelectorAll(".cover").forEach(el => { if (!el.querySelector("img")) this.io.observe(el); });
    },
    async pump() {
      if (this.busy) return;
      this.busy = true;
      while (this.queue.length) {
        const el = this.queue.shift(), url = el.dataset.pdf;
        try {
          this.made[url] ||= await this.render(url);
          document.querySelectorAll(".cover").forEach(x => {
            if (x.dataset.pdf === url && !x.querySelector("img")) x.innerHTML = `<img src="${this.made[url]}" alt="">`;
          });
        } catch { /* keeps the patterned placeholder */ }
      }
      this.busy = false;
    },
    async render(url) {
      const pdf = await pdfjsLib.getDocument(url).promise;
      const page = await pdf.getPage(1);
      const vp = page.getViewport({ scale: 440 / page.getViewport({ scale: 1 }).width });
      const c = document.createElement("canvas");
      c.width = vp.width; c.height = vp.height;
      await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
      pdf.destroy();
      return c.toDataURL("image/jpeg", .82);
    }
  };

  /* ---------- Reader ---------- */

  const Reader = {
    init() {
      this.dlg = $("#reader");
      if (!window.pdfjsLib || !window.St) { this.broken = true; return; }
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      $("#r-prev").onclick = () => this.step(-1);
      $("#r-next").onclick = () => this.step(1);
      $("#r-in").onclick = () => this.zoom(1);
      $("#r-out").onclick = () => this.zoom(-1);
      $("#r-close").onclick = () => this.dlg.close();
      $("#r-num").onchange = e => this.go(+e.target.value - 1);
      const full = $("#r-full");
      full.hidden = !document.fullscreenEnabled;
      full.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      document.addEventListener("fullscreenchange", () => {
        full.setAttribute("aria-label", document.fullscreenElement ? "Exit full screen" : "Full screen");
        full.classList.toggle("on", !!document.fullscreenElement);
        setTimeout(() => this.relayout(), 60);
      });
      this.dlg.addEventListener("close", () => this.shut());
      this.dlg.addEventListener("keydown", e => {
        if (e.target.matches("input")) return;
        if (e.key === "ArrowRight") this.step(1);
        else if (e.key === "ArrowLeft") this.step(-1);
        else if (e.key === "+" || e.key === "=") this.zoom(1);
        else if (e.key === "-") this.zoom(-1);
        else return;
        e.preventDefault();
      });
      let t;
      addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => this.relayout(), 200); });
      this.panning();
    },

    async open(pub, startPage = 1, opener) {
      if (!pub) return;
      if (this.broken) { location.href = pub.pdf; return; }
      this.opener = opener || document.activeElement;
      this.pub = pub; this.token = {}; this.z = 0; this.n = 0; this.index = Math.max(0, startPage - 1);
      $("#r-title").textContent = pub.title;
      $("#r-sub").textContent = [pub.category, monthYear(pub.date)].filter(Boolean).join(" · ");
      $("#r-download").href = pub.pdf;
      this.zoom(0);
      $("#r-book").innerHTML = "";
      ["#r-prev", "#r-next", "#r-in", "#r-out"].forEach(s => { $(s).disabled = true; });
      $("#r-num").value = ""; $("#r-of").textContent = "";
      this.status("Opening publication...");
      if (!this.dlg.open) this.dlg.showModal();
      $("#r-book").focus({ preventScroll: true });
      document.body.classList.add("reading");
      history.replaceState(null, "", `?read=${encodeURIComponent(pub.id)}`);
      const token = this.token;
      try {
        const pdf = await pdfjsLib.getDocument(pub.pdf).promise;
        if (token !== this.token) { pdf.destroy(); return; }
        this.pdf = pdf;
        this.n = pdf.numPages;
        const vp = (await pdf.getPage(1)).getViewport({ scale: 1 });
        this.ratio = vp.height / vp.width;
        this.srcs = new Array(this.n).fill(null);
        $("#r-num").max = this.n;
        this.index = Math.min(this.index, this.n - 1);
        this.build();
        this.zoom(0);
        this.status("");
        this.renderAll(token);
      } catch (err) {
        if (token !== this.token) return;
        console.error(err);
        this.status("");
        $("#r-book").innerHTML = `<p class="r-error">This publication could not be opened here. <a href="${esc(pub.pdf)}">Open the PDF instead</a>.</p>`;
      }
    },

    shut() {
      this.token = {};
      this.book?.destroy(); this.book = null;
      this.pdf?.destroy(); this.pdf = null;
      (this.srcs || []).forEach(s => s && URL.revokeObjectURL(s));
      this.srcs = []; this.n = 0;
      $("#r-zoomed").innerHTML = "";
      document.body.classList.remove("reading");
      if (document.fullscreenElement) document.exitFullscreen();
      history.replaceState(null, "", location.pathname);
      this.opener?.focus?.();
    },

    // Space available for the book inside the reader
    area() {
      const s = $("#r-stage");
      return { w: s.clientWidth - 24, h: s.clientHeight - 24 };
    },

    build() {
      if (!this.n) return;
      this.book?.destroy();
      const { w, h } = this.area();
      // Two-page spreads when there is room for them, otherwise one page at a time
      this.wide = w >= 720 && (w / 2) / h >= 0.55 / this.ratio;
      const pageW = Math.max(120, Math.floor(Math.min(this.wide ? w / 2 : w, h / this.ratio)));
      this.pageW = pageW;
      const host = $("#r-book");
      host.innerHTML = '<div class="r-inner"></div>';
      host.firstChild.style.width = (this.wide ? pageW * 2 : pageW) + "px";
      this.pages = Array.from({ length: this.n }, (_, i) => {
        const d = document.createElement("div");
        d.className = "r-page";
        if (i === 0 || i === this.n - 1) d.dataset.density = "hard";
        d.innerHTML = this.srcs[i] ? `<img src="${this.srcs[i]}" alt="Page ${i + 1}">` : `<span class="r-wait">Page ${i + 1}</span>`;
        return d;
      });
      this.book = new St.PageFlip(host.firstChild, {
        width: pageW, height: Math.round(pageW * this.ratio), size: "fixed",
        showCover: true, usePortrait: !this.wide, mobileScrollSupport: false,
        maxShadowOpacity: 0.45, flippingTime: 650, startPage: this.index
      });
      this.book.loadFromHTML(this.pages);
      this.book.on("flip", e => { this.index = e.data; this.report(); if (this.z) this.drawZoom(); });
      this.report();
    },

    relayout() {
      if (!this.book || !this.dlg.open) return;
      this.index = this.book.getCurrentPageIndex();
      this.build();
      if (this.z) this.drawZoom();
    },

    // Draw the pages nearest the reader first, so the book opens at once
    async renderAll(token) {
      while (token === this.token) {
        let next = -1, best = Infinity;
        this.srcs.forEach((s, i) => { const d = Math.abs(i - this.index); if (!s && d < best) { best = d; next = i; } });
        if (next < 0) return;
        let src;
        try { src = await this.draw(next, this.pageW * dpr() * 1.25); } catch { return; }
        if (token !== this.token) { URL.revokeObjectURL(src); return; }
        this.srcs[next] = src;
        const el = this.pages[next];
        if (el) el.innerHTML = `<img src="${src}" alt="Page ${next + 1}">`;
      }
    },

    async draw(i, targetW) {
      const page = await this.pdf.getPage(i + 1);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.max(600, Math.min(2600, targetW)) / base.width });
      const c = document.createElement("canvas");
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.9));
      return URL.createObjectURL(blob);
    },

    // Pages showing now: the cover alone, then two-page spreads (or one page on narrow screens)
    visible() {
      const i = this.index;
      if (!this.wide || i === 0) return [i];
      const a = i % 2 ? i : i - 1;
      return a + 1 < this.n ? [a, a + 1] : [a];
    },

    report() {
      const v = this.visible();
      $("#r-num").value = v[0] + 1;
      $("#r-of").textContent = v.length > 1 ? `–${v[1] + 1} of ${this.n}` : `of ${this.n}`;
      $("#r-prev").disabled = v[0] === 0;
      $("#r-next").disabled = v.at(-1) >= this.n - 1;
      if (this.pub) history.replaceState(null, "", `?read=${encodeURIComponent(this.pub.id)}${v[0] ? `&page=${v[0] + 1}` : ""}`);
    },

    step(d) {
      if (!this.book) return;
      if (this.z) { const v = this.visible(); this.go(d > 0 ? v.at(-1) + 1 : v[0] - (this.wide && v[0] > 1 ? 2 : 1)); return; }
      d > 0 ? this.book.flipNext() : this.book.flipPrev();
    },

    go(i) {
      if (!this.book) return;
      i = Math.max(0, Math.min(this.n - 1, i || 0));
      if (this.z) { this.book.turnToPage(i); this.index = i; this.report(); this.drawZoom(); }
      else this.book.flip(i);
    },

    // Zoom shows the current page(s) as large, scrollable images in place of the flip book
    zoom(d) {
      this.z = d ? Math.max(0, Math.min(ZOOMS.length - 1, this.z + d)) : (this.z || 0);
      if (!this.n) this.z = 0;
      $("#r-zoom-level").textContent = ZOOMS[this.z] * 100 + "%";
      $("#r-out").disabled = !this.n || this.z === 0;
      $("#r-in").disabled = !this.n || this.z === ZOOMS.length - 1;
      const on = this.z > 0;
      $("#r-book").hidden = on;
      $("#r-zoomed").hidden = !on;
      if (on) this.drawZoom(); else $("#r-zoomed").innerHTML = "";
    },

    async drawZoom() {
      const box = $("#r-zoomed"), v = this.visible(), token = this.token;
      const w = Math.round(this.pageW * ZOOMS[this.z]);
      box.innerHTML = `<div class="r-spread">${v.map(i => `<div class="r-zpage" style="width:${w}px;height:${Math.round(w * this.ratio)}px">${this.srcs[i] ? `<img src="${this.srcs[i]}" alt="Page ${i + 1}">` : ""}</div>`).join("")}</div>`;
      const want = {};
      this.zoomWant = want;
      for (const [k, i] of v.entries()) {
        const src = await this.draw(i, w * dpr());
        if (token !== this.token || this.zoomWant !== want) { URL.revokeObjectURL(src); return; }
        const slot = box.querySelectorAll(".r-zpage")[k];
        const old = slot.querySelector("img")?.src;
        slot.innerHTML = `<img src="${src}" alt="Page ${i + 1}">`;
        if (old && !this.srcs.includes(old)) URL.revokeObjectURL(old);
      }
    },

    // Drag to move around a zoomed page with a mouse (touch scrolls natively)
    panning() {
      const box = $("#r-zoomed");
      let start = null;
      box.addEventListener("pointerdown", e => {
        if (e.pointerType !== "mouse") return;
        start = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop };
        box.classList.add("grab"); e.preventDefault();
      });
      addEventListener("pointermove", e => { if (start) { box.scrollLeft = start.l - (e.clientX - start.x); box.scrollTop = start.t - (e.clientY - start.y); } });
      addEventListener("pointerup", () => { start = null; box.classList.remove("grab"); });
    },

    status(t) { $("#r-status").textContent = t; }
  };
})();
