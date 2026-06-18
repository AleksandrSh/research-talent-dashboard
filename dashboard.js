const params = new URLSearchParams(window.location.search);
const initialName = params.get("name") || "";
const initialArea = params.get("area") || "";
const initialLocation = params.get("location") || "";
const initialMode = params.get("mode") || (initialArea && !initialName ? "area" : "candidate");
const activeMode = initialMode === "area" ? "area" : "candidate";

const title = document.querySelector("#title");
const nameInput = document.querySelector("#nameInput");
const searchForm = document.querySelector("#searchForm");
const candidateView = document.querySelector("#candidateView");
const areaView = document.querySelector("#areaView");
const candidateMode = document.querySelector("#candidateMode");
const areaMode = document.querySelector("#areaMode");
const reverseForm = document.querySelector("#reverseForm");
const areaInput = document.querySelector("#areaInput");
const locationInput = document.querySelector("#locationInput");
const summaryText = document.querySelector("#summaryText");
const scoreValue = document.querySelector("#scoreValue");
const authorsEl = document.querySelector("#authors");
const papersEl = document.querySelector("#papers");
const expertiseEl = document.querySelector("#expertise");
const linksEl = document.querySelector("#links");
const notesEl = document.querySelector("#notes");
const reverseResultsEl = document.querySelector("#reverseResults");
const authorStatus = document.querySelector("#authorStatus");
const paperStatus = document.querySelector("#paperStatus");
const expertiseStatus = document.querySelector("#expertiseStatus");
const reverseStatus = document.querySelector("#reverseStatus");
const areaSearchCacheKey = "researchTalentDashboard.lastAreaSearch";

const sourceLinks = [
  ["Google Scholar", (q) => `https://scholar.google.com/scholar?q=${q}`],
  ["Google Patents", (q) => `https://patents.google.com/?q=${q}`],
  ["Semantic Scholar", (q) => `https://www.semanticscholar.org/search?q=${q}&sort=relevance`],
  ["OpenReview", (q) => `https://openreview.net/search?term=${q}`],
  ["arXiv", (q) => `https://arxiv.org/search/?query=${q}&searchtype=all`],
  ["DBLP", (q) => `https://dblp.org/search?q=${q}`],
  ["ACL Anthology", (q) => `https://aclanthology.org/search/?q=${q}`],
  ["GitHub", (q) => `https://github.com/search?q=${q}&type=users`],
  ["Hugging Face", (q) => `https://huggingface.co/search/full-text?q=${q}`]
];

function cleanNumber(value) {
  return new Intl.NumberFormat().format(value || 0);
}

function setStatus(el, text, tone = "") {
  el.textContent = text;
  el.dataset.tone = tone;
}

function setMode(mode) {
  const isAreaMode = mode === "area";
  areaView.hidden = !isAreaMode;
  candidateView.hidden = isAreaMode;
  searchForm.hidden = isAreaMode;
  candidateMode.classList.toggle("active", !isAreaMode);
  areaMode.classList.toggle("active", isAreaMode);
  candidateMode.setAttribute("aria-selected", String(!isAreaMode));
  areaMode.setAttribute("aria-selected", String(isAreaMode));

  if (isAreaMode) {
    title.textContent = "Find Researchers by Area";
  } else if (nameInput.value.trim()) {
    title.textContent = nameInput.value.trim();
  } else {
    title.textContent = "Candidate Lookup";
  }
}

function replaceUrlParams(mode, values = {}) {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("mode", mode);

  if (mode === "candidate" && values.name) {
    url.searchParams.set("name", values.name);
  }

  if (mode === "area" && values.area) {
    url.searchParams.set("area", values.area);
    if (values.location) {
      url.searchParams.set("location", values.location);
    }
  }

  history.replaceState(null, "", url);
}

function emptyState(message) {
  const div = document.createElement("div");
  div.className = "empty";
  div.textContent = message;
  return div;
}

function getCachedAreaSearch() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(areaSearchCacheKey) || "null");
    if (!cached?.area || !Array.isArray(cached.researchers)) return null;
    return cached;
  } catch {
    return null;
  }
}

function setCachedAreaSearch(area, location, researchers) {
  try {
    sessionStorage.setItem(areaSearchCacheKey, JSON.stringify({
      area,
      location,
      researchers,
      savedAt: Date.now()
    }));
  } catch {
    // Cache restore is a convenience; the dashboard still works without it.
  }
}

