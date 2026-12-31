var data;
var activeSection = "Все предметы";
var activeArea = "items";
var activeStatus = "all";
var statuses = window.UD_STATUSES || [];
var statusById = new Map(statuses.map(function(status) { return [status.id, status]; }));
var statusesByItem = new Map();
var activeItem = null;
var itemById = new Map();
var chainById = new Map();
var recipeByResult = new Map();
var usedInById = new Map();
var upgradeByResult = new Map();
var upgradesFromId = new Map();
var setsByItem = new Map();
var iconsBase = "./";
var sortableSections = new Set(["Особые", "Артефакты", "Базовые", "Квестовые", "Ритуальные", "Самоцветы"]);
var glyphs = ["◈", "✧", "⇢", "⟡", "✦", "⌖", "❖", "◉", "◇", "↗"];
function $(selector, root) { return (root || document).querySelector(selector); }
function node(tag, className, text) {
  var el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
function clean(value) { return String(value == null ? "" : value).trim(); }
function applyTheme(theme, save) {
  var dark = theme !== "light";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  var toggle = $("#themeToggle");
  if (toggle) {
    var label = dark ? "Светлая тема" : "Тёмная тема";
    $(".theme-label", toggle).textContent = label;
    toggle.setAttribute("aria-label", "Включить " + (dark ? "светлую" : "тёмную") + " тему");
    toggle.title = label;
  }
  var meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#111a20" : "#f4f3ed");
  if (save) {
    try { localStorage.setItem("ud-theme", dark ? "dark" : "light"); } catch (_) {}
  }
}
applyTheme(document.documentElement.dataset.theme, false);
$("#themeToggle").addEventListener("click", function() {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true);
});
window.addEventListener("storage", function(event) {
  if (event.key === "ud-theme") applyTheme(event.newValue, false);
});
function normalize(value) {
  return clean(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("ru");
}
function countText(n) {
  if (n % 10 === 1 && n % 100 !== 11) return n + " предмет";
  if ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) return n + " предмета";
  return n + " предметов";
}

fetch("./data/items.json").then(function(response) {
  if (!response.ok) throw new Error("Не удалось загрузить каталог.");
  return response.json();
}).then(function(json) {
  data = json;
  data.items.forEach(function(item, index) {
    item.sourceIndex = index;
    itemById.set(item.id, item);
  });
  statuses.forEach(function(status) {
    var pattern;
    try { pattern = new RegExp(status.match, "iu"); } catch (_) { status.items = []; return; }
    status.items = data.items.filter(function(item) {
      return pattern.test([item.bonus, item.effect].join(" "));
    }).map(function(item) {
      if (!statusesByItem.has(item.id)) statusesByItem.set(item.id, []);
      statusesByItem.get(item.id).push(status);
      return item.id;
    });
  });
  data.chains.forEach(function(chain) {
    chain.items.forEach(function(id, index) {
      if (!chainById.has(id)) chainById.set(id, []);
      chainById.get(id).push({ chain: chain, index: index });
    });
  });
  (data.recipes || []).forEach(function(recipe) {
    recipeByResult.set(recipe.result, recipe);
    recipe.ingredients.forEach(function(ingredient) {
      if (!usedInById.has(ingredient.id)) usedInById.set(ingredient.id, []);
      usedInById.get(ingredient.id).push({ id: recipe.result, quantity: ingredient.quantity });
    });
  });
  (data.artifactUpgrades || []).forEach(function(upgrade) {
    upgradeByResult.set(upgrade.result, upgrade.source);
    if (!upgradesFromId.has(upgrade.source)) upgradesFromId.set(upgrade.source, []);
    upgradesFromId.get(upgrade.source).push({ id: upgrade.result });
  });
  (data.sets || []).forEach(function(set) {
    set.members.forEach(function(member) {
      if (!setsByItem.has(member.id)) setsByItem.set(member.id, []);
      setsByItem.get(member.id).push({ set: set, weight: member.weight });
    });
  });
  readLocation();
  refreshView();
  bindControls();
  readHash();
}).catch(function(error) {
  $("#itemGrid").replaceChildren(node("p", "load-error", error.message));
});

