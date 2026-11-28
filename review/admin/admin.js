/* =========================================================
   Renoir · pannello recensioni (admin)
   Legge le recensioni tramite RPC protetta da password.
   ========================================================= */

(function () {
  "use strict";

  var cfg = window.REVIEW_CONFIG || {};
  var SESSION_KEY = "renoir_review_pw";

  var state = { password: "", items: [], filter: "all", query: "" };

  var els = {
    loginView: document.getElementById("loginView"),
    dashView: document.getElementById("dashView"),
    loginForm: document.getElementById("loginForm"),
    password: document.getElementById("password"),
    loginBtn: document.getElementById("loginBtn"),
    loginError: document.getElementById("loginError"),
    refreshBtn: document.getElementById("refreshBtn"),
    exportBtn: document.getElementById("exportBtn"),
    logoutBtn: document.getElementById("logoutBtn"),
    statTotal: document.getElementById("statTotal"),
    statNps: document.getElementById("statNps"),
    statPromoters: document.getElementById("statPromoters"),
    statPublishable: document.getElementById("statPublishable"),
    search: document.getElementById("search"),
    countLabel: document.getElementById("countLabel"),
    list: document.getElementById("list"),
    empty: document.getElementById("emptyState")
  };

  /* ------------------------- api ------------------------- */

  function apiUrl() {
    return (cfg && cfg.endpoint) || "/api/review";
  }

  function configured() {
    return !!(cfg && cfg.endpoint);
  }

  function loadReviews(password) {
    return fetch(apiUrl(), {
      method: "GET",
      headers: {
        "Accept": "application/json",
        "x-admin-password": password
      },
      cache: "no-store"
    }).then(function (res) {
      if (res.status === 401 || res.status === 403) {
        throw new Error("password");
      }
      if (!res.ok) {
        return res.text().then(function (text) {
          throw new Error("HTTP " + res.status + " · " + text.slice(0, 200));
        });
      }
      return res.json();
    }).then(function (data) {
      return Array.isArray(data) ? data : [];
    });
  }

  /* ------------------------- viste ------------------------- */

  function showLogin(message) {
    state.password = "";
    els.dashView.hidden = true;
    els.loginView.hidden = false;
    els.refreshBtn.hidden = true;
    els.exportBtn.hidden = true;
    els.logoutBtn.hidden = true;

    if (message) {
      els.loginError.textContent = message;
      els.loginError.classList.add("is-visible");
    } else {
      els.loginError.classList.remove("is-visible");
    }

    setTimeout(function () { els.password.focus(); }, 50);
  }

  function showDash() {
    els.loginView.hidden = true;
    els.dashView.hidden = false;
    els.refreshBtn.hidden = false;
    els.exportBtn.hidden = false;
    els.logoutBtn.hidden = false;
  }

  function setLoginBusy(busy) {
    els.loginBtn.disabled = busy;
    els.loginBtn.textContent = busy ? "Verifico…" : "Entra";
  }

  /* ------------------------- utilità ------------------------- */

  function formatDate(value) {
    var d = new Date(value);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" }) +
      " · " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  }

  function npsClass(n) {
    if (n >= 9) return "is-promoter";
    if (n >= 7) return "is-passive";
    return "is-detractor";
  }

  function publishLabel(value) {
    if (value === "si_con_nomi") return { text: "Pubblicabile · con nomi", cls: "tag-ok" };
    if (value === "si_anonima") return { text: "Pubblicabile · anonima", cls: "tag-anon" };
    return { text: "Non pubblicabile", cls: "tag-no" };
  }

  function initials(name) {
    return (name || "?").trim().charAt(0).toUpperCase();
  }

  /* ------------------------- rendering ------------------------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function filteredItems() {
    var q = state.query.trim().toLowerCase();

    return state.items.filter(function (item) {
      if (state.filter === "publishable" && item.pubblicazione === "no") return false;
      if (state.filter === "promoters" && !(item.nps >= 9)) return false;
      if (state.filter === "detractors" && !(item.nps <= 6)) return false;
      if (state.filter === "critical" && !(item.criticita && String(item.criticita).trim())) return false;

      if (!q) return true;

      var hay = [item.nome, item.azienda, item.email, item.esperienza, item.criticita]
        .filter(Boolean).join(" ").toLowerCase();

      return hay.indexOf(q) !== -1;
    });
  }

  function renderStats() {
    var total = state.items.length;
    var sum = state.items.reduce(function (acc, item) { return acc + (Number(item.nps) || 0); }, 0);
    var promoters = state.items.filter(function (item) { return item.nps >= 9; }).length;
    var publishable = state.items.filter(function (item) { return item.pubblicazione !== "no"; }).length;

    els.statTotal.textContent = String(total);
    els.statNps.textContent = total ? (sum / total).toFixed(1) : "—";
    els.statPromoters.textContent = total ? promoters + " · " + Math.round((promoters / total) * 100) + "%" : "—";
    els.statPublishable.textContent = String(publishable);
  }

  function buildCard(item) {
    var card = el("article", "rec");

    var head = el("div", "rec-head");
    var who = el("div", "rec-who");
    who.appendChild(el("h2", "rec-name", item.nome || "Senza nome"));
    who.appendChild(el("p", "rec-company", item.azienda || "—"));

    if (item.email) {
      var mail = el("a", "rec-email", item.email);
      mail.href = "mailto:" + item.email;
      who.appendChild(mail);
    }

    var badge = el("div", "nps-badge " + npsClass(Number(item.nps) || 0), String(item.nps != null ? item.nps : "—"));
    badge.title = "Voto " + (item.nps != null ? item.nps : "—") + " su 10";

    head.appendChild(who);
    head.appendChild(badge);
    card.appendChild(head);

    var body = el("div", "rec-body");
    body.appendChild(el("p", "rec-quote", item.esperienza || "—"));

    if (item.criticita && String(item.criticita).trim()) {
      var critic = el("blockquote", "rec-critic");
      critic.appendChild(el("span", "rec-critic-label", "Cosa non è piaciuto"));
      critic.appendChild(document.createTextNode(item.criticita));
      body.appendChild(critic);
    }

    card.appendChild(body);

    var meta = el("div", "rec-meta");
    var publ = publishLabel(item.pubblicazione);
    meta.appendChild(el("span", "tag " + publ.cls, publ.text));
    meta.appendChild(el("span", "", formatDate(item.created_at)));

    var actions = el("div", "rec-actions");

    var copyBtn = el("button", "mini", "Copia");
    copyBtn.type = "button";
    copyBtn.addEventListener("click", function () { copyReview(item, copyBtn); });

    actions.appendChild(copyBtn);
    meta.appendChild(actions);
    card.appendChild(meta);

    return card;
  }

  function render() {
    var items = filteredItems();

    els.list.innerHTML = "";
    items.forEach(function (item) {
      els.list.appendChild(buildCard(item));
    });

    els.empty.hidden = items.length > 0;

    var total = state.items.length;
    els.countLabel.textContent = items.length === total
      ? total + (total === 1 ? " recensione" : " recensioni")
      : items.length + " di " + total + " recensioni";

    renderStats();
  }



  /* ------------------------- azioni ------------------------- */

  function reviewText(item) {
    var lines = ['"' + (item.esperienza || "").trim() + '"'];

    var who = [item.nome, item.azienda].filter(Boolean).join(", ");
    if (who) lines.push("— " + who);
    if (item.nps != null) lines.push("Voto: " + item.nps + "/10");

    return lines.join("\n");
  }

  function copyReview(item, button) {
    var text = reviewText(item);
    var done = function () {
      var original = button.textContent;
      button.textContent = "Copiato";
      setTimeout(function () { button.textContent = original; }, 1400);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); done(); } catch (err) {}
    document.body.removeChild(area);
  }

  function csvCell(value) {
    var s = value === null || value === undefined ? "" : String(value);
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    var rows = filteredItems();
    if (!rows.length) return;

    var header = ["Data", "Nome", "Email", "Azienda", "Voto", "Esperienza", "Cosa non è piaciuto", "Pubblicazione"];
    var lines = [header.map(csvCell).join(";")];

    rows.forEach(function (item) {
      lines.push([
        csvCell(formatDate(item.created_at)),
        csvCell(item.nome),
        csvCell(item.email),
        csvCell(item.azienda),
        csvCell(item.nps),
        csvCell(item.esperienza),
        csvCell(item.criticita),
        csvCell(item.pubblicazione)
      ].join(";"));
    });

    var blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "recensioni-renoir-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function refresh() {
    if (!state.password) return;
    els.refreshBtn.disabled = true;

    loadReviews(state.password).then(function (items) {
      state.items = items;
      render();
    }).catch(function (err) {
      if (err && err.message === "password") {
        sessionStorage.removeItem(SESSION_KEY);
        showLogin("Sessione scaduta o password cambiata.");
      } else if (window.console) {
        console.error("[admin] caricamento fallito:", err);
      }
    }).then(function () {
      els.refreshBtn.disabled = false;
    });
  }

  /* ------------------------- eventi ------------------------- */

  els.loginForm.addEventListener("submit", function (event) {
    event.preventDefault();

    var pwd = (els.password.value || "").trim();
    if (!pwd) return;

    setLoginBusy(true);
    els.loginError.classList.remove("is-visible");

    loadReviews(pwd).then(function (items) {
      state.password = pwd;
      state.items = items;
      sessionStorage.setItem(SESSION_KEY, pwd);
      els.password.value = "";
      showDash();
      render();
    }).catch(function (err) {
      var message = (err && err.message === "password")
        ? "Password errata."
        : "Errore di connessione. Riprova.";

      els.loginError.textContent = message;
      els.loginError.classList.add("is-visible");
      if (window.console) console.error("[admin] login fallito:", err);
    }).then(function () {
      setLoginBusy(false);
    });
  });

  els.logoutBtn.addEventListener("click", function () {
    sessionStorage.removeItem(SESSION_KEY);
    state.items = [];
    state.password = "";
    showLogin("");
  });

  els.refreshBtn.addEventListener("click", refresh);
  els.exportBtn.addEventListener("click", exportCsv);

  els.search.addEventListener("input", function () {
    state.query = els.search.value;
    render();
  });

  document.querySelectorAll(".chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
      document.querySelectorAll(".chip").forEach(function (c) { c.classList.remove("is-active"); });
      chip.classList.add("is-active");
      state.filter = chip.getAttribute("data-filter");
      render();
    });
  });

  /* ------------------------- avvio ------------------------- */

  if (!configured()) {
    els.loginError.textContent = "Configurazione mancante: imposta la anon key in review/config.js.";
    els.loginError.classList.add("is-visible");
    return;
  }

  var saved = sessionStorage.getItem(SESSION_KEY);

  if (saved) {
    loadReviews(saved).then(function (items) {
      state.password = saved;
      state.items = items;
      showDash();
      render();
    }).catch(function () {
      sessionStorage.removeItem(SESSION_KEY);
      showLogin("");
    });
  } else {
    showLogin("");
  }

})();

