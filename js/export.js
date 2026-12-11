/* ============================================================
   WINTER CUP — js/export.js : exports PNG / PDF (depuis l'admin)
   Construit une "feuille" propre (titre + date + contenu) hors écran,
   puis la rend en image via html2canvas, et en PDF via jsPDF.
   Dépendances (chargées dans admin.html) : html2canvas, jspdf.
   ============================================================ */
(function () {
  "use strict";
  var esc = U.esc;

  function exInitials(name){
    var p=String(name).trim().split(/\s+/).filter(Boolean);
    var v=p.length>=2 ? p[0][0]+p[1][0] : String(name).slice(0,2);
    return (v||"EF").toUpperCase();
  }
  function exBadge(team, size){
    size = size||22;
    var c = C.teamColors(team);
    return '<span class="xl-logo" style="width:'+size+'px;height:'+size+'px;line-height:'+size+'px;'+
      'font-size:'+Math.round(size*0.42)+'px;background:linear-gradient(180deg,'+c.light+','+c.dark+')">'+
      esc(exInitials(team.name))+'</span>';
  }


  /* ---------- helpers de contenu ---------- */
  function medalRows(s) {
    var ranked = Logic.sortTable(Logic.computeTable(s.teams, s.matches));
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    return { ranked: ranked, byId: byId };
  }

  function viewClassement(s, only) {
    var d = medalRows(s);
    var q = Logic.qualification(s.teams, s.matches);
    var ZC = { or: "#d0a83e", argent: "#c8d3e0", out: "#7a4a44" };
    var blocks = (only ? [only] : Logic.GROUPS).map(function (g) {
      var rows = q.groups[g].map(function (r, i) {
        var t = d.byId[r.id], z = Logic.zoneOf(q, r.id);
        return '<tr>' +
          '<td class="pos" style="border-left:4px solid ' + ZC[z] + '">' + (i + 1) + '</td>' +
          '<td class="tm">' + exBadge(t, 20) + '<span>' + esc(t.name) + '</span></td>' +
          '<td>' + r.j + '</td><td>' + r.g + '</td><td>' + r.n + '</td><td>' + r.p + '</td>' +
          '<td>' + (r.diff > 0 ? "+" : "") + r.diff + '</td>' +
          '<td class="pts">' + r.pts + '</td></tr>';
      }).join("");
      return '<div class="xg-box"><div class="xg-h">Groupe ' + g + '</div><table class="xt"><thead><tr>' +
        '<th>#</th><th style="text-align:left">Équipe</th><th>J</th><th>V</th><th>N</th><th>D</th><th>Diff</th><th>Pts</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    }).join("");
    return '<div class="xg-grid' + (only ? " one" : "") + '">' + blocks + '</div>' +
      '<div class="xlegend"><span style="color:#d0a83e">■</span> Coupe d\'Or &nbsp; ' +
      '<span style="color:#c8d3e0">■</span> Coupe d\'Argent &nbsp; ' +
      '<span style="color:#7a4a44">■</span> éliminé</div>';
  }

  function viewPots(s) {
    if (!Logic.isDrawn(s)) {
      var pc = [1, 2, 3, 4, 5, 6].map(function (p) {
        return '<div class="xp-col"><div class="xp-h">Chapeau ' + p + '</div>' +
          s.teams.filter(function (t) { return t.pot === p; }).sort(function (a, b) { return b.pe - a.pe; }).map(function (t) {
            return '<div class="xp-row">' + exBadge(t, 20) + '<span class="xp-n">' + esc(t.name) + '</span><span class="xp-pe">' + t.pe + '</span></div>';
          }).join("") + '</div>';
      }).join("");
      return '<div class="xp-grid" style="grid-template-columns:repeat(6,1fr)">' + pc + '</div>';
    }
    var cols = Logic.GROUPS.map(function (g) {
      var items = s.teams.filter(function (t) { return t.group === g; })
        .sort(function (a, b) { return a.pot - b.pot; }).map(function (t) {
          return '<div class="xp-row">' + exBadge(t, 20) + '<span class="xp-n">' + esc(t.name) + '</span>' +
            '<span class="xp-pe">' + t.pe + '</span></div>';
        }).join("");
      return '<div class="xp-col"><div class="xp-h">Groupe ' + g + '</div>' + items + '</div>';
    }).join("");
    return '<div class="xp-grid" style="grid-template-columns:repeat(5,1fr)">' + cols + '</div>';
  }

  function viewStats(s) {
    var table = Logic.computeTable(s.teams, s.matches);
    var sum = Logic.summary(s.teams, s.matches, table);
    function card(ico, lab, val, sub) {
      return '<div class="xs-card">' + (ico ? '<div class="xs-ico">' + ico + '</div>' : "") +
        '<div class="xs-lab">' + lab + '</div><div class="xs-val">' + val + '</div>' +
        '<div class="xs-sub">' + esc(sub) + '</div></div>';
    }
    return '<div class="xs-grid">' +
      card("", "Meilleur bilan", sum.leader.row.pts + " pts", sum.leader.team.name) +
      card("", "Meilleure attaque", sum.attack.row.bp + " buts", sum.attack.team.name) +
      card("", "Meilleure défense", sum.defense.row.bc + " enc.", sum.defense.team.name) +
      card("", "Plus de victoires", sum.mostWins.row.g, sum.mostWins.team.name) +
      card("", "Plus de défaites", sum.mostLoss.row.p, sum.mostLoss.team.name) +
      card("", "Total de buts", sum.goals, "toutes journées") +
      card("", "Matchs joués", sum.played + " / " + sum.totalMatches, "phase de groupes") +
      card("", "Buts / match", sum.avgDiff, "moyenne") +
      '</div>';
  }

  function viewMatchs(s, only) {
    only = only ? parseInt(only, 10) : 0;
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var html = "";
    for (var j = only || 1; j <= (only || Logic.NDAYS); j++) {
      var list = s.matches.filter(function (m) { return m.journee === j; })
        .sort(function (a, b) { return (a.group || "").localeCompare(b.group || "") || a.id - b.id; });
      if (!list.length) continue;
      html += '<div class="xm-day"><div class="xm-dh">Journée ' + j + '</div><div class="xm-list">' +
        list.map(function (m) {
          var done = m.status === "termine";
          var sc = done ? (m.scoreHome + " – " + m.scoreAway) : "à venir";
          return '<div class="xm-row"><span class="xm-g">' + (m.group || "") + '</span><span class="xm-h">' + esc(byId[m.homeId].name) + '</span>' +
            '<span class="xm-s ' + (done ? "d" : "") + '">' + sc + '</span>' +
            '<span class="xm-a">' + esc(byId[m.awayId].name) + '</span></div>';
        }).join("") + '</div></div>';
    }
    return '<div class="xm-grid' + (only ? " one" : "") + '">' + html + '</div>';
  }

  function viewBracket(s) {
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var bk = Logic.brackets(s.teams, s.matches, s.bracket);
    function nm(id) { return id == null ? "—" : esc(byId[id].name); }
    function tie(t) {
      var w = t.res.winner;
      function line(k) {
        var id = t.pair[k], win = w === id && id != null;
        var sc = t.res.agg ? t.res.agg[k] : t.res.l1 ? t.res.l1[k] : null;
        return '<div class="xb-slot' + (win ? " w" : "") + '"><span class="xb-seed">' + esc(t.seeds[k] || "") + '</span>' + nm(id) +
          (sc != null ? '<b style="margin-left:auto;padding-left:8px">' + sc + (t.res.gg && k === 0 ? "" : "") + '</b>' : "") + '</div>';
      }
      return '<div class="xb-tie">' + line(0) + line(1) + '</div>';
    }
    function cup(title, b, icon) {
      return '<div class="xg-h" style="margin:6px 0 8px">' + title + '</div><div class="xb-grid">' +
        b.rounds.map(function (r, i) {
          var last = i === b.rounds.length - 1;
          return '<div class="xb-col"><div class="xb-h">' + r.title + '</div>' + r.ties.map(tie).join("") +
            (last ? '<div class="xb-champ">' + icon + ' ' + nm(b.champion) + '</div>' : "") + '</div>';
        }).join("") + '</div>';
    }
    return cup("Coupe d\'Or", bk.or, "Champion :") + '<div style="height:18px"></div>' + cup("Coupe d\'Argent", bk.argent, "Vainqueur :");
  }

  var VIEWS = {
    classement: { title: "Classements des groupes", w: 980, fn: viewClassement },
    pots:       { title: "Les 5 groupes", w: 980, fn: viewPots },
    stats:      { title: "Statistiques", w: 760, fn: viewStats },
    matchs:     { title: "Calendrier", w: 900, fn: viewMatchs },
    bracket:    { title: "Coupes Or et Argent", w: 980, fn: viewBracket },
    groupe:     { title: function (p) { return "Groupe " + p; }, w: 620, fn: viewClassement },
    journee:    { title: function (p) { return "Journée " + p + " · résultats"; }, w: 640, fn: viewMatchs }
  };

  /* ---------- feuille propre (hors écran) ---------- */
  function buildSheet(key, param) {
    var v = VIEWS[key]; var s = Store.get();
    var title = typeof v.title === "function" ? v.title(param) : v.title;
    var sheet = document.createElement("div");
    sheet.className = "xsheet";
    sheet.style.width = v.w + "px";
    var date = new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
    sheet.innerHTML =
      '<div class="xhead">' +
        '<img src="assets/icons/logo-200.png" width="44" height="50" alt="">' +
        '<div class="xtitles"><div class="xkick">Winter Cup · 3ᵉ édition</div>' +
        '<div class="xh1">' + title + '</div></div>' +
        '<div class="xdate">' + date + '</div></div>' +
        v.fn(s, param) +
      '<div class="xfoot">Winter Cup · 3ᵉ édition — dnal9.github.io/ef26</div>';
    document.body.appendChild(sheet);
    return sheet;
  }

  function withSheet(key, cb, param) {
    var sheet = buildSheet(key, param);
    // laisser le temps aux polices / logos de se poser
    var go = function () {
      html2canvas(sheet, { backgroundColor: "#0A1020", scale: 2, useCORS: true, logging: false })
        .then(function (canvas) { cb(canvas); })
        .catch(function (e) { U.toast("Export impossible — réessaie"); console.error("[Winter Cup export]", e); })
        .then(function () { if (sheet.parentNode) sheet.parentNode.removeChild(sheet); });
    };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(go, 120); });
    else setTimeout(go, 250);
  }

  function exportPNG(key) {
    if (!window.html2canvas) { U.toast("Librairie image non chargée"); return; }
    U.toast("Génération de l'image…");
    withSheet(key, function (canvas) {
      canvas.toBlob(function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url; a.download = "WinterCup-" + key + ".png"; a.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      }, "image/png");
    });
  }

  function exportPDF(key) {
    if (!window.html2canvas || !window.jspdf) { U.toast("Librairie PDF non chargée"); return; }
    U.toast("Génération du PDF…");
    withSheet(key, function (canvas) {
      var jsPDF = window.jspdf.jsPDF;
      var portrait = canvas.height >= canvas.width;
      var pdf = new jsPDF({ orientation: portrait ? "p" : "l", unit: "pt", format: "a4" });
      var pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
      var margin = 24;
      var iw = pw - margin * 2;
      var ih = iw * canvas.height / canvas.width;
      var img = canvas.toDataURL("image/png");
      if (ih <= ph - margin * 2) {
        pdf.addImage(img, "PNG", margin, margin, iw, ih);
      } else {
        // plusieurs pages si trop long
        var sliceH = (ph - margin * 2) * canvas.width / iw;
        var y = 0, page = 0;
        while (y < canvas.height) {
          var cv = document.createElement("canvas");
          cv.width = canvas.width; cv.height = Math.min(sliceH, canvas.height - y);
          cv.getContext("2d").drawImage(canvas, 0, y, canvas.width, cv.height, 0, 0, canvas.width, cv.height);
          if (page > 0) pdf.addPage();
          pdf.addImage(cv.toDataURL("image/png"), "PNG", margin, margin, iw, iw * cv.height / canvas.width);
          y += sliceH; page++;
        }
      }
      pdf.save("WinterCup-" + key + ".pdf");
    });
  }

  /* ---------- partage public (Web Share → WhatsApp, sinon téléchargement) ---------- */
  var H2C = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
  function needH2C(cb) {
    if (window.html2canvas) return cb();
    var sc = document.createElement("script");
    sc.src = H2C; sc.onload = cb;
    sc.onerror = function () { U.toast("Impossible de charger l'outil d'image"); };
    document.head.appendChild(sc);
  }
  function share(key, param) {
    U.toast("Préparation de l'image…");
    needH2C(function () {
      withSheet(key, function (canvas) {
        canvas.toBlob(function (blob) {
          var name = "WinterCup-" + key + (param ? "-" + param : "") + ".png";
          var file = null;
          try { file = new File([blob], name, { type: "image/png" }); } catch (e) {}
          if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], title: "Winter Cup", text: "Winter Cup · dnal9.github.io/ef26" })
              .catch(function () {});
          } else {
            var url = URL.createObjectURL(blob), a = document.createElement("a");
            a.href = url; a.download = name; a.click();
            setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
            U.toast("Image téléchargée — envoie-la sur WhatsApp");
          }
        }, "image/png");
      }, param);
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-share]"); if (!b) return;
    e.preventDefault();
    share(b.dataset.share, b.dataset.p);
  });

  window.EX = { png: exportPNG, pdf: exportPDF, share: share, VIEWS: VIEWS };
})();
