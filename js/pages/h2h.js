/* ============================================================
   WINTER CUP — js/pages/h2h.js : face-à-face entre deux joueurs
   Winter Cup (données en direct) + Final Chapter (archive, lecture seule).
   ============================================================ */
(function () {
  "use strict";
  C.navbar("face-a-face.html");
  C.loader();
  Store.init();

  var esc = U.esc;
  var archive = null, archiveDone = false;
  var selA = U.$("h2h-a"), selB = U.$("h2h-b");
  var qs = new URLSearchParams(location.search);

  function fillSelects(s) {
    var opts = '<option value="">Choisir un joueur…</option>' + s.teams.slice()
      .sort(function (a, b) { return a.name.localeCompare(b.name, "fr", { sensitivity: "base" }); })
      .map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + "</option>"; }).join("");
    var a = selA.value || qs.get("a") || "", b = selB.value || qs.get("b") || "";
    selA.innerHTML = opts; selB.innerHTML = opts;
    selA.value = a; selB.value = b;
  }

  function rowsFor(teamsA, teamsB, matches, edition) {
    /* teamsA/teamsB : ids dans l'édition concernée */
    return matches.filter(function (m) {
      return m.status === "termine" &&
        ((m.homeId === teamsA && m.awayId === teamsB) || (m.homeId === teamsB && m.awayId === teamsA));
    }).map(function (m) {
      var aHome = m.homeId === teamsA;
      return { ed: edition, j: m.journee, group: m.group, ga: aHome ? m.scoreHome : m.scoreAway, gb: aHome ? m.scoreAway : m.scoreHome };
    });
  }

  function render() {
    var s = Store.get();
    var out = U.$("h2h-out");
    var ia = selA.value === "" ? null : +selA.value, ib = selB.value === "" ? null : +selB.value;
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    if (ia == null || ib == null || !byId[ia] || !byId[ib]) {
      out.innerHTML = '<p class="px-empty">Sélectionne deux joueurs.</p>'; return;
    }
    if (ia === ib) { out.innerHTML = '<p class="px-empty">Choisis deux joueurs différents.</p>'; return; }
    var A = byId[ia], B = byId[ib];
    history.replaceState(null, "", "?a=" + ia + "&b=" + ib);

    var rows = rowsFor(ia, ib, s.matches, "Winter Cup");
    var stA = null, stB = null;
    if (archive) {
      var fcBy = {}; archive.teams.forEach(function (t) { fcBy[WC.normName(t.name)] = t; });
      var fa = fcBy[WC.normName(A.name)], fb = fcBy[WC.normName(B.name)];
      if (fa && fb) rows = rows.concat(rowsFor(fa.id, fb.id, archive.matches, "Final Chapter"));
      var stages = ARCHIVE.fcStages(archive);
      stA = stages[WC.normName(A.name)]; stB = stages[WC.normName(B.name)];
    }

    var w = 0, d = 0, l = 0, gfa = 0, gfb = 0;
    rows.forEach(function (r) { gfa += r.ga; gfb += r.gb; if (r.ga > r.gb) w++; else if (r.ga < r.gb) l++; else d++; });
    var total = rows.length;
    function pct(n) { return total ? Math.round(n / total * 100) : 0; }
    function side(t, st, cls) {
      return '<div class="h2h-side ' + cls + '">' + C.logoSVG(t, 64) +
        '<p class="nm">' + esc(t.name) + "</p>" +
        '<p class="mt">' + (t.group ? "Groupe " + t.group + " · " : "") + "PE " + t.pe + "</p>" +
        '<p class="mt">Final Chapter : ' + (st ? ARCHIVE.LABEL[st.stage] + (st.rank ? " (" + st.rank + "ᵉ)" : "") : archive ? "n'a pas participé" : "—") + "</p></div>";
    }

    out.innerHTML =
      '<section class="h2h-board">' + side(A, stA, "a") +
      '<div class="h2h-mid"><p class="big"><b>' + w + '</b><i>–</i><span>' + d + '</span><i>–</i><b>' + l + "</b></p>" +
      '<p class="leg">victoires · nuls · victoires</p>' +
      '<div class="h2h-bar" aria-hidden="true"><i class="a" style="width:' + pct(w) + '%"></i><i class="d" style="width:' + pct(d) + '%"></i><i class="b" style="width:' + pct(l) + '%"></i></div>' +
      '<p class="gl">' + total + " match" + (total > 1 ? "s" : "") + " · buts " + gfa + " – " + gfb + "</p></div>" +
      side(B, stB, "b") + "</section>" +
      '<h2 class="px-h2" style="margin-top:28px"><span class="num">' + total + '</span>Historique</h2>' +
      (total ? '<div class="px-card flush"><ul class="h2h-list">' + rows.map(function (r) {
        var res = r.ga > r.gb ? "w" : r.ga < r.gb ? "l" : "d";
        return '<li class="' + res + '"><span class="ed">' + r.ed + "</span>" +
          '<span class="ph">' + (r.group ? "Groupe " + r.group + " · " : "") + "J" + r.j + "</span>" +
          '<span class="sc"><span class="na">' + esc(A.name) + "</span><b>" + r.ga + " – " + r.gb + '</b><span class="nb">' + esc(B.name) + "</span></span></li>";
      }).join("") + "</ul></div>"
        : '<p class="px-empty">Ces deux joueurs ne se sont encore jamais affrontés' +
          (archiveDone ? "" : " (chargement de l'archive…)") + ".</p>");
  }

  selA.addEventListener("change", render);
  selB.addEventListener("change", render);
  U.$("h2h-swap").addEventListener("click", function () { var t = selA.value; selA.value = selB.value; selB.value = t; render(); });

  fillSelects(Store.get()); render();
  Store.onChange(function (s) { fillSelects(s); render(); });
  ARCHIVE.load(function (data) { archive = data; archiveDone = true; render(); });
})();
