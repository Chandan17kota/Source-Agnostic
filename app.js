const state = {
  cases: [],
  activeId: null,
  outcome: "all",
  country: "all",
  query: "",
  candidateMode: "all",
  evidence: null,
  activeDataset: "train_source1",
  evidenceCountry: "all",
  evidenceQuery: "",
  evidencePage: 0,
  activeRecordId: null,
  activeGroundTruthId: null,
};

const caseList = document.querySelector("#case-list");
const caseDetail = document.querySelector("#case-detail");
const searchInput = document.querySelector("#case-search");

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function outcomeOf(item) {
  if (item.selectedIds.length === 0) return "zero";
  if (item.selectedIds.length === 1) return "one";
  return "many";
}

function outcomeLabel(item) {
  const count = item.selectedIds.length;
  if (count === 0) return "0 selected";
  return `${count} selected`;
}

function filteredCases() {
  const query = state.query.trim().toLowerCase();
  return state.cases.filter((item) => {
    const matchesOutcome = state.outcome === "all" || outcomeOf(item) === state.outcome;
    const matchesCountry = state.country === "all" || item.country === state.country;
    const matchesQuery = !query || [item.id, item.name, item.address, item.country]
      .some((value) => value.toLowerCase().includes(query));
    return matchesOutcome && matchesCountry && matchesQuery;
  });
}

function renderCounts() {
  const counts = { all: state.cases.length, zero: 0, one: 0, many: 0 };
  state.cases.forEach((item) => { counts[outcomeOf(item)] += 1; });
  document.querySelector("#count-all").textContent = counts.all;
  document.querySelector("#count-zero").textContent = counts.zero;
  document.querySelector("#count-one").textContent = counts.one;
  document.querySelector("#count-many").textContent = counts.many;
}

function renderCaseList() {
  const visible = filteredCases();
  caseList.replaceChildren();

  if (visible.length === 0) {
    caseList.append(node("p", "empty-list", "No examples match these filters. Try another country or search term."));
    renderCaseDetail(null);
    return;
  }

  if (!visible.some((item) => item.id === state.activeId)) {
    state.activeId = visible[0].id;
  }

  visible.forEach((item) => {
    const button = node("button", `case-option${item.id === state.activeId ? " is-active" : ""}`);
    button.type = "button";
    button.setAttribute("aria-pressed", String(item.id === state.activeId));
    button.addEventListener("click", () => {
      state.activeId = item.id;
      state.candidateMode = "all";
      document.querySelectorAll(".candidate-filter").forEach((filter) => {
        filter.classList.toggle("is-active", filter.dataset.candidateMode === "all");
      });
      renderCaseList();
    });

    const id = node("span", "case-option-id", item.id);
    const country = node("span", "case-option-country", item.country);
    const name = node("span", "case-option-name", item.name || "Unnamed business");
    const outcome = node("span", "case-option-outcome", outcomeLabel(item));
    button.append(id, country, name, outcome);
    caseList.append(button);
  });

  renderCaseDetail(state.cases.find((item) => item.id === state.activeId) || null);
}

function renderCandidateList(item) {
  const list = document.querySelector("#candidate-list");
  if (!list) return;
  list.replaceChildren();

  const candidates = item.candidates.filter((candidate) => {
    if (state.candidateMode === "selected") return candidate.selected;
    if (state.candidateMode === "not-selected") return !candidate.selected;
    return true;
  });

  if (candidates.length === 0) {
    list.append(node("div", "no-candidates", state.candidateMode === "selected"
      ? "No candidates were selected in the recorded output."
      : "Every surfaced candidate is selected in this recorded output."));
    return;
  }

  candidates.forEach((candidate) => {
    const card = node("article", `candidate-card${candidate.selected ? " is-selected" : ""}`);
    const head = node("div", "candidate-head");
    head.append(
      node("span", "candidate-id", candidate.id),
      node("span", "source-pill", candidate.source),
    );
    card.append(
      head,
      node("div", "candidate-name", candidate.name || "Unnamed business"),
      node("p", "candidate-address", candidate.address || "Address not provided"),
      node("span", "candidate-status", candidate.selected ? "In recorded output" : "Candidate only"),
    );
    list.append(card);
  });
}

