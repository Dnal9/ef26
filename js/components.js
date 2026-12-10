/* ============================================================
   WINTER CUP — js/components.js : rendus réutilisables (HTML strings)
   ============================================================ */
(function () {
  "use strict";
  var esc = U.esc;

  /* ---------- couleur unique par équipe (générée depuis le nom, stable) ---------- */
  function hashStr(s) {
    var h = 0; s = String(s);
    for (var i = 0; i < s.length; i++) { h = (h << 5) - h + s.charCodeAt(i); h |= 0; }
    return Math.abs(h);
  }
  function hsl2hex(h, s, l) {
    s /= 100; l /= 100;
    var k = function (n) { return (n + h / 30) % 12; };
    var a = s * Math.min(l, 1 - l);
    var f = function (n) {
      var c = l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
      return Math.round(255 * c).toString(16).padStart(2, "0");
    };
    return "#" + f(0) + f(8) + f(4);
  }
  /* deux tons (clair → foncé) pour le dégradé du blason */
  function teamColors(team) {
    var seed = hashStr(team.name || ("e" + team.id));
    var hue = seed % 360;                    // teinte stable par nom
    return { light: hsl2hex(hue, 58, 68), dark: hsl2hex(hue, 42, 26) };
  }
  function initials(name) {
    var parts = String(name).trim().split(/\s+/).filter(Boolean);
    var s = parts.length >= 2 ? parts[0][0] + parts[1][0] : String(name).slice(0, 2);
    return (s || "EF").toUpperCase();
  }

  /* ---------- logo : FLAT / minimal e-sport (carré arrondi + initiales) ---------- */
  function logoSVG(team, size) {
    size = size || 32;
    if (team.logo) {
      return '<img class="tb-logo" src="' + esc(team.logo) + '" width="' + size + '" height="' + size +
        '" alt="" style="object-fit:cover;border-radius:9px">';
    }
    var col = teamColors(team);
    var fs = Math.round(size * 0.42);
    var r = Math.round(size * 0.28);
    return '<svg class="tb-logo" width="' + size + '" height="' + size + '" viewBox="0 0 40 40" aria-hidden="true">' +
      '<rect x="0" y="0" width="40" height="40" rx="' + (r * 40 / size) + '" fill="' + col.dark + '"/>' +
      '<text x="20" y="21" text-anchor="middle" dominant-baseline="central" ' +
        'font-family="Oswald,Arial,sans-serif" font-weight="700" font-size="' +
        Math.round(fs * 40 / size) + '" fill="' + col.light + '" letter-spacing="0.5">' +
        esc(initials(team.name)) + '</text></svg>';
  }

  /* tag court d'équipe (3 lettres) pour le style "club" */
  function teamTag(team) {
    var parts = String(team.name).trim().toUpperCase().split(/\s+/).filter(Boolean);
    if (parts.length >= 3) return (parts[0][0] + parts[1][0] + parts[2][0]);
    if (parts.length === 2) return (parts[0].slice(0, 2) + parts[1][0]);
    return parts[0] ? parts[0].slice(0, 3) : "EF2";
  }

  /* ---------- TeamBadge : écusson + nom soigné ---------- */
  function teamBadge(team, opts) {
    opts = opts || {};
    var size = opts.size === "lg" ? 40 : opts.size === "sm" ? 26 : 32;
    var cls = "tb" + (opts.size ? " " + opts.size : "");
    var name = '<span class="tb-name">' + esc(team.name) + "</span>";
    var sub = opts.sub ? '<span class="tb-sub">' + esc(opts.sub) + "</span>" : "";
    var inner = logoSVG(team, size) +
      (sub ? '<span class="tb-text">' + name + sub + "</span>" : name);
    return opts.link !== false
      ? '<a class="' + cls + '" href="equipes.html#t' + team.id + '">' + inner + "</a>"
      : '<span class="' + cls + '">' + inner + "</span>";
  }

  /* ---------- MatchCard (façon Flashscore) ---------- */
  function matchCard(m, teamsById, opts) {
    opts = opts || {};
    var h = teamsById[m.homeId], a = teamsById[m.awayId];
    if (!h || !a) return "";
    var mid;
    if (m.status === "termine") {
      var hw = m.scoreHome > m.scoreAway, aw = m.scoreAway > m.scoreHome;
      mid = '<div class="mc-score">' +
        '<span class="' + (hw ? "win" : "") + '">' + m.scoreHome + "</span>" +
        '<span style="color:var(--muted)"> – </span>' +
        '<span class="' + (aw ? "win" : "") + '">' + m.scoreAway + "</span></div>" +
        '<span class="mc-tag done">' + (m.group ? "Gr. " + m.group + " · " : "") + "Terminé</span>";
    } else {
      mid = '<div class="mc-time">' + (m.group ? "Gr. " + m.group + " · " : "") + "J" + m.journee + "</div>" +
        '<span class="mc-tag next">À venir</span>';
    }
    return '<div class="mc" data-mid="' + m.id + '">' +
      '<div class="mc-home">' + teamBadge(h, { size: opts.small ? "sm" : "", link: opts.link }) + "</div>" +
      '<div class="mc-mid">' + mid + "</div>" +
      '<div class="mc-away">' + teamBadge(a, { size: opts.small ? "sm" : "", link: opts.link }) + "</div></div>";
  }

  /* ---------- Avant le tirage : les 6 chapeaux ---------- */
  function potsBoard(teams, opts) {
    opts = opts || {};
    var pots = {};
    teams.forEach(function (t) { (pots[t.pot] = pots[t.pot] || []).push(t); });
    var head = opts.noHead ? "" :
      '<div class="draw-wait"><span class="dw-ico">' + I("dice", 28) + '</span><div><div class="dw-t">Tirage au sort à venir</div>' +
      '<div class="dw-s">Les 5 groupes seront tirés une seule fois par l\'organisateur : une équipe de chaque chapeau par groupe.</div></div></div>';
    return head + '<div class="pots-board">' + Object.keys(pots).sort().map(function (p) {
      return '<div class="pb-col"><div class="pb-h">Chapeau ' + p + '</div>' +
        pots[p].slice().sort(function (a, b) { return b.pe - a.pe; }).map(function (t) {
          return '<div class="pb-row">' + teamBadge(t, { size: "sm" }) + '<span class="pb-pe">' + t.pe + "</span></div>";
        }).join("") + "</div>";
    }).join("") + "</div>";
  }

  /* ---------- StatCard ---------- */
  function statCard(o) { // {cls, ico, lab, val, sub, gold}
    return '<div class="stat ' + (o.cls || "") + '"><div class="ico">' + (o.ico || "") + "</div>" +
      '<div class="lab">' + esc(o.lab) + "</div>" +
      '<div class="val' + (o.gold ? " gold" : "") + '">' + o.val + "</div>" +
      '<div class="sub">' + (o.sub || "") + "</div></div>";
  }

  /* ---------- NAVIGATION : topbar + bottom nav (mobile) / sidebar (desktop) ---------- */
  var LINKS = [
    ["index.html",         "Accueil",     "home"],
    ["classement.html",    "Groupes",     "grid"],
    ["matchs.html",        "Calendrier",  "calendar"],
    ["eliminatoires.html", "Coupes",      "trophy"],
    ["statistiques.html",  "Stats",       "chart"],
    ["equipes.html",       "Équipes",     "shield"]
  ];
  /* pages secondaires : barre latérale + accueil (pas dans la barre du bas, limitée à 6) */
  var MORE = [
    ["reglement.html",     "Règlement",    "file"],
    ["face-a-face.html",   "Face-à-face",  "swords"],
    ["palmares.html",      "Palmarès",     "medal"],
    ["pronos.html",        "Pronos",       "target"]
  ];

  /* ---------- application installable (PWA) ---------- */
  var installEvt = null;
  function setupPWA() {
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }
    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault(); installEvt = e;
      document.querySelectorAll(".pwa-install").forEach(function (b) { b.hidden = false; });
    });
    window.addEventListener("appinstalled", function () {
      installEvt = null;
      document.querySelectorAll(".pwa-install").forEach(function (b) { b.hidden = true; });
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest(".pwa-install"); if (!b || !installEvt) return;
      installEvt.prompt();
      installEvt.userChoice.then(function () { installEvt = null; b.hidden = true; });
    });
  }

  function navbar(active) {
    var current = LINKS.concat(MORE).filter(function (l) { return l[0] === active; })[0];
    setupPWA();

    /* --- topbar (mobile) --- */
    var top = document.createElement("nav");
    top.className = "nav";
    top.innerHTML = '<div class="nav-in">' +
      '<a class="nav-logo" href="index.html"><img class="cup" src="assets/logo-wintercup.svg" width="26" height="30" alt="">WINTER <b>CUP</b></a>' +
      '<span class="nav-page">' + (current ? current[1] : "") + '</span>' +
      '<button class="pwa-install nav-install" hidden>' + I("upload", 16) + " Installer</button></div>";
    document.body.prepend(top);

    /* --- bottom navigation (mobile) --- */
    var bot = document.createElement("nav");
    bot.className = "botnav";
    bot.setAttribute("aria-label", "Navigation principale");
    bot.innerHTML = LINKS.map(function (l) {
      return '<a href="' + l[0] + '"' + (l[0] === active ? ' class="active" aria-current="page"' : "") + '>' +
        '<span class="ic">' + I(l[2], 22) + '</span><span class="lb">' + l[1] + '</span></a>';
    }).join("");
    document.body.appendChild(bot);

    /* --- sidebar (desktop) --- */
    var side = document.createElement("aside");
    side.className = "sidebar";
    side.innerHTML =
      '<a class="sb-logo" href="index.html"><img class="cup" src="assets/logo-wintercup.svg" width="26" height="30" alt="">WINTER <b>CUP</b></a>' +
      LINKS.map(function (l) {
        return '<a href="' + l[0] + '"' + (l[0] === active ? ' class="active" aria-current="page"' : "") + '>' +
          '<span class="ic">' + I(l[2], 20) + '</span>' + l[1] + '</a>';
      }).join("") +
      '<div class="sb-sep"></div>' +
      MORE.map(function (l) {
        return '<a class="sb-more' + (l[0] === active ? ' active" aria-current="page' : "") + '" href="' + l[0] + '">' +
          '<span class="ic">' + I(l[2], 18) + "</span>" + l[1] + "</a>";
      }).join("") +
      '<button class="pwa-install sb-install" hidden>' + I("upload", 16) + " Installer l'application</button>" +
      '<a class="sb-archive" href="final-chapter/index.html">' + I("scroll", 16) + ' Archive · Final Chapter</a>' +
      '<div class="sb-foot">Winter Cup · 3ᵉ édition · 30 équipes</div>';
    document.body.prepend(side);
  }

  /* ---------- LOADER ---------- */
  function loader(hideDelay) {
    var el = document.createElement("div");
    el.id = "loader";
    el.innerHTML = '<div class="spinner"></div><div class="lt">Winter Cup · 3ᵉ édition</div>';
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add("hide"); }, hideDelay || 450);
  }

  window.C = {
    logoSVG: logoSVG, teamBadge: teamBadge, teamTag: teamTag, teamColors: teamColors,
    matchCard: matchCard, statCard: statCard, navbar: navbar, loader: loader, potsBoard: potsBoard,
    MORE: MORE, canInstall: function () { return !!installEvt; }
  };
})();
