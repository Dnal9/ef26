/* ============================================================
   WINTER CUP — js/pages/classement.js : classements des 5 groupes
   + course aux places (4ᵉˢ et 5ᵉˢ) + probabilités de qualification.
   ============================================================ */
(function () {
  "use strict";

  C.navbar("classement.html");
  C.loader();
  Store.init();

  var query = "";
  var showOdds = false, oddsData = null;
  var prevPts = {};

  /* --- surlignage "mon équipe" : préférence d'affichage locale --- */
  var ME_KEY = "wc26_me";
  var meId = null;
  try { var mv = localStorage.getItem(ME_KEY); if (mv !== null) meId = parseInt(mv, 10); } catch (e) {}
  function setMe(id) {
    meId = (meId === id) ? null : id;
    try { meId === null ? localStorage.removeItem(ME_KEY) : localStorage.setItem(ME_KEY, meId); } catch (e) {}
    render(Store.get());
  }

  var ZCLS = { or: "zone-or", argent: "zone-ar", out: "zone-out" };

  function formeHTML(f) {
    if (!f.length) return '<span style="color:var(--dim)">—</span>';
    return '<span class="forme">' + f.slice(-5).map(function (x) {
      return '<i class="f' + x + '">' + x + "</i>";
    }).join("") + "</span>";
  }

  function oddsCell(pct, kind) {
    var col = kind === "d" ? "var(--gold)" : "var(--ice)";
    var txt = pct >= 100 ? I("check", 16) : pct <= 0 ? "—" : pct + "%";
    return '<div class="odds-cell"><span class="ov" style="color:' + (pct <= 0 ? "var(--dim)" : col) + '">' + txt + "</span>" +
      '<i class="ob"><b style="width:' + Math.max(0, Math.min(100, pct)) + '%;background:' + col + '"></b></i></div>';
  }

  var HEAD = "<thead><tr>" +
    '<th class="pos">#</th><th class="team l">Équipe</th><th data-col="j">J</th>' +
    '<th data-col="g">V</th><th data-col="n">N</th><th data-col="p">D</th>' +
    '<th data-col="bp">BP</th><th data-col="bc">BC</th><th class="diff">Diff</th>' +
    '<th class="pts">Pts</th><th data-col="forme">Forme</th>' +
    '<th class="odds-col">Or %</th><th class="odds-col">Qualif %</th></tr></thead>';

  function rowHTML(r, i, t, q) {
    var z = Logic.zoneOf(q, r.id);
    var changed = prevPts[r.id] !== undefined && prevPts[r.id] !== r.pts;
    prevPts[r.id] = r.pts;
    var hide = query && t.name.toLowerCase().indexOf(query) === -1;
    var cls = ZCLS[z] + (meId === r.id ? " me" : "") + (changed ? " updated" : "") + (hide ? " hide" : "");
    var odds = showOdds && oddsData && oddsData[r.id]
      ? '<td class="c-od odds-col">' + oddsCell(oddsData[r.id].or, "d") + "</td>" +
        '<td class="c-oq odds-col">' + oddsCell(oddsData[r.id].qualif, "q") + "</td>"
      : '<td class="c-od odds-col"></td><td class="c-oq odds-col"></td>';
    return '<tr class="' + cls + '" data-tid="' + r.id + '" title="' + Logic.ZONE_LABEL[z] + '">' +
      '<td class="pos">' + (i + 1) + "</td>" +
      '<td class="team l">' + C.teamBadge(t) + "</td>" +
      '<td class="c-j">' + r.j + "</td>" +
      '<td class="c-g">' + r.g + "</td>" +
      '<td class="c-n">' + r.n + "</td>" +
      '<td class="c-p">' + r.p + "</td>" +
      '<td class="c-bp">' + r.bp + "</td>" +
      '<td class="c-bc">' + r.bc + "</td>" +
      '<td class="diff' + (r.diff > 0 ? " plus" : r.diff < 0 ? " minus" : "") + '">' + (r.diff > 0 ? "+" : "") + r.diff + "</td>" +
      '<td class="pts">' + r.pts + "</td>" +
      '<td class="c-f">' + formeHTML(r.forme) + "</td>" + odds + "</tr>";
  }

  function render(s) {
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    if (!Logic.isDrawn(s)) {
      U.$("cl-groups").innerHTML = C.potsBoard(s.teams);
      U.$("cl-race").innerHTML = '<p class="hint">Disponible après le tirage.</p>';
      return;
    }
    var q = Logic.qualification(s.teams, s.matches);

    U.$("cl-groups").innerHTML = Logic.GROUPS.map(function (g) {
      var rows = q.groups[g];
      var played = s.matches.filter(function (m) { return m.group === g && m.status === "termine"; }).length;
      var total = s.matches.filter(function (m) { return m.group === g; }).length;
      var visible = rows.some(function (r) { return !query || byId[r.id].name.toLowerCase().indexOf(query) !== -1; });
      return '<section class="card cl-group"' + (visible ? "" : ' style="display:none"') + '>' +
        '<div class="cl-group-head"><span class="gl">' + g + '</span>' +
        '<span><div class="gt">Groupe ' + g + '</div><div class="gs">' + rows.length + ' équipes</div></span>' +
        '<span class="gp">' + played + " / " + total + " joués</span>" +
        '<button class="share-btn" data-share="groupe" data-p="' + g + '" aria-label="Partager le groupe ' + g + '">' + I("upload", 15) + "</button></div>" +
        '<div class="cl' + (showOdds ? " show-odds" : "") + '"><div class="scroll-x"><table>' + HEAD + "<tbody>" +
        rows.map(function (r, i) { return rowHTML(r, i, byId[r.id], q); }).join("") +
        "</tbody></table></div></div></section>";
    }).join("");

    /* course aux places */
    function raceCard(title, list, place) {
      return '<div class="card"><h3>' + title + "</h3>" + list.map(function (r, i) {
        var z = Logic.zoneOf(q, r.id);
        return '<div class="race-row ' + z + '"><span class="rk">' + (i + 1) + '</span>' +
          '<span class="grp">Gr. ' + byId[r.id].group + "</span>" +
          C.teamBadge(byId[r.id], { size: "sm" }) +
          '<span class="nums">' + (r.diff > 0 ? "+" : "") + r.diff + " · " + r.bp + " bp</span>" +
          '<span class="pts">' + r.pts + "</span>" +
          '<span class="zt">' + (z === "or" ? "Or" : z === "argent" ? "Argent" : "Éliminé") + "</span></div>";
      }).join("") + "</div>";
    }
    U.$("cl-race").innerHTML =
      raceCard("Les 4ᵉˢ — le meilleur va en Coupe d'Or", q.fourths) +
      raceCard("Les 5ᵉˢ — les 4 meilleurs vont en Coupe d'Argent", q.fifths);

    var n = s.teams.filter(function (t) { return !query || t.name.toLowerCase().indexOf(query) !== -1; }).length;
    U.$("cl-count").textContent = query ? n + " / 30 équipes" : "30 équipes · 5 groupes";
  }

  function computeOdds() {
    var s = Store.get();
    oddsData = Logic.qualificationOdds(s.teams, s.matches, { runs: 2000 });
  }

  function toggleOdds() {
    showOdds = !showOdds;
    var btn = U.$("cl-odds");
    if (showOdds) {
      U.toast("Calcul des probabilités…");
      setTimeout(function () {
        computeOdds();
        btn.classList.add("on");
        btn.innerHTML = I("dice", 18) + " Masquer les probabilités";
        U.$("cl-odds-note").style.display = "";
        render(Store.get());
      }, 30);
    } else {
      btn.classList.remove("on");
      btn.innerHTML = I("dice", 18) + " Probabilités de qualification";
      U.$("cl-odds-note").style.display = "none";
      render(Store.get());
    }
  }

  /* ---------- interactions ---------- */
  U.$("cl-q").addEventListener("input", function (e) {
    query = e.target.value.trim().toLowerCase();
    render(Store.get());
  });
  U.$("cl-odds").addEventListener("click", toggleOdds);
  U.$("cl-groups").addEventListener("click", function (e) {
    var cell = e.target.closest("td.pos"); if (!cell) return;
    var tr = cell.closest("tr"); if (!tr || !tr.dataset.tid) return;
    setMe(parseInt(tr.dataset.tid, 10));
  });

  /* ---------- init ---------- */
  render(Store.get());
  Store.onChange(function (s) {
    if (showOdds) computeOdds();
    render(s);
  });
})();
