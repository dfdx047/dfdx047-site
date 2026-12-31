/* DFD — dfdx047.com | Vanilla JS, sem dependencias */
(function () {
  "use strict";

  var DISCORD_WIDGET_URL = "https://discord.com/api/guilds/1559455463119126589/widget.json";
  var DISCORD_FALLBACK_INVITE = "https://discord.com/invite/4J9kDxhK";
  var CONTACT_EMAIL = "contato@dfdx047.com";
  var CACHE_KEY = "dfd-discord-widget";
  var CACHE_TTL_MS = 5 * 60 * 1000;

  function $(selector, scope) { return (scope || document).querySelector(selector); }
  function $$(selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("pt-BR", {
        day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
      }).format(d);
    } catch (e) { return ""; }
  }

  function fmtDateShort(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC"
      }).format(d);
    } catch (e) { return ""; }
  }

  function icon(name, cls) {
    return '<svg class="icon' + (cls ? " " + cls : "") + '" aria-hidden="true"><use href="#icon-' + name + '"></use></svg>';
  }

  /* ---------- Entrada suave (IntersectionObserver) ---------- */
  var observer = null;
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
  }
  function observeReveals(scope) {
    $$(".reveal", scope).forEach(function (el) {
      if (observer) observer.observe(el); else el.classList.add("visible");
    });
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
    if (!media || !videoId || media.dataset.embedded === "1") return;
    media.dataset.embedded = "1";
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(videoId) + "?autoplay=1&rel=0";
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

    if (titleEl) titleEl.textContent = data.title || "Último vídeo";
    if (dateEl) dateEl.textContent = fmtDate(data.published);

    var img = document.createElement("img");
    img.src = data.thumbnail_maxres || data.thumbnail_hq || "";
    img.alt = data.title ? ("Capa do vídeo: " + data.title) : "Capa do último vídeo";
    img.loading = "eager";
    img.onerror = function () {
      if (data.thumbnail_hq && img.src !== data.thumbnail_hq) { img.src = data.thumbnail_hq; }
    };

    var button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-play";
    button.setAttribute("aria-label", "Reproduzir vídeo");
    button.innerHTML = icon("play");

    media.innerHTML = "";
    media.appendChild(img);
    media.appendChild(button);

    media.addEventListener("click", function () { loadFeaturedEmbed(data.video_id); });
    if (playBtn) {
      playBtn.hidden = false;
      playBtn.addEventListener("click", function () { loadFeaturedEmbed(data.video_id); });
    }
    if (watchLink) {
      watchLink.hidden = false;
      if (data.url) watchLink.href = data.url;
    }
  }

  function fetchFeatured() {
    fetch("data/youtube.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("youtube.json indisponivel"); return r.json(); })
      .then(renderFeatured)
      .catch(function () {
        var titleEl = $("#featured-title");
        var media = $("#featured-media");
        if (titleEl) titleEl.textContent = "Vídeo indisponível no momento";
        if (media) media.innerHTML = '<div class="featured-placeholder"><p class="mono">Tente novamente em instantes.</p></div>';
      });
  }

  /* ---------- Discord (widget com cache de 5 min) ---------- */
  function renderDiscord(data) {
    var statusEl = $("#discord-status");
    var join = $("#discord-join");
    if (!data || typeof data !== "object") return;
    if (typeof data.presence_count === "number") {
      if (statusEl) statusEl.textContent = data.presence_count + " online agora";
    } else if (statusEl) {
      statusEl.textContent = "Comunidade ativa 24/7";
    }
    if (join && typeof data.instant_invite === "string" && data.instant_invite) {
      join.href = data.instant_invite;
    } else if (join) {
      join.href = DISCORD_FALLBACK_INVITE;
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
        if (statusEl) statusEl.textContent = "Comunidade ativa 24/7";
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
        label.textContent = "Copiado";
        setTimeout(function () { label.textContent = "Copiar e-mail"; }, 2000);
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
  function projectCard(repo) {
    var hasRelease = !!(repo.latest_release_tag && repo.latest_release_url);
    var badge = hasRelease
      ? '<span class="badge badge-release">' + esc(repo.latest_release_tag) + "</span>"
      : '<span class="badge badge-dev">Em desenvolvimento</span>';

    var meta = "";
    if (repo.language) meta += "<span>" + icon("code") + esc(repo.language) + "</span>";
    meta += "<span>" + icon("star") + esc(repo.stars) + " estrelas</span>";
    if (Number(repo.total_downloads) > 0) {
      meta += "<span>" + icon("download") + esc(repo.total_downloads) + " downloads</span>";
    }
    if (repo.updated_at) meta += "<span class='mono'>Atualizado em " + esc(fmtDateShort(repo.updated_at)) + "</span>";

    var actions = '<a class="btn btn-glass" href="' + esc(repo.html_url || "#") + '" target="_blank" rel="noopener noreferrer">Ver no GitHub ' + icon("external") + "</a>";
    if (hasRelease) {
      actions += '<a class="btn btn-primary" href="' + esc(repo.latest_release_url) + '" target="_blank" rel="noopener noreferrer">Última Release ' + icon("external") + "</a>";
    }

    return '<article class="glass-card project-card reveal">'
      + '<div class="project-head"><h3>' + esc(repo.name) + "</h3>" + badge + "</div>"
      + '<p class="project-desc">' + esc(repo.description || "Sem descrição.") + "</p>"
      + '<p class="project-meta">' + meta + "</p>"
      + '<div class="card-actions">' + actions + "</div>"
      + "</article>";
  }

  function fetchProjects() {
    var grid = $("#projects-grid");
    if (!grid) return;
    fetch("data/github.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("github.json indisponivel"); return r.json(); })
      .then(function (data) {
        var repos = Array.isArray(data) ? data : (data.repos || []);
        if (!repos.length) {
          grid.innerHTML = '<p class="loading-note">Nenhum projeto publicado no momento.</p>';
          return;
        }
        grid.innerHTML = repos.map(projectCard).join("");
        observeReveals(grid);
      })
      .catch(function () {
        grid.innerHTML = '<p class="loading-note">Projetos indisponíveis no momento. <a href="https://github.com/dfdx047" target="_blank" rel="noopener noreferrer">Ver no GitHub</a></p>';
      });
  }

  /* ---------- Roadmap ---------- */
  function roadmapCard(item) {
    var tags = "";
    if (Array.isArray(item.tags) && item.tags.length) {
      tags = '<div class="tags">' + item.tags.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") + "</div>";
    }
    return '<article class="glass-card roadmap-card reveal">'
      + '<div class="project-head"><h3>' + esc(item.title) + '</h3><span class="badge badge-status" data-status="' + esc(item.status || "") + '">' + esc(item.status || "Em Pesquisa") + "</span></div>"
      + '<p class="project-desc">' + esc(item.description || "") + "</p>"
      + tags
      + "</article>";
  }

  function fetchRoadmap() {
    var grid = $("#roadmap-grid");
    if (!grid) return;
    fetch("data/roadmap.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("roadmap.json indisponivel"); return r.json(); })
      .then(function (data) {
        var items = Array.isArray(data) ? data : (data.upcoming || []);
        if (!items.length) {
          grid.innerHTML = '<p class="loading-note">Nenhum item no roadmap no momento.</p>';
          return;
        }
        grid.innerHTML = items.map(roadmapCard).join("");
        observeReveals(grid);
      })
      .catch(function () {
        grid.innerHTML = '<p class="loading-note">Roadmap indisponível no momento.</p>';
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    fetchFeatured();
    fetchDiscord();
    fetchProjects();
    fetchRoadmap();
    initCopyEmail();
    observeReveals(document);
  });
})();
