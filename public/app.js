(() => {
  "use strict";

  const standings = {
    "la-liga": {
      name: "La Liga",
      clubs: [
        { id: "athletic", name: "Athletic Club", short: "AC", logo: "spain_athletic-club_3000x3000.football-logos.cc.png", location: "", accent: "#eeeeee" },
        { id: "atletico", name: "Atletico Madrid", short: "ATM", logo: "spain_atletico-madrid_3000x3000.football-logos.cc.png", location: "Madrid", accent: "#d51b30" },
        { id: "barcelona", name: "Barcelona", short: "FCB", logo: "spain_barcelona_3000x3000.football-logos.cc.png", location: "Catalonia", accent: "#234184" },
        { id: "betis", name: "Real Betis", short: "BET", logo: "spain_real-betis_3000x3000.football-logos.cc.png", location: "Seville", accent: "#35b95a" },
        { id: "realmadrid", name: "Real Madrid", short: "RMA", logo: "spain_real-madrid_3000x3000.football-logos.cc.png", location: "Madrid", accent: "#eeeeee" },
        { id: "sevilla", name: "Sevilla", short: "SEV", logo: "spain_sevilla_3000x3000.football-logos.cc.png", location: "Seville", accent: "#d51b30" },
        { id: "valencia", name: "Valencia", short: "VCF", logo: "spain_valencia_3000x3000.football-logos.cc.png", location: "Valencia", accent: "#e5aa28" },
        { id: "villarreal", name: "Villareal", short: "VIL", logo: "spain_villarreal_3000x3000.football-logos.cc.png", location: "Castellón", accent: "#e4c42a" }
      ]
    },
    hypermotion: {
      name: "La Liga Hypermotion",
      clubs: [
        { id: "almeria", name: "UD Almería", short: "ALM", logo: "spain_almeria_3000x3000.football-logos.cc.png", location: "Almería", accent: "#d71920" },
        { id: "burgos", name: "Burgos CF", short: "BUR", logo: "spain_burgos_3000x3000.football-logos.cc.png", location: "Burgos", accent: "#84202b" },
        { id: "castellon", name: "CD Castellón", short: "CAS", logo: "spain_castellon_3000x3000.football-logos.cc.png", location: "Castellón", accent: "#eeeeee" },
        { id: "eibar", name: "SD Eibar", short: "EIB", logo: "spain_eibar_3000x3000.football-logos.cc.png", location: "Eibar", accent: "#d51b30" },
        { id: "girona", name: "Girona FC", short: "GIR", logo: "spain_girona_3000x3000.football-logos.cc.png", location: "Girona", accent: "#d71920" },
        { id: "granada", name: "Granada CF", short: "GRA", logo: "spain_granada_3000x3000.football-logos.cc.png", location: "Granada", accent: "#d51b30" },
        { id: "mallorca", name: "RCD Mallorca", short: "MAL", logo: "spain_mallorca_3000x3000.football-logos.cc.png", location: "Palma", accent: "#d51b30" },
        { id: "sportinggijon", name: "Sporting Gijón", short: "SPO", logo: "spain_sporting-gijon_3000x3000.football-logos.cc.png", location: "Gijón", accent: "#d51b30" }
      ]
    }
  };
  let fixtures = [];
  const config = window.MSF_CONFIG || {};
  // Empty base URL = same origin (the site and its API live on the same domain).
  const apiBaseUrl = typeof config.apiBaseUrl === "string" ? config.apiBaseUrl.replace(/\/+$/, "") : "";

  // CSP forbids inline style attributes, so accent colours are applied through the CSSOM.
  function applyAccents(root) {
    (root || document).querySelectorAll("[data-accent]").forEach((element) => {
      const accent = element.getAttribute("data-accent") || "";
      if (/^#[0-9a-f]{6}$/i.test(accent)) element.style.setProperty("--club-accent", accent);
    });
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function numeric(value) {
    const result = Number(value);
    return Number.isFinite(result) ? result : 0;
  }

  function formMarkup(form = []) {
    const history = Array.isArray(form) ? form : [];
    return Array.from({ length: 5 }, (_, index) => {
      const result = history[index] || "";
      const validResult = ["W", "D", "L"].includes(result) ? result : "";
      return `<span class="form-dot${validResult ? ` form-dot--${validResult.toLowerCase()}` : ""}" aria-label="${validResult || "No result"}" title="${validResult || "No result"}"></span>`;
    }).join("");
  }

  function logoContentsMarkup(club) {
    return `<img src="Images/${escapeHtml(club.logo)}" alt=""><span class="team-logo-fallback">${escapeHtml(club.short)}</span>`;
  }

  function activateTeamLogos(root) {
    applyAccents(root);
    root.querySelectorAll(".team-logo img").forEach((image) => {
      const showLogo = () => {
        if (image.naturalWidth > 0) image.parentElement.classList.add("has-logo");
      };
      if (image.complete) showLogo();
      else image.addEventListener("load", showLogo, { once: true });
    });
  }

  function renderStandings() {
    const standingsGrid = document.getElementById("standings-grid");
    const totalClubs = Object.values(standings).reduce((total, standing) => total + standing.clubs.length, 0);
    const completedFixtures = fixtures.filter((fixture) => fixture.status === "completed");
    const totalGoals = completedFixtures.reduce((total, fixture) => total + numeric(fixture.homeGoals) + numeric(fixture.awayGoals), 0);
    document.getElementById("stat-clubs").textContent = String(totalClubs);
    document.getElementById("stat-played").textContent = String(completedFixtures.length);
    document.getElementById("stat-goals").textContent = String(totalGoals);
    document.getElementById("stat-next").textContent = "—";
    document.getElementById("footer-club-summary").textContent = `${totalClubs} clubs across ${Object.keys(standings).length} standings`;
    standingsGrid.innerHTML = Object.entries(standings).map(([standingId, standing]) => `
      <section class="standings-section" aria-labelledby="standing-title-${standingId}">
        <div class="standings-heading">
          <div>
            <h2 id="standing-title-${standingId}">${standing.name.toUpperCase()} STANDINGS</h2>
            <p class="leader-line">LEADER <span>${standing.clubs.length ? `${escapeHtml(standing.clubs[0].name)} · ${numeric(standing.clubs[0].points)} pts` : "—"}</span></p>
          </div>
          <p class="playoff-note"><i></i> TOP 4 — PLAYOFFS</p>
        </div>
        <div class="table-scroll">
          <table class="standings-table">
            <thead><tr><th>#</th><th>CLUB</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>PTS</th><th>LAST 5</th></tr></thead>
            <tbody>${standing.clubs.map((club, index) => `
              <tr class="${index < 4 ? "playoff-row" : ""}">
                <td class="position-cell">${index + 1}</td>
                <td class="club-name-cell"><span class="team-logo team-logo--table" data-accent="${escapeHtml(club.accent)}">${logoContentsMarkup(club)}</span><strong>${escapeHtml(club.name.toUpperCase())}</strong></td>
                <td>${numeric(club.played)}</td><td>${numeric(club.wins)}</td><td>${numeric(club.draws)}</td><td>${numeric(club.losses)}</td><td>${numeric(club.goalsFor)}</td><td>${numeric(club.goalsAgainst)}</td><td>${numeric(club.goalDifference)}</td><td class="points-cell">${numeric(club.points)}</td>
                <td class="form-cell">${formMarkup(club.form)}</td>
              </tr>
            `).join("")}</tbody>
          </table>
        </div>
      </section>
    `).join("");
    activateTeamLogos(standingsGrid);
    renderClubs();
  }

  function renderClubs() {
    const clubGrid = document.getElementById("club-grid");
    clubGrid.innerHTML = Object.entries(standings).map(([standingId, standing]) => `
      <section class="club-group" aria-labelledby="club-group-${standingId}">
        <h2 class="club-group-title" id="club-group-${standingId}">${escapeHtml(standing.name.toUpperCase())}</h2>
        <div class="clubs-grid">${standing.clubs.map((club, index) => `
          <a class="club-card" href="#club-${escapeHtml(club.id)}" data-club="${escapeHtml(club.id)}" data-accent="${escapeHtml(club.accent)}">
            <div class="club-card-top">
              <div class="club-card-identity"><span class="team-logo team-logo--card" data-accent="${escapeHtml(club.accent)}">${logoContentsMarkup(club)}</span><div><h2>${escapeHtml(club.name.toUpperCase())}</h2>${club.location ? `<p>${escapeHtml(club.location.toUpperCase())}</p>` : ""}</div></div>
              <span class="club-card-rank">${index + 1}</span>
            </div>
            <div class="club-card-bottom">
              <div class="club-record"><span>${numeric(club.wins)}W</span><span>${numeric(club.draws)}D</span><span>${numeric(club.losses)}L</span></div>
              <div class="club-form"><span>${numeric(club.points)} PTS</span><div>${formMarkup(club.form)}</div></div>
            </div>
          </a>
        `).join("")}</div>
      </section>
    `).join("");
    activateTeamLogos(clubGrid);
  }

  function showClub(id, updateHistory) {
    const entry = Object.entries(standings).map(([standingId, standing]) => ({
      standingId,
      standing,
      club: standing.clubs.find((item) => item.id === id)
    })).find((item) => item.club);
    if (!entry) {
      showView("clubs", false);
      return;
    }
    const { standing, club } = entry;
    showView("clubs", false);
    document.getElementById("club-grid").hidden = true;
    document.getElementById("club-detail").hidden = false;
    document.getElementById("detail-standing").textContent = standing.name.toUpperCase();
    document.getElementById("detail-name").textContent = club.name.toUpperCase();
    document.getElementById("detail-location").textContent = club.location.toUpperCase();
    document.getElementById("detail-rank").textContent = `Rank ${standing.clubs.indexOf(club) + 1}`;
    document.getElementById("detail-points").textContent = String(numeric(club.points));
    document.getElementById("detail-played").textContent = String(numeric(club.played));
    document.getElementById("detail-wins").textContent = String(numeric(club.wins));
    document.getElementById("detail-draws").textContent = String(numeric(club.draws));
    document.getElementById("detail-losses").textContent = String(numeric(club.losses));
    document.getElementById("detail-goal-difference").textContent = String(numeric(club.goalDifference));
    document.getElementById("detail-goal-summary").textContent = `${numeric(club.goalsFor)} SCORED · ${numeric(club.goalsAgainst)} CONCEDED`;
    const clubForm = Array.isArray(club.form) ? club.form.slice(0, 5) : [];
    document.getElementById("detail-form").innerHTML = clubForm.length
      ? clubForm.map((result) => `<span class="form-result form-result--${escapeHtml(result.toLowerCase())}">${escapeHtml(result)}</span>`).join("")
      : '<span class="form-result">No result</span>'.repeat(5);
    const clubFixtures = fixtures.filter((fixture) => fixture.homeClubId === club.id || fixture.awayClubId === club.id);
    const playedFixtures = clubFixtures.filter((fixture) => fixture.status === "completed");
    const upcomingFixtures = clubFixtures.filter((fixture) => fixture.status !== "completed");
    document.getElementById("detail-matches").innerHTML = clubFixtures.slice(0, 3).map((fixture) =>
      `<p>${fixtureMarkup(fixture)}</p>`
    ).join("") || "<p>No matches scheduled yet.</p>";
    document.getElementById("detail-match-count").textContent = `${playedFixtures.length} PLAYED · ${upcomingFixtures.length} TO COME`;
    const badge = document.getElementById("detail-mark");
    badge.innerHTML = logoContentsMarkup(club);
    badge.style.setProperty("--club-accent", club.accent);
    activateTeamLogos(badge);
    if (updateHistory && location.hash !== `#club-${id}`) history.pushState({ view: "clubs", club: id }, "", `#club-${id}`);
  }

  function fixtureMarkup(fixture) {
    const score = fixture.status === "completed"
      ? `${numeric(fixture.homeGoals)}–${numeric(fixture.awayGoals)}`
      : "vs";
    return `<span>${escapeHtml(fixture.homeName)}</span> <strong>${score}</strong> <span>${escapeHtml(fixture.awayName)}</span>`;
  }

  function formatFixtureDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
  }

  function renderFixtures() {
    const upcoming = fixtures.filter((fixture) => fixture.status !== "completed")
      .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
    const results = fixtures.filter((fixture) => fixture.status === "completed")
      .sort((a, b) => new Date(b.scheduledAt) - new Date(a.scheduledAt));
    const fixtureCard = (fixture) => `
      <article class="public-fixture">
        <p>${escapeHtml(fixture.standingId === "hypermotion" ? "LA LIGA HYPERMOTION" : "LA LIGA")} · ${escapeHtml(formatFixtureDate(fixture.scheduledAt))}</p>
        <div>${fixtureMarkup(fixture)}</div>
      </article>
    `;
    document.getElementById("upcoming-fixtures").innerHTML = upcoming.map(fixtureCard).join("")
      || '<div class="empty-panel">No upcoming fixtures scheduled.</div>';
    document.getElementById("fixture-results").innerHTML = results.map(fixtureCard).join("")
      || '<div class="empty-panel">No results recorded yet.</div>';
    document.getElementById("home-fixtures").innerHTML = upcoming.slice(0, 2).map((fixture) =>
      `<p class="mini-fixture">${fixtureMarkup(fixture)}</p>`
    ).join("") || "No fixtures scheduled.";
    document.getElementById("home-results").innerHTML = results.slice(0, 2).map((fixture) =>
      `<p class="mini-fixture">${fixtureMarkup(fixture)}</p>`
    ).join("") || "No results yet this season.";
  }

  async function loadCloudflareData() {
    try {
      const response = await fetch(`${apiBaseUrl}/api/state`, {
        headers: { Accept: "application/json" },
        credentials: "same-origin"
      });
      if (response.status === 401) {
        // Verification session expired: reload once so the human check appears again.
        let recent = false;
        try {
          recent = Date.now() - Number(sessionStorage.getItem("msf-reload") || 0) < 60000;
          if (!recent) sessionStorage.setItem("msf-reload", String(Date.now()));
        } catch (storageError) { recent = true; }
        if (!recent) { location.reload(); return; }
      }
      if (!response.ok) throw new Error(`Cloudflare API returned ${response.status}.`);
      const data = await response.json();
      if (!data || !data.standings || !Array.isArray(data.fixtures)) {
        throw new Error("Cloudflare API returned an invalid league state.");
      }
      for (const standingId of Object.keys(standings)) {
        if (!Array.isArray(data.standings[standingId])) {
          throw new Error(`Cloudflare API is missing the ${standingId} standings.`);
        }
      }
      for (const standingId of Object.keys(standings)) {
        standings[standingId].clubs = data.standings[standingId];
      }
      fixtures = data.fixtures;
      document.getElementById("live-data-status").hidden = true;
      renderStandings();
      renderFixtures();
      restoreRoute();
    } catch (error) {
      const status = document.getElementById("live-data-status");
      status.textContent = `Cloudflare league data is unavailable. Showing the local baseline instead. ${error.message}`;
      status.hidden = false;
      console.error("Could not load Cloudflare league data:", error);
    }
  }

  function showView(name, updateHistory) {
    const activeView = ["standings", "fixtures", "clubs"].includes(name) ? name : "standings";
    document.querySelectorAll(".view").forEach((view) => {
      const visible = view.dataset.page === activeView;
      view.classList.toggle("is-visible", visible);
      view.hidden = !visible;
    });
    document.querySelectorAll(".nav-link[data-view]").forEach((link) => {
      const active = link.dataset.view === activeView;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    document.querySelector(".main-nav").classList.remove("is-open");
    document.querySelector(".menu-toggle").setAttribute("aria-expanded", "false");
    if (activeView === "clubs") {
      document.getElementById("club-detail").hidden = true;
      document.getElementById("club-grid").hidden = Object.values(standings).every((standing) => standing.clubs.length === 0);
    }
    if (updateHistory && location.hash !== `#${activeView}`) history.pushState({ view: activeView }, "", `#${activeView}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function restoreRoute() {
    const clubRoute = location.hash.match(/^#club-([a-z0-9-]+)$/);
    if (clubRoute) showClub(clubRoute[1], false);
    else showView(location.hash.slice(1), false);
  }

  document.addEventListener("click", (event) => {
    const allClubs = event.target.closest("[data-action='all-clubs']");
    if (allClubs) {
      event.preventDefault();
      showView("clubs", true);
      return;
    }
    const clubCard = event.target.closest("[data-club]");
    if (clubCard) {
      event.preventDefault();
      showClub(clubCard.dataset.club, true);
      return;
    }
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) {
      event.preventDefault();
      showView(viewButton.dataset.view, true);
    }
  });
  document.querySelector(".menu-toggle").addEventListener("click", (event) => {
    const menu = document.querySelector(".main-nav");
    const open = !menu.classList.contains("is-open");
    menu.classList.toggle("is-open", open);
    event.currentTarget.setAttribute("aria-expanded", String(open));
    event.currentTarget.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  });
  if (typeof config.adminUrl === "string" && config.adminUrl) {
    document.querySelectorAll("[data-admin-link]").forEach((link) => {
      link.href = config.adminUrl;
    });
  }
  window.addEventListener("popstate", restoreRoute);
  window.addEventListener("hashchange", restoreRoute);

  renderStandings();
  renderFixtures();
  restoreRoute();
  loadCloudflareData();
})();
