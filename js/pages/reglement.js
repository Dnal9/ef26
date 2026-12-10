/* WINTER CUP — js/pages/reglement.js : règlement (récompenses + dates limites en direct) */
(function () {
  "use strict";
  C.navbar("reglement.html");
  C.loader();
  Store.init();

  function render(s) {
    U.$("rg-prize-or").textContent = WC.prizes.or;
    U.$("rg-prize-ar").textContent = WC.prizes.argent;
    var now = Date.now(), cur = WC.currentPhase(s, now);
    U.$("rg-deadlines").innerHTML = WC.deadlinesOf(s).map(function (d) {
      var past = d.ts < now, isCur = cur && cur.key === d.key;
      return '<li class="' + (isCur ? "cur" : past ? "past" : "") + '">' +
        '<span class="k">' + d.key.replace("R", "T") + "</span>" +
        '<span class="lb">' + d.label + "</span>" +
        '<span class="dt">' + WC.fmtDeadline(d.ts) + "</span>" +
        '<span class="cd">' + (isCur ? WC.countdown(d.ts, now) : past ? "terminé" : "") + "</span></li>";
    }).join("");
  }
  render(Store.get());
  Store.onChange(render);
  setInterval(function () { render(Store.get()); }, 30000);
})();
