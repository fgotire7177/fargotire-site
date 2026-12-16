// Quote form, tire size (Paul, Dec. 15, 2026): car and light truck choices must look like
// 225/65R17 (xxx/xxRxx). Semi, farm and other sizes (11R22.5, 295/75R22.5) come in too many
// shapes, so those choices take anything. If a "What do you need?" choice in
// partials/quote-form.njk is renamed or added, update carNeeds to match.
(function () {
  var carNeeds = ["All Season Tires", "All Weather Tires", "Winter Tires"];
  document.querySelectorAll("form[name='quote']").forEach(function (form) {
    var size = form.querySelector("input[name='tire_size']");
    var need = form.querySelector("select[name='need']");
    if (!size || !need) return;
    function isCar() { return carNeeds.indexOf(need.value) !== -1; }
    // Forgive spaces and a lowercase r.
    function tidy() { return size.value.replace(/\s+/g, "").toUpperCase(); }
    function check() {
      var bad = isCar() && size.value.trim() && !/^\d{3}\/\d{2}R\d{2}$/.test(tidy());
      size.setCustomValidity(bad ? "Please enter the tire size like this: 225/65R17 (xxx/xxRxx)." : "");
    }
    function tidyAndCheck() {
      if (isCar()) size.value = tidy();
      check();
    }
    size.addEventListener("input", check);
    size.addEventListener("change", tidyAndCheck);
    need.addEventListener("change", tidyAndCheck);
    check();
  });
})();
