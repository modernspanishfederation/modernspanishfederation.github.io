(() => {
  "use strict";

  const state = { clubs: [], standings: {}, fixtures: [] };
  const clubForm = document.getElementById("club-form");
  const fixtureForm = document.getElementById("fixture-form");
  const message = document.getElementById("admin-message");

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function showMessage(text, type) {
    message.textContent = text;
    message.dataset.type = type;
    message.hidden = false;
  }

  async function request(path, options) {
    const response = await fetch(path, {
      credentials: "same-origin",
      ...options
    });
    const text = await response.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new Error("Cloudflare returned an unexpected response. Check Access and the API deployment.");
    }
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
    return data;
  }

  async function refresh() {
    const data = await request("/api/state");
    state.clubs = data.clubs;
    state.standings = data.standings;
    state.fixtures = data.fixtures;
    renderClubs();
    renderFixtures();
    updateFixtureClubOptions();
  }

  function standingName(id) {
    return id === "hypermotion" ? "La Liga Hypermotion" : "La Liga";
  }

  function renderClubs() {
    document.getElementById("club-count").textContent = `${state.clubs.length} clubs`;
    document.getElementById("clubs-body").innerHTML = state.clubs.map((club) => `
      <tr>
        <td>${escapeHtml(standingName(club.standing_id))}</td>
        <td>${escapeHtml(club.name)}</td>
        <td>${escapeHtml(club.short)}</td>
        <td><div class="actions">
          <button type="button" class="secondary" data-edit-club="${escapeHtml(club.id)}">Edit</button>
          <button type="button" class="danger" data-delete-club="${escapeHtml(club.id)}">Delete</button>
        </div></td>
      </tr>
    `).join("");
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Invalid date" : date.toLocaleString();
  }

  function dateForInput(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  function renderFixtures() {
    const rows = state.fixtures.map((fixture) => {
      const score = fixture.status === "completed" ? `${fixture.homeGoals}-${fixture.awayGoals}` : "";
      return `
        <tr>
          <td>${escapeHtml(standingName(fixture.standingId))}</td>
          <td>${escapeHtml(formatDate(fixture.scheduledAt))}</td>
          <td>${escapeHtml(fixture.homeName)} vs ${escapeHtml(fixture.awayName)}</td>
          <td>${escapeHtml(fixture.status)}${score ? ` · ${escapeHtml(score)}` : ""}</td>
          <td>
            <form class="result-form" data-result-id="${escapeHtml(fixture.id)}">
              <input aria-label="Home goals" name="homeGoals" type="number" min="0" max="99" value="${fixture.homeGoals == null ? "" : fixture.homeGoals}" required>
              <span>–</span>
              <input aria-label="Away goals" name="awayGoals" type="number" min="0" max="99" value="${fixture.awayGoals == null ? "" : fixture.awayGoals}" required>
              <button type="submit">Save result</button>
            </form>
            <div class="fixture-actions">
              <button type="button" class="secondary" data-edit-fixture="${escapeHtml(fixture.id)}">Edit fixture</button>
              ${fixture.status === "completed" ? `<button type="button" class="secondary" data-clear-result="${escapeHtml(fixture.id)}">Clear result</button>` : ""}
              <button type="button" class="danger" data-delete-fixture="${escapeHtml(fixture.id)}">Delete fixture</button>
            </div>
          </td>
        </tr>
      `;
    });
    document.getElementById("fixtures-body").innerHTML = rows.join("")
      || '<tr><td colspan="5">No fixtures yet.</td></tr>';
  }

  function updateFixtureClubOptions(selectedHome, selectedAway) {
    const standingId = fixtureForm.elements.standingId.value;
    const clubs = state.clubs.filter((club) => club.standing_id === standingId);
    for (const [field, selected] of [["homeClubId", selectedHome], ["awayClubId", selectedAway]]) {
      const select = fixtureForm.elements[field];
      select.innerHTML = clubs.map((club) =>
        `<option value="${escapeHtml(club.id)}">${escapeHtml(club.name)}</option>`
      ).join("");
      if (selected && clubs.some((club) => club.id === selected)) select.value = selected;
    }
  }

  function setFormValues(form, values) {
    for (const [name, value] of Object.entries(values)) {
      if (form.elements[name]) form.elements[name].value = value == null ? "" : value;
    }
  }

  function resetClubForm() {
    clubForm.reset();
    clubForm.elements.id.value = "";
    clubForm.elements.accent.value = "#f50000";
    document.getElementById("save-club").textContent = "Add club";
    document.getElementById("cancel-club").hidden = true;
  }

  function resetFixtureForm() {
    fixtureForm.reset();
    fixtureForm.elements.id.value = "";
    updateFixtureClubOptions();
    document.getElementById("save-fixture").textContent = "Add fixture";
    document.getElementById("cancel-fixture").hidden = true;
  }

  clubForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(clubForm).entries());
    const id = data.id;
    delete data.id;
    try {
      await request(id ? `/api/admin/clubs/${encodeURIComponent(id)}` : "/api/admin/clubs", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      resetClubForm();
      await refresh();
      showMessage("Club saved.", "success");
    } catch (error) {
      showMessage(error.message, "error");
    }
  });

  fixtureForm.elements.standingId.addEventListener("change", () => updateFixtureClubOptions());
  fixtureForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(fixtureForm).entries());
    const id = data.id;
    delete data.id;
    try {
      data.scheduledAt = new Date(data.scheduledAt).toISOString();
      const saved = await request(id ? `/api/admin/fixtures/${encodeURIComponent(id)}` : "/api/admin/fixtures", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      resetFixtureForm();
      await refresh();
      showMessage(saved.resultCleared
        ? "Fixture updated. Its old result was cleared; enter the new result."
        : "Fixture saved.", "success");
    } catch (error) {
      showMessage(error.message, "error");
    }
  });

  document.getElementById("cancel-club").addEventListener("click", resetClubForm);
  document.getElementById("cancel-fixture").addEventListener("click", resetFixtureForm);
  document.addEventListener("click", async (event) => {
    const editClub = event.target.closest("[data-edit-club]");
    const deleteClub = event.target.closest("[data-delete-club]");
    const editFixture = event.target.closest("[data-edit-fixture]");
    const deleteFixture = event.target.closest("[data-delete-fixture]");
    const clearResult = event.target.closest("[data-clear-result]");
    try {
      if (editClub) {
        const club = state.clubs.find((item) => item.id === editClub.dataset.editClub);
        if (!club) throw new Error("Club not found. Refresh and try again.");
        setFormValues(clubForm, {
          id: club.id,
          standingId: club.standing_id,
          name: club.name,
          short: club.short,
          logo: club.logo,
          location: club.location,
          accent: club.accent
        });
        document.getElementById("save-club").textContent = "Save club";
        document.getElementById("cancel-club").hidden = false;
      } else if (deleteClub && window.confirm("Delete this club? Clubs used by fixtures cannot be deleted.")) {
        await request(`/api/admin/clubs/${encodeURIComponent(deleteClub.dataset.deleteClub)}`, { method: "DELETE" });
        await refresh();
        showMessage("Club deleted.", "success");
      } else if (editFixture) {
        const fixture = state.fixtures.find((item) => item.id === editFixture.dataset.editFixture);
        if (!fixture) throw new Error("Fixture not found. Refresh and try again.");
        fixtureForm.elements.standingId.value = fixture.standingId;
        updateFixtureClubOptions(fixture.homeClubId, fixture.awayClubId);
        setFormValues(fixtureForm, {
          id: fixture.id,
          homeClubId: fixture.homeClubId,
          awayClubId: fixture.awayClubId,
          scheduledAt: dateForInput(fixture.scheduledAt)
        });
        document.getElementById("save-fixture").textContent = "Save fixture";
        document.getElementById("cancel-fixture").hidden = false;
        fixtureForm.scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (deleteFixture && window.confirm("Delete this fixture and its result?")) {
        await request(`/api/admin/fixtures/${encodeURIComponent(deleteFixture.dataset.deleteFixture)}`, { method: "DELETE" });
        await refresh();
        showMessage("Fixture deleted.", "success");
      } else if (clearResult && window.confirm("Clear this result and return the fixture to scheduled?")) {
        await request(`/api/admin/results/${encodeURIComponent(clearResult.dataset.clearResult)}`, { method: "DELETE" });
        await refresh();
        showMessage("Result cleared.", "success");
      }
    } catch (error) {
      showMessage(error.message, "error");
    }
  });

  document.addEventListener("submit", async (event) => {
    const form = event.target.closest(".result-form");
    if (!form) return;
    event.preventDefault();
    const scores = Object.fromEntries(new FormData(form).entries());
    try {
      await request(`/api/admin/results/${encodeURIComponent(form.dataset.resultId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scores)
      });
      await refresh();
      showMessage("Result saved and standings recalculated.", "success");
    } catch (error) {
      showMessage(error.message, "error");
    }
  });

  refresh().catch((error) => showMessage(error.message, "error"));
})();
