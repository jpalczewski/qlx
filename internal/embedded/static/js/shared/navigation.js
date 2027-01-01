// Keeps the address bar, browser history, top menu and global search in step
// with the page shown in #content.
(function () {
  "use strict";

  var qlx = window.qlx = window.qlx || {};
  var search = /** @type {HTMLInputElement | null} */ (document.getElementById("global-search"));
  var refocusSearch = false;

  function onSearchPage() {
    return window.location.pathname === "/search";
  }

  function load(path) {
    window.htmx.ajax("GET", path, { target: "#content", swap: "innerHTML" });
  }

  // ── Top menu ────────────────────────────────────────────────────────────

  /** Whether a menu link leads to the section the given path belongs to. */
  function ownsPath(href, path) {
    if (href === "/") return path === "/";
    if (href === "/containers" && path.indexOf("/items/") === 0) return true;
    return path === href || path.indexOf(href + "/") === 0;
  }

  /** Mark the current section in the top menu and mirror the query in the search box. */
  qlx.syncNavigation = function syncNavigation() {
    var path = window.location.pathname;
    var links = document.querySelectorAll("body > nav a[href]");
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute("href") || "";
      if (ownsPath(href, path)) links[i].setAttribute("aria-current", path === href ? "page" : "true");
      else links[i].removeAttribute("aria-current");
    }
    if (search) {
      search.value = onSearchPage() ? new URLSearchParams(window.location.search).get("q") || "" : "";
    }
  };

  // ── Global search ───────────────────────────────────────────────────────

  /** Leave the results: back to the page the search started from, or home. */
  function leaveSearch() {
    if (!onSearchPage()) return;
    refocusSearch = true;
    if (history.state && history.state.fromSearchBox) {
      history.back(); // popstate reloads the page the search started from
      return;
    }
    history.replaceState(null, "", "/");
    load("/");
    qlx.syncNavigation();
  }

  if (search) {
    search.addEventListener("htmx:beforeRequest", function (event) {
      if (search.value.trim()) return;
      event.preventDefault();
      leaveSearch();
    });

    // A late answer must not replace the page after the box was cleared.
    search.addEventListener("input", function () {
      if (!search.value.trim()) window.htmx.trigger(search, "htmx:abort");
    });

    // One history entry per search, not one per keystroke.
    search.addEventListener("htmx:afterRequest", function (event) {
      var detail = /** @type {CustomEvent} */ (event).detail;
      if (!detail || !detail.successful) return;
      var url = "/search?q=" + encodeURIComponent(detail.requestConfig.parameters.q || "");
      if (onSearchPage()) history.replaceState(history.state, "", url);
      else history.pushState({ fromSearchBox: true }, "", url);
      // Only the menu: the box may already hold newer text than this answer.
      var typed = search.value;
      qlx.syncNavigation();
      search.value = typed;
    });
  }

  // ── Back / forward ──────────────────────────────────────────────────────

  // Entries are pushed with the URL only, so the page has to be fetched again.
  window.addEventListener("popstate", function () {
    qlx.syncNavigation();
    load(window.location.pathname + window.location.search);
  });

  document.body.addEventListener("htmx:afterSettle", function (event) {
    var target = /** @type {CustomEvent} */ (event).detail.target;
    if (!refocusSearch || !search || !target || target.id !== "content") return;
    refocusSearch = false;
    search.focus();
  });

  qlx.syncNavigation();
})();