function drawNavigation() {
  var nav = $("#sectionNav");
  nav.replaceChildren();
  if (activeArea === "statuses") {
    var statusEntries = [{id:"all", name:"Все статусы"}].concat(statuses);
    var previousGroup = "";
    statusEntries.forEach(function(status) {
      if (status.group && status.group !== previousGroup) {
        nav.append(node("div", "nav-group-label", status.group));
        previousGroup = status.group;
      }
      var link = node("a", "nav-link status-nav-link" + (activeStatus === status.id ? " active" : ""));
      link.href = statusUrl(status.id);
      link.dataset.status = status.id;
      link.setAttribute("aria-current", activeStatus === status.id ? "page" : "false");
      if (status.icon) {
        var icon = document.createElement("img");
        icon.src = iconsBase + status.icon;
        icon.alt = "";
        icon.className = "nav-status-icon";
        link.append(icon);
      } else link.append(node("span", "nav-glyph", "⌂"));
      link.append(node("span", "", status.name));
      if (status.id === "all") link.append(node("span", "nav-count", String(statuses.length)));
      nav.append(link);
    });
    return;
  }
  var entries = [{ name: "Все предметы", n: data.items.length }].concat(data.sections);
  entries.forEach(function(entry, index) {
    var link = node("a", "nav-link" + (activeSection === entry.name ? " active" : ""));
    link.href = entry.name === "Все предметы" ? "./" : "?section=" + encodeURIComponent(entry.name);
    link.dataset.section = entry.name;
    link.setAttribute("aria-current", activeSection === entry.name ? "page" : "false");
    link.append(node("span", "nav-glyph", index === 0 ? "⌂" : glyphs[(index - 1) % glyphs.length]));
    link.append(node("span", "", entry.name));
    link.append(node("span", "nav-count", String(entry.n)));
    nav.append(link);
  });
}

