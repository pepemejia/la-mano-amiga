const loginScreen = document.getElementById("loginScreen");
const adminApp = document.getElementById("adminApp");
const loginForm = document.getElementById("loginForm");
const adminPassword = document.getElementById("adminPassword");
const loginError = document.getElementById("loginError");
const logoutButton = document.getElementById("logoutButton");

const quotesTableBody = document.getElementById("quotesTableBody");
const reloadQuotes = document.getElementById("reloadQuotes");
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");

const rulesList = document.getElementById("rulesList");
const reloadRules = document.getElementById("reloadRules");
const ruleForm = document.getElementById("ruleForm");
const ruleId = document.getElementById("ruleId");
const cancelEditButton = document.getElementById("cancelEditButton");
const saveRuleButton = document.getElementById("saveRuleButton");

const saveConfigButton = document.getElementById("saveConfigButton");

let allQuotes = [];
let allRules = [];

function formatMoney(value) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0
  }).format(value || 0);
}

function mostrarPanel() {
  loginScreen.classList.add("hidden");
  adminApp.classList.remove("hidden");
}

function mostrarLogin() {
  loginScreen.classList.remove("hidden");
  adminApp.classList.add("hidden");
}

async function apiFetch(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  return response;
}

async function checkSession() {
  try {
    const response = await apiFetch("/api/admin/session");

    if (!response.ok) {
      throw new Error("Sesión no válida");
    }

    const data = await response.json();

    if (!data.authenticated) {
      throw new Error("No autenticado");
    }

    mostrarPanel();
    await cargarPanel();
  } catch (error) {
    console.error("Error verificando sesión:", error);
    mostrarLogin();
  }
}

async function cargarPanel() {
  try {
    await loadQuotes();
  } catch (error) {
    console.error("Error cargando cotizaciones:", error);
  }

  try {
    await loadRules();
  } catch (error) {
    console.error("Error cargando reglas:", error);
  }

  try {
    await loadConfig();
  } catch (error) {
    console.error("Error cargando configuración:", error);
  }
}

loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.textContent = "";

  try {
    const response = await apiFetch("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({
        password: adminPassword.value.trim()
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "No se pudo iniciar sesión.");
    }

    adminPassword.value = "";
    mostrarPanel();
    await cargarPanel();
  } catch (error) {
    console.error("Error en login:", error);
    loginError.textContent = error.message;
  }
});

logoutButton?.addEventListener("click", async () => {
  try {
    await apiFetch("/api/admin/logout", {
      method: "POST"
    });
  } catch (error) {
    console.error("Error cerrando sesión:", error);
  }

  mostrarLogin();
});

async function loadQuotes() {
  const response = await apiFetch("/api/admin/quotes");

  if (!response.ok) {
    throw new Error("No se pudieron cargar las cotizaciones.");
  }

  const data = await response.json();
  allQuotes = Array.isArray(data) ? data : [];
  renderQuotes();
}

function renderQuotes() {
  const text = (searchInput?.value || "").toLowerCase().trim();
  const status = statusFilter?.value || "";

  const filtered = allQuotes.filter((item) => {
    const matchesText =
      (item.nombre || "").toLowerCase().includes(text) ||
      (item.telefono || "").toLowerCase().includes(text) ||
      (item.tipoArticulo || "").toLowerCase().includes(text) ||
      (item.marca || "").toLowerCase().includes(text);

    const matchesStatus = !status || item.status === status;
    return matchesText && matchesStatus;
  });

  quotesTableBody.innerHTML = filtered.map((item) => `
    <tr>
      <td>${new Date(item.fecha).toLocaleString("es-MX")}</td>
      <td>${item.nombre || ""}</td>
      <td>${item.telefono || ""}</td>
      <td>${item.tipoArticulo || ""} ${item.marca ? `- ${item.marca}` : ""}</td>
      <td>${item.estado || ""}</td>
      <td>${formatMoney(item.estimadoMin)} - ${formatMoney(item.estimadoMax)}</td>
      <td><span class="status-badge">${item.status || "nuevo"}</span></td>
      <td>
        <div class="action-group">
          <button class="small-btn" onclick="updateQuoteStatus(${item.id}, 'revisado')">Revisado</button>
          <button class="small-btn" onclick="updateQuoteStatus(${item.id}, 'contactado')">Contactado</button>
          <button class="small-btn" onclick="updateQuoteStatus(${item.id}, 'cerrado')">Cerrado</button>
          <button class="small-btn" onclick="deleteQuote(${item.id})">Eliminar</button>
        </div>
      </td>
    </tr>
  `).join("");
}

