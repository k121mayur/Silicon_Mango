/* Silicon Mango — shared behaviour for redesigned pages (no dependencies):
   header state, services dropdown + mobile menu. */
(function () {
  "use strict";

  function $(sel, ctx) {
    return (ctx || document).querySelector(sel);
  }
  function $all(sel, ctx) {
    return Array.prototype.slice.call((ctx || document).querySelectorAll(sel));
  }

  /* Header: glass once scrolled, hides on scroll down / returns on scroll up,
     light-on-dark over dark sections --------------------------------------- */
  var header = $("#svcHeader");
  if (header) {
    var lastY = window.scrollY;
    var ticking = false;

    // Is the page behind the header dark? Sample the page edge (outside the
    // content column, so dark tiles inside light sections don't count).
    var isDarkBehind = function (y) {
      var stack = document.elementsFromPoint ? document.elementsFromPoint(4, y) : [];
      for (var i = 0; i < stack.length; i++) {
        if (header.contains(stack[i])) continue;
        if (stack[i].closest && stack[i].closest("#puzzleOverlay")) continue; // intro overlay sits above the page until dismissed
        for (var n = stack[i]; n && n.nodeType === 1; n = n.parentElement) {
          var m = getComputedStyle(n).backgroundColor.match(/[\d.]+/g);
          if (!m) continue;
          var a = m.length > 3 ? Number(m[3]) : 1;
          if (a < 0.5) continue;
          var lum = (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
          return lum < 0.35;
        }
      }
      return false;
    };

    var busy = function () {
      // Keep the header in place while someone is using it
      if (header.querySelector(".is-open, [aria-expanded='true']")) return true;
      var el = document.activeElement;
      if (!el || !header.contains(el)) return false;
      try { return el.matches(":focus-visible"); } catch (e) { return true; } // keyboard users only
    };

    var update = function () {
      ticking = false;
      var y = window.scrollY;
      header.classList.toggle("is-scrolled", y > 16);
      if (y < 160 || busy()) {
        header.classList.remove("is-hidden");
        lastY = y;
      } else if (Math.abs(y - lastY) > 8) {
        header.classList.toggle("is-hidden", y > lastY);
        lastY = y;
      }
      var nav = $(".svc-nav", header);
      var mid = header.offsetTop + (nav ? nav.offsetTop + nav.offsetHeight / 2 : 36); // layout position, ignores the hide transform
      header.classList.toggle("is-dark", (y > 16 || header.hasAttribute("data-dark-top")) && isDarkBehind(mid));
    };
    var onScroll = function () {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    header.addEventListener("focusin", function () { if (busy()) header.classList.remove("is-hidden"); });

    /* Services dropdown */
    var trigger = $(".svc-nav-trigger", header);
    var menuItem = trigger && trigger.closest(".svc-nav-item--menu");
    if (menuItem) {
      var closeTimer = 0;
      var setMega = function (open) {
        window.clearTimeout(closeTimer);
        menuItem.classList.toggle("is-open", open);
        trigger.setAttribute("aria-expanded", open ? "true" : "false");
      };
      var canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
      // "Services" is a link to services.html. With a mouse, hover opens the
      // menu and a click goes to the page; on touch, the first tap opens the
      // menu and a second tap goes to the page.
      trigger.addEventListener("click", function (e) {
        if (!canHover && trigger.getAttribute("aria-expanded") !== "true") {
          e.preventDefault();
          setMega(true);
        }
      });
      // Keyboard: Enter follows the link, Arrow Down opens the menu
      trigger.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setMega(true);
          var first = $(".svc-mega a", menuItem);
          if (first) first.focus();
        }
      });
      if (canHover) {
        menuItem.addEventListener("mouseenter", function () { setMega(true); });
        menuItem.addEventListener("mouseleave", function () {
          window.clearTimeout(closeTimer);
          closeTimer = window.setTimeout(function () { setMega(false); }, 160);
        });
      }
      menuItem.addEventListener("focusout", function (e) {
        if (!menuItem.contains(e.relatedTarget)) setMega(false);
      });
      $all(".svc-mega a", menuItem).forEach(function (a) {
        a.addEventListener("click", function () { setMega(false); });
      });
      document.addEventListener("click", function (e) {
        if (!menuItem.contains(e.target)) setMega(false);
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && menuItem.classList.contains("is-open")) {
          setMega(false);
          trigger.focus();
        }
      });
    }
  }

  var menuBtn = $(".svc-menu-btn");
  var mobileMenu = $("#svcMobileMenu");
  if (menuBtn && mobileMenu) {
    var setMenu = function (open) {
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      mobileMenu.classList.toggle("is-open", open);
    };
    menuBtn.addEventListener("click", function () {
      setMenu(menuBtn.getAttribute("aria-expanded") !== "true");
    });
    $all("a", mobileMenu).forEach(function (a) {
      a.addEventListener("click", function () {
        setMenu(false);
      });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menuBtn.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        menuBtn.focus();
      }
    });
  }

})();
