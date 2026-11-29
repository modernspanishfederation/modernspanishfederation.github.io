(function () {
  "use strict";
  var statusEl = document.getElementById("gate-status");

  function say(text, isError) {
    statusEl.textContent = text;
    statusEl.className = isError ? "is-error" : "";
  }
  function resetWidget() {
    if (window.turnstile && typeof window.turnstile.reset === "function") window.turnstile.reset();
  }

  window.msfVerified = function (token) {
    if (!navigator.cookieEnabled) {
      say("Cookies are turned off. Enable cookies for this site, then try again.", true);
      return;
    }
    say("Verifying…");
    fetch("/api/verify", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ token: token })
    })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          return { ok: response.ok, data: data };
        });
      })
      .then(function (result) {
        if (result.ok) {
          say("Verified. Loading…");
          window.location.reload();
        } else {
          say((result.data && result.data.error) || "Verification failed. Please try again.", true);
          resetWidget();
        }
      })
      .catch(function () {
        say("Network problem. Please try again.", true);
        resetWidget();
      });
  };

  window.msfError = function () {
    say("The check could not load. Turn off any blocker for this site or try another browser.", true);
  };
  window.msfExpired = function () {
    say("The check expired. Please complete it again.", true);
  };
})();
