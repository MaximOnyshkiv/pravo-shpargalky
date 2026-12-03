(function () {
  const THEME_KEY = "pravo-theme";

  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === "light" || theme === "dark") {
      root.setAttribute("data-theme", theme);
    } else {
      root.removeAttribute("data-theme");
    }
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      const dark =
        theme === "dark" ||
        (theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      btn.setAttribute("aria-label", dark ? "Увімкнути світлу тему" : "Увімкнути темну тему");
      btn.title = btn.getAttribute("aria-label");
      btn.textContent = dark ? "☀" : "☾";
    }
  }

  function currentTheme() {
    return localStorage.getItem(THEME_KEY) || "";
  }

  applyTheme(currentTheme());
  const toggle = document.getElementById("theme-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      const now = document.documentElement.getAttribute("data-theme");
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      let next;
      if (!now) next = prefersDark ? "light" : "dark";
      else next = now === "dark" ? "light" : "dark";
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
    });
  }

  function norm(s) {
    return (s || "")
      .toLowerCase()
      .replace(/['’`´]/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  function highlight(text, query) {
    if (!query) return text;
    const src = text;
    const nsrc = norm(text);
    const nq = norm(query);
    if (!nq) return escapeHtml(src);
    const idx = nsrc.indexOf(nq);
    if (idx < 0) return escapeHtml(src);
    // Map nsrc index back approximately by walking src
    let si = 0, ni = 0, start = 0, end = src.length;
    const nchars = nsrc.split("");
    // simpler: regex on original with escaped query pieces
    try {
      const parts = query.trim().split(/\s+/).filter(Boolean).map(escapeRegExp);
      const re = new RegExp("(" + parts.join("|") + ")", "ig");
      return escapeHtml(src).replace(re, "<mark>$1</mark>");
    } catch (e) {
      return escapeHtml(src);
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  const indexUrl = document.body.getAttribute("data-index") || "/data/index.json";
  const pageSubject = document.body.getAttribute("data-subject") || "";
  const isHome = document.body.getAttribute("data-page") === "home";
  const input = document.getElementById("q");
  const out = document.getElementById("results");
  const countEl = document.getElementById("search-count");
  let INDEX = null;
  let loadPromise = null;

  function loadIndex() {
    if (INDEX) return Promise.resolve(INDEX);
    if (loadPromise) return loadPromise;
    loadPromise = fetch(indexUrl)
      .then(function (r) {
        if (!r.ok) throw new Error("Не вдалося завантажити покажчик");
        return r.json();
      })
      .then(function (data) {
        INDEX = data;
        return data;
      })
      .catch(function (err) {
        loadPromise = null;
        throw err;
      });
    return loadPromise;
  }

  function search(query, subject) {
    const nq = norm(query);
    if (nq.length < 2) return [];
    const items = INDEX.items || [];
    const hits = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (subject && it.subject !== subject) continue;
      const hay = it._n || (it._n = norm(it.q + " " + it.a + " " + (it.section || "") + " " + (it.topic || "")));
      if (hay.indexOf(nq) !== -1) hits.push(it);
    }
    return hits;
  }

  function renderResults(items, query) {
    if (!out) return;
    out.innerHTML = "";
    if (!query || norm(query).length < 2) {
      if (countEl) countEl.textContent = "";
      return;
    }
    if (!items.length) {
      if (countEl) countEl.textContent = "Нічого не знайдено.";
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "Спробуйте інше слово або коротку фразу з питання.";
      out.appendChild(empty);
      return;
    }
    if (countEl) countEl.textContent = "Знайдено: " + items.length;
    const cap = Math.min(items.length, 80);
    for (let i = 0; i < cap; i++) {
      const it = items[i];
      const a = document.createElement("a");
      a.className = "result";
      a.href = it.href;
      a.innerHTML =
        '<div class="meta">' +
        escapeHtml(it.subjectTitle) +
        (it.section ? " · " + escapeHtml(it.section) : "") +
        "</div>" +
        '<div class="q">' +
        (it.num ? escapeHtml(String(it.num)) + ". " : "") +
        highlight(it.q, query) +
        "</div>";
      out.appendChild(a);
    }
    if (items.length > cap) {
      const more = document.createElement("p");
      more.className = "empty";
      more.textContent = "Показано перші " + cap + " з " + items.length + ". Уточніть запит.";
      out.appendChild(more);
    }
  }

  function filterSubjectPage(query) {
    const nq = norm(query);
    const blocks = document.querySelectorAll("details.qa");
    let shown = 0;
    blocks.forEach(function (el) {
      if (nq.length < 2) {
        el.classList.remove("hidden");
        shown++;
        return;
      }
      const ok = norm(el.textContent).indexOf(nq) !== -1;
      el.classList.toggle("hidden", !ok);
      if (ok) shown++;
    });
    document.querySelectorAll(".topic-title, .section").forEach(function (sec) {
      if (sec.matches(".section")) {
        const has = sec.querySelector("details.qa:not(.hidden)");
        const titles = sec.querySelectorAll(".topic-title");
        // hide empty topic titles
        titles.forEach(function (t) {
          let n = t.nextElementSibling;
          let any = false;
          while (n && !n.classList.contains("topic-title") && n.tagName !== "H2") {
            if (n.matches && n.matches("details.qa") && !n.classList.contains("hidden")) any = true;
            n = n.nextElementSibling;
          }
          t.classList.toggle("hidden", nq.length >= 2 && !any);
        });
      }
    });
    if (countEl) {
      if (nq.length < 2) countEl.textContent = "";
      else countEl.textContent = "Показано: " + shown;
    }
  }

  function onInput() {
    const q = input ? input.value : "";
    if (pageSubject && !isHome) {
      filterSubjectPage(q);
      return;
    }
    loadIndex()
      .then(function () {
        renderResults(search(q, pageSubject), q);
      })
      .catch(function () {
        if (countEl) countEl.textContent = "Пошук зараз недоступний. Відкрийте сторінку предмета зі списку нижче.";
      });
  }

  if (input) {
    let t = null;
    input.addEventListener("input", function () {
      clearTimeout(t);
      t = setTimeout(onInput, 120);
    });
    input.addEventListener("search", onInput);
    const params = new URLSearchParams(location.search);
    if (params.get("q")) {
      input.value = params.get("q");
      onInput();
    }
  }

  document.querySelectorAll("[data-open-all]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const open = btn.getAttribute("data-open-all") === "1";
      document.querySelectorAll("details.qa:not(.hidden)").forEach(function (d) {
        d.open = !open ? true : false;
      });
      const next = !open;
      btn.setAttribute("data-open-all", next ? "1" : "0");
      btn.textContent = next ? "Згорнути всі" : "Розгорнути всі";
    });
  });

  function openTarget() {
    const id = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (!id) return;
    const el = document.getElementById(id);
    if (el && el.tagName === "DETAILS") {
      el.open = true;
      el.classList.add("flash");
      setTimeout(function () { el.classList.remove("flash"); }, 1600);
      setTimeout(function () { el.scrollIntoView({ block: "start", behavior: "smooth" }); }, 50);
    }
  }
  window.addEventListener("hashchange", openTarget);
  openTarget();
})();
