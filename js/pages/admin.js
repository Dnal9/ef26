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
  var tab = "matchs";   // matchs | equipes | bracket | outils
  var day = 1;

  function openPanel() {
    U.$("ad-panel").style.display = "";
    Store.init();
    var st = Store.get();
    U.$("ad-tabs").addEventListener("click", function (e) {
      var b = e.target.closest(".ad-tab"); if (!b) return;
      tab = b.dataset.t; renderTabs(); renderSection();
    });
    renderTabs(); renderSection();
  }

  function renderTabs() {
    var T = [["matchs", "⚽ Scores"], ["equipes", "🛡️ Équipes"], ["bracket", "⚔️ Coupes"], ["export", "📤 Export"], ["outils", "⚙️ Outils"]];
    U.$("ad-tabs").innerHTML = T.map(function (t) {
      return '<button class="ad-tab' + (tab === t[0] ? " active" : "") + '" data-t="' + t[0] + '">' + t[1] + "</button>";
    }).join("");
  }

  function renderSection() {
    var host = U.$("ad-body");
    if (tab === "matchs") renderMatchs(host);
    else if (tab === "equipes") renderEquipes(host);
    else if (tab === "bracket") renderBracket(host);
    else if (tab === "export") renderExport(host);
    else renderOutils(host);
  }

  /* ============ EXPORT ============ */
  function renderExport(host) {
    var items = [
      ["classement", "🏆", "Classements", "Les 5 groupes avec les zones Or / Argent"],
      ["pots", "🎯", "Les 5 groupes", "La composition des groupes (tirage)"],
      ["stats", "📊", "Statistiques", "Les 8 cartes de records"],
      ["matchs", "📅", "Calendrier", "Les 5 journées et leurs scores"],
      ["bracket", "⚔️", "Coupes", "Coupe d'Or et Coupe d'Argent"]
    ];
    host.innerHTML =
      '<p class="hint">Génère une image (PNG, idéale pour WhatsApp) ou un PDF propre — avec titre, date et logo. Le téléchargement part dans tes fichiers ; sur Android tu le retrouves dans « Téléchargements » et tu peux le partager directement.</p>' +
      '<div class="ad-export">' + items.map(function (it) {
        return '<div class="ad-xcard"><div class="ad-xtop"><span class="ad-xico">' + it[1] + '</span>' +
          '<div><div class="ad-xtitle">' + it[2] + '</div><div class="ad-xdesc">' + it[3] + '</div></div></div>' +
          '<div class="ad-xbtns">' +
          '<button class="btn" data-x="png" data-view="' + it[0] + '">🖼️ PNG</button>' +
          '<button class="btn" data-x="pdf" data-view="' + it[0] + '">📄 PDF</button>' +
          '</div></div>';
      }).join("") + '</div>' +
      '<p class="note">💡 Astuce : le PNG est parfait pour poster dans le groupe WhatsApp. Le PDF est mieux pour imprimer ou archiver.</p>';

    host.querySelector(".ad-export").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-x]"); if (!b) return;
      var view = b.dataset.view;
      if (b.dataset.x === "png") EX.png(view); else EX.pdf(view);
    });
  }

  /* ============ SCORES ============ */
  function renderMatchs(host) {
    var s = Store.get();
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
    var opts = function (cur) {
      return Logic.GROUPS.map(function (g) {
        return '<option value="' + g + '"' + (g === cur ? " selected" : "") + ">" + g + "</option>";
      }).join("");
    };
    var list = s.teams.slice().sort(function (a, b) { return a.group.localeCompare(b.group) || a.pot - b.pot; });
    host.innerHTML =
      '<p class="hint">Édite les noms, les PE, les groupes et les chapeaux. Si tu changes une équipe de groupe, va ensuite dans <b>Outils → Régénérer le calendrier</b> (attention : ça efface les scores).</p>' +
      '<div class="card ad-teams"><div class="scroll-x"><table>' +
      '<thead><tr><th class="idx">Gr.</th><th class="l">Équipe</th><th>PE</th><th>Groupe</th><th>Chapeau</th></tr></thead><tbody>' +
      list.map(function (t) {
        return '<tr><td class="idx">' + t.group + "</td>" +
          '<td class="l"><input value="' + U.esc(t.name) + '" data-id="' + t.id + '" data-k="name"></td>' +
          '<td><input class="pe" type="number" min="0" value="' + t.pe + '" data-id="' + t.id + '" data-k="pe"></td>' +
          '<td><select data-id="' + t.id + '" data-k="group">' + opts(t.group) + "</select></td>" +
          '<td><input class="pe" type="number" min="1" max="6" value="' + t.pot + '" data-id="' + t.id + '" data-k="pot"></td></tr>';
      }).join("") + "</tbody></table></div></div>";

    var tb = host.querySelector("tbody");
    function onEdit(e) {
      var inp = e.target; if (!inp.dataset.id) return;
      var t = Store.get().teams.find(function (x) { return x.id === parseInt(inp.dataset.id, 10); });
      if (!t) return;
      var k = inp.dataset.k;
      if (k === "name") t.name = inp.value;
      else if (k === "group") t.group = inp.value;
      else if (k === "pot") t.pot = Math.max(1, Math.min(6, parseInt(inp.value, 10) || 1));
      else t.pe = Math.max(0, parseInt(inp.value, 10) || 0);
      Store.save(false);
    }
    tb.addEventListener("input", onEdit);
    tb.addEventListener("change", onEdit);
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
        (decided ? '<button class="clear" data-clear="' + t.key + '" title="Annuler">✕</button>' : "") +
        slot(t.key, t.pair[0], t.seeds[0]) + slot(t.key, t.pair[1], t.seeds[1]) + "</div>";
    }
    function cup(title, b) {
      return '<h3 class="ad-cup">' + title + "</h3>" + '<div class="ad-bk">' + b.rounds.map(function (r) {
        return '<div class="ad-bk-round"><div class="rt">' + r.title + "</div>" + r.ties.map(tie).join("") + "</div>";
      }).join("") + "</div>";
    }
    var groupsDone = s.matches.length && s.matches.every(function (m) { return m.status === "termine"; });

    host.innerHTML =
      '<p class="hint">Clique sur une équipe pour la déclarer vainqueur — elle avance automatiquement. ✕ pour annuler une décision.' +
      (groupsDone ? "" : ' <b>La phase de groupes n\'est pas finie : les qualifiés affichés sont provisoires.</b>') + "</p>" +
      '<div class="ad-cups">' + cup("🥇 Coupe d'Or", bk.or) + cup("🥈 Coupe d'Argent", bk.argent) + "</div>";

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
      '<div class="card ad-warn"><h3>♻️ Régénérer le calendrier</h3>' +
      '<p>Refait le calendrier des 5 groupes (75 matchs) à partir des groupes actuels. <b>Efface tous les scores saisis et les décisions des coupes.</b></p>' +
      '<button class="btn" id="ad-regen">Régénérer</button></div>' +
      '<div class="card ad-warn"><h3>🗑️ Réinitialiser le tournoi</h3>' +
      '<p>Remet tout à zéro : les 30 équipes et le tirage d\'origine, aucun score, coupes vides.</p>' +
      '<button class="btn danger" id="ad-reset">Tout réinitialiser</button></div>' +
      '<div class="card"><h3>🔐 Sécurité</h3>' +
      '<p>Le mot de passe se change en haut de <b>js/pages/admin.js</b> (variable <b>ADMIN_PW</b>). Il est visible dans le code source : c\'est un filtre, pas une vraie protection — celle-ci viendra avec Firebase.</p></div>' +
      "</div>";

    U.$("ad-regen").addEventListener("click", function () {
      if (!confirm("Régénérer le calendrier ?\nTous les scores et le tableau final seront effacés.")) return;
      var s = Store.get();
      s.matches = Logic.generateCalendar(s.teams);
      s.bracket.winners = {};
      Store.save(true); U.toast("Calendrier régénéré");
    });
    U.$("ad-reset").addEventListener("click", function () {
      if (!confirm("Tout réinitialiser ? Cette action est définitive.")) return;
      Store.reset();
      U.toast("Tournoi réinitialisé");
      renderSection();
    });
  }

  /* ---------- démarrage ---------- */
  C.navbar("admin.html");
  gate();
})();
