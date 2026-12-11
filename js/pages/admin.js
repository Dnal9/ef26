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
        'Les chapeaux viennent de la liste des participants (onglet Équipes) : têtes de série d\'abord, puis par PE.</p>' +
        C.potsBoard(s.teams, { noHead: true }) +
        '<div class="ad-draw-cta">' +
        (chk.ok
          ? '<button class="btn primary ad-draw-btn" id="ad-draw">' + I("dice", 20) + ' Lancer le tirage au sort</button>'
          : '<p class="err">Il faut exactement 30 participants pour le tirage (actuellement ' + s.teams.length +
            '). Coche ou décoche des joueurs dans l\'onglet <b>Équipes</b>.</p>') +
        "</div>";
      var btn = U.$("ad-draw");
      if (btn) btn.addEventListener("click", function () {
        if (!confirm("Lancer le tirage au sort ?\n\nIl est définitif : les groupes et le calendrier ne pourront plus être modifiés, sauf par une réinitialisation complète.")) return;
        var st = Store.get();
        if (Logic.isDrawn(st)) { U.toast("Le tirage a déjà été fait"); renderTirage(host); return; }
        Logic.drawGroups(st.teams);
        st.matches = Logic.generateCalendar(st.teams);
        st.bracket.winners = {}; st.bracket.ties = {};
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

  /* ============ JOUEURS / PARTICIPANTS ============ */
  var NEED = 30;
  var rosterQuery = "";

  /* joueur avec un historique : ancienne édition ou match déjà joué → pas supprimable */
  function hasHistory(p, s) {
    if (WC.pastSet()[WC.normName(p.name)]) return true;
    return s.matches.some(function (m) { return m.status === "termine" && (m.homeId === p.id || m.awayId === p.id); });
  }

  function renderEquipes(host) {
    var s = Store.get();
    if (Logic.isDrawn(s)) return renderEquipesDrawn(host);

    var teamById = {}; s.teams.forEach(function (t) { teamById[t.id] = t; });
    var nOn = s.roster.filter(function (p) { return p.on; }).length;
    var nSeed = s.roster.filter(function (p) { return p.on && p.seed; }).length;
    var list = s.roster.slice().sort(function (a, b) {
      return (b.on - a.on) || (a.on && b.on ? (teamById[a.id].pot - teamById[b.id].pot) : 0) ||
        (b.pe - a.pe) || a.name.localeCompare(b.name, "fr");
    });
    var q = rosterQuery.toLowerCase();

    host.innerHTML =
      '<div class="ad-roster-top">' +
        '<div class="ad-count' + (nOn === NEED ? " ok" : "") + '"><b>' + nOn + "</b> / " + NEED + " participants" +
          (nOn === NEED ? " · prêt pour le tirage" : nOn < NEED ? " · il en manque " + (NEED - nOn) : " · " + (nOn - NEED) + " de trop") + "</div>" +
        '<div class="ad-count">' + I("crown", 15) + " " + nSeed + " tête" + (nSeed > 1 ? "s" : "") + " de série</div>" +
      "</div>" +
      '<p class="hint">Coche les joueurs qui participent. Les <b>chapeaux se calculent tout seuls</b> : les têtes de série (' + I("crown", 13) +
      ') d\'abord, puis tous les autres par PE, par paquets de 5. Les anciens joueurs ne peuvent pas être supprimés, seulement décochés. Les noms sont nettoyés automatiquement (majuscules, « _ » → espace).</p>' +
      '<form class="ad-add" id="ad-add"><input id="ad-add-name" placeholder="Nouveau joueur" autocomplete="off" required>' +
      '<input id="ad-add-pe" type="number" min="0" placeholder="PE" class="pe">' +
      '<button class="btn primary" type="submit">' + I("check", 16) + " Ajouter</button></form>" +
      '<div class="ad-search"><input id="ad-q" type="search" placeholder="Rechercher un joueur…" value="' + U.esc(rosterQuery) + '"></div>' +
      '<div class="card ad-teams"><div class="scroll-x"><table>' +
      '<thead><tr><th>Participe</th><th class="l">Joueur</th><th>PE</th><th>Tête de série</th><th>Chapeau</th><th></th></tr></thead><tbody>' +
      list.map(function (p) {
        var hide = q && p.name.toLowerCase().indexOf(q) === -1;
        var t = teamById[p.id];
        var locked = hasHistory(p, s);
        return '<tr class="' + (p.on ? "on" : "off") + (hide ? " hide" : "") + '">' +
          '<td><label class="ad-check"><input type="checkbox" data-id="' + p.id + '" data-k="on"' + (p.on ? " checked" : "") + '><span></span></label></td>' +
          '<td class="l"><input value="' + U.esc(p.name) + '" data-id="' + p.id + '" data-k="name">' +
            (locked ? '<span class="ad-tag">ancien</span>' : '<span class="ad-tag new">nouveau</span>') + "</td>" +
          '<td><input class="pe" type="number" min="0" value="' + p.pe + '" data-id="' + p.id + '" data-k="pe"></td>' +
          '<td><button type="button" class="ad-seed' + (p.seed ? " on" : "") + '" data-id="' + p.id + '" data-k="seed" aria-pressed="' + p.seed + '" title="Tête de série">' + I("crown", 18) + "</button></td>" +
          '<td class="pot">' + (t ? "C" + t.pot : "—") + "</td>" +
          '<td>' + (locked ? '<span class="ad-lock" title="A déjà participé : décoche-le plutôt">' + I("lock", 15) + "</span>"
            : '<button type="button" class="ad-del" data-id="' + p.id + '" data-k="del" title="Supprimer" aria-label="Supprimer ' + U.esc(p.name) + '">' + I("trash", 16) + "</button>") + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";

    function find(id) { return Store.get().roster.find(function (x) { return x.id === id; }); }
    function rebuild() { var st = Store.get(); st.teams = Logic.buildTeams(st.roster); }

    U.$("ad-q").addEventListener("input", function (e) {
      rosterQuery = e.target.value;
      var qq = rosterQuery.toLowerCase();
      host.querySelectorAll("tbody tr").forEach(function (tr) {
        var n = tr.querySelector('input[data-k="name"]').value.toLowerCase();
        tr.classList.toggle("hide", !!qq && n.indexOf(qq) === -1);
      });
    });

    U.$("ad-add").addEventListener("submit", function (e) {
      e.preventDefault();
      var st = Store.get();
      var name = WC.cleanName(U.$("ad-add-name").value);
      if (!name) return;
      if (st.roster.some(function (p) { return WC.normName(p.name) === WC.normName(name); })) {
        U.toast("Ce joueur existe déjà — coche-le dans la liste"); return;
      }
      var id = st.roster.reduce(function (m, p) { return Math.max(m, p.id); }, -1) + 1;
      st.roster.push({ id: id, name: name, pe: Math.max(0, parseInt(U.$("ad-add-pe").value, 10) || 0), on: true, seed: false });
      rebuild(); Store.save(true); U.toast(name + " ajouté et coché");
      renderEquipes(host);
    });

    var tb = host.querySelector("tbody");
    tb.addEventListener("change", function (e) {
      var el = e.target, id = parseInt(el.dataset.id, 10), p = find(id); if (!p) return;
      if (el.dataset.k === "on") { p.on = el.checked; rebuild(); Store.save(true); renderEquipes(host); }
      else if (el.dataset.k === "name") {
        var nm = WC.cleanName(el.value);
        if (!nm) { el.value = p.name; return; }
        p.name = nm; el.value = nm; rebuild(); Store.save(true);
      }
      else if (el.dataset.k === "pe") { p.pe = Math.max(0, parseInt(el.value, 10) || 0); rebuild(); Store.save(true); renderEquipes(host); }
    });
    tb.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-k]"); if (!b) return;
      var st = Store.get(), id = parseInt(b.dataset.id, 10), p = find(id); if (!p) return;
      if (b.dataset.k === "seed") { p.seed = !p.seed; rebuild(); Store.save(true); renderEquipes(host); }
      else if (b.dataset.k === "del") {
        if (hasHistory(p, st)) { U.toast("Ancien joueur : décoche-le plutôt"); return; }
        if (!confirm("Supprimer " + p.name + " de la liste des joueurs ?")) return;
        st.roster = st.roster.filter(function (x) { return x.id !== id; });
        rebuild(); Store.save(true); U.toast(p.name + " supprimé"); renderEquipes(host);
      }
    });
  }

  /* après le tirage : participants verrouillés, noms et PE corrigeables */
  function renderEquipesDrawn(host) {
    var s = Store.get();
    var list = s.teams.slice().sort(function (a, b) { return a.group.localeCompare(b.group) || a.pot - b.pot; });
    host.innerHTML =
      '<p class="hint">' + I("lock", 15) + ' Le tirage est fait : la liste des participants, les groupes et les chapeaux sont verrouillés. Tu peux encore corriger les <b>noms</b> et les <b>PE</b>.</p>' +
      '<div class="card ad-teams"><div class="scroll-x"><table>' +
      '<thead><tr><th class="idx">Gr.</th><th class="l">Équipe</th><th>PE</th><th>Chapeau</th></tr></thead><tbody>' +
      list.map(function (t) {
        return '<tr><td class="idx">' + t.group + "</td>" +
          '<td class="l"><input value="' + U.esc(t.name) + '" data-id="' + t.id + '" data-k="name"></td>' +
          '<td><input class="pe" type="number" min="0" value="' + t.pe + '" data-id="' + t.id + '" data-k="pe"></td>' +
          '<td><span class="pot">' + I("lock", 13) + " " + t.pot + "</span></td></tr>";
      }).join("") + "</tbody></table></div></div>";
    host.querySelector("tbody").addEventListener("change", function (e) {
      var inp = e.target; if (!inp.dataset.id) return;
      var st = Store.get(), id = parseInt(inp.dataset.id, 10);
      var t = st.teams.find(function (x) { return x.id === id; });
      var p = st.roster.find(function (x) { return x.id === id; });
      if (!t) return;
      if (inp.dataset.k === "name") { var nm = WC.cleanName(inp.value); if (!nm) { inp.value = t.name; return; } t.name = nm; inp.value = nm; if (p) p.name = nm; }
      else { t.pe = Math.max(0, parseInt(inp.value, 10) || 0); if (p) p.pe = t.pe; }
      Store.save(true);
    });
  }

  /* ============ COUPES OR / ARGENT ============ */
  /* Saisie des scores : aller-retour (8ᵉˢ, quarts, demis), match unique
     (finales), 3ᵉ match au but en or si égalité. Enregistré dans
     s.bracket.ties[clé] = { t:[id1,id2], l1:[b1,b2], l2:[b1,b2], gg:[b1,b2] } */
  function renderBracket(host) {
    var s = Store.get();
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var bk = Logic.brackets(s.teams, s.matches, s.bracket);
    var esc = U.esc;

    function nm(id) { return id == null ? "À déterminer" : esc(byId[id].name); }
    function inp(t, leg, k, v) {
      return '<input type="number" inputmode="numeric" min="0" max="30" class="ad-sc" data-key="' + t.key + '" data-leg="' + leg + '" data-k="' + k + '" value="' + (v != null ? v : "") + '" aria-label="Buts ' + nm(t.pair[k]) + '">';
    }
    /* une ligne de match : équipe à domicile à gauche */
    function row(t, leg, label, homeK) {
      var awayK = 1 - homeK, sc = t.res[leg];
      return '<div class="ad-leg"><span class="lg">' + label + "</span>" +
        '<span class="tm h">' + nm(t.pair[homeK]) + "</span>" +
        inp(t, leg, homeK, sc ? sc[homeK] : null) + '<i class="sep">–</i>' + inp(t, leg, awayK, sc ? sc[awayK] : null) +
        '<span class="tm a">' + nm(t.pair[awayK]) + "</span></div>";
    }
    function tie(t, i) {
      var ready = t.pair[0] != null && t.pair[1] != null;
      var head = '<div class="ad-tie-h"><span class="lab">' + (t.seeds[0] ? esc(t.seeds[0]) + " – " + esc(t.seeds[1]) : "Match " + (i + 1)) + "</span>" +
        (t.res.started || t.res.gg ? '<button class="clear" data-clear="' + t.key + '" title="Effacer les scores" aria-label="Effacer les scores">' + I("x", 14) + "</button>" : "") + "</div>";
      if (!ready) return '<div class="ad-tie wait">' + head + '<p class="ad-wait">' + nm(t.pair[0]) + " – " + nm(t.pair[1]) + "</p></div>";
      var hostK = t.pair[0] === t.host ? 0 : 1;
      var body = t.single
        ? row(t, "l1", "Match", 0)
        : row(t, "l1", "Aller", 1 - hostK) + row(t, "l2", "Retour", hostK);
      if (t.res.needGG || t.res.gg) body += row(t, "gg", "But en or", hostK);
      var foot = "";
      if (t.res.winner != null) foot = '<p class="ad-res ok">' + I("check", 14) + " Qualifié : <b>" + nm(t.res.winner) + "</b>" +
        (!t.single && t.res.agg ? " · cumul " + t.res.agg[0] + "-" + t.res.agg[1] + (t.res.needGG ? " (but en or)" : "") : t.res.needGG ? " (but en or)" : "") + "</p>";
      else if (t.res.needGG) foot = '<p class="ad-res gg">Égalité' + (t.single ? "" : " au cumul (" + t.res.agg[0] + "-" + t.res.agg[1] + ")") + " : saisis le score du match au but en or.</p>";
      return '<div class="ad-tie' + (t.res.winner != null ? " decided" : "") + '">' + head + body + foot + "</div>";
    }
    function cup(title, b) {
      return '<h3 class="ad-cup">' + title + "</h3>" + '<div class="ad-bk">' + b.rounds.map(function (r) {
        return '<div class="ad-bk-round"><div class="rt">' + r.title + (r.single ? " · match unique" : " · aller-retour") + "</div>" + r.ties.map(tie).join("") + "</div>";
      }).join("") + "</div>";
    }
    var groupsDone = s.matches.length && s.matches.every(function (m) { return m.status === "termine"; });

    host.innerHTML =
      '<p class="hint">Saisis les scores : le vainqueur avance tout seul. 8ᵉˢ, quarts et demis en <b>aller-retour</b> (l\'équipe la mieux classée reçoit au retour) ; finales en <b>match unique</b>. En cas d\'égalité, une ligne <b>But en or</b> apparaît.' +
      (groupsDone ? "" : ' <b>La phase de groupes n\'est pas finie : les qualifiés affichés sont provisoires.</b>') + "</p>" +
      '<div class="ad-cups">' + cup(I("trophy", 18) + " Coupe d'Or", bk.or) + cup(I("medal", 18) + " Coupe d'Argent", bk.argent) + "</div>";

    function findTie(key) {
      var all = bk.or.rounds.concat(bk.argent.rounds);
      for (var i = 0; i < all.length; i++) for (var j = 0; j < all[i].ties.length; j++) if (all[i].ties[j].key === key) return all[i].ties[j];
      return null;
    }
    var box = host.querySelector(".ad-cups");
    box.addEventListener("click", function (e) {
      var clear = e.target.closest(".clear"); if (!clear) return;
      delete Store.get().bracket.ties[clear.dataset.clear];
      delete Store.get().bracket.winners[clear.dataset.clear];
      Store.save(true); renderBracket(host);
    });
    box.addEventListener("change", function (e) {
      var el = e.target.closest(".ad-sc"); if (!el) return;
      var t = findTie(el.dataset.key); if (!t || t.pair[0] == null || t.pair[1] == null) return;
      var st = Store.get(), ties = st.bracket.ties;
      /* repart des scores actuels (dans l'ordre de la paire) */
      var rec = { t: [t.pair[0], t.pair[1]] };
      ["l1", "l2", "gg"].forEach(function (lg) {
        var v = t.res[lg];
        rec[lg] = v ? v.slice() : ["", ""];
      });
      /* garde aussi une saisie partielle encore non complète */
      var old = ties[t.key];
      if (old && old.t && old.t[0] === t.pair[0] && old.t[1] === t.pair[1]) {
        ["l1", "l2", "gg"].forEach(function (lg) { if (old[lg]) rec[lg] = [old[lg][0] != null ? old[lg][0] : "", old[lg][1] != null ? old[lg][1] : ""]; });
      }
      var v = el.value === "" ? "" : Math.max(0, Math.min(30, parseInt(el.value, 10) || 0));
      rec[el.dataset.leg][+el.dataset.k] = v;
      ["l1", "l2", "gg"].forEach(function (lg) { if (rec[lg][0] === "" && rec[lg][1] === "") delete rec[lg]; });
      ties[t.key] = rec;
      delete st.bracket.winners[t.key];
      Store.save(true);
      var focusKey = el.dataset.key + el.dataset.leg + el.dataset.k;
      renderBracket(host);
      /* garde le curseur sur le champ suivant */
      var list = Array.prototype.slice.call(host.querySelectorAll(".ad-sc"));
      var idx = list.findIndex(function (x) { return x.dataset.key + x.dataset.leg + x.dataset.k === focusKey; });
      if (idx >= 0 && list[idx + 1]) list[idx + 1].focus();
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
      '<p>Efface <b>le tirage, le calendrier, tous les scores et les coupes</b>. La liste des joueurs (noms, PE, participants, têtes de série) est conservée : tu pourras relancer un nouveau tirage. <b>Action définitive.</b></p>' +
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
      s.teams = Logic.buildTeams(s.roster);
      s.matches = [];
      s.bracket.winners = {}; s.bracket.ties = {};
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
