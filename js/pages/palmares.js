/* ============================================================
   WINTER CUP — js/pages/palmares.js : champions + classement cumulé
   ============================================================ */
(function () {
  "use strict";
  C.navbar("palmares.html");
  C.loader();
  Store.init();

  var esc = U.esc, P = WC.points;
  var archive = null, archiveDone = false;

  /* parcours Winter Cup (compté seulement une fois la phase de groupes finie) */
  function wcStages(s) {
    var out = {};
    var done = s.matches.length && s.matches.every(function (m) { return m.status === "termine"; });
    if (!Logic.isDrawn(s) || !done) return { stages: out, final: false };
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var bk = Logic.brackets(s.teams, s.matches, s.bracket.winners);
    function put(id, stage, pts) {
      if (id == null) return;
      var k = WC.normName(byId[id].name), cur = out[k];
      if (!cur || pts > cur.pts) out[k] = { name: byId[id].name, stage: stage, pts: pts };
    }
    var names = ["huitieme", "quart", "demi", "finale"];
    bk.or.rounds.forEach(function (r, i) { r.ties.forEach(function (t) { put(t.pair[0], names[i], P[names[i]]); put(t.pair[1], names[i], P[names[i]]); }); });
    put(bk.or.champion, "champion", P.champion);
    bk.argent.rounds[0].ties.forEach(function (t) { put(t.pair[0], "argent", P.argent); put(t.pair[1], "argent", P.argent); });
    put(bk.argent.champion, "argentVainqueur", P.argentVainqueur);
    return { stages: out, final: true, champion: bk.or.champion != null ? byId[bk.or.champion].name : null,
             argent: bk.argent.champion != null ? byId[bk.argent.champion].name : null };
  }

  var LBL = { champion: "Champion", finale: "Finaliste", demi: "Demi-finale", quart: "Quart de finale",
    huitieme: "8ᵉ de finale (Or)", barrage: "Barrages", groupe: "Championnat",
    argentVainqueur: "Vainqueur Coupe d'Argent", argent: "Coupe d'Argent" };

  function render() {
    var s = Store.get();
    var fc = archive ? ARCHIVE.fcStages(archive) : {};
    var wc = wcStages(s);

    /* ---- éditions ---- */
    var fcList = Object.keys(fc).map(function (k) { return fc[k]; });
    function who(st) { return fcList.filter(function (x) { return x.stage === st; }).map(function (x) { return esc(x.name); }); }
    U.$("pm-eds").innerHTML = WC.editions.map(function (e) {
      var body = "";
      if (e.current) {
        var drawn = Logic.isDrawn(s);
        body = wc.champion
          ? '<p class="champ">' + I("trophy", 18) + " " + esc(wc.champion) + "</p>" + (wc.argent ? '<p class="sub">Coupe d\'Argent : ' + esc(wc.argent) + "</p>" : "")
          : '<p class="live"><span class="dot"></span>' + (drawn ? "En cours" : "Tirage au sort à venir") + "</p>" +
            '<p class="sub">Coupe d\'Or : ' + esc(WC.prizes.or) + " · Coupe d'Argent : " + esc(WC.prizes.argent) + "</p>";
      } else if (e.path === "tournament") {
        body = archive
          ? '<p class="champ">' + I("trophy", 18) + " " + (who("champion")[0] || "—") + "</p>" +
            '<p class="sub">Finaliste : ' + (who("finale").join(", ") || "—") + "</p>" +
            '<p class="sub">Demi-finales : ' + (who("demi").join(", ") || "—") + "</p>"
          : '<p class="sub">' + (archiveDone ? "Archive indisponible" : "Chargement…") + "</p>";
      } else {
        body = e.champion
          ? '<p class="champ">' + I("trophy", 18) + " " + esc(e.champion) + "</p>" +
            (e.demi && e.demi.length ? '<p class="sub">Dernier carré : ' + e.demi.map(esc).join(", ") + "</p>" : "") +
            (e.note ? '<p class="sub dim">' + esc(e.note) + "</p>" : "")
          : '<p class="sub">' + esc(e.note || "") + "</p>";
      }
      return '<article class="pm-ed' + (e.current ? " current" : "") + '">' +
        '<p class="n">' + e.n + (e.n === 1 ? "ʳᵉ" : "ᵉ") + " édition</p>" +
        '<h3>' + esc(e.name) + "</h3>" + (e.when ? '<p class="when">' + esc(e.when) + "</p>" : "") + body +
        (e.url ? '<a class="pm-link" href="' + e.url + '">Voir l\'archive →</a>' : "") +
        (e.current ? '<a class="pm-link" href="eliminatoires.html">Voir les coupes →</a>' : "") + "</article>";
    }).join("");

    /* ---- classement cumulé ---- */
    var all = {};
    function add(k, name, stage, pts, ed) {
      var p = all[k] || (all[k] = { name: name, pts: 0, eds: 0, titles: 0, finals: 0, best: null, bestPts: -1 });
      p.name = name; p.pts += pts; p.eds++;
      if (stage === "champion") p.titles++;
      if (stage === "champion" || stage === "finale") p.finals++;
      if (pts > p.bestPts) { p.bestPts = pts; p.best = LBL[stage] + " (" + ed + ")"; }
    }
    WC.editions.forEach(function (e) {
      if (e.path || !e.champion) return;            // éditions sans archive Firebase
      add(WC.normName(e.champion), e.champion, "champion", P.champion, e.n + "ʳᵉ");
      (e.demi || []).forEach(function (n) { add(WC.normName(n), n, "demi", P.demi, e.n + "ʳᵉ"); });
    });
    Object.keys(fc).forEach(function (k) { var x = fc[k]; add(k, x.name, x.stage, P[x.stage] || 0, "FC"); });
    Object.keys(wc.stages).forEach(function (k) { var x = wc.stages[k]; add(k, x.name, x.stage, x.pts, "WC"); });
    var list = Object.keys(all).map(function (k) { return all[k]; })
      .sort(function (a, b) { return b.pts - a.pts || b.titles - a.titles || b.finals - a.finals || a.name.localeCompare(b.name); });

    U.$("pm-scale").innerHTML = "Barème : champion " + P.champion + " pts · finaliste " + P.finale + " · demi-finale " + P.demi +
      " · quart " + P.quart + " · 8ᵉ (Or) " + P.huitieme + " · barrages " + P.barrage +
      " · Coupe d'Argent " + P.argent + " (vainqueur " + P.argentVainqueur + "). " +
      (wc.final ? "" : "La Winter Cup sera comptée à la fin de la phase de groupes.");
    U.$("pm-table").innerHTML = list.length
      ? "<thead><tr><th>#</th><th class=\"l\">Joueur</th><th>Titres</th><th>Finales</th><th>Éd.</th><th class=\"l hide-m\">Meilleur résultat</th><th>Pts</th></tr></thead><tbody>" +
        list.map(function (p, i) {
          return '<tr class="' + (i < 3 ? "top" : "") + '"><td class="pos">' + (i + 1) + '</td><td class="l nm">' + esc(p.name) + "</td>" +
            "<td>" + (p.titles ? '<span class="tt">' + p.titles + "</span>" : "0") + "</td><td>" + p.finals + "</td><td>" + p.eds + "</td>" +
            '<td class="l hide-m bs">' + esc(p.best || "—") + '</td><td class="pt">' + p.pts + "</td></tr>";
        }).join("") + "</tbody>"
      : '<tbody><tr><td class="px-empty">' + (archiveDone ? "Aucune donnée pour l'instant." : "Chargement de l'archive…") + "</td></tr></tbody>";
  }

  render();
  Store.onChange(render);
  ARCHIVE.load(function (data) { archive = data; archiveDone = true; render(); });
})();
