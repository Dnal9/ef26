/* ============================================================
   WINTER CUP — js/archive.js : lecture des éditions passées
   Lit le nœud Firebase "tournament" (Final Chapter) en LECTURE
   SEULE, et calcule le parcours de chaque joueur.
   ============================================================ */
(function () {
  "use strict";

  var cache = null;

  /* charge l'archive une seule fois ; cb(data|null) */
  function load(cb) {
    if (cache) return cb(cache);
    try {
      if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) return cb(null);
      firebase.database(firebase.app()).ref("tournament").once("value").then(function (snap) {
        var v = snap.val();
        if (v) {
          v.teams = (v.teams || []).filter(Boolean);
          v.teams.forEach(function (t) { t.name = WC.cleanName(t.name); });
          v.matches = (v.matches || []).filter(Boolean);
          v.bracket = v.bracket || { winners: {} };
          v.bracket.winners = v.bracket.winners || {};
        }
        cache = v || null; cb(cache);
      }).catch(function () { cb(null); });
    } catch (e) { cb(null); }
  }

  /* parcours au Final Chapter : championnat (28) → barrages (5–12) →
     quarts (top 4 + vainqueurs des barrages) → demies → finale        */
  var ORDER = ["champion", "finale", "demi", "quart", "barrage", "groupe"];
  var LABEL = { champion: "Champion", finale: "Finaliste", demi: "Demi-finale", quart: "Quart de finale",
                barrage: "Barrages", groupe: "Phase de championnat" };

  function fcStages(data) {
    var out = {};
    if (!data) return out;
    var W = data.bracket.winners || {};
    var ranked = Logic.sortTable(Logic.computeTable(data.teams, data.matches));
    var byId = {}; data.teams.forEach(function (t) { byId[t.id] = t; });
    function set(id, st) {
      if (id == null || !byId[id]) return;
      var k = WC.normName(byId[id].name);
      var cur = out[k];
      if (!cur) out[k] = { name: byId[id].name, stage: st, id: id };
      else if (ORDER.indexOf(st) < ORDER.indexOf(cur.stage)) cur.stage = st;
    }
    ranked.forEach(function (r, i) {
      set(r.id, "groupe");
      if (i >= 4 && i < 12) set(r.id, "barrage");
      if (i < 4) set(r.id, "quart");
      out[WC.normName(byId[r.id].name)].rank = i + 1;
    });
    ["BA", "BB", "BC", "BD"].forEach(function (k) { set(W[k], "quart"); });
    ["QF1", "QF2", "QF3", "QF4"].forEach(function (k) { set(W[k], "demi"); });
    ["SF1", "SF2"].forEach(function (k) { set(W[k], "finale"); });
    set(W.FIN, "champion");
    return out;
  }

  window.ARCHIVE = { load: load, fcStages: fcStages, LABEL: LABEL, ORDER: ORDER };
})();