function restoreCachedAreaSearch() {
  const cached = getCachedAreaSearch();
  if (!cached) return false;

  areaInput.value = cached.area;
  locationInput.value = cached.location || "";
  renderReverseResults(cached.researchers, cached.area, cached.location || "");
  return true;
}

function card(titleText, meta, href) {
  const item = document.createElement(href ? "a" : "div");
  item.className = "item";
  if (href) {
    item.href = href;
    item.target = "_blank";
    item.rel = "noreferrer";
  }

  const titleNode = document.createElement("strong");
  titleNode.textContent = titleText;
  const metaNode = document.createElement("span");
  metaNode.textContent = meta;
  item.append(titleNode, metaNode);
  return item;
}

function authorCard(author) {
  const item = document.createElement("div");
  item.className = "item";

  const titleNode = document.createElement("a");
  titleNode.className = "item-title";
  titleNode.href = author.url;
  titleNode.target = "_blank";
  titleNode.rel = "noreferrer";
  titleNode.textContent = author.name;

  const metaNode = document.createElement("span");
  metaNode.textContent = author.meta;

  const actions = document.createElement("div");
  actions.className = "researcher-actions";
  const linkedIn = document.createElement("a");
  linkedIn.href = makeLinkedInSearchUrl(author);
  linkedIn.target = "_blank";
  linkedIn.rel = "noreferrer";
  linkedIn.textContent = "LinkedIn Search";
  actions.append(linkedIn);

  item.append(titleNode, metaNode, actions);
  return item;
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

async function getSemanticScholarAuthors(name) {
  const fields = [
    "name",
    "affiliations",
    "paperCount",
    "citationCount",
    "hIndex",
    "url",
    "papers.title",
    "papers.year",
    "papers.url",
    "papers.venue",
    "papers.citationCount",
    "papers.fieldsOfStudy"
  ].join(",");
  const url = `https://api.semanticscholar.org/graph/v1/author/search?query=${encodeURIComponent(name)}&limit=5&fields=${fields}`;
  const json = await fetchJson(url);
  return json.data || [];
}

async function getOpenAlexAuthors(name) {
  const url = `https://api.openalex.org/authors?search=${encodeURIComponent(name)}&per-page=5`;
  const json = await fetchJson(url);
  return json.results || [];
}

async function getOpenAlexWorks(author) {
  if (!author?.id) return [];
  const authorId = author.id.split("/").pop();
  const filter = encodeURIComponent(`authorships.author.id:${authorId}`);
  const url = `https://api.openalex.org/works?filter=${filter}&sort=cited_by_count:desc&per-page=10`;
  const json = await fetchJson(url);
  return json.results || [];
}

async function searchOpenAlexWorksByArea(area) {
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(area)}&sort=cited_by_count:desc&per-page=50`;
  const json = await fetchJson(url);
  return json.results || [];
}

function renderLinks(name) {
  linksEl.replaceChildren();
  const q = encodeURIComponent(`"${name}"`);
  sourceLinks.forEach(([label, makeUrl]) => {
    const link = document.createElement("a");
    link.className = "source-link";
    link.href = makeUrl(q);
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = label;
    linksEl.append(link);
  });
}

function renderAuthors(semanticAuthors, openAlexAuthors) {
  authorsEl.replaceChildren();

  const combined = [
    ...semanticAuthors.map((author) => ({
      name: author.name,
      meta: [
        author.affiliations?.slice(0, 2).join(", "),
        `${cleanNumber(author.paperCount)} papers`,
        `${cleanNumber(author.citationCount)} citations`,
        `h-index ${author.hIndex || 0}`
      ].filter(Boolean).join(" | "),
      url: author.url
    })),
    ...openAlexAuthors.map((author) => ({
      name: author.display_name,
      meta: [
        author.last_known_institution?.display_name,
        `${cleanNumber(author.works_count)} works`,
        `${cleanNumber(author.cited_by_count)} citations`
      ].filter(Boolean).join(" | "),
      url: author.id
    }))
  ];

  if (!combined.length) {
    authorsEl.append(emptyState("No public author matches found from the connected APIs."));
    setStatus(authorStatus, "No API matches", "muted");
    return;
  }

  combined.slice(0, 8).forEach((author) => {
    authorsEl.append(authorCard(author));
  });
  setStatus(authorStatus, `${combined.length} matches`, "good");
}

function renderPapers(semanticAuthors, openAlexWorks) {
  papersEl.replaceChildren();
  const semanticPapers = semanticAuthors
    .flatMap((author) => author.papers || [])
    .filter((paper) => paper.title)
    .sort((a, b) => (b.citationCount || 0) - (a.citationCount || 0))
    .map((paper) => ({
      title: paper.title,
      year: paper.year,
      venue: paper.venue,
      citations: paper.citationCount,
      url: paper.url
    }));
  const openAlexPapers = openAlexWorks
    .filter((work) => work.display_name)
    .map((work) => ({
      title: work.display_name,
      year: work.publication_year,
      venue: work.primary_location?.source?.display_name,
      citations: work.cited_by_count,
      url: work.doi || work.id
    }));
  const papers = [...semanticPapers, ...openAlexPapers].slice(0, 10);

  if (!papers.length) {
    papersEl.append(emptyState("No representative papers returned. Try the manual source links."));
    setStatus(paperStatus, "No papers", "muted");
    return;
  }

  papers.forEach((paper) => {
    const meta = [
      paper.year,
      paper.venue,
      `${cleanNumber(paper.citations)} citations`
    ].filter(Boolean).join(" | ");
    papersEl.append(card(paper.title, meta, paper.url));
  });
  setStatus(paperStatus, `${papers.length} papers`, "good");
}

function collectExpertiseAreas(semanticAuthors, openAlexWorks) {
  const areaMap = new Map();

  function addArea(name, weight, source) {
    if (!name) return;
    const normalized = name.trim();
    if (!normalized) return;
    const key = normalized.toLowerCase();
    const current = areaMap.get(key) || { name: normalized, score: 0, sources: new Set() };
    current.score += weight;
    current.sources.add(source);
    areaMap.set(key, current);
  }

  semanticAuthors
    .flatMap((author) => author.papers || [])
    .flatMap((paper) => paper.fieldsOfStudy || [])
    .forEach((field) => addArea(field, 2, "Semantic Scholar"));

  openAlexWorks.forEach((work) => {
    if (work.primary_topic?.display_name) {
      addArea(work.primary_topic.display_name, 4, "OpenAlex topic");
    }

    (work.topics || []).slice(0, 3).forEach((topic, index) => {
      addArea(topic.display_name, 3 - index, "OpenAlex topic");
    });

    (work.concepts || []).slice(0, 6).forEach((concept) => {
      const relevance = Number(concept.score || 0);
      addArea(concept.display_name, Math.max(1, Math.round(relevance * 4)), "OpenAlex concept");
    });
  });

  return [...areaMap.values()]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 12)
    .map((area) => ({
      name: area.name,
      score: area.score,
      sources: [...area.sources].join(", ")
    }));
}

function renderExpertise(semanticAuthors, openAlexWorks) {
  expertiseEl.replaceChildren();
  const areas = collectExpertiseAreas(semanticAuthors, openAlexWorks);

  if (!areas.length) {
    expertiseEl.append(emptyState("No expertise areas returned by the connected APIs. Use representative papers and manual links for topic review."));
    setStatus(expertiseStatus, "No topics", "muted");
    return;
  }

  const topScore = Math.max(...areas.map((area) => area.score));
  areas.forEach((area) => {
    const row = document.createElement("div");
    row.className = "expertise";

    const label = document.createElement("div");
    label.className = "expertise-label";
    const name = document.createElement("strong");
    name.textContent = area.name;
    const source = document.createElement("span");
    source.textContent = area.sources;
    label.append(name, source);

    const meter = document.createElement("div");
    meter.className = "meter";
    const fill = document.createElement("span");
    fill.style.width = `${Math.max(12, Math.round((area.score / topScore) * 100))}%`;
    meter.append(fill);

    row.append(label, meter);
    expertiseEl.append(row);
  });

  setStatus(expertiseStatus, `${areas.length} areas`, "good");
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

const countryAliases = new Map([
  ["australia", "au"],
  ["canada", "ca"],
  ["china", "cn"],
  ["france", "fr"],
  ["germany", "de"],
  ["india", "in"],
  ["israel", "il"],
  ["japan", "jp"],
  ["singapore", "sg"],
  ["switzerland", "ch"],
  ["united kingdom", "gb"],
  ["uk", "gb"],
  ["great britain", "gb"],
  ["united states", "us"],
  ["usa", "us"],
  ["us", "us"]
]);

function getInstitutionLabels(authorship) {
  return [
    ...(authorship.institutions || []).map((institution) => [
      institution.display_name,
      institution.country_code
    ].filter(Boolean).join(", ")),
    ...(authorship.raw_affiliation_strings || [])
  ].filter(Boolean);
}

function matchesLocationFilter(researcher, location) {
  const normalizedLocation = normalizeText(location);
  if (!normalizedLocation) return true;
  const normalizedCountry = countryAliases.get(normalizedLocation) || normalizedLocation;

  const countryCodes = researcher.countryCodes.map((countryCode) => normalizeText(countryCode));
  if (countryCodes.includes(normalizedCountry)) return true;
  if (normalizedLocation.length === 2) return false;

  const searchableText = researcher.institutions.join(" ").toLowerCase();
  if (normalizedLocation.length === 3) {
    const tokens = searchableText.split(/[^a-z0-9]+/).filter(Boolean);
    return tokens.includes(normalizedLocation);
  }

  return searchableText.includes(normalizedLocation);
}

function aggregateResearchersFromWorks(works, location) {
  const researchers = new Map();

  works.forEach((work) => {
    (work.authorships || []).forEach((authorship, index) => {
      const author = authorship.author;
      if (!author?.id || !author.display_name) return;

      const existing = researchers.get(author.id) || {
        id: author.id,
        name: author.display_name,
        score: 0,
        works: [],
        institutions: new Set(),
        countryCodes: new Set(),
        topics: new Set()
      };

      const authorPositionWeight = index === 0 ? 8 : 4;
      const citationWeight = Math.min(20, Math.log10((work.cited_by_count || 0) + 1) * 5);
      existing.score += authorPositionWeight + citationWeight;

      if (existing.works.length < 3) {
        existing.works.push({
          title: work.display_name,
          year: work.publication_year,
          citations: work.cited_by_count,
          url: work.id
        });
      }

      getInstitutionLabels(authorship).forEach((label) => existing.institutions.add(label));
      (authorship.institutions || [])
        .map((institution) => institution.country_code)
        .filter(Boolean)
        .forEach((countryCode) => existing.countryCodes.add(countryCode));

      if (work.primary_topic?.display_name) {
        existing.topics.add(work.primary_topic.display_name);
      }
      (work.topics || [])
        .slice(0, 2)
        .map((topic) => topic.display_name)
        .filter(Boolean)
        .forEach((topic) => existing.topics.add(topic));

      researchers.set(author.id, existing);
    });
  });

  return [...researchers.values()]
    .map((researcher) => ({
      ...researcher,
      institutions: [...researcher.institutions],
      countryCodes: [...researcher.countryCodes],
      topics: [...researcher.topics]
    }))
    .filter((researcher) => matchesLocationFilter(researcher, location))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 12);
}

function makeLinkedInSearchUrl(researcher) {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(researcher.name)}`;
}

