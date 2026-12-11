/* Silicon Mango — Services page behaviour (no dependencies; header lives in site.js).
   Motion-driven polish lives in services-motion.js and listens for the
   custom events dispatched here, so this file works on its own. */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(sel, ctx) {
    return (ctx || document).querySelector(sel);
  }
  function $all(sel, ctx) {
    return Array.prototype.slice.call((ctx || document).querySelectorAll(sel));
  }
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* 2. Hero carousel ------------------------------------------------------- */
  var carousel = $("#svcHeroCarousel");
  if (carousel) {
    var slides = $all(".svc-slide", carousel);
    var tabs = $all(".svc-tab", carousel);
    var pauseBtn = $("#svcPauseSlide");
    var current = 0;
    // No autoplay on touch-only devices, so the slide does not change mid-read.
    var touchOnly = window.matchMedia && window.matchMedia("(hover: none)").matches;
    var userPaused = reduceMotion || touchOnly;
    var holds = { focus: false, offscreen: false, touch: false }; // hovering does not hold the slideshow

    slides.forEach(function (slide, i) {
      if (!slide.id) slide.id = "svc-slide-" + i;
      if (tabs[i]) tabs[i].setAttribute("aria-controls", slide.id);
    });

    function syncPlayback() {
      carousel.classList.toggle("is-autoplay", !userPaused);
      carousel.classList.toggle("is-held", holds.focus || holds.offscreen || holds.touch);
      if (pauseBtn) {
        pauseBtn.setAttribute("aria-pressed", userPaused ? "true" : "false");
        pauseBtn.setAttribute("aria-label", userPaused ? "Play slideshow" : "Pause slideshow");
      }
    }

    function showSlide(index, silent) {
      var next = (index + slides.length) % slides.length;
      if (next === current) return;
      current = next;
      slides.forEach(function (slide, i) {
        var active = i === current;
        slide.classList.toggle("is-active", active);
        slide.setAttribute("aria-hidden", active ? "false" : "true");
        if (active) slide.removeAttribute("inert");
        else slide.setAttribute("inert", "");
      });
      tabs.forEach(function (tab, i) {
        var active = i === current;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", active ? "true" : "false");
        tab.tabIndex = active ? 0 : -1;
      });
      if (!silent) carousel.dispatchEvent(new CustomEvent("svc:slidechange", { detail: { slide: slides[current] } }));
    }

    // A slide the visitor picks stays put: any deliberate navigation ends autoplay
    // (the play button can start it again).
    function goTo(index) {
      if (!userPaused) {
        userPaused = true;
        syncPlayback();
      }
      showSlide(index);
    }

    tabs.forEach(function (tab, i) {
      tab.tabIndex = i === 0 ? 0 : -1;
      tab.addEventListener("click", function () {
        goTo(i);
      });
      // Advance when the active tab's progress bar finishes filling.
      var fill = $(".svc-tab-fill", tab);
      if (fill) {
        fill.addEventListener("animationend", function () {
          if (tab.classList.contains("is-active") && !userPaused) showSlide(current + 1);
        });
      }
      tab.addEventListener("keydown", function (e) {
        var target =
          e.key === "ArrowRight" ? current + 1 :
          e.key === "ArrowLeft" ? current - 1 :
          e.key === "Home" ? 0 :
          e.key === "End" ? slides.length - 1 : null;
        if (target === null) return;
        e.preventDefault();
        goTo(target);
        tabs[current].focus();
      });
    });

    var prev = $("#svcPrevSlide");
    var next = $("#svcNextSlide");
    if (prev) prev.addEventListener("click", function () { goTo(current - 1); });
    if (next) next.addEventListener("click", function () { goTo(current + 1); });
    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        userPaused = !userPaused;
        syncPlayback();
      });
    }

    carousel.addEventListener("focusin", function () { holds.focus = true; syncPlayback(); });
    carousel.addEventListener("focusout", function (e) {
      if (!carousel.contains(e.relatedTarget)) { holds.focus = false; syncPlayback(); }
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        holds.offscreen = !entries[0].isIntersecting;
        syncPlayback();
      }).observe(carousel);
    }

    // Touch: hold the timer while a finger is down (and a moment after), and
    // treat a clear horizontal swipe over the slide as previous / next.
    var swipe = null;
    var touchRelease = 0;
    function releaseTouch() {
      window.clearTimeout(touchRelease);
      touchRelease = window.setTimeout(function () { holds.touch = false; syncPlayback(); }, 3000);
    }
    carousel.addEventListener("touchstart", function (e) {
      window.clearTimeout(touchRelease);
      holds.touch = true;
      syncPlayback();
      var t = e.touches[0];
      var onSlide = e.touches.length === 1 && e.target.closest && e.target.closest(".svc-slide-copy, .svc-visual");
      swipe = onSlide ? { x: t.clientX, y: t.clientY } : null;
    }, { passive: true });
    carousel.addEventListener("touchend", function (e) {
      releaseTouch();
      if (!swipe) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - swipe.x;
      var dy = t.clientY - swipe.y;
      swipe = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) goTo(current + (dx < 0 ? 1 : -1));
    }, { passive: true });
    carousel.addEventListener("touchcancel", function () {
      swipe = null;
      releaseTouch();
    }, { passive: true });

    // Each slide has its own address (#mission, #partnership, #full-spectrum).
    function slideFromHash() {
      var id = window.location.hash.slice(1);
      if (!id) return -1;
      for (var i = 0; i < slides.length; i++) if (slides[i].id === id) return i;
      return -1;
    }
    var linked = slideFromHash();
    if (linked > 0) {
      userPaused = true; // the visitor came for this slide
      showSlide(linked, true); // before the entrance animation picks the active slide
    }
    window.addEventListener("hashchange", function () {
      var i = slideFromHash();
      if (i < 0) return;
      goTo(i);
      var hero = carousel.closest(".svc-hero") || carousel;
      if (window.svcLenis) window.svcLenis.scrollTo(hero);
      else hero.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
    syncPlayback();
  }

  /* 4. Service pre-fill (?service=slug & card Enquire Now buttons) --------- */
  var serviceSlugMap = {
    "website-development": "Website Development",
    "software-development": "Software Development",
    "workflow-automation": "Workflow Automation",
    "ai-solutions": "AI Solutions",
    "hardware-solutions": "Hardware Solutions",
    "open-source-deployment": "Open Source Software Deployment",
    multiple: "Multiple / End-to-End Tech"
  };
  var serviceSelect = $("#enqService");
  var formCard = $("#enquire-form");

  function scrollToEnquiryForm(preselectName, slug) {
    if (serviceSelect && preselectName) serviceSelect.value = preselectName;
    if (slug && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", window.location.pathname + "?service=" + encodeURIComponent(slug) + "#enquire-form");
    }
    if (!formCard) return;
    if (window.svcLenis) window.svcLenis.scrollTo(formCard, { offset: -110 });
    else formCard.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    formCard.classList.remove("is-highlighted");
    void formCard.offsetWidth; // restart the highlight animation
    formCard.classList.add("is-highlighted");
    window.setTimeout(function () { formCard.classList.remove("is-highlighted"); }, 1800);
    var nameField = $("#enqName");
    if (nameField) {
      window.setTimeout(function () { nameField.focus({ preventScroll: true }); }, 500);
    }
  }

  $all("[data-enquire-service]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      scrollToEnquiryForm(btn.getAttribute("data-enquire-service"), btn.getAttribute("data-service-slug"));
    });
  });
  $all("[data-scroll-enquire]").forEach(function (link) {
    link.addEventListener("click", function (e) {
      if (!formCard) return;
      e.preventDefault();
      scrollToEnquiryForm(null, null);
    });
  });

  try {
    var queryService = new URLSearchParams(window.location.search).get("service");
    if (queryService && serviceSelect) {
      var normalized = queryService.trim().toLowerCase();
      if (serviceSlugMap[normalized]) {
        serviceSelect.value = serviceSlugMap[normalized];
      } else {
        Array.prototype.forEach.call(serviceSelect.options, function (opt) {
          if (opt.value.toLowerCase() === normalized) serviceSelect.value = opt.value;
        });
      }
      if (window.location.hash === "#enquire-form" && formCard) {
        window.setTimeout(function () { formCard.scrollIntoView({ behavior: "smooth", block: "start" }); }, 200);
      }
    }
  } catch (err) {}

  /* 5. Alerts + field validation helpers ----------------------------------- */
  function showAlert(el, type, html) {
    el.className = "svc-alert svc-alert--" + type;
    el.innerHTML = html;
    el.hidden = false;
  }
  function markInvalid(fields) {
    var firstBad = null;
    fields.forEach(function (f) {
      var bad = !f.ok;
      f.el.setAttribute("aria-invalid", bad ? "true" : "false");
      if (bad && !firstBad) firstBad = f.el;
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  }
  var emailOk = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); };

  /* 6. Project enquiry form → Email / WhatsApp hand-off -------------------- */
  var enquiryForm = $("#svcEnquiryForm");
  var enqAlert = $("#enqAlert");
  if (enquiryForm && enqAlert) {
    enquiryForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var nameEl = $("#enqName"), emailEl = $("#enqEmail"), phoneEl = $("#enqPhone"), orgEl = $("#enqOrg");
      var name = nameEl.value.trim();
      var email = emailEl.value.trim();
      var phone = phoneEl.value.trim();
      var org = orgEl.value.trim();
      var orgType = $("#enqOrgType").value;
      var service = $("#enqService").value;
      var desc = $("#enqDescription").value.trim();

      var valid = markInvalid([
        { el: nameEl, ok: !!name },
        { el: emailEl, ok: emailOk(email) },
        { el: phoneEl, ok: !!phone && phone !== "+91" },
        { el: orgEl, ok: !!org }
      ]);
      if (!valid) {
        showAlert(enqAlert, "warning", "Please complete all required fields (Name, Work Email, Phone/WhatsApp, and Organization Name).");
        return;
      }

      var subject = encodeURIComponent("[Services Enquiry] " + service + " — " + org);
      var bodyText =
        "Name: " + name + "\n" +
        "Work Email: " + email + "\n" +
        "Phone / WhatsApp: " + phone + "\n" +
        "Organization: " + org + " (" + orgType + ")\n" +
        "Service Interested In: " + service + "\n\n" +
        "Project Description:\n" + (desc || "Not specified");
      var mailtoHref = "mailto:mayur@siliconmango.com?subject=" + subject + "&body=" + encodeURIComponent(bodyText);
      var waHref = "https://wa.me/919503633029?text=" + encodeURIComponent("Hi Silicon Mango, I'm submitting a service enquiry:\n" + bodyText);

      showAlert(
        enqAlert,
        "success",
        "<strong>Thank you, " + escapeHtml(name) + "!</strong> Your enquiry for <strong>" + escapeHtml(service) + "</strong> is ready to send." +
          '<span class="svc-alert-actions">' +
          '<a href="' + mailtoHref + '">Send via Email</a>' +
          '<a href="' + waHref + '" target="_blank" rel="noopener" class="is-wa">Send via WhatsApp</a>' +
          "</span>"
      );
    });
  }

  /* 7. Discovery call dialog ------------------------------------------------ */
  var dialog = $("#discoveryCallModal");
  if (dialog) {
    var opener = null;
    var openDialog = function (trigger) {
      opener = trigger || null;
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      dialog.dispatchEvent(new CustomEvent("svc:dialogopen"));
      var first = $("#slotName");
      if (first) first.focus();
    };
    var closeDialog = function () {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    };
    dialog.addEventListener("close", function () {
      if (opener) opener.focus();
    });
    $all("[data-open-discovery]").forEach(function (btn) {
      btn.addEventListener("click", function () { openDialog(btn); });
    });
    $all("[data-close-dialog]", dialog).forEach(function (btn) {
      btn.addEventListener("click", closeDialog);
    });
    // Click on the backdrop closes the dialog.
    dialog.addEventListener("click", function (e) {
      if (e.target !== dialog) return;
      var r = dialog.getBoundingClientRect();
      var inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) closeDialog();
    });
  }

  var slotForm = $("#discoverySlotForm");
  var slotStatus = $("#slotStatus");
  if (slotForm && slotStatus) {
    slotForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var nameEl = $("#slotName"), emailEl = $("#slotEmail");
      var slotName = nameEl.value.trim();
      var slotEmail = emailEl.value.trim();
      var slotDay = $("#slotDay").value;
      var slotTime = $("#slotTime").value;

      var valid = markInvalid([
        { el: nameEl, ok: !!slotName },
        { el: emailEl, ok: emailOk(slotEmail) }
      ]);
      if (!valid) {
        showAlert(slotStatus, "warning", "Please enter your name/organization and work email.");
        return;
      }

      var slotMsg =
        "Discovery Call Request\n" +
        "Name & Org: " + slotName + "\n" +
        "Email: " + slotEmail + "\n" +
        "Preferred Slot: " + slotDay + " at " + slotTime;
      var slotMailto =
        "mailto:mayur@siliconmango.com?subject=" + encodeURIComponent("Discovery Call Request — " + slotName) +
        "&body=" + encodeURIComponent(slotMsg);
      var slotWa = "https://wa.me/919503633029?text=" + encodeURIComponent("Hi Silicon Mango, I'd like to book a 30-min Discovery Call:\n" + slotMsg);

      showAlert(
        slotStatus,
        "success",
        "<strong>Slot reserved:</strong> " + escapeHtml(slotDay) + ", " + escapeHtml(slotTime) + ". Confirm directly:" +
          '<span class="svc-alert-actions">' +
          '<a href="' + slotMailto + '">Send Calendar Request</a>' +
          '<a href="' + slotWa + '" target="_blank" rel="noopener" class="is-wa">Confirm on WhatsApp</a>' +
          "</span>"
      );
    });
  }
})();