function renderCaseDetail(item) {
  caseDetail.replaceChildren();
  if (!item) {
    caseDetail.append(node("div", "loading-state", "Choose an example to inspect its recorded output."));
    return;
  }

  const top = node("div", "case-topline");
  const badges = node("div", "case-badges");
  badges.append(
    node("span", "badge badge-country", item.country),
    node("span", `badge badge-output${item.selectedIds.length === 0 ? " zero" : ""}`, outcomeLabel(item)),
    node("span", "badge", "Recorded test row"),
  );
  for(const [label,view] of [["Golden Record ↗","golden"],["Identity Graph ↗","graph"]]){
    const action=node("button","action",label);
    action.onclick=()=>identityLab.open(item.id,view);
    badges.append(action);
  }
  top.append(badges, node("span", "case-record-id", item.id));

  const flow = node("div", "resolution-flow");
  const sourceCard = node("article", "flow-card source-card");
  sourceCard.append(node("div", "flow-label", "01 / SOURCE RECORD"));
  const sourceTitle = node("div", "flow-title", item.name || "Unnamed business");
  const fields = node("div", "data-fields");
  const nameField = node("div");
  nameField.append(node("div", "data-field-label", "Business name"), node("div", "data-field-value", item.name || "Not provided"));
  const addressField = node("div");
  addressField.append(node("div", "data-field-label", "Business address"), node("div", "data-field-value", item.address || "Not provided"));
  fields.append(nameField, addressField);
  sourceCard.append(sourceTitle, fields);

  const candidateCount = item.candidates.length;
  const candidatesCard = node("article", "flow-card candidate-summary-card");
  candidatesCard.append(
    node("div", "flow-label", "02 / BLOCKING OUTPUT"),
    node("div", "flow-value", String(candidateCount)),
    node("div", "flow-title", "Candidate records"),
    node("p", "flow-copy", "IDs from the candidate-pairs TSV. The list is the available pool, not a set of confirmed matches."),
  );

  const outputCard = node("article", "flow-card output-summary-card");
  outputCard.append(
    node("div", "flow-label", "03 / RECORDED DECISION"),
    node("div", "flow-value", String(item.selectedIds.length)),
    node("div", "flow-title", item.selectedIds.length === 0 ? "No links emitted" : "Links in final output"),
    node("p", "flow-copy", "Read from the matching-results TSV. The artifact does not include pair-level scores or rationale."),
  );

  flow.append(sourceCard, node("div", "flow-connector", "→"), candidatesCard, node("div", "flow-connector", "→"), outputCard);

  const candidateHeading = node("div", "candidate-heading");
  const headingText = node("div");
  headingText.append(node("h3", "", "Candidate pool"), node("p", "", "Exact candidate records for this S1 · original artifact order"));
  const filters = node("div", "candidate-filters");
  [
    ["all", `All ${candidateCount}`],
    ["selected", `Selected ${item.selectedIds.length}`],
    ["not-selected", `Other ${candidateCount - item.selectedIds.length}`],
  ].forEach(([mode, label]) => {
    const button = node("button", `candidate-filter${state.candidateMode === mode ? " is-active" : ""}`, label);
    button.type = "button";
    button.dataset.candidateMode = mode;
    button.addEventListener("click", () => {
      state.candidateMode = mode;
      filters.querySelectorAll(".candidate-filter").forEach((filter) => {
        filter.classList.toggle("is-active", filter.dataset.candidateMode === mode);
      });
      renderCandidateList(item);
    });
    filters.append(button);
  });
  candidateHeading.append(headingText, filters);

  const candidateList = node("div", "candidate-list");
  candidateList.id = "candidate-list";

  const outputPanel = node("section", "output-panel");
  const outputHead = node("div", "output-panel-head");
  outputHead.append(node("span", "output-panel-title", "Raw matching-results row · TSV"));
  const copy = node("button", "copy-button", "Copy row");
  copy.type = "button";
  copy.addEventListener("click", async () => {
    const row = `${item.id}\t${item.selectedIds.join(",")}`;
    try {
      await navigator.clipboard.writeText(row);
      copy.textContent = "Copied";
      window.setTimeout(() => { copy.textContent = "Copy row"; }, 1500);
    } catch (error) {
      copy.textContent = "Copy unavailable";
      copy.setAttribute("aria-label", `Could not copy row: ${error.message}`);
    }
  });
  outputHead.append(copy);
  const outputHeader = node("div", "output-row output-header");
  outputHeader.append(node("span", "", "source1_entity_id"), node("span", "", "matched_entity_ids"));
  const outputRow = node("div", "output-row");
  outputRow.append(node("span", "", item.id), node("span", "", item.selectedIds.join(",")));
  outputPanel.append(outputHead, outputHeader, outputRow, node("p", "output-disclaimer", "Empty second column means the recorded output contains no selected IDs. No explanation or confidence is available for this row."));

  caseDetail.append(top, flow, candidateHeading, candidateList, outputPanel);
  renderCandidateList(item);
}