function makeScholarSearchUrl(researcher) {
  return `https://scholar.google.com/scholar?q=${encodeURIComponent(`"${researcher.name}"`)}`;
}

function makeCandidateDashboardUrl(researcher) {
  return `dashboard.html?mode=candidate&name=${encodeURIComponent(researcher.name)}`;
}

function renderReverseResults(researchers, area, location) {
  reverseResultsEl.replaceChildren();

  if (!researchers.length) {
    const suffix = location ? ` matching "${location}"` : "";
    reverseResultsEl.append(emptyState(`No researchers found for "${area}"${suffix}. Try a broader area or a country code such as US, GB, CA, or IL.`));
    setStatus(reverseStatus, "No matches", "muted");
    return;
  }

  researchers.forEach((researcher) => {
    const item = document.createElement("article");
    item.className = "researcher-card";

    const heading = document.createElement("div");
    heading.className = "researcher-heading";
    const name = document.createElement("a");
    name.href = makeCandidateDashboardUrl(researcher);
    name.textContent = researcher.name;
    const score = document.createElement("span");
    score.textContent = `match ${Math.round(researcher.score)}`;
    heading.append(name, score);

    const meta = document.createElement("p");
    meta.className = "researcher-meta";
    meta.textContent = [
      researcher.institutions.slice(0, 3).join(" | "),
      researcher.countryCodes.length ? `Countries: ${researcher.countryCodes.join(", ")}` : ""
    ].filter(Boolean).join(" | ") || "No institution location returned";

    const topicLine = document.createElement("p");
    topicLine.className = "researcher-topics";
    topicLine.textContent = researcher.topics.slice(0, 4).join(" | ") || "No topic labels returned";

    const actions = document.createElement("div");
    actions.className = "researcher-actions";
    const linkedIn = document.createElement("a");
    linkedIn.href = makeLinkedInSearchUrl(researcher);
    linkedIn.target = "_blank";
    linkedIn.rel = "noreferrer";
    linkedIn.textContent = "LinkedIn Search";
    const scholar = document.createElement("a");
    scholar.href = makeScholarSearchUrl(researcher);
    scholar.target = "_blank";
    scholar.rel = "noreferrer";
    scholar.textContent = "Google Scholar";
    actions.append(linkedIn, scholar);

    const works = document.createElement("ul");
    works.className = "mini-works";
    researcher.works.forEach((work) => {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = work.url;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = work.title || "Untitled work";
      const detail = document.createElement("span");
      detail.textContent = [
        work.year,
        `${cleanNumber(work.citations)} citations`
      ].filter(Boolean).join(" | ");
      li.append(link, detail);
      works.append(li);
    });

    item.append(heading, meta, topicLine, actions, works);
    reverseResultsEl.append(item);
  });

  setStatus(reverseStatus, `${researchers.length} researchers`, "good");
}

