/* DFD — dfdx047.com | Vanilla JS, sem dependencias.
   Conteudo dinamico re-renderiza no evento "dfd:langchange" do i18n.js. */
(function () {
  "use strict";

  var DISCORD_WIDGET_URL = "https://discord.com/api/guilds/1559455463119126589/widget.json";
  var DISCORD_FALLBACK_INVITE = "https://discord.com/invite/4J9kDxhK";
  var CONTACT_EMAIL = "contato@dfdx047.com";
  var CACHE_KEY = "dfd-discord-widget";
  var CACHE_TTL_MS = 5 * 60 * 1000;

  var state = { featured: null, discord: null, projects: null, roadmap: null };

  function $(selector, scope) { return (scope || document).querySelector(selector); }
  function $$(selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); }

  function t(key, vars) {
    if (window.DFD_I18N && typeof window.DFD_I18N.t === "function") return window.DFD_I18N.t(key, vars);
    return key;
  }
  function locale() {
    return (window.DFD_I18N && window.DFD_I18N.locale) ? window.DFD_I18N.locale() : "pt-BR";
  }

  /* Anti-XSS: TODO dado dinamico (youtube.json, github.json, roadmap.json,
     widget.json do Discord) passa por escapeHtml antes de entrar em HTML
     montado por string; textuais puros usam textContent. */
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  var esc = escapeHtml;

  /* Blindagem de URLs: somente https:// com prefixo de origem confiavel
     pode ir para href/src. Qualquer outro esquema (javascript:, data:,
     http:, caminho com .., etc.) e rejeitado e substituido por fallback. */
  function isHttpsUrl(value) {
    return typeof value === "string" && /^https:\/\/[^\s"'<>]+$/.test(value);
  }
  function safeUrl(value, prefixes) {
    if (!isHttpsUrl(value)) return "";
    for (var i = 0; i < prefixes.length; i++) {
      if (value.indexOf(prefixes[i]) === 0) return value;
    }
    return "";
  }
  function safeLocalAsset(value) {
    if (typeof value !== "string" || !value) return "";
    if (value.indexOf("assets/icons/") !== 0) return "";
    if (/[\s"'<>\\]/.test(value)) return "";
    return value;
  }
  function isValidVideoId(value) {
    return typeof value === "string" && /^[A-Za-z0-9_-]{6,}$/.test(value);
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat(locale(), {
        day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
      }).format(d);
    } catch (e) { return ""; }
  }

  function fmtDateShort(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat(locale(), {
        day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC"
      }).format(d);
    } catch (e) { return ""; }
  }

  function icon(name, cls) {
    return '<svg class="icon' + (cls ? " " + cls : "") + '" aria-hidden="true"><use href="#icon-' + name + '"></use></svg>';
  }

  /* ---------- Entrada flutuante (Staggered Float Reveal) ----------
     Sem paralaxe de scroll: scroll listeners mexendo em fundos causam
     repintura constante e piscadas em cards com backdrop-filter. */
  var observer = null;
  function finishReveal(el) {
    el.style.willChange = "auto";
    el.classList.add("is-revealed");
  }
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var el = entry.target;
          el.classList.add("is-visible");
          observer.unobserve(el); // Imediatamente: nunca oscila na borda inferior.
          var delay = parseInt(el.style.getPropertyValue("--reveal-delay") || "0", 10) || 0;
          var done = false;
          function complete() {
            if (done) return;
            done = true;
            finishReveal(el);
          }
          el.addEventListener("transitionend", complete, { once: true });
          setTimeout(complete, delay + 1200); // Fallback se transitionend nao disparar.
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -50px 0px" });
  }

  function assignStagger(scope) {
    var els = $$(".reveal-float", scope);
    var byParent = new Map();
    els.forEach(function (el) {
      if (!el.parentElement) return;
      if (!byParent.has(el.parentElement)) byParent.set(el.parentElement, []);
      byParent.get(el.parentElement).push(el);
    });
    byParent.forEach(function (list) {
      list.forEach(function (el, index) {
        el.style.setProperty("--reveal-delay", Math.min(index * 80, 320) + "ms");
      });
    });
  }

  function observeReveals(scope) {
    var els = $$(".reveal-float", scope);
    if (!els.length) return;
    assignStagger(scope || document);
    if (observer) {
      els.forEach(function (el) { observer.observe(el); });
    } else {
      els.forEach(function (el) { el.classList.add("is-visible"); finishReveal(el); });
    }
  }

  /* ---------- Reflexo de luz nos cards (somente desktop com mouse) ---------- */
  if (window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var ticking = false;
    document.addEventListener("mousemove", function (event) {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var card = event.target && event.target.closest ? event.target.closest(".glass-card") : null;
        if (card) {
          var rect = card.getBoundingClientRect();
          card.style.setProperty("--mouse-x", (event.clientX - rect.left) + "px");
          card.style.setProperty("--mouse-y", (event.clientY - rect.top) + "px");
        }
        ticking = false;
      });
    }, { passive: true });
  }

  /* ---------- Ultimo video (Facade) ---------- */
  function loadFeaturedEmbed(videoId) {
    var media = $("#featured-media");
    if (!media || !isValidVideoId(videoId) || media.dataset.embedded === "1") return;
    media.dataset.embedded = "1";
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + videoId + "?autoplay=1&rel=0";
    iframe.title = "Player do YouTube — DFD";
    iframe.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share");
    iframe.setAttribute("allowfullscreen", "");
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    media.innerHTML = "";
    media.appendChild(iframe);
    var playBtn = $("#featured-play");
    if (playBtn) playBtn.hidden = true;
  }

  function renderFeatured(data) {
    var media = $("#featured-media");
    var titleEl = $("#featured-title");
    var dateEl = $("#featured-date");
    var playBtn = $("#featured-play");
    var watchLink = $("#featured-watch-link");
    if (!data || !data.video_id || !media) return;
    if (media.dataset.embedded === "1") return; // ja tocando: nao re-renderiza.
    state.featured = data;

    if (titleEl) titleEl.textContent = data.title || t("featured.fallbackTitle");
    if (dateEl) dateEl.textContent = fmtDate(data.published);

    var maxres = safeUrl(data.thumbnail_maxres, ["https://i.ytimg.com/"]);
    var hq = safeUrl(data.thumbnail_hq, ["https://i.ytimg.com/"]);
    var img = document.createElement("img");
    img.src = maxres || hq || "";
    img.alt = data.title ? (t("featured.coverAlt") + data.title) : t("featured.fallbackTitle");
    img.loading = "eager";
    // Fallback via addEventListener (CSP script-src 'self' bloqueia onerror inline).
    img.addEventListener("error", function onThumbError() {
      if (hq && img.getAttribute("src") !== hq) {
        img.removeEventListener("error", onThumbError);
        img.src = hq;
      }
    });

    var button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-play";
    button.setAttribute("aria-label", t("featured.playLabel"));
    button.innerHTML = icon("play");

    media.innerHTML = "";
    media.appendChild(img);
    media.appendChild(button);
    media.onclick = function () { loadFeaturedEmbed(data.video_id); };
    if (playBtn) {
      playBtn.hidden = false;
      playBtn.onclick = function () { loadFeaturedEmbed(data.video_id); };
    }
    if (watchLink) {
      watchLink.hidden = false;
      var safeWatch = safeUrl(data.url, ["https://www.youtube.com/"]);
      if (safeWatch) watchLink.href = safeWatch;
    }
  }

  function fetchFeatured() {
    fetch("data/youtube.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("youtube.json indisponivel"); return r.json(); })
      .then(renderFeatured)
      .catch(function () {
        var titleEl = $("#featured-title");
        var media = $("#featured-media");
        if (titleEl) titleEl.textContent = t("featured.error");
        if (media) media.innerHTML = '<div class="featured-placeholder"><p class="mono">' + esc(t("featured.retry")) + "</p></div>";
      });
  }

  /* ---------- Discord (widget com cache de 5 min) ---------- */
  function renderDiscord(data) {
    var statusEl = $("#discord-status");
    var join = $("#discord-join");
    if (!data || typeof data !== "object") return;
    state.discord = data;
    if (typeof data.presence_count === "number") {
      if (statusEl) statusEl.textContent = t("discord.online", { count: data.presence_count });
    } else if (statusEl) {
      statusEl.textContent = t("discord.active");
    }
    if (join) {
      var invite = safeUrl(data.instant_invite, ["https://discord.com/invite/", "https://discord.gg/"]);
      join.href = invite || DISCORD_FALLBACK_INVITE;
    }
  }

  function fetchDiscord() {
    var join = $("#discord-join");
    if (join) join.href = DISCORD_FALLBACK_INVITE;
    try {
      var raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        var cached = JSON.parse(raw);
        if (cached && typeof cached.ts === "number" && (Date.now() - cached.ts) < CACHE_TTL_MS && cached.data) {
          renderDiscord(cached.data);
          return;
        }
      }
    } catch (e) { /* cache corrompido: busca novamente */ }

    fetch(DISCORD_WIDGET_URL)
      .then(function (r) { if (!r.ok) throw new Error("widget indisponivel"); return r.json(); })
      .then(function (data) {
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: data })); } catch (e) {}
        renderDiscord(data);
      })
      .catch(function () {
        var statusEl = $("#discord-status");
        if (statusEl) statusEl.textContent = t("discord.active");
        if (join) join.href = DISCORD_FALLBACK_INVITE;
      });
  }

  /* ---------- Copiar e-mail ---------- */
  function initCopyEmail() {
    var btn = $("#copy-email");
    var label = $("#copy-email-label");
    if (!btn || !label) return;
    btn.addEventListener("click", function () {
      function done() {
        label.textContent = t("copied");
        setTimeout(function () { label.textContent = t("copyEmail"); }, 2000);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(CONTACT_EMAIL).then(done).catch(done);
      } else {
        var ta = document.createElement("textarea");
        ta.value = CONTACT_EMAIL;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } catch (e) {}
        document.body.removeChild(ta);
        done();
      }
    });
  }

  /* ---------- Projetos (GitHub) ---------- */
  function monogram(name) {
    var parts = String(name || "").split(/[^A-Za-z0-9]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
    var clean = String(name || "").replace(/[^A-Za-z0-9]/g, "");
    return (clean.slice(0, 2) || "DF").toUpperCase();
  }

  function iconFrame(repo) {
    var mono = monogram(repo.name);
    var iconPath = safeLocalAsset(repo.icon); // somente assets/icons/... local
    if (iconPath) {
      var isSvg = /\.svg$/i.test(iconPath);
      return '<div class="project-icon-frame">'
        + '<img src="' + esc(iconPath) + '" alt="" loading="lazy"'
        + (isSvg ? ' class="is-svg"' : "")
        + ' data-icon-fallback>'
        + '<span class="project-icon-mono" hidden>' + esc(mono) + "</span>"
        + "</div>";
    }
    return '<div class="project-icon-frame is-mono"><span class="project-icon-mono">' + esc(mono) + "</span></div>";
  }

  /* Fallback de icone via addEventListener (CSP script-src 'self' bloqueia
     o atributo onerror inline): se a imagem falhar, mostra o monograma. */
  function bindProjectIcons(scope) {
    Array.prototype.forEach.call(scope.querySelectorAll("[data-icon-fallback]"), function (img) {
      img.addEventListener("error", function () {
        img.style.display = "none";
        var mono = img.nextElementSibling;
        if (mono && mono.classList.contains("project-icon-mono")) mono.hidden = false;
      });
    });
  }

  function projectCard(repo) {
    var releaseUrl = safeUrl(repo.latest_release_url, ["https://github.com/"]);
    var hasRelease = !!(repo.latest_release_tag && releaseUrl);
    var repoUrl = safeUrl(repo.html_url, ["https://github.com/"])
      || "https://github.com/dfdx047/" + encodeURIComponent(String(repo.name || ""));
    var badge = hasRelease
      ? '<span class="badge badge-release">' + esc(repo.latest_release_tag) + "</span>"
      : '<span class="badge badge-dev">' + esc(t("projects.devBadge")) + "</span>";

    var meta = "";
    if (repo.language) meta += "<span>" + icon("code") + esc(repo.language) + "</span>";
    meta += "<span>" + icon("star") + esc(t("projects.stars", { count: repo.stars })) + "</span>";
    if (Number(repo.total_downloads) > 0) {
      meta += "<span>" + icon("download") + esc(t("projects.downloads", { count: repo.total_downloads })) + "</span>";
    }
    if (repo.updated_at) meta += "<span class='mono'>" + esc(t("projects.updated", { date: fmtDateShort(repo.updated_at) })) + "</span>";

    var actions = '<a class="btn btn-glass" href="' + esc(repoUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(t("projects.viewGithub")) + " " + icon("external") + "</a>";
    if (hasRelease) {
      actions += '<a class="btn btn-primary" href="' + esc(releaseUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(t("projects.lastRelease")) + " " + icon("external") + "</a>";
    }

    return '<article class="glass-card project-card reveal-float">'
      + '<div class="project-head"><div class="project-head-main">' + iconFrame(repo) + "<h3>" + esc(repo.name) + "</h3></div>" + badge + "</div>"
      + '<p class="project-desc">' + esc(repo.description || t("projects.noDesc")) + "</p>"
      + '<p class="project-meta">' + meta + "</p>"
      + '<div class="card-actions">' + actions + "</div>"
      + "</article>";
  }

  function renderProjects(repos) {
    var grid = $("#projects-grid");
    if (!grid) return;
    state.projects = repos;
    if (!repos.length) {
      grid.innerHTML = '<p class="loading-note">' + esc(t("projects.empty")) + "</p>";
      return;
    }
    grid.innerHTML = repos.map(projectCard).join("");
    bindProjectIcons(grid); // fallback de icone sem onerror inline (CSP)
    observeReveals(grid);
  }

  function fetchProjects() {
    fetch("data/github.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("github.json indisponivel"); return r.json(); })
      .then(function (data) {
        renderProjects(Array.isArray(data) ? data : (data.repos || []));
      })
      .catch(function () {
        var grid = $("#projects-grid");
        if (grid) grid.innerHTML = '<p class="loading-note">' + esc(t("projects.unavailable")) + ' <a href="https://github.com/dfdx047" target="_blank" rel="noopener noreferrer">' + esc(t("projects.viewGithub")) + "</a></p>";
      });
  }

  /* ---------- Roadmap (campos localizados) ---------- */
  function localized(value, lang) {
    if (value && typeof value === "object") {
      return value[lang] || value.pt || value.en || value.es || "";
    }
    return value || "";
  }
  function statusKey(statusPt) {
    if (statusPt === "Em Desenvolvimento") return "dev";
    if (statusPt === "Alpha") return "alpha";
    if (statusPt === "Em Testes") return "testing";
    return "research";
  }

  function roadmapCard(item) {
    var lang = window.DFD_I18N ? window.DFD_I18N.lang : "pt";
    var title = localized(item.title, lang);
    var description = localized(item.description, lang);
    var status = localized(item.status, lang);
    var key = statusKey(localized(item.status, "pt"));
    var tags = "";
    if (Array.isArray(item.tags) && item.tags.length) {
      tags = '<div class="tags">' + item.tags.map(function (tg) { return '<span class="tag">' + esc(tg) + "</span>"; }).join("") + "</div>";
    }
    return '<article class="glass-card roadmap-card reveal-float">'
      + '<div class="project-head"><h3>' + esc(title) + '</h3><span class="badge badge-status" data-status-key="' + key + '">' + esc(status) + "</span></div>"
      + '<p class="project-desc">' + esc(description) + "</p>"
      + tags
      + "</article>";
  }

  function renderRoadmap(items) {
    var grid = $("#roadmap-grid");
    if (!grid) return;
    state.roadmap = items;
    if (!items.length) {
      grid.innerHTML = '<p class="loading-note">' + esc(t("roadmap.empty")) + "</p>";
      return;
    }
    grid.innerHTML = items.map(roadmapCard).join("");
    observeReveals(grid);
  }

  function fetchRoadmap() {
    fetch("data/roadmap.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("roadmap.json indisponivel"); return r.json(); })
      .then(function (data) {
        renderRoadmap(Array.isArray(data) ? data : (data.upcoming || []));
      })
      .catch(function () {
        var grid = $("#roadmap-grid");
        if (grid) grid.innerHTML = '<p class="loading-note">' + esc(t("roadmap.unavailable")) + "</p>";
      });
  }

  /* ---------- Menu mobile (painel #mobile-menu, irmao do header) ---------- */
  function initNavToggle() {
    var btn = $("#nav-toggle");
    var menu = $("#mobile-menu");
    if (!btn || !menu) return;

    function setOpen(open) {
      menu.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      menu.setAttribute("aria-hidden", open ? "false" : "true");
      btn.setAttribute("aria-label", t(open ? "menu.close" : "menu.open"));
    }
    function isOpen() { return menu.classList.contains("is-open"); }
    function close() { if (isOpen()) setOpen(false); }

    setOpen(false);

    btn.addEventListener("click", function (event) {
      event.stopPropagation();
      setOpen(!isOpen());
    });
    menu.addEventListener("click", function (event) {
      if (event.target.closest("a")) close(); // scroll suave via CSS; fecha apos o clique.
    });
    document.addEventListener("click", function (event) {
      if (isOpen() && !menu.contains(event.target) && !btn.contains(event.target)) close();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") close();
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 768) close();
    });
  }

  /* ---------- Troca de idioma: re-renderiza dinamicos ---------- */
  document.addEventListener("dfd:langchange", function () {
    if (state.featured) renderFeatured(state.featured);
    if (state.discord) renderDiscord(state.discord);
    if (state.projects) renderProjects(state.projects);
    if (state.roadmap) renderRoadmap(state.roadmap);
  });

  document.addEventListener("DOMContentLoaded", function () {
    fetchFeatured();
    fetchDiscord();
    fetchProjects();
    fetchRoadmap();
    initCopyEmail();
    initNavToggle();
    observeReveals(document);
  });
})();