function setTab(tabName) {
  document.querySelectorAll(".tab-button").forEach((button) => {
    const active = button.dataset.tab === tabName;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    const active = panel.id === `panel-${tabName}`;
    panel.hidden = !active;
    panel.classList.toggle("is-hidden", !active);
  });
}

const numberFormat = new Intl.NumberFormat("en-US");
const evidencePageSize = 10;

function formatted(value) {
  return numberFormat.format(value);
}

function selectedDataset() {
  return state.evidence?.datasets.find((dataset) => dataset.key === state.activeDataset);
}

function updateEvidenceSummary() {
  if (!state.evidence) return;
  const trainRows = state.evidence.datasets
    .filter((dataset) => dataset.split === "Training")
    .reduce((sum, dataset) => sum + dataset.rowCount, 0);
  const testRows = state.evidence.datasets
    .filter((dataset) => dataset.split === "Test")
    .reduce((sum, dataset) => sum + dataset.rowCount, 0);
  document.querySelector("#evidence-train-records").textContent = formatted(trainRows);
  document.querySelector("#evidence-test-records").textContent = formatted(testRows);
  document.querySelector("#evidence-train-links").textContent = formatted(state.evidence.groundTruth.linkCount);
  document.querySelector("#evidence-test-links").textContent = formatted(state.evidence.testOutputs.selectedLinks);

  const output = state.evidence.testOutputs;
  populateStats(output, trainRows + testRows);
  const stats = document.querySelector("#output-stats-grid");
  stats.replaceChildren();
  [
    ["Candidate rows", formatted(output.candidateRows), `${formatted(output.candidateIds)} IDs · mean ${output.meanCandidates} · p95 ${output.p95Candidates}`],
    ["Final output rows", formatted(output.matchingRows), "one recorded row per test source-1 record"],
    ["Selected links", formatted(output.selectedLinks), "IDs emitted in the matching output"],
    ["Empty predictions", formatted(output.emptyPredictions), "output row contains no selected IDs"],
    ["One-link predictions", formatted(output.oneLinkPredictions), "rows with exactly one selected ID"],
    ["Two- or three-link rows", formatted(output.twoOrThreeLinkPredictions), "rows with two or three selected IDs"],
    ["Four-or-more-link rows", formatted(output.fourOrMoreLinkPredictions), "rows with at least four selected IDs"],
    ["Mean selected links", output.meanSelectedLinks.toFixed(3), `${formatted(output.selectedLinks)} total selected IDs`],
  ].forEach(([label, value, note]) => {
    const card = node("div", "output-stat");
    card.append(node("span", "output-stat-label", label), node("strong", "output-stat-value", value), node("span", "output-stat-note", note));
    stats.append(card);
  });
}

