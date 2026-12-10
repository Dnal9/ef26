/* ============================================================
   WINTER CUP — js/pages/matchs.js : calendrier (façon Flashscore)
   Onglets par journée + filtre par groupe + Terminés / À venir.
   ============================================================ */
(function () {
  "use strict";

  C.navbar("matchs.html");
  C.loader();
  Store.init();

  var st = Store.get();

  /* ---------- état local ---------- */
  var day = 0;        // 0 = toutes les journées, sinon 1..5
  var filter = "all"; // all | done | next
  var grp = "all";    // all | A..E

  /* ---------- rendu ---------- */
  function render(s) {
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var done = s.matches.filter(function (m) { return m.status === "termine"; });

    /* résumé */
    U.$("mx-summary").innerHTML =
      C.statCard({ ico: I("calendar"), lab: "Matchs joués", val: done.length + " / " + s.matches.length, sub: "phase de groupes", gold: true }) +
      C.statCard({ cls: "teal", ico: I("clock"), lab: "Matchs restants", val: s.matches.length - done.length, sub: "avant les coupes Or et Argent" }) +
      C.statCard({ cls: "green", ico: I("ball"), lab: "Buts marqués", val: done.reduce(function (n, m) { return n + m.scoreHome + m.scoreAway; }, 0), sub: "toutes journées" });

    /* onglets journées (avec progression x/10) */
    var tabs = '<button class="mx-tab' + (day === 0 ? " active" : "") + '" data-day="0">Toutes</button>';
    var inGrp = function (m) { return grp === "all" || m.group === grp; };
    for (var j = 1; j <= Logic.NDAYS; j++) {
      var dj = s.matches.filter(function (m) { return m.journee === j && inGrp(m); });
      var dd = dj.filter(function (m) { return m.status === "termine"; }).length;
      tabs += '<button class="mx-tab' + (day === j ? " active" : "") + '" data-day="' + j + '">J' + j +
        '<span class="n">' + dd + "/" + dj.length + "</span></button>";
    }
    U.$("mx-tabs").innerHTML = tabs;

    /* filtres statut */
    U.$("mx-filters").innerHTML =
      '<button class="mx-chip' + (filter === "all"  ? " active" : "") + '" data-f="all">Tous</button>' +
      '<button class="mx-chip' + (filter === "done" ? " active" : "") + '" data-f="done">Terminés</button>' +
      '<button class="mx-chip' + (filter === "next" ? " active" : "") + '" data-f="next">À venir</button>' +
      '<span class="mx-sep"></span>' +
      '<button class="mx-chip' + (grp === "all" ? " active" : "") + '" data-g="all">Tous les groupes</button>' +
      Logic.GROUPS.map(function (g) {
        return '<button class="mx-chip' + (grp === g ? " active" : "") + '" data-g="' + g + '">Groupe ' + g + "</button>";
      }).join("");

    /* blocs journée */
    var days = day === 0 ? [1, 2, 3, 4, 5] : [day];
    var html = "";
    var DL = {}; WC.deadlinesOf(s).forEach(function (d) { DL[d.key] = d.ts; });
    days.forEach(function (j) {
      var all = s.matches.filter(function (m) { return m.journee === j && inGrp(m); });
      var dd = all.filter(function (m) { return m.status === "termine"; }).length;
      var list = all.filter(function (m) {
        if (filter === "done") return m.status === "termine";
        if (filter === "next") return m.status === "a_venir";
        return true;
      });
      var pct = all.length ? Math.round(dd / all.length * 100) : 0;
      html += '<section class="mx-day">' +
        '<div class="mx-day-head"><span class="dj">J' + j + "</span>" +
        '<span class="dt">Journée ' + j + "</span>" +
        (DL["J" + j] ? '<span class="dl' + (dd < all.length && DL["J" + j] < Date.now() ? " late" : "") + '">' +
          I("clock", 14) + " " + WC.fmtDeadline(DL["J" + j]) +
          (dd < all.length ? " · " + WC.countdown(DL["J" + j]) : "") + "</span>" : "") +
        '<span class="mx-bar"><i style="width:' + pct + '%"></i></span>' +
        '<span class="dp">' + dd + " / " + all.length + " joués</span>" +
        (dd ? '<button class="share-btn" data-share="journee" data-p="' + j + '" aria-label="Partager la journée ' + j + '">' + I("upload", 15) + "</button>" : "") +
        "</div>";
      if (list.length) {
        html += '<div class="mx-list">' + list.map(function (m) {
          return C.matchCard(m, byId, { small: true });
        }).join("") + "</div>";
      } else {
        html += '<div class="mx-empty">' +
          (filter === "done" ? "Aucun match terminé dans cette journée pour l'instant."
                             : "Aucun match à venir dans cette journée — tout est joué !") + "</div>";
      }
      html += "</section>";
    });
    U.$("mx-days").innerHTML = Logic.isDrawn(s) ? html :
      '<div class="draw-wait"><span class="dw-ico">' + I("dice", 28) + '</span><div><div class="dw-t">Tirage au sort à venir</div>' +
      '<div class="dw-s">Le calendrier des 5 journées sera généré automatiquement juste après le tirage des groupes.</div></div></div>';
  }

  /* ---------- interactions ---------- */
  U.$("mx-tabs").addEventListener("click", function (e) {
    var b = e.target.closest(".mx-tab"); if (!b) return;
    day = parseInt(b.dataset.day, 10);
    render(Store.get());
  });
  U.$("mx-filters").addEventListener("click", function (e) {
    var b = e.target.closest(".mx-chip"); if (!b) return;
    if (b.dataset.g) grp = b.dataset.g; else filter = b.dataset.f;
    render(Store.get());
  });

  /* ---------- init ---------- */
  render(Store.get());
  Store.onChange(render);
})();
