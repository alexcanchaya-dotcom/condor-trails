/* Condor Trails form helpers
 *
 * TODO: Replace this mailto: fallback with a form-service endpoint
 * (for example a Formspree form action such as
 * https://formspree.io/f/YOUR_FORM_ID) once an account is configured.
 * Until then, forms open a pre-filled email to the public contact address
 * already shown on the site (info@condortrails.com). Do not show a
 * "sent" or "subscribed" state unless a request was actually delivered.
 */
(function (global) {
  var CONTACT_EMAIL = "info@condortrails.com";

  // ---------------------------------------------------------------
  // Source tracking. Remembers where a visitor came from for this
  // browser session (sessionStorage only, no cookies, nothing sent
  // anywhere) so the enquiry email can say which ad or video led to it.
  // ---------------------------------------------------------------
  var SOURCE_KEY = "ct_source";
  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign"];

  function cleanValue(v) {
    return String(v == null ? "" : v)
      .replace(/[^\w .\-+@]/g, "")
      .trim()
      .slice(0, 80);
  }

  function readSource() {
    try {
      var raw = global.sessionStorage.getItem(SOURCE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function writeSource(data) {
    try {
      global.sessionStorage.setItem(SOURCE_KEY, JSON.stringify(data));
    } catch (err) {
      /* storage blocked: the source line still works for this page */
    }
  }

  function currentPath() {
    return global.location.pathname || "/";
  }

  function captureSource() {
    var stored = readSource() || null;
    var utm = {};
    try {
      var params = new global.URLSearchParams(global.location.search);
      UTM_KEYS.forEach(function (k) {
        var v = cleanValue(params.get(k));
        if (v) utm[k] = v;
      });
    } catch (err) {
      /* very old browser: skip UTM capture */
    }
    var hasNewUtm = Object.keys(utm).length > 0;

    if (!stored || hasNewUtm) {
      var refHost = "";
      try {
        if (global.document.referrer) {
          var host = new global.URL(global.document.referrer).hostname;
          if (host && host !== global.location.hostname) refHost = cleanValue(host);
        }
      } catch (err) {
        refHost = "";
      }
      stored = {
        utm: hasNewUtm ? utm : (stored && stored.utm) || {},
        landing: currentPath(),
        ref: refHost || (stored && stored.ref) || ""
      };
    }

    // Remember the last trip page viewed in this session.
    if (currentPath().indexOf("/trips/") === 0) {
      var h1 = global.document.querySelector("h1");
      var title = cleanValue(h1 ? h1.textContent : "");
      stored.trip = { path: currentPath(), name: title };
    }
    writeSource(stored);
  }

  function sourceLine(form) {
    var stored = readSource() || { utm: {}, landing: currentPath(), ref: "" };
    var parts = [];
    var tags = [];
    UTM_KEYS.forEach(function (k) {
      if (stored.utm && stored.utm[k]) tags.push(k + "=" + stored.utm[k]);
    });
    parts.push(tags.length ? tags.join(", ") : "no campaign tags");
    if (stored.ref) parts.push("Referrer: " + stored.ref);
    if (stored.landing) parts.push("Landing page: " + stored.landing);
    var tripName = form && form.getAttribute && form.getAttribute("data-trip-name");
    if (tripName) {
      parts.push("Trip enquired: " + tripName.replace(/\s+/g, " ").trim().slice(0, 120));
    } else if (stored.trip && stored.trip.path) {
      parts.push(
        "Last trip viewed: " + (stored.trip.name ? stored.trip.name + " " : "") + "(" + stored.trip.path + ")"
      );
    }
    parts.push("Form page: " + currentPath());
    return "Source: " + parts.join(" | ");
  }

  // ---------------------------------------------------------------
  // Fallback panel. A mailto: link does nothing for visitors with no
  // default mail app (many webmail and phone users). So every main
  // enquiry form also shows the full enquiry text, a Copy button and
  // the address to send it to.
  // ---------------------------------------------------------------
  var lastSubmittedForm = null;
  global.document.addEventListener(
    "submit",
    function (e) {
      lastSubmittedForm = e.target;
    },
    true
  );

  var HOST_BY_FORM_ID = {
    quoteForm: "quoteSuccess",
    plannerForm: "plannerSuccess",
    contactForm: "formSuccess"
  };

  function findSuccessHost(form) {
    if (!form) return null;
    var hostId = HOST_BY_FORM_ID[form.id];
    if (hostId) return global.document.getElementById(hostId);
    var wrap = form.closest && form.closest(".trip-inquiry-form-wrap");
    return wrap ? wrap.querySelector(".form-success") : null;
  }

  function copyText(text, done) {
    function fallbackCopy() {
      var ta = global.document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      global.document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try {
        ok = global.document.execCommand("copy");
      } catch (err) {
        ok = false;
      }
      global.document.body.removeChild(ta);
      done(ok);
    }
    if (global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(text).then(
        function () {
          done(true);
        },
        fallbackCopy
      );
    } else {
      fallbackCopy();
    }
  }

  function renderFallbackPanel(form, subject, body, mailtoUrl) {
    var host = findSuccessHost(form);
    if (!host) return;
    var old = host.querySelector(".enquiry-fallback");
    if (old) old.parentNode.removeChild(old);

    var fullText = "To: " + CONTACT_EMAIL + "\nSubject: " + subject + "\n\n" + body;
    var doc = global.document;

    var panel = doc.createElement("div");
    panel.className = "enquiry-fallback";
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Copy your enquiry");

    var title = doc.createElement("h3");
    title.className = "enquiry-fallback-title";
    title.textContent = "Email app did not open?";
    panel.appendChild(title);

    var help = doc.createElement("p");
    help.className = "enquiry-fallback-help";
    help.textContent =
      "Nothing has been sent yet. Copy your enquiry below and paste it into an email to " +
      CONTACT_EMAIL +
      ".";
    panel.appendChild(help);

    var area = doc.createElement("textarea");
    area.className = "enquiry-fallback-text";
    area.readOnly = true;
    area.rows = 10;
    area.value = fullText;
    area.setAttribute("aria-label", "Your enquiry, ready to copy");
    area.addEventListener("focus", function () {
      area.select();
    });
    panel.appendChild(area);

    var actions = doc.createElement("div");
    actions.className = "enquiry-fallback-actions";

    var copyBtn = doc.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn btn-primary enquiry-fallback-copy";
    copyBtn.textContent = "Copy enquiry";

    var mailLink = doc.createElement("a");
    mailLink.className = "btn btn-outline enquiry-fallback-mail";
    mailLink.href = mailtoUrl;
    mailLink.textContent = "Email " + CONTACT_EMAIL;

    actions.appendChild(copyBtn);
    actions.appendChild(mailLink);
    panel.appendChild(actions);

    var status = doc.createElement("p");
    status.className = "enquiry-fallback-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    panel.appendChild(status);

    copyBtn.addEventListener("click", function () {
      copyText(fullText, function (ok) {
        if (ok) {
          status.textContent = "Copied. Now paste it into a new email to " + CONTACT_EMAIL + " and send it.";
        } else {
          area.focus();
          area.select();
          status.textContent = "Select the text above, copy it, and email it to " + CONTACT_EMAIL + ".";
        }
      });
    });

    var firstP = host.querySelector("p");
    if (firstP && firstP.parentNode === host) {
      firstP.insertAdjacentElement("afterend", panel);
    } else {
      host.appendChild(panel);
    }
    if (global.CondorTrailsObserveForChat) global.CondorTrailsObserveForChat(actions);
  }

  function openMailto(subject, body) {
    var form = lastSubmittedForm;
    var fullBody = (body ? body + "\n\n" : "") + sourceLine(form);
    var url =
      "mailto:" +
      CONTACT_EMAIL +
      "?subject=" +
      encodeURIComponent(subject) +
      "&body=" +
      encodeURIComponent(fullBody);
    renderFallbackPanel(form, subject, fullBody, url);
    global.location.href = url;
  }

  function formValuesAsBody(form) {
    var lines = [];
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled) return;
      var type = (el.type || "").toLowerCase();
      if ((type === "checkbox" || type === "radio") && !el.checked) return;
      if (type === "submit" || type === "button") return;
      var value = el.value;
      if (el.tagName === "SELECT" && el.selectedOptions && el.selectedOptions[0]) {
        value = el.selectedOptions[0].textContent.replace(/\s+/g, " ").trim();
      }
      if (value == null || String(value).trim() === "") return;
      lines.push(el.name + ": " + String(value).trim());
    });
    return lines.join("\n");
  }

  function submitEmailViaMailto(e, subject, introLine) {
    e.preventDefault();
    var form = e.target;
    var input = form.querySelector('input[type="email"]');
    var email = input && input.value.trim();
    if (!email) {
      if (input) input.focus();
      return;
    }
    var body = (introLine ? introLine + "\n\n" : "") + "Email: " + email;
    openMailto(subject, body);
  }

  function handleNewsletterSubmit(e) {
    submitEmailViaMailto(
      e,
      "Newsletter signup — Condor Trails",
      "Please add this address to the Condor Trails newsletter."
    );
  }

  global.CONDOR_TRAILS_CONTACT_EMAIL = CONTACT_EMAIL;
  global.openCondorTrailsMailto = openMailto;
  global.condorTrailsFormValuesAsBody = formValuesAsBody;
  global.handleNewsletterSubmit = handleNewsletterSubmit;
  global.handleFooterNewsletterSubmit = handleNewsletterSubmit;
  global.handleBlogNewsletterSubmit = handleNewsletterSubmit;
  global.handleLeadMagnetSubmit = function (e) {
    submitEmailViaMailto(
      e,
      "Travel guide request — Condor Trails",
      "Please send the requested travel guide to this address."
    );
  };

  // Trip-page inquiry form: name, email, and an optional message.
  // TODO: Replace this mailto: fallback with a form-service endpoint
  // (for example a Formspree form action such as
  // https://formspree.io/f/YOUR_FORM_ID) once an account is configured.
  global.handleTripInquirySubmit = function (e) {
    e.preventDefault();
    var form = e.target;
    var nameInput = form.querySelector('[name="Name"]');
    var emailInput = form.querySelector('input[type="email"]');
    var name = nameInput && nameInput.value.trim();
    var email = emailInput && emailInput.value.trim();
    if (!name) {
      if (nameInput) nameInput.focus();
      return;
    }
    if (!email) {
      if (emailInput) emailInput.focus();
      return;
    }

    var tripName = (form.getAttribute("data-trip-name") || "Peru").trim();
    var subject = "Inquiry: " + tripName + " — Condor Trails";
    openMailto(subject, formValuesAsBody(form));

    form.style.display = "none";
    var wrap = form.closest(".trip-inquiry-form-wrap") || form.parentNode;
    var success = wrap && wrap.querySelector(".form-success");
    if (success) success.classList.add("show");
  };

  // ---------------------------------------------------------------
  // Mobile: keep the floating chat button off form buttons, and show
  // that the trip highlight strip can be swiped.
  // ---------------------------------------------------------------
  var CHAT_AVOID =
    'form button[type="submit"], form .btn-next, form .btn-back, form .btn-submit, ' +
    ".step-nav .btn, .step-nav button, .enquiry-fallback-actions";
  var chatObserver = null;
  var chatVisible = [];

  function applyChatTuck() {
    var trigger = global.document.querySelector(".chat-trigger");
    if (!trigger) return;
    var small = global.matchMedia && global.matchMedia("(max-width: 768px)").matches;
    var open = trigger.getAttribute("aria-expanded") === "true";
    trigger.classList.toggle("is-tucked", !!(small && !open && chatVisible.length > 0));
  }

  function observeForChat(el) {
    if (chatObserver && el) chatObserver.observe(el);
  }
  global.CondorTrailsObserveForChat = observeForChat;

  function buildChatObserver() {
    if (chatObserver) chatObserver.disconnect();
    chatVisible = [];
    chatObserver = null;
    var small = global.matchMedia && global.matchMedia("(max-width: 768px)").matches;
    if (!small || !("IntersectionObserver" in global)) {
      applyChatTuck();
      return;
    }
    // Watch only the bottom strip of the screen where the chat button sits.
    var top = Math.max(0, global.innerHeight - 88);
    chatObserver = new global.IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          var i = chatVisible.indexOf(en.target);
          if (en.isIntersecting && i === -1) chatVisible.push(en.target);
          if (!en.isIntersecting && i !== -1) chatVisible.splice(i, 1);
        });
        applyChatTuck();
      },
      { rootMargin: "-" + top + "px 0px 0px 0px" }
    );
    Array.prototype.forEach.call(global.document.querySelectorAll(CHAT_AVOID), observeForChat);
  }

  function setupChatTuck() {
    var tries = 0;
    (function waitForTrigger() {
      var trigger = global.document.querySelector(".chat-trigger");
      if (!trigger && tries++ < 20) {
        global.setTimeout(waitForTrigger, 250);
        return;
      }
      buildChatObserver();
      if (trigger && global.MutationObserver) {
        new global.MutationObserver(applyChatTuck).observe(trigger, {
          attributes: true,
          attributeFilter: ["aria-expanded"]
        });
      }
    })();
    var timer = null;
    global.addEventListener("resize", function () {
      global.clearTimeout(timer);
      timer = global.setTimeout(buildChatObserver, 200);
    });
  }

  function setupHighlightStrip() {
    var strip = global.document.querySelector(".trip-highlights-grid");
    if (!strip) return;
    function update() {
      strip.classList.toggle("has-more", strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 4);
    }
    strip.addEventListener("scroll", update, { passive: true });
    global.addEventListener("resize", update);
    update();
  }

  captureSource();
  function onReady() {
    setupChatTuck();
    setupHighlightStrip();
  }
  if (global.document.readyState === "loading") {
    global.document.addEventListener("DOMContentLoaded", onReady);
  } else {
    onReady();
  }
})(window);
