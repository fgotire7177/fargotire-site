// Browser-side behavior. Everything date-related uses the shop's time zone (America/Chicago),
// never the visitor's, so the open-now line, holiday bar and coupon expiry are right everywhere.
(function () {
  "use strict";
  var dataEl = document.getElementById("hours-data");
  var H = dataEl ? JSON.parse(dataEl.textContent) : null;
  var TZ = (H && H.tz) || "America/Chicago";
  var SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function nowParts() {
    if (H && H.previewDate) {
      var t = (H.previewTime || "10:00").split(":");
      return { date: H.previewDate, min: Number(t[0]) * 60 + Number(t[1] || 0) };
    }
    var p = {};
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return { date: p.year + "-" + p.month + "-" + p.day, min: Number(p.hour) * 60 + Number(p.minute) };
  }
  function addDays(iso, n) {
    var a = iso.split("-").map(Number);
    return new Date(Date.UTC(a[0], a[1] - 1, a[2] + n)).toISOString().slice(0, 10);
  }
  function dow(iso) {
    var a = iso.split("-").map(Number);
    return new Date(Date.UTC(a[0], a[1] - 1, a[2])).getUTCDay();
  }
  function fmt(min) {
    var h = Math.floor(min / 60), m = min % 60;
    return (((h + 11) % 12) + 1) + ":" + (m < 10 ? "0" : "") + m + (h >= 12 ? " PM" : " AM");
  }

  var now = nowParts();
  var today = now.date;

  // ---- Open-now line ----
  function hoursFor(iso) {
    var base = null, d = dow(iso);
    (H.week || []).forEach(function (w) { if (w.dow === d && w.open != null && w.close != null) base = [w.open, w.close]; });
    var sp = null;
    (H.special || []).forEach(function (s) { if (s.date <= iso && iso <= s.end) sp = s; });
    if (!sp) return { hrs: base, label: null };
    if (sp.type === "Closed") return { hrs: null, label: sp.label };
    if (sp.type === "Closing Early") return { hrs: base && sp.close != null ? [base[0], sp.close] : base, label: sp.label };
    if (sp.type === "Opening Late") return { hrs: base && sp.open != null ? [sp.open, base[1]] : base, label: sp.label };
    if (sp.open != null && sp.close != null) return { hrs: [sp.open, sp.close], label: sp.label };
    return { hrs: base, label: sp.label };
  }
  function openStatus() {
    var t = hoursFor(today);
    if (t.hrs && now.min >= t.hrs[0] && now.min < t.hrs[1]) return "Open now · Closes " + fmt(t.hrs[1]);
    if (t.hrs && now.min < t.hrs[0]) return "Opens today at " + fmt(t.hrs[0]);
    for (var i = 1; i <= 14; i++) {
      var d = addDays(today, i), x = hoursFor(d);
      if (x.hrs) {
        var lead = !t.hrs && t.label ? "Closed today for " + t.label : "Closed now";
        return lead + " · Opens " + (i === 1 ? "tomorrow" : SHORT[dow(d)]) + " at " + fmt(x.hrs[0]);
      }
    }
    return "Call for hours";
  }
  if (H) {
    var status = openStatus();
    document.querySelectorAll("[data-open-status]").forEach(function (el) { el.textContent = status; });
    var td = dow(today);
    document.querySelectorAll(".hours-row[data-dow]").forEach(function (row) {
      if (Number(row.getAttribute("data-dow")) === td) {
        row.classList.add("is-today");
        var name = row.querySelector(".hours-day");
        if (name && !name.querySelector(".today-chip")) {
          var chip = document.createElement("span");
          chip.className = "today-chip";
          chip.textContent = "Today";
          name.appendChild(chip);
        }
      }
    });
  }

  // ---- Holiday bar: show rows whose window includes today, at most 2 ----
  var bar = document.querySelector(".holiday-bar");
  if (bar) {
    var shown = 0, more = false;
    bar.querySelectorAll(".holiday-line").forEach(function (line) {
      var inWindow = line.getAttribute("data-start") <= today && today <= line.getAttribute("data-end");
      if (inWindow && shown < 2) { line.hidden = false; shown++; }
      else { line.hidden = true; if (inWindow) more = true; }
    });
    var moreLink = bar.querySelector(".holiday-more");
    if (moreLink) moreLink.hidden = !more;
    bar.hidden = shown === 0;
  }

  // Past holidays drop off the Hours page list without a rebuild.
  document.querySelectorAll(".holiday-list li[data-end]").forEach(function (li) {
    if (li.getAttribute("data-end") < today) li.hidden = true;
  });

  // ---- Coupons: hide expired or not-yet-started; respect data-limit on a container ----
  var anyCoupon = false;
  document.querySelectorAll("[data-coupons]").forEach(function (box) {
    var limit = Number(box.getAttribute("data-limit") || 0), visible = 0;
    box.querySelectorAll("[data-expires]").forEach(function (c) {
      var starts = c.getAttribute("data-starts"), expires = c.getAttribute("data-expires");
      var live = (!starts || starts <= today) && (!expires || today <= expires);
      if (live && (!limit || visible < limit)) { c.hidden = false; visible++; } else { c.hidden = true; }
    });
    if (visible) anyCoupon = true;
    if (box.hasAttribute("data-line")) box.hidden = visible === 0;
  });
  // A section hides only when none of its coupon boxes has a visible coupon.
  document.querySelectorAll("[data-hide-when-empty]").forEach(function (sec) {
    var any = false;
    sec.querySelectorAll("[data-coupons]").forEach(function (box) {
      if (box.querySelector("[data-expires]:not([hidden])")) any = true;
    });
    sec.hidden = !any;
  });
  document.querySelectorAll(".no-coupons").forEach(function (p) { p.hidden = anyCoupon; });

  // ---- Print one coupon ----
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-print-coupon]");
    if (!btn) return;
    var target = document.getElementById(btn.getAttribute("data-print-coupon"));
    if (!target) return;
    var section = target.closest("main > *");
    document.body.classList.add("printing-coupon");
    target.classList.add("print-target");
    if (section) section.classList.add("has-print-target");
    var done = function () {
      document.body.classList.remove("printing-coupon");
      target.classList.remove("print-target");
      if (section) section.classList.remove("has-print-target");
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  });

  // ---- Mobile menu ----
  var menuBtn = document.querySelector(".menu-btn");
  var nav = document.getElementById("site-nav");
  if (menuBtn && nav) {
    menuBtn.addEventListener("click", function () {
      var open = menuBtn.getAttribute("aria-expanded") === "true";
      menuBtn.setAttribute("aria-expanded", String(!open));
      nav.classList.toggle("is-open", !open);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.focus();
      }
    });
  }

  // ---- Quote form: carry a coupon over from "Request this special", and record the page ----
  var params = new URLSearchParams(window.location.search);
  var coupon = params.get("coupon");
  document.querySelectorAll("form[name='quote']").forEach(function (form) {
    var page = form.querySelector("input[name='page']");
    if (page) page.value = window.location.pathname;
    // Phone: required, as xxx-xxx-xxxx. Add the dashes while typing, and tidy pasted or autofilled numbers.
    var phone = form.querySelector("input[name='phone']");
    if (phone) {
      var formatPhone = function () {
        // US numbers never start with 1, so a leading 1 is the country code. Extra digits stay, so the check catches them.
        var d = phone.value.replace(/\D/g, "").replace(/^1/, "");
        phone.value = [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join("-");
      };
      var checkPhone = function () {
        phone.setCustomValidity(phone.value && !/^\d{3}-\d{3}-\d{4}$/.test(phone.value) ? "Please enter a 10-digit phone number, like 701-555-0123." : "");
      };
      phone.addEventListener("input", function () {
        // Leave the text alone while someone edits the middle, so the cursor doesn't jump.
        if (phone.selectionStart === phone.value.length) formatPhone();
        checkPhone();
      });
      phone.addEventListener("change", function () { formatPhone(); checkPhone(); });
      if (phone.value) formatPhone();
      checkPhone();
    }
    if (coupon) {
      var input = form.querySelector("input[name='coupon']");
      if (input) input.value = coupon.slice(0, 120);
      var note = form.querySelector(".quote-coupon");
      if (note) { note.hidden = false; note.querySelector("span").textContent = coupon.slice(0, 120); }
    }
  });

  // ---- Map: Google's embed pulls in about 17 requests, so add it after the page has loaded and only
  // when its box is about to scroll into view. Phones start native lazy iframes far too early. ----
  function addMaps() {
    document.querySelectorAll("[data-map-src]").forEach(function (box) {
      function load() {
        var frame = document.createElement("iframe");
        frame.src = box.getAttribute("data-map-src");
        frame.title = box.getAttribute("data-map-title") || "Map";
        frame.setAttribute("referrerpolicy", "no-referrer-when-downgrade");
        box.replaceChildren(frame);
      }
      if (!("IntersectionObserver" in window)) { load(); return; }
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); load(); }
      }, { rootMargin: "300px 0px" });
      io.observe(box);
    });
  }
  if (document.readyState === "complete") addMaps();
  else window.addEventListener("load", addMaps);

  // ---- Tire man (home hero): hovering plays the video. He hops onto the tires, and as the bubble opens
  // the clip says "Boy! Have they got tires!" once. He holds the bubble for a second, then hops again,
  // until the cursor leaves. Phones and keyboards use the play button (or a tap on the drawing).
  // Browsers only allow sound after a click or tap on the page, so until then a hover runs silently.
  // It plays even with reduced motion set, since it is small and only moves while someone points at it
  // (Jay asked for hover). ----
  var tm = document.querySelector("[data-tireman]");
  var tmVideo = tm && tm.querySelector("video");
  var tmAudio = tm && tm.querySelector("audio");
  if (tm && tmVideo && tmAudio && tmVideo.play) {
    var active = false, unlocked = false, hold = null;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tireman-btn";
    btn.setAttribute("aria-label", "Play the tire man, with sound");
    btn.setAttribute("aria-pressed", "false");
    btn.innerHTML = '<svg class="icon-play" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.5v15l12-7.5z" fill="currentColor"/></svg>' +
      '<svg class="icon-stop" viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="4" width="12" height="12" rx="1.5" fill="currentColor"/></svg>';
    tm.appendChild(btn);
    tm.classList.add("is-ready");

    // The bubble starts to open 2.8 seconds into the video, and the voice starts 0.08 seconds into the clip.
    var SAY_AT = 2.72, HOLD_MS = 1000;
    var said = false, watching = false, waitForClip = false;
    var say = function () {
      try { tmAudio.currentTime = 0; } catch (e) {}
      var p = tmAudio.play();
      if (p && p.catch) p.catch(function () {}); // no sound yet: the cycle carries on silently
    };
    // Checks the video's clock every frame, so the clip starts within a frame of the bubble.
    var watch = function () {
      if (!active || said) { watching = false; return; }
      if (tmVideo.currentTime >= SAY_AT) { said = true; watching = false; say(); return; }
      requestAnimationFrame(watch);
    };
    var hop = function () {
      if (!active) return;
      clearTimeout(hold);
      said = false;
      waitForClip = false;
      try { tmVideo.currentTime = 0; } catch (e) {}
      var p = tmVideo.play();
      if (p && p.catch) p.catch(function () { stop(); });
    };
    // pressed: started by a tap or the keyboard, so the button shows Stop. A hover keeps showing Play,
    // since clicking it then means "again, with sound", not "stop".
    var start = function (pressed) {
      if (active) return;
      active = true;
      btn.setAttribute("aria-pressed", pressed ? "true" : "false");
      tmAudio.preload = "auto";
      hop();
    };
    var stop = function () {
      active = false;
      waitForClip = false;
      clearTimeout(hold);
      tm.classList.remove("is-playing");
      btn.setAttribute("aria-pressed", "false");
      tmVideo.pause();
      tmAudio.pause();
      try { tmVideo.currentTime = 0; tmAudio.currentTime = 0; } catch (e) {}
    };
    // Starting the clip inside a click or tap lets it play later on (Safari needs this).
    var unlock = function () {
      if (unlocked) return;
      unlocked = true;
      if (!tmAudio.paused) return;
      var p = tmAudio.play();
      tmAudio.pause();
      if (p && p.catch) p.catch(function () {});
    };
    tmVideo.addEventListener("playing", function () {
      if (!active) return;
      tm.classList.add("is-playing");
      if (!said && !watching) { watching = true; requestAnimationFrame(watch); }
    });
    // After the last frame, hold the bubble, and let the clip finish before he hops again.
    tmVideo.addEventListener("ended", function () {
      if (!active) return;
      hold = setTimeout(function () {
        if (!active) return;
        if (!tmAudio.paused && !tmAudio.ended) waitForClip = true;
        else hop();
      }, HOLD_MS);
    });
    tmAudio.addEventListener("ended", function () { if (waitForClip) hop(); });

    var lastPointer = "";
    tm.addEventListener("pointerdown", function (e) { lastPointer = e.pointerType; });
    tm.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") start(false); });
    tm.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") stop(); });
    // A tap or the keyboard starts and stops it. A mouse click never stops it (moving off does): it
    // turns the sound on and starts the hop over, unless he's talking right now.
    tm.addEventListener("click", function () {
      var mouse = lastPointer === "mouse";
      lastPointer = "";
      if (mouse) {
        unlock();
        if (!active) start(false);
        else if (tmAudio.paused) hop();
        return;
      }
      if (active) { stop(); return; }
      unlock();
      start(true);
    });
    // Load the video ahead of a hover, only for visitors with a mouse.
    window.addEventListener("pointermove", function warm(e) {
      if (e.pointerType !== "mouse") return;
      window.removeEventListener("pointermove", warm);
      tmVideo.preload = "auto";
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return !e.isIntersecting; })) stop();
      }, { threshold: 0.25 }).observe(tm);
    }
  }
})();
