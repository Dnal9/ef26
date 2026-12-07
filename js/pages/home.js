/* ============================================================
   WINTER CUP — js/pages/home.js : page Accueil
   ============================================================ */
(function () {
  "use strict";

  C.navbar("index.html");
  C.loader();
  Store.init();

  // première visite : pots + calendrier
  var st = Store.get();

  function render(s) {
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var table = Logic.computeTable(s.teams, s.matches);
    var sum = Logic.summary(s.teams, s.matches, table);

    /* prochain match / dernier résultat */
    var next = Logic.nextMatch(s.matches);
    var last = Logic.lastResult(s.matches);
    U.$("h-next").innerHTML = next
      ? C.matchCard(next, byId)
      : '<div class="duo-empty">Phase de groupes terminée — place aux coupes Or et Argent !</div>';
    U.$("h-last").innerHTML = last
      ? C.matchCard(last, byId)
      : '<div class="duo-empty">Aucun match joué pour l\'instant.</div>';

    /* leaders des 5 groupes */
    var q = Logic.qualification(s.teams, s.matches);
    U.$("h-leaders").innerHTML = Logic.GROUPS.map(function (g) {
      var r = q.groups[g][0]; if (!r) return "";
      return '<div class="ld"><div class="ld-g">Groupe <b>' + g + "</b></div>" +
        C.teamBadge(byId[r.id]) +
        '<div class="ld-pts">' + r.pts + ' pts</div>' +
        '<div class="ld-sub">' + r.g + "V · " + r.n + "N · " + r.p + "D" +
        (r.diff ? " · " + (r.diff > 0 ? "+" : "") + r.diff : "") + "</div></div>";
    }).join("");

    /* leader + chiffres clés */
    U.$("h-stats").innerHTML =
      C.statCard({ ico: "👑", lab: "Meilleur bilan", val: sum.leader.row.pts + " pts", sub: U.esc(sum.leader.team.name), gold: true }) +
      C.statCard({ cls: "teal", ico: "📅", lab: "Matchs joués", val: sum.played + " / " + sum.totalMatches, sub: "phase de groupes" }) +
      C.statCard({ cls: "green", ico: "⚽", lab: "Buts marqués", val: sum.goals, sub: sum.avgDiff + " but(s) / match" }) +
      C.statCard({ ico: "🔄", lab: "Mise à jour", val: "", sub: U.fmtDateTime(s.meta.updatedAt) });
  }

  render(Store.get());
  Store.onChange(render);
})();
