/* =========================================================
   Renoir · form recensioni (multi-step, senza dipendenze)
   ========================================================= */

(function () {
  "use strict";

  var cfg = window.REVIEW_CONFIG || {};
  var form = document.getElementById("reviewForm");
  if (!form) return;

  var STEPS = ["intro", "dati", "q1", "q2", "q3", "pubblica", "fine"];

  var PROGRESS = {
    intro:    { pct: 0,   label: "" },
    dati:     { pct: 15,  label: "I tuoi dati" },
    q1:       { pct: 42,  label: "Domanda 1 di 3" },
    q2:       { pct: 64,  label: "Domanda 2 di 3" },
    q3:       { pct: 82,  label: "Domanda 3 di 3" },
    pubblica: { pct: 94,  label: "Ultimo passo" },
    fine:     { pct: 100, label: "Fatto" }
  };

  var progressEl = document.getElementById("progress");
  var progressBar = document.getElementById("progressBar");
  var progressLabel = document.getElementById("progressLabel");
  var live = document.getElementById("liveRegion");
  var formError = document.getElementById("formError");
  var doneName = document.getElementById("doneName");

  var npsButtons = Array.prototype.slice.call(document.querySelectorAll("#nps button"));
  var npsValue = document.getElementById("npsValue");
  var npsError = document.getElementById("err-nps");
  var publError = document.getElementById("err-pubblicazione");

  var state = { nps: null, current: "intro", sending: false };

  function configured() {
    return !!(cfg && cfg.endpoint);
  }

  /* ------------------------- helpers ------------------------- */

  function stepEl(name) { return document.getElementById("step-" + name); }
  function field(name) { return document.getElementById(name); }
  function wrapper(name) { return document.getElementById("field-" + name); }

  function setFieldError(name, message) {
    var wrap = wrapper(name);
    var err = document.getElementById("err-" + name);
    if (wrap) wrap.classList.add("has-error");
    if (err && message) err.textContent = message;
    var input = field(name);
    if (input) input.setAttribute("aria-invalid", "true");
  }

  function clearFieldError(name) {
    var wrap = wrapper(name);
    var err = document.getElementById("err-" + name);
    if (wrap) wrap.classList.remove("has-error");
    var input = field(name);
    if (input) input.removeAttribute("aria-invalid");
    if (err) err.style.display = "";
  }

  function showFormError(html) {
    if (!formError) return;
    formError.innerHTML = html;
    formError.classList.add("is-visible");
  }

  function hideFormError() {
    if (!formError) return;
    formError.classList.remove("is-visible");
    formError.innerHTML = "";
  }

  function announce(text) { if (live) live.textContent = text; }

  function scrollTop() {
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }

  /* ------------------------- navigazione ------------------------- */

  function go(name) {
    var target = stepEl(name);
    if (!target || STEPS.indexOf(name) === -1) return;

    STEPS.forEach(function (key) {
      var el = stepEl(key);
      if (el) el.classList.toggle("is-active", key === name);
    });

    state.current = name;

    var meta = PROGRESS[name] || { pct: 0, label: "" };

    if (progressEl) progressEl.hidden = (name === "intro");
    if (progressBar) progressBar.style.width = meta.pct + "%";
    if (progressLabel) progressLabel.textContent = meta.label;

    hideFormError();
    scrollTop();

    var heading = target.querySelector("h1, h2");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      try { heading.focus({ preventScroll: true }); } catch (err) {}
      heading.removeAttribute("tabindex");
    }

    announce(meta.label ? meta.label + ". " + (heading ? heading.textContent : "") : (heading ? heading.textContent : ""));

    var firstInput = target.querySelector("input:not(.hp), textarea");
    if (firstInput && name !== "intro" && name !== "fine" && name !== "pubblica") {
      setTimeout(function () {
        try { firstInput.focus({ preventScroll: true }); } catch (err) {}
      }, 240);
    }

    if (name === "fine" && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", location.pathname + "?inviata=1");
    }
  }

  /* ------------------------- validazioni ------------------------- */

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

  function validateDati() {
    var ok = true;

    var nome = (field("nome").value || "").trim();
    if (nome.length < 2) { setFieldError("nome", "Scrivi il tuo nome."); ok = false; }
    else clearFieldError("nome");

    var email = (field("email").value || "").trim();
    if (!EMAIL_RE.test(email)) { setFieldError("email", "Inserisci un indirizzo email valido."); ok = false; }
    else clearFieldError("email");

    var azienda = (field("azienda").value || "").trim();
    if (azienda.length < 2) { setFieldError("azienda", "Scrivi il nome della tua azienda."); ok = false; }
    else clearFieldError("azienda");

    if (!ok) {
      var firstBad = form.querySelector(".has-error input");
      if (firstBad) firstBad.focus();
    }
    return ok;
  }

  function validateEsperienza() {
    var value = (field("esperienza").value || "").trim();
    if (value.length < 5) {
      setFieldError("esperienza", "Scrivi almeno qualche parola (5 caratteri).");
      field("esperienza").focus();
      return false;
    }
    clearFieldError("esperienza");
    return true;
  }

  function validateNps() {
    if (state.nps === null) {
      if (npsError) npsError.style.display = "block";
      if (npsButtons[0]) npsButtons[0].focus();
      return false;
    }
    if (npsError) npsError.style.display = "none";
    return true;
  }

  function validatePubblicazione() {
    var picked = form.querySelector('input[name="pubblicazione"]:checked');
    if (!picked) {
      if (publError) publError.style.display = "block";
      return false;
    }
    if (publError) publError.style.display = "none";
    return true;
  }

  /* ------------------------- eventi UI ------------------------- */

  form.addEventListener("click", function (event) {
    var nextBtn = event.target.closest("[data-next]");
    var prevBtn = event.target.closest("[data-prev]");

    if (nextBtn) {
      event.preventDefault();

      if (state.current === "dati" && !validateDati()) return;
      if (state.current === "q1" && !validateEsperienza()) return;
      if (state.current === "q2" && !validateNps()) return;

      go(nextBtn.getAttribute("data-next"));
      return;
    }

    if (prevBtn) {
      event.preventDefault();
      go(prevBtn.getAttribute("data-prev"));
    }
  });

  ["nome", "email", "azienda", "esperienza"].forEach(function (name) {
    var input = field(name);
    if (!input) return;
    input.addEventListener("input", function () {
      var wrap = wrapper(name);
      if (wrap && wrap.classList.contains("has-error")) clearFieldError(name);
    });
  });

  // Invio = avanti (nelle textarea serve Cmd/Ctrl + Invio)
  form.addEventListener("keydown", function (event) {
    if (event.key !== "Enter") return;

    var el = event.target;
    if (el.tagName === "BUTTON" || el.tagName === "A" || el.type === "submit") return;
    if (el.tagName === "TEXTAREA" && !(event.metaKey || event.ctrlKey)) return;

    var map = { dati: "q1", q1: "q2", q2: "q3", q3: "pubblica" };
    var target = map[state.current];
    if (!target) return;

    event.preventDefault();

    if (state.current === "dati" && !validateDati()) return;
    if (state.current === "q1" && !validateEsperienza()) return;
    if (state.current === "q2" && !validateNps()) return;

    go(target);
  });

  /* ------------------------- NPS ------------------------- */

  npsButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var value = parseInt(btn.getAttribute("data-value"), 10);
      state.nps = value;

      npsButtons.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });

      if (npsError) npsError.style.display = "none";

      if (npsValue) {
        var label = value <= 6
          ? "Ci serve sapere cosa non ha funzionato."
          : value <= 8
            ? "Bene, ma possiamo fare meglio."
            : "Ottimo: grazie.";

        npsValue.textContent = "Hai scelto " + value + "/10. " + label;
        npsValue.classList.add("is-visible");
      }
    });
  });


  /* ------------------------- invio ------------------------- */

  function collect() {
    var criticita = (field("criticita").value || "").trim();
    var picked = form.querySelector('input[name="pubblicazione"]:checked');

    return {
      nome: (field("nome").value || "").trim(),
      email: (field("email").value || "").trim().toLowerCase(),
      azienda: (field("azienda").value || "").trim(),
      esperienza: (field("esperienza").value || "").trim(),
      nps: state.nps,
      criticita: criticita.length ? criticita : null,
      pubblicazione: picked ? picked.value : "no",
      source: "renoir.site/review",
      user_agent: (navigator.userAgent || "").slice(0, 400),
      referrer: (document.referrer || "").slice(0, 400)
    };
  }

  function setSending(sending) {
    state.sending = sending;
    if (!submitBtn) return;

    submitBtn.disabled = sending;
    if (sending) {
      submitBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Invio in corso…';
    } else {
      submitBtn.textContent = "Invia recensione";
    }
  }

  function finish() {
    var nome = (field("nome").value || "").trim();
    if (doneName) {
      doneName.textContent = nome ? nome.split(/\s+/)[0] : "grazie";
    }
    setSending(false);
    go("fine");
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();

    if (state.sending) return;
    if (!validatePubblicazione()) return;

    // Honeypot: se compilato è un bot, fingiamo successo senza salvare
    var honey = document.getElementById("website");
    if (honey && honey.value) {
      finish();
      return;
    }

    if (!configured()) {
      showFormError("Configurazione mancante: il progetto Supabase non è ancora collegato in <code>review/config.js</code>. Scrivici a <a href=\"mailto:amine@renoir.site\">amine@renoir.site</a>.");
      return;
    }

    setSending(true);
    hideFormError();

    fetch(cfg.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify(collect())
    })
    .then(function (res) {
      if (res.ok) return null;
      return res.text().then(function (text) {
        throw new Error("HTTP " + res.status + " · " + text.slice(0, 300));
      });
    })
    .then(function () {
      finish();
    })
    .catch(function (err) {
      setSending(false);
      showFormError("Non siamo riusciti a salvare la recensione. Riprova tra poco, oppure scrivici a <a href=\"mailto:amine@renoir.site\">amine@renoir.site</a>.");
      if (window.console) console.error("[review] invio fallito:", err);
    });
  });

  /* ------------------------- menu mobile ------------------------- */

  var burger = document.querySelector(".nav-burger");
  var navMobile = document.getElementById("navMobile");

  if (burger && navMobile) {
    burger.addEventListener("click", function () {
      var open = burger.getAttribute("aria-expanded") === "true";
      burger.setAttribute("aria-expanded", String(!open));
      burger.setAttribute("aria-label", open ? "Apri il menu" : "Chiudi il menu");
      navMobile.hidden = open;
    });

    navMobile.addEventListener("click", function (event) {
      if (event.target.tagName === "A") {
        burger.setAttribute("aria-expanded", "false");
        navMobile.hidden = true;
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && burger.getAttribute("aria-expanded") === "true") {
        burger.setAttribute("aria-expanded", "false");
        burger.setAttribute("aria-label", "Apri il menu");
        navMobile.hidden = true;
        burger.focus();
      }
    });
  }

  /* ------------------------- avvio ------------------------- */

  go("intro");

})();

