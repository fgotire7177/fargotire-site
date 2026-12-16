// Quote form, tire size (Paul, Dec. 15, 2026): car and light truck choices must look like
// 225/65R17, LT275/65R18 or 35x12.50R20 (LT may also come last: 35x12.50R20LT). Semi, farm and
// other sizes (11R22.5, 295/75R22.5) come in too many shapes, so those choices take anything.
// If a "What do you need?" choice in partials/quote-form.njk is renamed or added, update
// carNeeds to match.
(function () {
  var carNeeds = ["All Season Tires", "All Weather Tires", "Winter Tires"];
  var metric = /^(P|LT)?\d{3}\/\d{2}R\d{2}$/; // P225/65R17 is fine too
  var inches = /^(LT)?\d{2}x\d{1,2}(\.\d{1,2})?R\d{2}(LT)?$/;
  document.querySelectorAll("form[name='quote']").forEach(function (form) {
    var size = form.querySelector("input[name='tire_size']");
    var need = form.querySelector("select[name='need']");
    if (!size || !need) return;
    function isCar() { return carNeeds.indexOf(need.value) !== -1; }
    // Forgive spaces, lowercase lt and r, and a capital X.
    function tidy() { return size.value.replace(/\s+/g, "").toUpperCase().replace(/X/g, "x"); }
    function check() {
      var bad = isCar() && size.value.trim() && !metric.test(tidy()) && !inches.test(tidy());
      size.setCustomValidity(bad ? "Please enter the tire size like one of these: 225/65R17, LT275/65R18 or 35x12.50R20." : "");
    }
    function tidyAndCheck() {
      if (isCar() && (metric.test(tidy()) || inches.test(tidy()))) size.value = tidy();
      check();
    }
    size.addEventListener("input", check);
    size.addEventListener("change", tidyAndCheck);
    need.addEventListener("change", tidyAndCheck);
    check();
  });
})();