async function runReverseSearch(area, location = "") {
  setMode("area");
  title.textContent = area;
  areaInput.value = area;
  locationInput.value = location;
  reverseResultsEl.replaceChildren(emptyState("Searching public research works..."));
  setStatus(reverseStatus, "Searching");

  try {
    const works = await searchOpenAlexWorksByArea(area);
    const researchers = aggregateResearchersFromWorks(works, location);
    setCachedAreaSearch(area, location, researchers);
    renderReverseResults(researchers, area, location);
  } catch {
    reverseResultsEl.replaceChildren(emptyState("Could not load reverse search results from OpenAlex. Try again in a moment."));
    setStatus(reverseStatus, "API error", "muted");
  }
}

function renderNotes(name, semanticAuthors, openAlexAuthors, openAlexWorks) {
  notesEl.replaceChildren();
  const topSemantic = semanticAuthors[0];
  const topOpenAlex = openAlexAuthors[0];
  const totalCitations = Math.max(topSemantic?.citationCount || 0, topOpenAlex?.cited_by_count || 0);
  const totalWorks = Math.max(topSemantic?.paperCount || 0, topOpenAlex?.works_count || 0);
  const topAreas = collectExpertiseAreas(semanticAuthors, openAlexWorks)
    .slice(0, 3)
    .map((area) => area.name);
  const notes = [
    `Use this as a starting point, not identity proof. Confirm affiliation, homepage, and publication history before drawing conclusions about ${name}.`,
    totalWorks
      ? `The strongest API match shows about ${cleanNumber(totalWorks)} public works, which is worth reviewing for field fit and recency.`
      : "The APIs did not return a strong publication footprint; manual checks may still find patents, code, preprints, or a personal site.",
    totalCitations
      ? `Citation signal appears non-zero (${cleanNumber(totalCitations)} on the strongest match), so inspect influential papers and coauthor network.`
      : "Citation signal is not visible from the connected APIs; look for domain relevance rather than assuming low research impact.",
    topAreas.length
      ? `Likely expertise areas to verify manually: ${topAreas.join(", ")}.`
      : "No expertise areas were inferred from the connected APIs; infer domain fit from papers, talks, code, and patents.",
    "For outreach, reference one specific paper, project, or research theme only after manual verification."
  ];

  notes.forEach((note) => {
    const li = document.createElement("li");
    li.textContent = note;
    notesEl.append(li);
  });
}