function readLocation() {
  var params = new URLSearchParams(window.location.search);
  activeArea = params.get("view") === "statuses" ? "statuses" : "items";
  var requestedStatus = params.get("status");
  activeStatus = statusById.has(requestedStatus) ? requestedStatus : "all";
  activeSection = "Все предметы";
  var requested = params.get("section");
  if (requested && data.sections.some(function(section) { return section.name === requested; })) activeSection = requested;
  $("#searchInput").value = params.get("q") || "";
}
function statusUrl(id) {
  return "?view=statuses" + (id && id !== "all" ? "&status=" + encodeURIComponent(id) : "");
}
function syncLocation(push) {
  if (window.location.protocol === "file:") return;
  var params = new URLSearchParams();
  if (activeArea === "statuses") {
    params.set("view", "statuses");
    if (activeStatus !== "all") params.set("status", activeStatus);
  } else if (activeSection !== "Все предметы") params.set("section", activeSection);
  if ($("#searchInput").value.trim()) params.set("q", $("#searchInput").value.trim());
  var query = params.toString();
  var url = window.location.pathname + (query ? "?" + query : "") + (push ? "" : window.location.hash);
  history[push ? "pushState" : "replaceState"](null, "", url);
}
function refreshView() {
  var isStatus = activeArea === "statuses";
  document.querySelectorAll(".area-tab").forEach(function(tab) {
    var active = tab.dataset.area === activeArea;
    tab.classList.toggle("active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  $("#sideHeading").textContent = isStatus ? "СТАТУСЫ" : "БИБЛИОТЕКА";
  $("#sidebar").setAttribute("aria-label", isStatus ? "Список статусов" : "Разделы предметов");
  $("#sideFootText").textContent = isStatus ? "Выбери статус, чтобы увидеть его действие и связанные предметы." : "Поиск по названию, бонусам и способностям";
  $("#introTitle").replaceChildren();
  if (isStatus) {
    $("#introTitle").append("Справочник", document.createElement("br"), node("em", "", "статусов"));
    $("#introText").textContent = "Действие статусов, их взаимодействия и связанные предметы.";
  } else {
    $("#introTitle").append("Атлас", document.createElement("br"), node("em", "", "предметовdd"));
    $("#introText").textContent = "Бонусы, способности и пути улучшения собраны в одном месте.";
  }
  $("#catalogLabel").textContent = isStatus ? "СПРАВОЧНИК" : "КАТАЛОГ";
  $("#searchInput").placeholder = isStatus ? (activeStatus === "all" ? "Название, действие…" : "Связанные предметы…") : "Название, эффект, бонус…";
  $("#searchInput").setAttribute("aria-label", isStatus ? "Поиск в разделе статусов" : "Поиск по предметам");
  drawNavigation();
  updateSortControl();
  renderItems();
}
function goToArea(area) {
  if (activeArea === area) return;
  closeDialog();
  activeArea = area;
  activeStatus = "all";
  $("#searchInput").value = "";
  refreshView();
  syncLocation(true);
  closeMenu();
}
function goToStatus(id) {
  if (id !== "all" && !statusById.has(id)) return;
  closeDialog();
  activeArea = "statuses";
  activeStatus = id;
  $("#searchInput").value = "";
  refreshView();
  syncLocation(true);
  closeMenu();
}
function bindControls() {
  $("#searchInput").addEventListener("input", function() { renderItems(); syncLocation(); });
  $("#sortSelect").addEventListener("change", renderItems);
  $("#sectionNav").addEventListener("click", function(event) {
    var statusLink = event.target.closest("[data-status]");
    if (statusLink) {
      event.preventDefault();
      goToStatus(statusLink.dataset.status);
      return;
    }
    var link = event.target.closest("[data-section]");
    if (!link) return;
    event.preventDefault();
    activeSection = link.dataset.section;
    $("#searchInput").value = "";
    refreshView();
    syncLocation(true);
    closeMenu();
  });
  $(".topbar").addEventListener("click", function(event) {
    var link = event.target.closest("[data-area]");
    if (!link) return;
    event.preventDefault();
    goToArea(link.dataset.area);
  });
  $("#itemGrid").addEventListener("click", function(event) {
    var statusLink = event.target.closest("[data-status]");
    if (statusLink) {
      event.preventDefault();
      goToStatus(statusLink.dataset.status);
      return;
    }
    var toggle = event.target.closest("[data-expand]");
    if (!toggle) return;
    var panel = document.getElementById("relations-" + toggle.dataset.expand);
    if (!panel) return;
    var open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
  });
  $("#clearSearch").addEventListener("click", clearSearch);
  $("#emptyReset").addEventListener("click", clearSearch);
  $("#mobileMenu").addEventListener("click", toggleMenu);
  $("#mobileShade").addEventListener("click", closeMenu);
  $("#closeDialog").addEventListener("click", closeDialog);
  $("#itemDialog").addEventListener("click", function(event) {
    if (event.target === $("#itemDialog")) closeDialog();
  });
  $("#dialogContent").addEventListener("click", function(event) {
    var statusLink = event.target.closest("[data-status]");
    if (statusLink) {
      event.preventDefault();
      goToStatus(statusLink.dataset.status);
      return;
    }
    var button = event.target.closest("[data-open-item]");
    if (button) showItem(button.dataset.openItem, true);
  });
  window.addEventListener("hashchange", readHash);
  window.addEventListener("popstate", function() {
    readLocation();
    refreshView();
    readHash();
  });
  window.addEventListener("keydown", function(event) {
    if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      $("#searchInput").focus();
    }
    if (event.key === "Escape") closeMenu();
  });
}
function clearSearch() {
  $("#searchInput").value = "";
  renderItems();
  syncLocation();
  $("#searchInput").focus();
}
function toggleMenu() {
  var open = !$("#sidebar").classList.contains("open");
  $("#sidebar").classList.toggle("open", open);
  $("#mobileShade").classList.toggle("open", open);
  $("#mobileMenu").setAttribute("aria-expanded", String(open));
}
function closeMenu() {
  $("#sidebar").classList.remove("open");
  $("#mobileShade").classList.remove("open");
  $("#mobileMenu").setAttribute("aria-expanded", "false");
}
function results() {
  var query = normalize($("#searchInput").value);
  var found = data.items.filter(function(item) {
    var inSection = activeSection === "Все предметы" || item.section === activeSection;
    var matches = !query || normalize([item.name, item.section, item.category, item.bonus, item.effect].join(" ")).includes(query);
    return inSection && matches;
  });
  var mode = $("#sortSelect").value;
  if (sortableSections.has(activeSection) && mode === "rarity-desc") {
    found.sort(function(a, b) { return rarityRank(b) - rarityRank(a) || a.sourceIndex - b.sourceIndex; });
  } else if (sortableSections.has(activeSection) && mode === "rarity-asc") {
    found.sort(function(a, b) { return rarityRank(a) - rarityRank(b) || a.sourceIndex - b.sourceIndex; });
  } else {
    found.sort(function(a, b) { return a.sourceIndex - b.sourceIndex; });
  }
  return found;
}
function updateSortControl() {
  var enabled = activeArea === "items" && sortableSections.has(activeSection);
  $("#sortWrap").hidden = !enabled;
  if (enabled && !["rarity-desc", "rarity-asc"].includes($("#sortSelect").value)) {
    $("#sortSelect").value = "rarity-asc";
  }
}
function rarityRank(item) {
  if (!item) return 0;
  var category = clean(item.category);
  if (item.section === "Особые") {
    var special = category.match(/\((\d+)(\+{0,2})\s*ур\./i);
    return special ? Number(special[1]) * 10 + special[2].length : 0;
  }
  if (item.section === "Артефакты") {
    var artifact = category.match(/\((\d+)\s*ур\./i);
    return artifact ? Number(artifact[1]) : 0;
  }
  if (item.section === "Базовые") {
    return ({ "Обычный": 1, "Редкий": 2, "Уникальный": 3, "Легендарный": 4, "Закаленный": 5 })[category] || 0;
  }
  if (item.section === "Квестовые") {
    var quest = category.match(/\[(\d+)\/2\]/);
    if (quest) return Number(quest[1]);
    if (category === "Реликвия") return 3;
    if (category === "Совершенный") return 4;
    return 0;
  }
  if (item.section === "Самоцветы") {
    return ({ "Самоцвет": 1, "Очищенный самоцвет": 2, "Серьги": 3 })[category] || 0;
  }
  return 0;
}
function renderItems() {
  if (!data) return;
  if (activeArea === "statuses") {
    renderStatusView();
    return;
  }
  var found = results();
  var grid = $("#itemGrid");
  grid.classList.remove("status-grid", "status-detail-grid");
  grid.replaceChildren();
  $("#viewTitle").textContent = activeSection;
  $("#resultCount").textContent = countText(found.length);
  $("#activeFilter").textContent = $("#searchInput").value.trim() ? "Поиск: «" + $("#searchInput").value.trim() + "»" : "";
  $("#clearSearch").hidden = !$("#searchInput").value.trim();
  $("#emptyState").hidden = found.length !== 0;
  grid.hidden = found.length === 0;
  if (found.length) renderContent(found, grid);
}
function statusCount(n) {
  if (n % 10 === 1 && n % 100 !== 11) return n + " статус";
  if ([2,3,4].includes(n % 10) && ![12,13,14].includes(n % 100)) return n + " статуса";
  return n + " статусов";
}
function statusIcon(status) {
  var img = document.createElement("img");
  img.src = iconsBase + status.icon;
  img.alt = "";
  img.width = 48;
  img.height = 48;
  img.className = "status-icon";
  return img;
}
function statusLink(status) {
  var a = node("a", "status-link");
  a.href = statusUrl(status.id);
  a.dataset.status = status.id;
  a.append(statusIcon(status), node("span", "", status.name));
  return a;
}
function statusRelations(parent, status) {
  if (!status.relations.length) {
    parent.append(node("p", "status-muted", "В описании карты связи с другими статусами не указаны."));
    return;
  }
  var list = node("div", "status-relations");
  status.relations.forEach(function(relation) {
    var related = statusById.get(relation.id);
    if (!related) return;
    var row = node("div", "status-relation");
    row.append(statusLink(related), node("p", "", relation.text));
    list.append(row);
  });
  parent.append(list);
}
function makeStatusCard(status) {
  var card = node("article", "status-card");
  var toggle = node("button", "status-card-toggle");
  toggle.type = "button";
  toggle.dataset.expand = status.id;
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", "relations-" + status.id);
  var heading = node("span", "status-card-heading");
  heading.append(statusIcon(status), node("span", "status-card-title", status.name));
  toggle.append(heading, node("span", "status-kind", status.kind), node("span", "status-description", status.description));
  var hint = node("span", "status-expand-hint", "Взаимодействия");
  hint.append(node("span", "status-chevron", "⌄"));
  toggle.append(hint);
  card.append(toggle);
  var panel = node("div", "status-expanded");
  panel.id = "relations-" + status.id;
  panel.hidden = true;
  statusRelations(panel, status);
  var open = node("a", "status-open", "Открыть статус и предметы →");
  open.href = statusUrl(status.id);
  open.dataset.status = status.id;
  panel.append(open);
  card.append(panel);
  return card;
}
function renderStatusView() {
  var grid = $("#itemGrid");
  grid.replaceChildren();
  grid.classList.add("status-grid");
  grid.classList.toggle("status-detail-grid", activeStatus !== "all");
  var query = normalize($("#searchInput").value);
  $("#activeFilter").textContent = query ? "Поиск: «" + $("#searchInput").value.trim() + "»" : "";
  $("#clearSearch").hidden = !query;
  if (activeStatus === "all") {
    var found = statuses.filter(function(status) {
      return !query || normalize([status.name, status.kind, status.description].concat(status.details).join(" ")).includes(query);
    });
    $("#viewTitle").textContent = "Все статусы";
    $("#resultCount").textContent = statusCount(found.length);
    $("#emptyState").hidden = found.length !== 0;
    grid.hidden = !found.length;
    var group = "";
    found.forEach(function(status) {
      if (status.group !== group) {
        grid.append(sectionDivider(status.group));
        group = status.group;
      }
      grid.append(makeStatusCard(status));
    });
    return;
  }
  var status = statusById.get(activeStatus);
  if (!status) return;
  $("#viewTitle").textContent = status.name;
  $("#emptyState").hidden = true;
  grid.hidden = false;
  var items = status.items.map(function(id) { return itemById.get(id); }).filter(Boolean);
  if (query) items = items.filter(function(item) {
    return normalize([item.name, item.bonus, item.effect].join(" ")).includes(query);
  });
  $("#resultCount").textContent = countText(items.length) + " в связях";
  var detailPanel = node("section", "status-detail");
  var top = node("div", "status-detail-head");
  top.append(statusIcon(status), node("span", "status-kind", status.kind));
  detailPanel.append(top, node("h3", "status-detail-title", status.name), node("p", "status-detail-description", status.description));
  var list = node("ul", "status-facts");
  status.details.forEach(function(fact) { list.append(node("li", "", fact)); });
  detailPanel.append(list, node("h4", "status-subtitle", "Взаимодействия"));
  statusRelations(detailPanel, status);
  grid.append(detailPanel);
  var label = node("div", "status-items-heading");
  label.append(node("h3", "", "Связанные предметы"), node("p", "", "Предметы, в описаниях которых упоминается этот статус или сопротивление ему."));
  grid.append(label);
  if (!items.length) {
    grid.append(node("p", "status-no-items", query ? "По этому запросу предметы не найдены." : "В каталоге нет предметов с прямым упоминанием этого статуса."));
  } else items.forEach(function(item) { grid.append(makeCard(item)); });
}
function renderContent(found, grid) {
  if (["Особые", "Артефакты", "Праздничные", "Искажения"].includes(activeSection)) {
    renderCategoryGroups(found, grid);
    return;
  }
  if (activeSection === "Базовые") {
    renderSequenceRows(found, grid, function(chain) { return chain.id.indexOf("basic-") === 0 || chain.id.indexOf("extra-") === 0; }, 4, "Улучшение");
    return;
  }
  if (activeSection === "Квестовые") {
    renderSequenceRows(found, grid, function(chain) { return chain.id.indexOf("quest-") === 0; }, 4, "Квестовая цепочка");
    return;
  }
  if (activeSection === "Самоцветы") {
    renderSequenceRows(found, grid, function(chain) { return chain.id.indexOf("gem-") === 0; }, 3, "Линия самоцвета");
    return;
  }
  if (activeSection === "Преломы") {
    renderSequenceRows(found, grid, function(chain) { return chain.id.indexOf("refraction-") === 0; }, 3, "Цикл преломления");
    return;
  }
  if (activeSection === "Ритуальные") {
    renderSequenceRows(found, grid, function(chain) { return chain.id === "ritual-order"; }, 4, "Очередь алтаря");
    return;
  }
  found.forEach(function(item) { grid.append(makeCard(item)); });
}
function categoryHeading(item) {
  var category = clean(item.category);
  if (item.section === "Особые") {
    var special = category.match(/Особый\s*\(([^)]+)\)/i);
    return special ? "Особые " + special[1] : category;
  }
  if (item.section === "Артефакты") {
    var artifact = category.match(/Артефакт\s*\(([^)]+)\)/i);
    return artifact ? "Артефакты " + artifact[1] : category;
  }
  if (item.section === "Праздничные") {
    return ({ "Новогодний": "Новогодние", "Пасхальный": "Пасхальные", "Хэллоуин": "Хэллоуинские" })[category] || category;
  }
  if (item.section === "Искажения") return "Искажения";
  return category || item.section;
}
function sectionDivider(label) {
  var divider = node("div", "section-divider");
  divider.append(node("span", "section-divider-label", label));
  divider.append(node("span", "section-divider-line"));
  return divider;
}
function renderCategoryGroups(found, grid) {
  var groups = new Map();
  found.forEach(function(item) {
    var label = categoryHeading(item);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(item);
  });
  groups.forEach(function(items, label) {
    grid.append(sectionDivider(label));
    items.forEach(function(item) { grid.append(makeCard(item)); });
  });
}
function renderSequenceRows(found, grid, predicate, maxCards, prefix) {
  var matching = new Set(found.map(function(item) { return item.id; }));
  var chains = data.chains.filter(predicate).filter(function(chain) {
    return chain.items.some(function(id) { return matching.has(id); });
  });
  var mode = $("#sortSelect").value;
  if (sortableSections.has(activeSection) && mode !== "source") {
    chains.sort(function(a, b) {
      function bestRank(chain) {
        return Math.max.apply(null, chain.items.map(function(id) { return rarityRank(itemById.get(id)); }));
      }
      var delta = bestRank(a) - bestRank(b);
      if (delta) return mode === "rarity-desc" ? -delta : delta;
      var firstA = itemById.get(a.items[0]);
      var firstB = itemById.get(b.items[0]);
      return (firstA ? firstA.sourceIndex : 0) - (firstB ? firstB.sourceIndex : 0);
    });
  }
  var covered = new Set();
  chains.forEach(function(chain, index) {
    var items = chain.items.map(function(id) { return itemById.get(id); }).filter(function(item) {
      return item && item.section === activeSection;
    });
    if (!items.length) return;
    var row = node("section", "sequence-row" + (maxCards === 3 ? " sequence-row-three" : ""));
    var heading = node("div", "sequence-heading");
    heading.append(node("span", "sequence-kicker", prefix + " " + String(index + 1).padStart(2, "0")));
    heading.append(node("span", "sequence-name", items[0].name + (items.length > 1 ? " → " + items[items.length - 1].name : "")));
    heading.append(node("span", "sequence-heading-line"));
    row.append(heading);
    var track = node("div", "sequence-cards");
    track.style.setProperty("--sequence-columns", String(Math.min(maxCards, items.length)));
    items.forEach(function(item) {
      covered.add(item.id);
      track.append(makeCard(item));
    });
    row.append(track);
    grid.append(row);
  });
  var loose = found.filter(function(item) { return !covered.has(item.id); });
  if (loose.length) {
    grid.append(sectionDivider("Отдельные предметы"));
    loose.forEach(function(item) { grid.append(makeCard(item)); });
  }
}
function makeCard(item) {
  var card = node("button", "item-card" + (usedInById.has(item.id) ? " craft-component" : ""));
  card.type = "button";
  card.setAttribute("aria-label", "Открыть предмет: " + item.name);
  card.addEventListener("click", function() { showItem(item.id, true); });
  var top = node("span", "card-top");
  var tile = node("span", "card-icon");
  var image = document.createElement("img");
  image.src = iconsBase + item.icon;
  image.alt = "";
  image.width = 44;
  image.height = 44;
  image.loading = "lazy";
  tile.append(image);
  var heading = node("span", "card-heading");
  heading.append(node("span", "card-kicker", item.section));
  heading.append(node("span", "card-name", item.name));
  top.append(tile, heading);
  card.append(top);
  if (item.bonus) {
    var showStats = ["Самоцветы", "Базовые", "Квестовые"].includes(item.section);
    var bonus = showStats ? "Характеристики: " + item.bonus : item.bonus;
    card.append(node("span", "card-bonus" + (item.section === "Самоцветы" ? " gem-characteristic" : ""), bonus));
  } else if (["Базовые", "Квестовые"].includes(item.section)) {
    card.append(node("span", "card-bonus", "Статические бонусы не указаны"));
  }
  if (item.effect) {
    var effect = item.effect.replace(/^(Способности|Способность|Модификатор|Особенность):\s*/i, "");
    card.append(node("span", "card-effect", effect));
  }
  (setsByItem.get(item.id) || []).forEach(function(link) {
    card.append(node("span", "card-set", "Комплект «" + link.set.name + "»" + (link.weight > 1 ? " · 2 предмета" : "")));
  });
  var foot = node("span", "card-foot");
  foot.append(node("span", "card-class", item.category));
  if (usedInById.has(item.id)) {
    var forge = node("span", "forge-badge");
    forge.title = "Компонент крафта артефакта";
    var hammer = document.createElement("img");
    hammer.src = "./assets/forge.svg";
    hammer.alt = "";
    forge.append(hammer, node("span", "", "Крафт"));
    foot.append(forge);
  }
  if (Number(item.gold) > 0) foot.append(node("span", "card-cost", Number(item.gold).toLocaleString("ru-RU") + " зол."));
  var membership = chainById.get(item.id);
  if (membership && ["upgrade", "queue"].includes(membership[0].chain.kind)) {
    var position = membership[0].index + 1;
    var total = membership[0].chain.items.length;
    var marker = node("span", "card-order-mark");
    marker.append(node("span", "chain-index", position + " / " + total + " этап"));
    if (item.section === "Ритуальные") {
      var arrow = node("span", "ritual-arrow", "→");
      arrow.setAttribute("aria-hidden", "true");
      marker.append(arrow);
    }
    foot.append(marker);
  }
  card.append(foot);
  return card;
}
function detail(parent, label, value) {
  var block = node("section", "detail-block");
  block.append(node("h3", "detail-label", label));
  block.append(node("p", "detail-copy" + (value ? "" : " empty"), value || "Нет данных"));
  parent.append(block);
}
function addRelated(parent, label, entries, note) {
  var valid = entries.filter(function(entry) { return itemById.has(entry.id); });
  if (!valid.length) return;
  var panel = node("section", "related-panel");
  panel.append(node("h3", "detail-label", label));
  if (note) panel.append(node("p", "chain-note", note));
  var grid = node("div", "related-grid");
  valid.forEach(function(entry) {
    var item = itemById.get(entry.id);
    var button = node("button", "related-item");
    button.type = "button";
    button.dataset.openItem = item.id;
    var image = document.createElement("img");
    image.src = iconsBase + item.icon;
    image.alt = "";
    button.append(image, node("span", "", item.name + (entry.quantity > 1 ? " ×" + entry.quantity : "")));
    grid.append(button);
  });
  panel.append(grid);
  parent.append(panel);
}
function addSetDetails(parent, link) {
  var set = link.set;
  var panel = node("section", "related-panel set-panel");
  panel.append(node("h3", "detail-label", "Бонусы комплекта «" + set.name + "»"));
  if (link.weight > 1) panel.append(node("p", "chain-note", "Этот предмет считается за два предмета комплекта."));
  var list = node("div", "set-bonuses");
  set.bonuses.forEach(function(bonus) {
    var row = node("div", "set-bonus");
    row.append(node("strong", "", bonus.count + " предм."), node("span", "", bonus.text));
    list.append(row);
  });
  panel.append(list);
  parent.append(panel);
  addRelated(parent, "Предметы комплекта «" + set.name + "»",
    set.members.filter(function(member) { return member.id !== activeItem.id; }));
}
function showItem(id, updateUrl) {
  var item = itemById.get(id);
  if (!item) return;
  activeItem = item;
  var root = $("#dialogContent");
  root.replaceChildren();
  var hero = node("div", "dialog-hero");
  var frame = node("div", "dialog-image");
  var image = document.createElement("img");
  image.src = iconsBase + item.icon;
  image.alt = item.name;
  image.width = 72;
  image.height = 72;
  frame.append(image);
  var heading = node("div", "dialog-heading");
  heading.append(node("div", "dialog-label", item.section));
  var title = node("h2", "", item.name);
  title.id = "dialogTitle";
  heading.append(title, node("div", "dialog-class", item.category));
  hero.append(frame, heading);
  root.append(hero);
  var content = node("div", "detail-content");
  if (item.bonus) detail(content, ["Самоцветы", "Базовые", "Квестовые"].includes(item.section) ? "Характеристики" : "Бонусы", item.bonus);
  else if (["Базовые", "Квестовые"].includes(item.section)) detail(content, "Характеристики", "Статические бонусы в описании карты не указаны.");
  if (item.effect) detail(content, "Эффекты и описание", item.effect);
  if (statusesByItem.has(id)) {
    var statusPanel = node("section", "related-panel");
    statusPanel.append(node("h3", "detail-label", "Связанные статусы"));
    var statusLinks = node("div", "status-link-list");
    statusesByItem.get(id).forEach(function(status) { statusLinks.append(statusLink(status)); });
    statusPanel.append(statusLinks);
    content.append(statusPanel);
  }
  if (item.note) detail(content, "Примечание к данным карты", item.note);
  if (!item.bonus && !item.effect) detail(content, "Описание", "");
  if (item.gold !== null && item.gold !== "" && item.gold !== undefined) {
    content.append(node("div", "detail-price", Number(item.gold).toLocaleString("ru-RU") + " золота"));
  }
  var recipe = recipeByResult.get(id);
  if (recipe) addRelated(content, "Состав артефакта", recipe.ingredients);
  if (usedInById.has(id)) addRelated(content, "Используется в крафте артефактов", usedInById.get(id));
  if (upgradeByResult.has(id)) addRelated(content, "Получение превращением", [{ id: upgradeByResult.get(id) }]);
  if (upgradesFromId.has(id)) addRelated(content, "Превращается в артефакт", upgradesFromId.get(id));
  var targets = (data.scrollTargets || {})[id];
  var targetNotes = {
    plcl: "Для создания артефакта из двух свитков нужны два одинаковых свитка.",
    tbsm: "Для создания артефакта из двух свитков нужны два одинаковых свитка.",
    I00D: "Объединяет два одинаковых очищенных самоцвета.",
    rhe3: "Объединяет три одинаковых самоцвета."
  };
  if (targets) addRelated(content, "На какие предметы применяется", targets.map(function(target) { return { id: target }; }), targetNotes[id]);
  (setsByItem.get(id) || []).forEach(function(link) { addSetDetails(content, link); });
  (chainById.get(item.id) || []).forEach(function(link) {
    addChain(content, link.chain, item.id);
  });
  var neighbors = data.items.filter(function(x) { return x.section === item.section; }).sort(function(a, b) { return a.sourceIndex - b.sourceIndex; });
  var position = neighbors.findIndex(function(x) { return x.id === item.id; });
  if (neighbors.length > 1) {
    var footer = node("div", "dialog-prevnext");
    footer.append(navButton("← " + neighbors[(position - 1 + neighbors.length) % neighbors.length].name,
      neighbors[(position - 1 + neighbors.length) % neighbors.length].id));
    footer.append(navButton(neighbors[(position + 1) % neighbors.length].name + " →",
      neighbors[(position + 1) % neighbors.length].id));
    content.append(footer);
  }
  root.append(content);
  if (!$("#itemDialog").open) $("#itemDialog").showModal();
  $("#itemDialog").scrollTop = 0;
  if (updateUrl && window.location.protocol !== "file:" && window.location.hash !== "#item=" + id) {
    history.replaceState(null, "", window.location.pathname + window.location.search + "#item=" + id);
  }
}
function navButton(label, id) {
  var button = node("button", "", label);
  button.type = "button";
  button.dataset.openItem = id;
  return button;
}
function addChain(parent, chain, currentId) {
  var panel = node("section", "chain-panel");
  panel.append(node("h3", "detail-label", chain.label));
  if (chain.note) panel.append(node("p", "chain-note", chain.note));
  var track = node("div", "chain-track");
  chain.items.forEach(function(id, index) {
    var item = itemById.get(id);
    if (!item) return;
    var step = node("button", "chain-step" + (id === currentId ? " current" : ""));
    step.type = "button";
    step.dataset.openItem = id;
    var image = document.createElement("img");
    image.src = iconsBase + item.icon;
    image.alt = "";
    image.width = 34;
    image.height = 34;
    var copy = node("span", "chain-step-copy");
    var prefix = chain.kind === "queue" ? "Очередь " : chain.kind === "cycle" ? "Порядок " : "Этап ";
    copy.append(node("small", "", prefix + (index + 1)), node("strong", "", item.name));
    step.append(image, copy);
    track.append(step);
  });
  panel.append(track);
  parent.append(panel);
}
function closeDialog() {
  if ($("#itemDialog").open) $("#itemDialog").close();
  activeItem = null;
  if (window.location.protocol !== "file:" && window.location.hash.startsWith("#item=")) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}
function readHash() {
  var match = window.location.hash.match(/^#item=([A-Za-z0-9_]+)$/);
  if (!match) {
    if ($("#itemDialog").open) $("#itemDialog").close();
    activeItem = null;
    return;
  }
  if (itemById.has(match[1])) showItem(match[1], false);
}