function renderEvidenceRecord(record, dataset) {
  const inspector = document.querySelector("#record-inspector");
  inspector.replaceChildren(
    node("div", "section-kicker", "RAW RECORD INSPECTOR"),
    node("h3", "", record ? record.id : "No sampled row"),
  );
  if (!record) {
    inspector.append(node("p", "", "No row matches the current filters. Try another country or query."));
    return;
  }
  inspector.append(node("span", "badge badge-country", record.country));
  const fields = [
    ["entity_id", record.id],
    ["business_name", record.name || "(empty)"],
    ["business_address", record.address || "(empty)"],
    ["country", record.country],
  ];
  const list = node("dl", "raw-field-list");
  fields.forEach(([label, value]) => {
    list.append(node("dt", "", label), node("dd", "", value));
  });
  inspector.append(list);
  const meta = node("p", "record-source-note", `${dataset.file} · sampled row · source values before normalization`);
  inspector.append(meta);
  if(dataset.split==="Test"){
    const lookup=node("button","action","Find linked identity →");
    lookup.onclick=()=>identityLab.find(record.id);
    inspector.append(lookup);
  }
}

function renderEvidenceTable() {
  if (!state.evidence) return;
  const dataset = selectedDataset();
  if (!dataset) throw new Error(`Unknown evidence dataset: ${state.activeDataset}`);

  const countrySelect = document.querySelector("#evidence-country");
  const countryOptions = ["all", ...Object.keys(dataset.countryCounts)];
  const currentCountry = countryOptions.includes(state.evidenceCountry) ? state.evidenceCountry : "all";
  state.evidenceCountry = currentCountry;
  countrySelect.replaceChildren();
  countryOptions.forEach((country) => {
    const option = node("option", "", country === "all" ? "All countries" : country);
    option.value = country;
    countrySelect.append(option);
  });
  countrySelect.value = currentCountry;

  const query = state.evidenceQuery.trim().toLowerCase();
  const matches = dataset.sampleRows.filter((record) => {
    const matchesCountry = currentCountry === "all" || record.country === currentCountry;
    const matchesQuery = !query || [record.id, record.name, record.address, record.country]
      .some((value) => value.toLowerCase().includes(query));
    return matchesCountry && matchesQuery;
  });
  const pageCount = Math.max(1, Math.ceil(matches.length / evidencePageSize));
  state.evidencePage = Math.min(state.evidencePage, pageCount - 1);
  const start = state.evidencePage * evidencePageSize;
  const shown = matches.slice(start, start + evidencePageSize);

  const countrySummary = Object.entries(dataset.countryCounts)
    .map(([country, count]) => `${country} ${formatted(count)}`)
    .join(" · ");
  document.querySelector("#dataset-meta").textContent =
    `${dataset.file} · ${formatted(dataset.rowCount)} raw rows · ${dataset.sampleRows.length} sampled here · ${countrySummary} · empty names ${formatted(dataset.missingName)} · empty addresses ${formatted(dataset.missingAddress)}`;

  const body = document.querySelector("#evidence-table-body");
  body.replaceChildren();
  if (shown.length === 0) {
    const row = node("tr");
    const cell = node("td", "table-empty", "No sampled rows match. The full compressed file is not searched in-browser.");
    cell.colSpan = 4;
    row.append(cell);
    body.append(row);
    renderEvidenceRecord(null, dataset);
  } else {
    shown.forEach((record) => {
      const row = node("tr");
      const idCell = node("td");
      const open = node("button", "record-open", record.id);
      open.type = "button";
      open.classList.toggle("is-active", record.id === state.activeRecordId);
      open.addEventListener("click", () => {
        state.activeRecordId = record.id;
        renderEvidenceTable();
      });
      idCell.append(open);
      row.append(idCell, node("td", "country-cell", record.country), node("td", "", record.name || "(empty)"),
        node("td", "address-cell", record.address || "(empty)"));
      body.append(row);
    });
    const selected = shown.find((record) => record.id === state.activeRecordId) || shown[0];
    state.activeRecordId = selected.id;
    renderEvidenceRecord(selected, dataset);
  }

  const pagination = document.querySelector("#sample-pagination");
  pagination.replaceChildren();
  const range = matches.length === 0 ? "0 sampled rows" :
    `${formatted(start + 1)}–${formatted(Math.min(start + evidencePageSize, matches.length))} of ${formatted(matches.length)} sampled rows`;
  pagination.append(node("span", "", range));
  const controls = node("div", "page-controls");
  const previous = node("button", "page-button", "Previous");
  previous.type = "button";
  previous.disabled = state.evidencePage === 0;
  previous.addEventListener("click", () => { state.evidencePage -= 1; renderEvidenceTable(); });
  const next = node("button", "page-button", "Next");
  next.type = "button";
  next.disabled = state.evidencePage >= pageCount - 1;
  next.addEventListener("click", () => { state.evidencePage += 1; renderEvidenceTable(); });
  controls.append(previous, node("span", "page-number", `${state.evidencePage + 1} / ${pageCount}`), next);
  pagination.append(controls);
}