function renderSummary(name, semanticAuthors, openAlexAuthors) {
  const topSemantic = semanticAuthors[0];
  const topOpenAlex = openAlexAuthors[0];
  const works = Math.max(topSemantic?.paperCount || 0, topOpenAlex?.works_count || 0);
  const citations = Math.max(topSemantic?.citationCount || 0, topOpenAlex?.cited_by_count || 0);
  const score = Math.min(100, Math.round((Math.log10(works + 1) * 25) + (Math.log10(citations + 1) * 25)));
  scoreValue.textContent = String(score);

  if (!works && !citations) {
    summaryText.textContent = `${name} did not produce a strong match in the public research APIs. Use the manual source links to check patents, OpenReview, arXiv, GitHub, Hugging Face, and personal-site evidence.`;
    return;
  }

  summaryText.textContent = `${name} has potential public research signal: the strongest matches show up to ${cleanNumber(works)} works and ${cleanNumber(citations)} citations. Review identity fit, recent papers, topic relevance, and coauthor network before using this in outreach or calibration.`;
}

async function run(name) {
  setMode("candidate");
  title.textContent = name;
  nameInput.value = name;
  summaryText.textContent = "Loading public research signals...";
  scoreValue.textContent = "--";
  authorsEl.replaceChildren(emptyState("Loading author matches..."));
  papersEl.replaceChildren(emptyState("Loading papers..."));
  expertiseEl.replaceChildren(emptyState("Loading expertise areas..."));
  setStatus(authorStatus, "Loading");
  setStatus(paperStatus, "Loading");
  setStatus(expertiseStatus, "Loading");
  renderLinks(name);

  const [semanticResult, openAlexResult] = await Promise.allSettled([
    getSemanticScholarAuthors(name),
    getOpenAlexAuthors(name)
  ]);

  const semanticAuthors = semanticResult.status === "fulfilled" ? semanticResult.value : [];
  const openAlexAuthors = openAlexResult.status === "fulfilled" ? openAlexResult.value : [];
  const openAlexWorksResult = await Promise.allSettled([
    getOpenAlexWorks(openAlexAuthors[0])
  ]);
  const openAlexWorks = openAlexWorksResult[0].status === "fulfilled" ? openAlexWorksResult[0].value : [];

  renderAuthors(semanticAuthors, openAlexAuthors);
  renderPapers(semanticAuthors, openAlexWorks);
  renderExpertise(semanticAuthors, openAlexWorks);
  renderSummary(name, semanticAuthors, openAlexAuthors);
  renderNotes(name, semanticAuthors, openAlexAuthors, openAlexWorks);
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = nameInput.value.trim();
  if (!name) return;
  replaceUrlParams("candidate", { name });
  run(name);
});

reverseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const area = areaInput.value.trim();
  const location = locationInput.value.trim();
  if (!area) return;
  replaceUrlParams("area", { area, location });
  runReverseSearch(area, location);
});

candidateMode.addEventListener("click", () => {
  const name = nameInput.value.trim() || initialName;
  replaceUrlParams("candidate", name ? { name } : {});
  setMode("candidate");
  if (name && !authorsEl.children.length) {
    run(name);
  }
});

areaMode.addEventListener("click", () => {
  const cached = getCachedAreaSearch();
  const area = areaInput.value.trim() || cached?.area || initialArea;
  const location = locationInput.value.trim() || cached?.location || initialLocation;
  replaceUrlParams("area", area ? { area, location } : {});
  setMode("area");
  if (cached && cached.area === area && (cached.location || "") === (location || "")) {
    restoreCachedAreaSearch();
  } else if (area && !reverseResultsEl.querySelector(".researcher-card, .empty")) {
    runReverseSearch(area, location);
  }
});

if (activeMode === "area" && initialArea) {
  replaceUrlParams("area", { area: initialArea, location: initialLocation });
  runReverseSearch(initialArea, initialLocation);
} else if (initialName) {
  replaceUrlParams("candidate", { name: initialName });
  run(initialName);
} else {
  replaceUrlParams(activeMode, {});
  setMode(activeMode);
  title.textContent = "Enter a candidate name";
  summaryText.textContent = "Search for a candidate to summarize public research signals.";
  renderLinks("candidate name");
  authorsEl.append(emptyState("No candidate searched yet."));
  papersEl.append(emptyState("No candidate searched yet."));
  expertiseEl.append(emptyState("No candidate searched yet."));
  setStatus(authorStatus, "Idle", "muted");
  setStatus(paperStatus, "Idle", "muted");
  setStatus(expertiseStatus, "Idle", "muted");
}

if (activeMode === "area" && initialArea) {
  areaInput.value = initialArea;
  locationInput.value = initialLocation;
} else if (initialArea) {
  areaInput.value = initialArea;
  locationInput.value = initialLocation;
  reverseResultsEl.append(emptyState("Switch to Area Search to run this query."));
  setStatus(reverseStatus, "Ready", "muted");
} else if (!restoreCachedAreaSearch()) {
  areaInput.value = "";
  locationInput.value = "";
  reverseResultsEl.append(emptyState("Enter an area to find researchers from public research works."));
  setStatus(reverseStatus, "Idle", "muted");
}
