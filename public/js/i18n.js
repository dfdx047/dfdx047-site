/* DFD — i18n leve (PT-BR / EN / ES), sem recarregar a pagina.
   Expoe window.DFD_I18N: { lang, t(key, vars), setLang(lang), locale() }.
   Emite evento "dfd:langchange" no document para o main.js re-renderizar
   conteudo dinamico (video, Discord, projetos, roadmap). */
(function () {
  "use strict";

  var STORAGE_KEY = "dfd_lang";
  var SUPPORTED = ["pt", "en", "es"];
  var LOCALES = { pt: "pt-BR", en: "en-US", es: "es-ES" };

  var DICT = {
    pt: {
      "meta.description": "Ecossistema DFD: engenharia de ports e recompilação para Android, emulação, benchmarks técnicos e desenvolvimento open-source.",
      "nav.video": "Vídeo",
      "nav.community": "Comunidade",
      "nav.projects": "Projetos",
      "nav.roadmap": "Roadmap",
      "nav.aria": "Navegação principal",
      "hero.eyebrow": "dfdx047.com — ecossistema open-source",
      "hero.title": "Ports, emulação e benchmarks. Sem atalhos.",
      "hero.lead": "Engenharia de ports e recompilação para Android, testes de emulação e benchmarks técnicos documentados em vídeo e em código aberto. O que é medido, é publicado. O que funciona, é mantido.",
      "hero.mediaKit": "Media Kit / Parcerias",
      "hero.meta": "Android · Ports · Emulação · Benchmarks · Open Source",
      "featured.kicker": "Último vídeo longo",
      "featured.loading": "Carregando último vídeo…",
      "featured.error": "Vídeo indisponível no momento",
      "featured.retry": "Tente novamente em instantes.",
      "featured.watch": "Assistir no YouTube",
      "featured.play": "Assistir agora",
      "featured.playLabel": "Reproduzir vídeo",
      "featured.fallbackTitle": "Último vídeo",
      "featured.coverAlt": "Capa do vídeo: ",
      "community.eyebrow": "01 / Comunidade",
      "community.title": "Comunidade & Ecossistema",
      "community.lead": "Onde os testes viram discussão técnica — e a discussão vira a próxima otimização.",
      "discord.title": "Discord — DFD's café",
      "discord.desc": "Servidor central da comunidade. Port, emulação, hardware e bastidores de cada release.",
      "discord.online": "{count} online agora",
      "discord.active": "Comunidade ativa 24/7",
      "discord.join": "Entrar no Discord",
      "telegram.title": "Grupo do Telegram",
      "telegram.desc": "Discussões rápidas de ports, testes e emulação com a comunidade.",
      "telegram.open": "Abrir grupo",
      "offers.title": "Canal de Ofertas",
      "offers.desc": "Curadoria de hardware, consoles portáteis e periféricos — só o que passa no filtro.",
      "offers.view": "Ver ofertas",
      "github.title": "GitHub Oficial",
      "github.desc": "Repositórios open-source, releases e histórico completo de versões.",
      "github.view": "Ver repositórios",
      "partner.title": "Parcerias & Media Kit",
      "partner.desc": "Dados de audiência, formatos e contato comercial para marcas e distribuidores.",
      "copyEmail": "Copiar e-mail",
      "copied": "Copiado",
      "projects.eyebrow": "02 / GitHub",
      "projects.title": "Projetos & Releases",
      "projects.lead": "Repositórios públicos atualizados automaticamente a partir do GitHub. Novos lançamentos aparecem aqui sem edição manual.",
      "projects.loading": "Carregando projetos…",
      "projects.empty": "Nenhum projeto publicado no momento.",
      "projects.unavailable": "Projetos indisponíveis no momento.",
      "projects.devBadge": "Em desenvolvimento",
      "projects.stars": "{count} estrelas",
      "projects.downloads": "{count} downloads",
      "projects.updated": "Atualizado em {date}",
      "projects.viewGithub": "Ver no GitHub",
      "projects.lastRelease": "Última Release",
      "projects.noDesc": "Sem descrição.",
      "roadmap.eyebrow": "03 / Roadmap",
      "roadmap.title": "Próximos Projetos",
      "roadmap.lead": "Direção técnica pública. Status atualizados em config/projects.json.",
      "roadmap.loading": "Carregando roadmap…",
      "roadmap.empty": "Nenhum item no roadmap no momento.",
      "roadmap.unavailable": "Roadmap indisponível no momento.",
      "footer.aria": "Links do rodapé",
      "lang.aria": "Idioma / Language",
      "menu.aria": "Abrir menu de navegação",
      "menu.open": "Abrir menu de navegação",
      "menu.close": "Fechar menu de navegação"
    },
    en: {
      "meta.description": "DFD ecosystem: port engineering and recompilation for Android, emulation, technical benchmarks and open-source development.",
      "nav.video": "Video",
      "nav.community": "Community",
      "nav.projects": "Projects",
      "nav.roadmap": "Roadmap",
      "nav.aria": "Main navigation",
      "hero.eyebrow": "dfdx047.com — open-source ecosystem",
      "hero.title": "Ports, emulation and benchmarks. No shortcuts.",
      "hero.lead": "Port engineering and recompilation for Android, emulation testing and technical benchmarks documented on video and in open source. What is measured gets published. What works gets maintained.",
      "hero.mediaKit": "Media Kit / Partnerships",
      "hero.meta": "Android · Ports · Emulation · Benchmarks · Open Source",
      "featured.kicker": "Latest long-form video",
      "featured.loading": "Loading latest video…",
      "featured.error": "Video unavailable right now",
      "featured.retry": "Please try again in a moment.",
      "featured.watch": "Watch on YouTube",
      "featured.play": "Watch now",
      "featured.playLabel": "Play video",
      "featured.fallbackTitle": "Latest video",
      "featured.coverAlt": "Video thumbnail: ",
      "community.eyebrow": "01 / Community",
      "community.title": "Community & Ecosystem",
      "community.lead": "Where testing becomes technical discussion — and discussion becomes the next optimization.",
      "discord.title": "Discord — DFD's café",
      "discord.desc": "The community's central server. Ports, emulation, hardware and the behind-the-scenes of every release.",
      "discord.online": "{count} online now",
      "discord.active": "Community active 24/7",
      "discord.join": "Join the Discord",
      "telegram.title": "Telegram Group",
      "telegram.desc": "Fast discussions about ports, testing and emulation with the community.",
      "telegram.open": "Open group",
      "offers.title": "Deals Channel",
      "offers.desc": "Curated hardware, handheld consoles and peripherals — only what passes the filter.",
      "offers.view": "View deals",
      "github.title": "Official GitHub",
      "github.desc": "Open-source repositories, releases and complete version history.",
      "github.view": "View repositories",
      "partner.title": "Partnerships & Media Kit",
      "partner.desc": "Audience data, formats and commercial contact for brands and distributors.",
      "copyEmail": "Copy email",
      "copied": "Copied",
      "projects.eyebrow": "02 / GitHub",
      "projects.title": "Projects & Releases",
      "projects.lead": "Public repositories updated automatically from GitHub. New launches appear here without manual editing.",
      "projects.loading": "Loading projects…",
      "projects.empty": "No projects published yet.",
      "projects.unavailable": "Projects unavailable right now.",
      "projects.devBadge": "In development",
      "projects.stars": "{count} stars",
      "projects.downloads": "{count} downloads",
      "projects.updated": "Updated on {date}",
      "projects.viewGithub": "View on GitHub",
      "projects.lastRelease": "Latest Release",
      "projects.noDesc": "No description.",
      "roadmap.eyebrow": "03 / Roadmap",
      "roadmap.title": "Upcoming Projects",
      "roadmap.lead": "Public technical direction. Status updated in config/projects.json.",
      "roadmap.loading": "Loading roadmap…",
      "roadmap.empty": "No roadmap items right now.",
      "roadmap.unavailable": "Roadmap unavailable right now.",
      "footer.aria": "Footer links",
      "lang.aria": "Language / Idioma",
      "menu.aria": "Open navigation menu",
      "menu.open": "Open navigation menu",
      "menu.close": "Close navigation menu"
    },
    es: {
      "meta.description": "Ecosistema DFD: ingeniería de ports y recompilación para Android, emulación, benchmarks técnicos y desarrollo open-source.",
      "nav.video": "Video",
      "nav.community": "Comunidad",
      "nav.projects": "Proyectos",
      "nav.roadmap": "Roadmap",
      "nav.aria": "Navegación principal",
      "hero.eyebrow": "dfdx047.com — ecosistema open-source",
      "hero.title": "Ports, emulación y benchmarks. Sin atajos.",
      "hero.lead": "Ingeniería de ports y recompilación para Android, pruebas de emulación y benchmarks técnicos documentados en video y en código abierto. Lo que se mide, se publica. Lo que funciona, se mantiene.",
      "hero.mediaKit": "Media Kit / Alianzas",
      "hero.meta": "Android · Ports · Emulación · Benchmarks · Open Source",
      "featured.kicker": "Último video largo",
      "featured.loading": "Cargando el último video…",
      "featured.error": "Video no disponible en este momento",
      "featured.retry": "Inténtalo de nuevo en unos instantes.",
      "featured.watch": "Ver en YouTube",
      "featured.play": "Ver ahora",
      "featured.playLabel": "Reproducir video",
      "featured.fallbackTitle": "Último video",
      "featured.coverAlt": "Portada del video: ",
      "community.eyebrow": "01 / Comunidad",
      "community.title": "Comunidad y Ecosistema",
      "community.lead": "Donde las pruebas se convierten en discusión técnica — y la discusión se convierte en la próxima optimización.",
      "discord.title": "Discord — DFD's café",
      "discord.desc": "Servidor central de la comunidad. Ports, emulación, hardware y los bastidores de cada release.",
      "discord.online": "{count} en línea ahora",
      "discord.active": "Comunidad activa 24/7",
      "discord.join": "Unirse al Discord",
      "telegram.title": "Grupo de Telegram",
      "telegram.desc": "Discusiones rápidas sobre ports, pruebas y emulación con la comunidad.",
      "telegram.open": "Abrir grupo",
      "offers.title": "Canal de Ofertas",
      "offers.desc": "Curaduría de hardware, consolas portátiles y periféricos — solo lo que pasa el filtro.",
      "offers.view": "Ver ofertas",
      "github.title": "GitHub Oficial",
      "github.desc": "Repositorios open-source, releases e historial completo de versiones.",
      "github.view": "Ver repositorios",
      "partner.title": "Alianzas y Media Kit",
      "partner.desc": "Datos de audiencia, formatos y contacto comercial para marcas y distribuidores.",
      "copyEmail": "Copiar correo",
      "copied": "Copiado",
      "projects.eyebrow": "02 / GitHub",
      "projects.title": "Proyectos y Releases",
      "projects.lead": "Repositorios públicos actualizados automáticamente desde GitHub. Los lanzamientos nuevos aparecen aquí sin edición manual.",
      "projects.loading": "Cargando proyectos…",
      "projects.empty": "Ningún proyecto publicado por ahora.",
      "projects.unavailable": "Proyectos no disponibles en este momento.",
      "projects.devBadge": "En desarrollo",
      "projects.stars": "{count} estrellas",
      "projects.downloads": "{count} descargas",
      "projects.updated": "Actualizado el {date}",
      "projects.viewGithub": "Ver en GitHub",
      "projects.lastRelease": "Última Release",
      "projects.noDesc": "Sin descripción.",
      "roadmap.eyebrow": "03 / Roadmap",
      "roadmap.title": "Próximos Proyectos",
      "roadmap.lead": "Dirección técnica pública. Estado actualizado en config/projects.json.",
      "roadmap.loading": "Cargando roadmap…",
      "roadmap.empty": "Sin elementos en el roadmap por ahora.",
      "roadmap.unavailable": "Roadmap no disponible en este momento.",
      "footer.aria": "Enlaces del pie de página",
      "lang.aria": "Idioma / Language",
      "menu.aria": "Abrir menú de navegación",
      "menu.open": "Abrir menú de navegación",
      "menu.close": "Cerrar menú de navegación"
    }
  };

  function detect() {
    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && SUPPORTED.indexOf(saved) !== -1) return saved;
    } catch (e) { /* localStorage indisponivel */ }
    var nav = String(window.navigator.language || "").toLowerCase();
    if (nav.indexOf("pt") === 0) return "pt";
    if (nav.indexOf("es") === 0) return "es";
    return "en";
  }

  var current = detect();

  function t(key, vars) {
    var str = (DICT[current] && DICT[current][key]) || DICT.pt[key] || key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        str = str.split("{" + k + "}").join(String(vars[k]));
      });
    }
    return str;
  }

  function applyStatic() {
    document.documentElement.lang = LOCALES[current];
    document.title = current === "en"
      ? "DFD — dfdx047.com | Ports, Emulation and Open Source for Android"
      : current === "es"
        ? "DFD — dfdx047.com | Ports, Emulación y Open Source para Android"
        : "DFD — dfdx047.com | Ports, Emulação e Open Source para Android";
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", t("meta.description"));
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n]"), function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-aria]"), function (el) {
      el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-title]"), function (el) {
      el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
    });
    Array.prototype.forEach.call(document.querySelectorAll(".lang-switch button"), function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-lang") === current);
      btn.setAttribute("aria-pressed", btn.getAttribute("data-lang") === current ? "true" : "false");
    });
  }

  function setLang(lang) {
    if (SUPPORTED.indexOf(lang) === -1) return;
    current = lang;
    try { window.localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
    applyStatic();
    document.dispatchEvent(new CustomEvent("dfd:langchange", { detail: { lang: lang } }));
  }

  window.DFD_I18N = {
    get lang() { return current; },
    t: t,
    setLang: setLang,
    locale: function () { return LOCALES[current] || "pt-BR"; },
    apply: applyStatic
  };

  document.addEventListener("DOMContentLoaded", function () {
    applyStatic();
    Array.prototype.forEach.call(document.querySelectorAll(".lang-switch button"), function (btn) {
      btn.addEventListener("click", function () { setLang(btn.getAttribute("data-lang")); });
    });
  });
})();
