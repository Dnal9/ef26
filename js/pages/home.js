/* ============================================================
   WINTER CUP — js/pages/home.js : page Accueil (présentation)
   Lit les données via Store / Logic (sans rien modifier) et
   produit le HTML de l'accueil : statut, affiche, groupes,
   chiffres clés.
   ============================================================ */
(function () {
  "use strict";

  C.navbar("index.html");
  C.loader();
  Store.init();

  var esc = U.esc;

  /* ---------- une ligne de match façon "résultats football" ---------- */
  function teamLink(t, side, cls) {
    return '<a class="hm-team ' + side + (cls ? " " + cls : "") + '" href="equipes.html#t' + t.id + '">' +
      C.logoSVG(t, 30) + '<span class="hm-tn">' + esc(t.name) + "</span></a>";
  }
  function matchHTML(m, byId) {
    var h = byId[m.homeId], a = byId[m.awayId];
    if (!h || !a) return "";
    var done = m.status === "termine";
    var hl = done && m.scoreHome < m.scoreAway ? "lost" : "";
    var al = done && m.scoreAway < m.scoreHome ? "lost" : "";
    var mid = done
      ? '<span class="hm-score"><b>' + m.scoreHome + "</b><i>–</i><b>" + m.scoreAway + "</b></span>"
      : '<span class="hm-vs">vs</span>';
    return '<div class="hm-match">' + teamLink(h, "home", hl) + mid + teamLink(a, "away", al) + "</div>" +
      '<p class="hm-match-meta">' + (m.group ? "Groupe " + m.group + " · " : "") + "Journée " + m.journee +
      (done ? " · Terminé" : "") + "</p>";
  }
  function emptyHTML(txt) { return '<p class="hm-empty">' + txt + "</p>"; }

  /* ---------- statut de la compétition ---------- */
  function statusOf(s, byId) {
    if (!Logic.isDrawn(s)) return { cls: "soon", txt: "Tirage au sort à venir" };
    var total = s.matches.length;
    var played = s.matches.filter(function (m) { return m.status === "termine"; }).length;
    if (played === 0) return { cls: "soon", txt: "Coup d'envoi le 15 décembre" };
    if (played < total) {
      var nx = Logic.nextMatch(s.matches);
      return { cls: "live", txt: "Phase de groupes · Journée " + (nx ? nx.journee : Logic.NDAYS) };
    }
    var bk = Logic.brackets(s.teams, s.matches, s.bracket.winners);
    if (bk.or.champion != null) return { cls: "done", txt: "Terminé · Champion : " + esc(byId[bk.or.champion].name) };
    return { cls: "live", txt: "Phase finale · Coupes Or et Argent" };
  }

  /* ---------- aperçu des groupes ---------- */
  var ZC = { or: "z-or", argent: "z-ar", out: "z-out" };
  function groupsHTML(s, byId) {
    if (!Logic.isDrawn(s)) {
      var pots = {};
      s.teams.forEach(function (t) { (pots[t.pot] = pots[t.pot] || []).push(t); });
      return Object.keys(pots).sort().map(function (p) {
        return '<div class="hm-grp"><h3><span class="gl">' + p + "</span>Chapeau " + p + "</h3><ol>" +
          pots[p].slice().sort(function (a, b) { return b.pe - a.pe; }).map(function (t) {
            return '<li><a href="equipes.html#t' + t.id + '">' + C.logoSVG(t, 22) + '<span class="tn">' + esc(t.name) + '</span><span class="pe">' + t.pe + "</span></a></li>";
          }).join("") + "</ol></div>";
      }).join("");
    }
    var q = Logic.qualification(s.teams, s.matches);
    return Logic.GROUPS.map(function (g) {
      var rows = q.groups[g];
      return '<div class="hm-grp"><h3><span class="gl">' + g + '</span>Groupe ' + g + '</h3>' +
        '<div class="hm-grp-cols" aria-hidden="true"><span>Équipe</span><span>J</span><span>Pts</span></div><ol>' +
        rows.map(function (r, i) {
          var t = byId[r.id];
          return '<li class="' + ZC[Logic.zoneOf(q, r.id)] + (i === 0 && r.j ? " lead" : "") + '">' +
            '<a href="equipes.html#t' + t.id + '"><span class="pos">' + (i + 1) + '</span>' +
            C.logoSVG(t, 22) + '<span class="tn">' + esc(t.name) + "</span>" +
            '<span class="j">' + r.j + "</span>" +
            '<span class="pt">' + r.pts + "</span></a></li>";
        }).join("") + "</ol></div>";
    }).join("");
  }

  /* ---------- date limite de la phase en cours ---------- */
  function renderDeadline(s, st) {
    var el = U.$("h-deadline");
    if (st.cls === "done") { el.innerHTML = ""; return; }
    var ph = WC.currentPhase(s);
    if (!ph) { el.innerHTML = ""; return; }
    var late = ph.ts < Date.now();
    el.className = "hm-deadline" + (late ? " late" : "");
    el.innerHTML = I("clock", 15) + '<span>Date limite ' + ph.label.replace("Journée ", "J") + " : <b>" +
      WC.fmtDeadline(ph.ts) + '</b></span><span class="cd">' + WC.countdown(ph.ts) + "</span>";
  }
  setInterval(function () {
    var s = Store.get(), byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    renderDeadline(s, statusOf(s, byId));
  }, 30000);

  /* ---------- rendu ---------- */
  function render(s) {
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var drawn = Logic.isDrawn(s);
    var table = Logic.computeTable(s.teams, s.matches);
    var sum = Logic.summary(s.teams, s.matches, table);

    /* 1. statut */
    var st = statusOf(s, byId);
    U.$("h-status").className = "hm-status " + st.cls;
    U.$("h-status").innerHTML = '<span class="hm-dot"></span><span>' + st.txt + "</span>";
    renderDeadline(s, st);

    /* 2. à l'affiche */
    var next = Logic.nextMatch(s.matches);
    var last = Logic.lastResult(s.matches);
    U.$("h-next").innerHTML = !drawn
      ? emptyHTML("Les affiches seront connues après le tirage au sort des groupes.")
      : next ? matchHTML(next, byId) : emptyHTML("Phase de groupes terminée — place aux coupes.");
    U.$("h-last").innerHTML = last ? matchHTML(last, byId) : emptyHTML("Aucun match joué pour l'instant.");

    /* 3. classement */
    U.$("h-groups").className = "hm-groups" + (drawn ? "" : " pots");
    U.$("h-groups").innerHTML = groupsHTML(s, byId);
    var allDone = drawn && s.matches.length && s.matches.every(function (m) { return m.status === "termine"; });
    U.$("h-key").innerHTML = drawn
      ? '<span class="k z-or">Coupe d\'Or</span><span class="k z-ar">Coupe d\'Argent</span><span class="k z-out">Éliminé</span>' +
        (allDone ? "" : '<span class="note">Positions provisoires</span>')
      : '<span class="note">Tirage au sort à venir : une équipe de chaque chapeau dans chacun des 5 groupes.</span>';

    /* 4. chiffres clés */
    var pct = sum.totalMatches ? Math.round(sum.played / sum.totalMatches * 100) : 0;
    var FI = { "Matchs joués": "calendar", "Buts marqués": "ball", "Meilleur bilan": "crown", "Dernière mise à jour": "refresh" };
    function fig(label, value, sub, extra) {
      return '<div class="hm-fig"><dt>' + I(FI[label] || "info", 16) + label + "</dt><dd><span class=\"v\">" + value + "</span>" +
        (sub ? '<span class="s">' + sub + "</span>" : "") + (extra || "") + "</dd></div>";
    }
    U.$("h-figures").innerHTML =
      fig("Matchs joués", sum.played + '<small> / ' + (sum.totalMatches || 75) + "</small>", "phase de groupes",
        '<span class="hm-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>') +
      fig("Buts marqués", sum.goals, sum.played ? String(sum.avgDiff).replace(".", ",") + " par match" : "—") +
      fig("Meilleur bilan", sum.played ? sum.leader.row.pts + "<small> pts</small>" : "—",
        sum.played ? esc(sum.leader.team.name) : "en attente du premier match") +
      fig("Dernière mise à jour", s.meta.updatedAt ? U.fmtDateTime(s.meta.updatedAt).replace(" ", " · ") : "—", "");
  }

  render(Store.get());
  Store.onChange(render);
})();