/* Full-screen motto: draw the hand-drawn marks once the band is in view */
(function () {
  "use strict";
  var motto = document.querySelector(".svc-motto");
  if (!motto) return;
  if (!("IntersectionObserver" in window)) {
    motto.classList.add("is-drawn");
    return;
  }
  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          motto.classList.add("is-drawn");
          io.disconnect();
        }
      });
    },
    { threshold: 0.45 }
  );
  io.observe(motto);
})();

/* Tube illustration: one continuous tube painted as a brush of shaded dabs
   along a single path (seamless, consistent light, correct overlap where it
   folds over itself). It grows with scroll. */
(function () {
  "use strict";
  var art = document.querySelector("[data-tube-art]");
  if (!art) return;
  var NS = "http://www.w3.org/2000/svg";
  var STEP = 7;
  var R = 122;
  var tubes = [];

  function dab(parent, x, y, fill) {
    var c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", x.toFixed(1));
    c.setAttribute("cy", y.toFixed(1));
    c.setAttribute("r", R);
    c.setAttribute("fill", fill);
    parent.appendChild(c);
    return c;
  }

  var pending = Array.prototype.slice.call(art.querySelectorAll(".svc-tube"));

  // Build a version only once it is displayed (hidden SVG paths can't be measured everywhere)
  function buildVisible() {
    pending = pending.filter(function (svg) {
      if (!svg.getBoundingClientRect().width) return true;
      try {
        build(svg);
      } catch (e) {
        return false;
      }
      return false;
    });
  }

  function build(svg) {
    var path = svg.querySelector(".svc-tube-path");
    var body = svg.querySelector(".svc-tube-body");
    var under = svg.querySelector(".svc-tube-under");
    var total = path.getTotalLength();
    var split = svg.querySelector(".svc-tube-split").getTotalLength();
    var fill = body.getAttribute("data-fill");

    // Layers: first stretch, its shadow from the folding stretch, folding stretch
    var first = document.createElementNS(NS, "g");
    var shade = document.createElementNS(NS, "g");
    var second = document.createElementNS(NS, "g");
    shade.setAttribute("mask", body.getAttribute("data-shadow-mask"));
    var shadeInner = document.createElementNS(NS, "g");
    shadeInner.setAttribute("filter", body.getAttribute("data-shadow-filter"));
    shadeInner.setAttribute("transform", "translate(10 26)");
    shadeInner.setAttribute("opacity", "0.28");
    shade.appendChild(shadeInner);
    body.appendChild(first);
    body.appendChild(shade);
    body.appendChild(second);

    var dabs = [];
    for (var l = 0; l <= total; l += STEP) {
      var pt = path.getPointAtLength(l);
      var group = [];
      if (l <= split) {
        group.push(dab(first, pt.x, pt.y, fill));
        dab(under, pt.x, pt.y, "#fff"); // mask: shadow only lands on the first stretch
      } else {
        group.push(dab(second, pt.x, pt.y, fill));
        group.push(dab(shadeInner, pt.x, pt.y, "#b8280a"));
      }
      dabs.push(group);
    }
    tubes.push({ dabs: dabs, shown: dabs.length });
    if (lastP !== null) show(lastP);
  }
  var lastP = null;

  function show(p) {
    lastP = p;
    tubes.forEach(function (t) {
      var n = Math.round(p * t.dabs.length);
      if (n === t.shown) return;
      var lo = Math.min(n, t.shown);
      var hi = Math.max(n, t.shown);
      for (var i = lo; i < hi; i++) {
        var vis = i < n ? "" : "none";
        for (var k = 0; k < t.dabs[i].length; k++) t.dabs[i][k].style.display = vis;
      }
      t.shown = n;
    });
  }

  buildVisible();
  window.addEventListener("resize", buildVisible);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; // drawn in full

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  var ticking = false;
  function update() {
    ticking = false;
    var r = art.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight;
    // 0 when the tile's top enters at 90% of the viewport, 1 when its bottom reaches 70%
    var start = vh * 0.9;
    show(clamp((start - r.top) / (start - vh * 0.7 + r.height)));
  }
  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();
})();
