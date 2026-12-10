/* ============================================================
   WINTER CUP — js/pages/admin.js : espace organisateur
   Équipes (noms, PE, groupes) · Scores par match · Coupes · Outils
   ------------------------------------------------------------
   ⚠️ SÉCURITÉ : ce mot de passe vit côté navigateur — il est
   visible dans le code source. Il filtre les curieux, mais la
   vraie protection (visiteurs = lecture / admin = écriture)
   viendra avec Firebase Auth + règles de base de données.
   ============================================================ */
(function () {
  "use strict";

  var ADMIN_PW = "ef26";          // ← change-le ici
  var SESS = "wc26_admin_ok";

  /* ---------- portail de connexion ---------- */
  function gate() {
    var ok = false;
    try { ok = sessionStorage.getItem(SESS) === "1"; } catch (e) {}
    if (ok) { openPanel(); return; }
    U.$("ad-login").style.display = "";
    U.$("ad-loginBtn").addEventListener("click", tryLogin);
    U.$("ad-pw").addEventListener("keydown", function (e) { if (e.key === "Enter") tryLogin(); });
  }
  function tryLogin() {
    if (U.$("ad-pw").value === ADMIN_PW) {
      try { sessionStorage.setItem(SESS, "1"); } catch (e) {}
      U.$("ad-login").style.display = "none";
      openPanel();
    } else {
      U.$("ad-err").textContent = "Mot de passe incorrect.";
    }
  }

  /* ---------- panneau ---------- */
  var tab = null;       // tirage | matchs | equipes | bracket | export | outils
  var day = 1;

  function openPanel() {
    U.$("ad-panel").style.display = "";
    Store.init();
    var st = Store.get();
    tab = Logic.isDrawn(st) ? "matchs" : "tirage";
    U.$("ad-tabs").addEventListener("click", function (e) {
      var b = e.target.closest(".ad-tab"); if (!b) return;
      tab = b.dataset.t; renderTabs(); renderSection();
    });
    renderTabs(); renderSection();
  }

  function renderTabs() {
    var T = [["tirage", "dice", "Tirage"], ["matchs", "ball", "Scores"], ["equipes", "shield", "Équipes"], ["bracket", "trophy", "Coupes"], ["export", "upload", "Export"], ["outils", "gear", "Outils"]];
    U.$("ad-tabs").innerHTML = T.map(function (t) {
      return '<button class="ad-tab' + (tab === t[0] ? " active" : "") + '" data-t="' + t[0] + '">' + I(t[1], 17) + " " + t[2] + "</button>";
    }).join("");
  }

  function renderSection() {
    var host = U.$("ad-body");
    if (tab === "tirage") renderTirage(host);
    else if (tab === "matchs") renderMatchs(host);
    else if (tab === "equipes") renderEquipes(host);
    else if (tab === "bracket") renderBracket(host);
    else if (tab === "export") renderExport(host);
    else renderOutils(host);
  }

  /* ============ TIRAGE AU SORT (une seule fois) ============ */
  function renderTirage(host, justDrawn) {
    var s = Store.get();
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });

    if (!Logic.isDrawn(s)) {
      var chk = Logic.checkPots(s.teams);
      host.innerHTML =
        '<p class="hint">Le tirage place <b>une équipe de chaque chapeau dans chacun des 5 groupes</b>, au hasard. ' +
        'Il est <b>définitif</b> : les groupes et le calendrier (75 matchs) sont générés et verrouillés. ' +
        'Seule une <b>réinitialisation complète</b> (onglet Outils) permet de recommencer. ' +
        'Vérifie les chapeaux et les noms dans l\'onglet Équipes avant de lancer.</p>' +
        C.potsBoard(s.teams, { noHead: true }) +
        '<div class="ad-draw-cta">' +
        (chk.ok
          ? '<button class="btn primary ad-draw-btn" id="ad-draw">' + I("dice", 20) + ' Lancer le tirage au sort</button>'
          : '<p class="err">Il faut exactement 5 équipes dans chacun des 6 chapeaux (actuellement : ' +
            Object.keys(chk.counts).sort().map(function (p) { return "chapeau " + p + " = " + chk.counts[p]; }).join(", ") + ").</p>") +
        "</div>";
      var btn = U.$("ad-draw");
      if (btn) btn.addEventListener("click", function () {
        if (!confirm("Lancer le tirage au sort ?\n\nIl est définitif : les groupes et le calendrier ne pourront plus être modifiés, sauf par une réinitialisation complète.")) return;
        var st = Store.get();
        if (Logic.isDrawn(st)) { U.toast("Le tirage a déjà été fait"); renderTirage(host); return; }
        Logic.drawGroups(st.teams);
        st.matches = Logic.generateCalendar(st.teams);
        st.bracket.winners = {};
        st.meta.drawn = true;
        st.meta.drawnAt = Date.now();
        Store.save(true);
        U.toast("Tirage effectué !");
        renderTirage(host, true);
      });
      return;
    }

    /* tirage déjà fait : résultat en lecture seule (révélation animée juste après le tirage) */
    var when = s.meta.drawnAt ? U.fmtDateTime(s.meta.drawnAt) : "—";
    host.innerHTML =
      '<p class="hint">' + I("lock", 16) + ' Tirage effectué le <b>' + when + '</b>. Les groupes et le calendrier sont verrouillés. ' +
      'Pour recommencer, utilise <b>Outils → Réinitialisation complète</b>.</p>' +
      '<div class="ad-groups' + (justDrawn ? " reveal" : "") + '">' + Logic.GROUPS.map(function (g) {
        var list = s.teams.filter(function (t) { return t.group === g; }).sort(function (a, b) { return a.pot - b.pot; });
        return '<div class="ad-group"><div class="ad-group-h">Groupe <b>' + g + "</b></div>" +
          list.map(function (t) {
            return '<div class="ad-group-row" style="--d:' + ((t.pot - 1) * 5 + Logic.GROUPS.indexOf(g)) + '">' +
              '<span class="pot">C' + t.pot + "</span>" + C.teamBadge(t, { size: "sm", link: false }) + "</div>";
          }).join("") + "</div>";
      }).join("") + "</div>";
  }

  /* ============ EXPORT ============ */
  function renderExport(host) {
    var items = [
      ["classement", I("grid"), "Classements", "Les 5 groupes avec les zones Or / Argent"],
      ["pots", I("target"), "Les 5 groupes", "La composition des groupes (tirage)"],
      ["stats", I("chart"), "Statistiques", "Les 8 cartes de records"],
      ["matchs", I("calendar"), "Calendrier", "Les 5 journées et leurs scores"],
      ["bracket", I("trophy"), "Coupes", "Coupe d'Or et Coupe d'Argent"]
    ];
    host.innerHTML =
      '<p class="hint">Génère une image (PNG, idéale pour WhatsApp) ou un PDF propre — avec titre, date et logo. Le téléchargement part dans tes fichiers ; sur Android tu le retrouves dans « Téléchargements » et tu peux le partager directement.</p>' +
      '<div class="ad-export">' + items.map(function (it) {
        return '<div class="ad-xcard"><div class="ad-xtop"><span class="ad-xico">' + it[1] + '</span>' +
          '<div><div class="ad-xtitle">' + it[2] + '</div><div class="ad-xdesc">' + it[3] + '</div></div></div>' +
          '<div class="ad-xbtns">' +
          '<button class="btn" data-x="png" data-view="' + it[0] + '">' + I("image", 17) + ' PNG</button>' +
          '<button class="btn" data-x="pdf" data-view="' + it[0] + '">' + I("file", 17) + ' PDF</button>' +
          '</div></div>';
      }).join("") + '</div>' +
      '<p class="note">Astuce : le PNG est parfait pour poster dans le groupe WhatsApp. Le PDF est mieux pour imprimer ou archiver.</p>';

    host.querySelector(".ad-export").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-x]"); if (!b) return;
      var view = b.dataset.view;
      if (b.dataset.x === "png") EX.png(view); else EX.pdf(view);
    });
  }

  /* ============ SCORES ============ */
  function renderMatchs(host) {
    var s = Store.get();
    if (!Logic.isDrawn(s)) {
      host.innerHTML = '<p class="hint">Aucun match pour l\'instant : lance d\'abord le <b>tirage au sort</b> (onglet Tirage). Le calendrier sera généré automatiquement.</p>';
      return;
    }
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var chips = "";
    for (var j = 1; j <= Logic.NDAYS; j++) {
      var dj = s.matches.filter(function (m) { return m.journee === j; });
      var dd = dj.filter(function (m) { return m.status === "termine"; }).length;
      chips += '<button class="mx-tab' + (day === j ? " active" : "") + '" data-day="' + j + '">J' + j +
        '<span class="n">' + dd + "/" + dj.length + "</span></button>";
    }
    var list = s.matches.filter(function (m) { return m.journee === day; })
      .sort(function (a, b) { return (a.group || "").localeCompare(b.group || "") || a.id - b.id; });
    host.innerHTML =
      '<p class="hint">Saisis les deux scores pour valider un match — vide une case pour le repasser « à venir ». Tout se recalcule partout, en direct.</p>' +
      '<div class="mx-tabs" id="ad-days">' + chips + "</div>" +
      '<div class="ad-mx">' + list.map(function (m) {
        var done = m.status === "termine";
        return '<div class="ad-m" data-mid="' + m.id + '">' +
          '<span class="ad-grp">' + (m.group || "") + '</span>' +
          '<div class="home">' + C.teamBadge(byId[m.homeId], { size: "sm", link: false }) + "</div>" +
          '<div class="mid">' +
            '<input type="number" min="0" data-side="h" value="' + (m.scoreHome == null ? "" : m.scoreHome) + '">' +
            '<span class="sep">–</span>' +
            '<input type="number" min="0" data-side="a" value="' + (m.scoreAway == null ? "" : m.scoreAway) + '">' +
          "</div>" +
          '<div>' + C.teamBadge(byId[m.awayId], { size: "sm", link: false }) + "</div>" +
          '<span class="stt ' + (done ? "done" : "next") + '">' + (done ? "Terminé" : "À venir") + "</span></div>";
      }).join("") + "</div>";

    U.$("ad-days").addEventListener("click", function (e) {
      var b = e.target.closest(".mx-tab"); if (!b) return;
      day = parseInt(b.dataset.day, 10); renderMatchs(host);
    });

    host.querySelector(".ad-mx").addEventListener("input", function (e) {
      var inp = e.target; var row = inp.closest(".ad-m"); if (!row) return;
      var m = Store.get().matches.find(function (x) { return x.id === parseInt(row.dataset.mid, 10); });
      if (!m) return;
      var v = inp.value === "" ? null : Math.max(0, parseInt(inp.value, 10) || 0);
      if (inp.dataset.side === "h") m.scoreHome = v; else m.scoreAway = v;
      m.status = (m.scoreHome != null && m.scoreAway != null) ? "termine" : "a_venir";
      var stt = row.querySelector(".stt");
      stt.className = "stt " + (m.status === "termine" ? "done" : "next");
      stt.textContent = m.status === "termine" ? "Terminé" : "À venir";
      Store.save(false);
    });
  }

  /* ============ ÉQUIPES ============ */
  function renderEquipes(host) {
    var s = Store.get();
    var drawn = Logic.isDrawn(s);
    var list = s.teams.slice().sort(function (a, b) {
      return drawn ? (a.group.localeCompare(b.group) || a.pot - b.pot) : (a.pot - b.pot || b.pe - a.pe);
    });
    host.innerHTML =
      '<p class="hint">' + (drawn
        ? 'Tu peux corriger les <b>noms</b> et les <b>PE</b>. Les groupes et les chapeaux sont verrouillés depuis le tirage (réinitialisation complète pour recommencer).'
        : 'Corrige les noms, les PE et les <b>chapeaux</b> avant le tirage : il faut 5 équipes par chapeau.') + "</p>" +
      '<div class="card ad-teams"><div class="scroll-x"><table>' +
      '<thead><tr><th class="idx">' + (drawn ? "Gr." : "#") + '</th><th class="l">Équipe</th><th>PE</th><th>Chapeau</th></tr></thead><tbody>' +
      list.map(function (t, i) {
        return '<tr><td class="idx">' + (drawn ? t.group : i + 1) + "</td>" +
          '<td class="l"><input value="' + U.esc(t.name) + '" data-id="' + t.id + '" data-k="name"></td>' +
          '<td><input class="pe" type="number" min="0" value="' + t.pe + '" data-id="' + t.id + '" data-k="pe"></td>' +
          '<td>' + (drawn
            ? '<span class="pot">' + I("lock", 13) + " " + t.pot + "</span>"
            : '<input class="pe" type="number" min="1" max="6" value="' + t.pot + '" data-id="' + t.id + '" data-k="pot">') + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";

    host.querySelector("tbody").addEventListener("input", function (e) {
      var inp = e.target; if (!inp.dataset.id) return;
      var st = Store.get();
      var t = st.teams.find(function (x) { return x.id === parseInt(inp.dataset.id, 10); });
      if (!t) return;
      var k = inp.dataset.k;
      if (k === "name") t.name = inp.value;
      else if (k === "pot") { if (Logic.isDrawn(st)) return; t.pot = Math.max(1, Math.min(6, parseInt(inp.value, 10) || 1)); }
      else t.pe = Math.max(0, parseInt(inp.value, 10) || 0);
      Store.save(false);
    });
  }

  /* ============ COUPES OR / ARGENT ============ */
  function renderBracket(host) {
    var s = Store.get();
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var bk = Logic.brackets(s.teams, s.matches, s.bracket.winners);
    var W = s.bracket.winners;

    function slot(key, id, seed) {
      if (id == null) return '<div class="ad-slot empty"><span class="seed">' + (seed || "") + "</span>À déterminer</div>";
      var w = W[key];
      return '<div class="ad-slot' + (w === id ? " win" : "") + '" data-key="' + key + '" data-id="' + id + '">' +
        '<span class="seed">' + (seed || "") + "</span>" + C.teamBadge(byId[id], { size: "sm", link: false }) + "</div>";
    }
    function tie(t) {
      var w = W[t.key], decided = w != null && ((t.pair[0] != null && w === t.pair[0]) || (t.pair[1] != null && w === t.pair[1]));
      return '<div class="ad-tie' + (decided ? " decided" : "") + '">' +
        (decided ? '<button class="clear" data-clear="' + t.key + '" title="Annuler" aria-label="Annuler la décision">' + I("x", 14) + '</button>' : "") +
        slot(t.key, t.pair[0], t.seeds[0]) + slot(t.key, t.pair[1], t.seeds[1]) + "</div>";
    }
    function cup(title, b) {
      return '<h3 class="ad-cup">' + title + "</h3>" + '<div class="ad-bk">' + b.rounds.map(function (r) {
        return '<div class="ad-bk-round"><div class="rt">' + r.title + "</div>" + r.ties.map(tie).join("") + "</div>";
      }).join("") + "</div>";
    }
    var groupsDone = s.matches.length && s.matches.every(function (m) { return m.status === "termine"; });

    host.innerHTML =
      '<p class="hint">Clique sur une équipe pour la déclarer vainqueur — elle avance automatiquement. la croix pour annuler une décision.' +
      (groupsDone ? "" : ' <b>La phase de groupes n\'est pas finie : les qualifiés affichés sont provisoires.</b>') + "</p>" +
      '<div class="ad-cups">' + cup(I("trophy", 18) + " Coupe d'Or", bk.or) + cup(I("medal", 18) + " Coupe d'Argent", bk.argent) + "</div>";

    host.querySelector(".ad-cups").addEventListener("click", function (e) {
      var clear = e.target.closest(".clear");
      if (clear) {
        delete Store.get().bracket.winners[clear.dataset.clear];
        Store.save(true); renderBracket(host); return;
      }
      var sl = e.target.closest(".ad-slot");
      if (!sl || sl.classList.contains("empty")) return;
      Store.get().bracket.winners[sl.dataset.key] = parseInt(sl.dataset.id, 10);
      Store.save(true); renderBracket(host);
    });
  }

  /* ============ OUTILS ============ */
  function renderOutils(host) {
    host.innerHTML =
      '<div class="ad-tools" style="display:grid;gap:14px">' +
      '<div class="card"><h3>' + I("calendar", 18) + ' Dates limites</h3>' +
      '<p>Affichées sur l\'accueil, le calendrier et le règlement, avec un compte à rebours. Heure de ton appareil.</p>' +
      '<div class="ad-dl" id="ad-dl"></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">' +
      '<button class="btn primary" id="ad-dl-save">Enregistrer les dates</button>' +
      '<button class="btn" id="ad-dl-reset">Revenir aux dates par défaut</button></div></div>' +
      '<div class="card ad-warn"><h3>' + I("trash", 18) + ' Réinitialisation complète</h3>' +
      '<p>Efface <b>le tirage, le calendrier, tous les scores et les coupes</b>. Les 30 équipes (noms, PE, chapeaux) sont conservées : tu pourras relancer un nouveau tirage. <b>Action définitive.</b></p>' +
      '<button class="btn danger" id="ad-reset">Tout réinitialiser</button></div>' +
      '<div class="card"><h3>' + I("key", 18) + ' Sécurité</h3>' +
      '<p>Le mot de passe se change en haut de <b>js/pages/admin.js</b> (variable <b>ADMIN_PW</b>). Il est visible dans le code source : c\'est un filtre, pas une vraie protection — celle-ci viendra avec Firebase Auth.</p></div>' +
      "</div>";

    function toLocalInput(ts) {
      var d = new Date(ts), p = function (n) { return (n < 10 ? "0" : "") + n; };
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
    }
    U.$("ad-dl").innerHTML = WC.deadlinesOf(Store.get()).map(function (d) {
      return '<label class="ad-dl-row"><span>' + d.label + '</span>' +
        '<input type="datetime-local" data-k="' + d.key + '" value="' + toLocalInput(d.ts) + '"></label>';
    }).join("");
    U.$("ad-dl-save").addEventListener("click", function () {
      var s = Store.get(), out = {};
      U.$("ad-dl").querySelectorAll("input").forEach(function (inp) {
        var ts = new Date(inp.value).getTime();
        if (!isNaN(ts)) out[inp.dataset.k] = ts;
      });
      s.meta.deadlines = out;
      Store.save(true); U.toast("Dates limites enregistrées");
    });
    U.$("ad-dl-reset").addEventListener("click", function () {
      var s = Store.get(); delete s.meta.deadlines;
      Store.save(true); U.toast("Dates par défaut rétablies"); renderOutils(host);
    });

    U.$("ad-reset").addEventListener("click", function () {
      if (!confirm("Réinitialisation complète ?\n\nLe tirage, le calendrier, les scores et les coupes seront effacés. Cette action est définitive.")) return;
      var word = prompt("Pour confirmer, tape RESET");
      if (word !== "RESET") { U.toast("Réinitialisation annulée"); return; }
      var s = Store.get();
      s.teams.forEach(function (t) { t.group = null; });
      s.matches = [];
      s.bracket.winners = {};
      s.meta.drawn = false;
      s.meta.drawnAt = 0;
      Store.save(true);
      U.toast("Tournoi réinitialisé — nouveau tirage possible");
      tab = "tirage"; renderTabs(); renderSection();
    });
  }

  /* ---------- démarrage ---------- */
  C.navbar("admin.html");
  gate();
})();