window.updateQuoteStatus = async function (id, status) {
  await apiFetch(`/api/admin/quotes/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  });

  loadQuotes();
};

window.deleteQuote = async function (id) {
  await apiFetch(`/api/admin/quotes/${id}`, {
    method: "DELETE"
  });

  loadQuotes();
};

async function loadRules() {
  const response = await apiFetch("/api/admin/rules");

  if (!response.ok) {
    throw new Error("No se pudieron cargar las reglas.");
  }

  const rules = await response.json();
  allRules = Array.isArray(rules) ? rules : [];

  rulesList.innerHTML = allRules.map((rule) => `
    <div class="rule-item">
      <strong>${rule.tipoArticulo} · ${rule.estado}</strong>
      <p>Mínimo: ${rule.minPercent} | Máximo: ${rule.maxPercent}</p>
      <p>Requisitos: ${(rule.requisitos || []).join(", ")}</p>
      <div class="action-group">
        <button class="small-btn" onclick="editRule(${rule.id})">Editar</button>
        <button class="small-btn" onclick="deleteRule(${rule.id})">Eliminar</button>
      </div>
    </div>
  `).join("");
}

window.editRule = function (id) {
  const rule = allRules.find((item) => Number(item.id) === Number(id));
  if (!rule) return;

  ruleId.value = rule.id;
  document.getElementById("ruleTipoArticulo").value = rule.tipoArticulo || "";
  document.getElementById("ruleEstado").value = rule.estado || "";
  document.getElementById("ruleMinPercent").value = rule.minPercent ?? "";
  document.getElementById("ruleMaxPercent").value = rule.maxPercent ?? "";
  document.getElementById("ruleRequisitos").value = (rule.requisitos || []).join(", ");

  saveRuleButton.textContent = "Actualizar regla";
  cancelEditButton.classList.remove("hidden");
};

window.deleteRule = async function (id) {
  await apiFetch(`/api/admin/rules/${id}`, {
    method: "DELETE"
  });

  loadRules();
};

cancelEditButton?.addEventListener("click", () => {
  resetRuleForm();
});

function resetRuleForm() {
  ruleForm.reset();
  ruleId.value = "";
  saveRuleButton.textContent = "Guardar regla";
  cancelEditButton.classList.add("hidden");
}

ruleForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const payload = {
    tipoArticulo: document.getElementById("ruleTipoArticulo").value.trim(),
    estado: document.getElementById("ruleEstado").value.trim(),
    minPercent: Number(document.getElementById("ruleMinPercent").value),
    maxPercent: Number(document.getElementById("ruleMaxPercent").value),
    requisitos: document.getElementById("ruleRequisitos").value
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
  };

  const editingId = ruleId.value.trim();

  if (editingId) {
    await apiFetch(`/api/admin/rules/${editingId}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  } else {
    await apiFetch("/api/admin/rules", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  resetRuleForm();
  loadRules();
});

async function loadConfig() {
  const response = await apiFetch("/api/admin/config");

  if (!response.ok) {
    throw new Error("No se pudo cargar la configuración.");
  }

  const config = await response.json();

  document.getElementById("empresa").value = config.empresa || "";
  document.getElementById("slogan").value = config.slogan || "";
  document.getElementById("horario").value = config.horario || "";
  document.getElementById("ciudades").value = (config.ciudades || []).join(", ");
  document.getElementById("requisitosGenerales").value = (config.requisitosGenerales || []).join(", ");
  document.getElementById("categorias").value = (config.categorias || []).join(", ");
  document.getElementById("politicas").value = (config.politicas || []).join(", ");
}

saveConfigButton?.addEventListener("click", async () => {
  const payload = {
    empresa: document.getElementById("empresa").value.trim(),
    slogan: document.getElementById("slogan").value.trim(),
    horario: document.getElementById("horario").value.trim(),
    ciudades: document.getElementById("ciudades").value.split(",").map(x => x.trim()).filter(Boolean),
    requisitosGenerales: document.getElementById("requisitosGenerales").value.split(",").map(x => x.trim()).filter(Boolean),
    categorias: document.getElementById("categorias").value.split(",").map(x => x.trim()).filter(Boolean),
    politicas: document.getElementById("politicas").value.split(",").map(x => x.trim()).filter(Boolean)
  };

  await apiFetch("/api/admin/config", {
    method: "PUT",
    body: JSON.stringify(payload)
  });

  alert("Configuración guardada.");
});

reloadQuotes?.addEventListener("click", loadQuotes);
reloadRules?.addEventListener("click", loadRules);
searchInput?.addEventListener("input", renderQuotes);
statusFilter?.addEventListener("change", renderQuotes);

checkSession();