function renderGroundTruthDetail(example) {
  const detail = document.querySelector("#ground-truth-detail");
  detail.replaceChildren(
    node("div", "section-kicker", "SELECTED TRAINING EXAMPLE"),
    node("h3", "", example.id),
  );
  const count = example.matchedIds.length;
  detail.append(node("span", `badge${count === 0 ? " zero" : " badge-output"}`, count === 0 ? "0 labeled links" : `${count} labeled links`));
  const source = example.source1;
  const reference = node("div", "gt-reference");
  reference.append(
    node("div", "data-field-label", "Source 1 · raw training row"),
    node("strong", "", source.name || "(empty name)"),
    node("span", "", source.address || "(empty address)"),
    node("small", "", `${source.id} · ${source.country}`),
  );
  detail.append(reference, node("div", "gt-matches-label", "GROUND-TRUTH MATCHES"));

  if (example.matchedRecords.length === 0) {
    detail.append(node("div", "gt-empty", "The labeled target for this training row is empty: no S2/S3 entities."));
    return;
  }

  const matches = node("div", "gt-match-records");
  example.matchedRecords.forEach((record) => {
    const card = node("article", "gt-match-record");
    card.append(
      node("span", "source-pill", record.id.slice(0, 2)),
      node("strong", "", record.name || "(empty name)"),
      node("span", "", record.id),
      node("p", "", record.address || "(empty address)"),
    );
    matches.append(card);
  });
  detail.append(matches);
}

function renderGroundTruthList() {
  const list = document.querySelector("#ground-truth-list");
  list.replaceChildren();
  state.evidence.groundTruth.sampleRows.forEach((example) => {
    const button = node("button", `gt-case${example.id === state.activeGroundTruthId ? " is-active" : ""}`);
    button.type = "button";
    button.setAttribute("aria-pressed", String(example.id === state.activeGroundTruthId));
    button.append(
      node("span", "gt-case-outcome", example.outcome === "many" ? `${example.matchedIds.length} links` : `${example.outcome} link${example.outcome === "one" ? "" : "s"}`),
      node("span", "gt-case-id", example.id),
      node("span", "gt-case-country", example.source1.country),
    );
    button.addEventListener("click", () => {
      state.activeGroundTruthId = example.id;
      renderGroundTruthList();
      renderGroundTruthDetail(example);
    });
    list.append(button);
  });
  const active = state.evidence.groundTruth.sampleRows.find((example) => example.id === state.activeGroundTruthId)
    || state.evidence.groundTruth.sampleRows[0];
  if (active) {
    state.activeGroundTruthId = active.id;
    renderGroundTruthDetail(active);
  }
}

function loadEvidence(data) {
  state.evidence = data;
  const trainS1 = data.datasets.find((dataset) => dataset.key === "train_source1");
  if (!trainS1) throw new Error("Training source-1 statistics are missing.");
  state.activeDataset = trainS1.key;
  document.querySelector("#evidence-dataset").value = trainS1.key;
  updateEvidenceSummary();
  renderEvidenceTable();
  renderGroundTruthList();
}

document.querySelectorAll(".tab-button").forEach((button) => {
  button.addEventListener("click", () => setTab(button.dataset.tab));
});

document.querySelectorAll(".rail-filter").forEach((button) => {
  button.addEventListener("click", () => {
    state.outcome = button.dataset.outcome;
    document.querySelectorAll(".rail-filter").forEach((filter) => {
      filter.classList.toggle("is-active", filter === button);
    });
    renderCaseList();
  });
});

document.querySelectorAll(".country-chip").forEach((button) => {
  button.addEventListener("click", () => {
    state.country = button.dataset.country;
    document.querySelectorAll(".country-chip").forEach((filter) => {
      filter.classList.toggle("is-active", filter === button);
    });
    renderCaseList();
  });
});

searchInput.addEventListener("input", () => {
  state.query = searchInput.value;
  renderCaseList();
});

document.addEventListener("keydown", (event) => {
  if (location.hash === "#explorer" && event.key === "/" && document.activeElement !== searchInput && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    searchInput.focus();
  }
});

document.querySelector("#evidence-dataset").addEventListener("change", (event) => {
  state.activeDataset = event.target.value;
  state.evidencePage = 0;
  state.activeRecordId = null;
  renderEvidenceTable();
});

document.querySelector("#evidence-country").addEventListener("change", (event) => {
  state.evidenceCountry = event.target.value;
  state.evidencePage = 0;
  state.activeRecordId = null;
  renderEvidenceTable();
});

document.querySelector("#evidence-search").addEventListener("input", (event) => {
  state.evidenceQuery = event.target.value;
  state.evidencePage = 0;
  state.activeRecordId = null;
  renderEvidenceTable();
});

fetch("demo-cases.json")
  .then((response) => {
    if (!response.ok) throw new Error(`Could not load demo-cases.json (${response.status})`);
    return response.json();
  })
  .then((cases) => {
    if (!Array.isArray(cases) || cases.length === 0) throw new Error("The sample file is empty or has an invalid format.");
    state.cases = cases;
    state.activeId = cases[0].id;
    populateOverview(cases);
    renderCounts();
    renderCaseList();
  })
  .catch((error) => {
    caseDetail.replaceChildren(node("div", "error-state", `Example data could not be loaded: ${error.message}. Serve this folder over HTTP and verify demo-cases.json is present.`));
    caseList.replaceChildren(node("p", "empty-list", "Examples unavailable."));
  });

fetch("evidence-data.json")
  .then((response) => {
    if (!response.ok) throw new Error(`Could not load evidence-data.json (${response.status})`);
    return response.json();
  })
  .then(loadEvidence)
  .catch((error) => {
    document.querySelector("#evidence-train-records").textContent = "Unavailable";
    document.querySelector("#evidence-test-records").textContent = "Unavailable";
    document.querySelector("#evidence-train-links").textContent = "Unavailable";
    document.querySelector("#evidence-test-links").textContent = "Unavailable";
    document.querySelector("#dataset-meta").textContent = error.message;
    document.querySelector("#evidence-table-body").replaceChildren();
    const row = node("tr");
    const cell = node("td", "table-empty", `Evidence data could not be loaded: ${error.message}`);
    cell.colSpan = 4;
    row.append(cell);
    document.querySelector("#evidence-table-body").append(row);
    document.querySelector("#output-stats-grid").replaceChildren(node("div", "error-state", "Output statistics are unavailable because evidence-data.json could not be loaded."));
    document.querySelector("#ground-truth-list").replaceChildren(node("div", "error-state", `Evidence data could not be loaded: ${error.message}`));
  });
