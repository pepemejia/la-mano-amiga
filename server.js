import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import OpenAI from "openai";
import crypto from "crypto";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "123456";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const quotesFilePath = path.join(__dirname, "data", "quotes.json");
const rulesFilePath = path.join(__dirname, "data", "rules.json");
const configFilePath = path.join(__dirname, "data", "config.json");

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const sessions = new Map();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const cookies = {};
  header.split(";").forEach((part) => {
    const [key, ...rest] = part.trim().split("=");
    if (!key) return;
    cookies[key] = decodeURIComponent(rest.join("="));
  });
  return cookies;
}

function createSession() {
  return crypto.randomBytes(24).toString("hex");
}

function requireAdmin(req, res, next) {
  const cookies = parseCookies(req);
  const token = cookies.admin_session;

  if (!token || !sessions.has(token)) {
    return res.status(401).json({ error: "No autorizado." });
  }

  next();
}

function readJsonFile(filePath, fallback = []) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2), "utf-8");
    }

    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw || JSON.stringify(fallback));
  } catch (error) {
    console.error(`Error leyendo ${filePath}:`, error);
    return fallback;
  }
}

function writeJsonFile(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

function readQuotes() {
  return readJsonFile(quotesFilePath, []);
}

function saveQuotes(quotes) {
  writeJsonFile(quotesFilePath, quotes);
}

function getRangeByTypeAndState(tipoArticulo, estado) {
  const rangos = {
    joyeria: { excelente: [0.65, 0.8], bueno: [0.55, 0.7], regular: [0.45, 0.6], detalle: [0.35, 0.5] },
    reloj: { excelente: [0.55, 0.7], bueno: [0.45, 0.6], regular: [0.35, 0.5], detalle: [0.25, 0.4] },
    electronica: { excelente: [0.4, 0.55], bueno: [0.3, 0.45], regular: [0.22, 0.35], detalle: [0.1, 0.2] },
    vehiculo: { excelente: [0.5, 0.65], bueno: [0.42, 0.55], regular: [0.3, 0.45], detalle: [0.18, 0.3] },
    herramienta: { excelente: [0.35, 0.5], bueno: [0.28, 0.4], regular: [0.18, 0.3], detalle: [0.08, 0.15] },
    electrodomestico: { excelente: [0.28, 0.45], bueno: [0.2, 0.32], regular: [0.12, 0.22], detalle: [0.05, 0.12] },
    instrumento: { excelente: [0.35, 0.55], bueno: [0.28, 0.42], regular: [0.18, 0.3], detalle: [0.1, 0.18] },
    otro: { excelente: [0.2, 0.4], bueno: [0.15, 0.3], regular: [0.1, 0.2], detalle: [0.05, 0.12] }
  };

  return rangos[tipoArticulo]?.[estado] || [0.15, 0.3];
}

/* =========================
   AUTH ADMIN
========================= */

app.post("/api/admin/login", (req, res) => {
  const { password } = req.body;

  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Contraseña incorrecta." });
  }

  const token = createSession();
  sessions.set(token, {
    createdAt: Date.now()
  });

  res.setHeader(
    "Set-Cookie",
    `admin_session=${token}; Path=/; HttpOnly; SameSite=Lax`
  );

  res.json({ ok: true });
});

app.post("/api/admin/logout", (req, res) => {
  const cookies = parseCookies(req);
  const token = cookies.admin_session;

  if (token) {
    sessions.delete(token);
  }

  res.setHeader(
    "Set-Cookie",
    "admin_session=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax"
  );

  res.json({ ok: true });
});

app.get("/api/admin/session", (req, res) => {
  const cookies = parseCookies(req);
  const token = cookies.admin_session;

  if (token && sessions.has(token)) {
    return res.json({ authenticated: true });
  }

  res.status(401).json({ authenticated: false });
});

/* =========================
   RUTAS PÚBLICAS
========================= */

app.post("/api/quotes", (req, res) => {
  try {
    const {
      nombre,
      telefono,
      tipoArticulo,
      marca,
      modelo,
      estado,
      ciudad,
      valor,
      descripcion
    } = req.body;

    if (!nombre || !telefono || !tipoArticulo || !estado || !valor) {
      return res.status(400).json({
        error: "Faltan campos obligatorios."
      });
    }

    const numericValue = Number(valor);

    if (Number.isNaN(numericValue) || numericValue <= 0) {
      return res.status(400).json({
        error: "El valor del artículo debe ser un número válido."
      });
    }

    const rules = readJsonFile(rulesFilePath, []);
    const rule = rules.find(
      (item) => item.tipoArticulo === tipoArticulo && item.estado === estado
    );

    let porcentajeMin;
    let porcentajeMax;

    if (rule) {
      porcentajeMin = Number(rule.minPercent);
      porcentajeMax = Number(rule.maxPercent);
    } else {
      [porcentajeMin, porcentajeMax] = getRangeByTypeAndState(tipoArticulo, estado);
    }

    const minimo = Math.round(numericValue * porcentajeMin);
    const maximo = Math.round(numericValue * porcentajeMax);

    const quotes = readQuotes();

    const nuevaCotizacion = {
      id: Date.now(),
      fecha: new Date().toISOString(),
      nombre,
      telefono,
      tipoArticulo,
      marca: marca || "",
      modelo: modelo || "",
      estado,
      ciudad: ciudad || "",
      valorDeclarado: numericValue,
      descripcion: descripcion || "",
      estimadoMin: minimo,
      estimadoMax: maximo,
      status: "nuevo",
      origen: "formulario_web"
    };

    quotes.push(nuevaCotizacion);
    saveQuotes(quotes);

    res.json({
      ok: true,
      cotizacion: nuevaCotizacion
    });
  } catch (error) {
    console.error("Error guardando cotización:", error);
    res.status(500).json({
      error: "No se pudo guardar la cotización."
    });
  }
});

app.get("/api/quotes", (req, res) => {
  try {
    const quotes = readQuotes();
    res.json(quotes);
  } catch (error) {
    console.error("Error leyendo cotizaciones:", error);
    res.status(500).json({
      error: "No se pudieron leer las cotizaciones."
    });
  }
});

app.post("/api/chat", async (req, res) => {
  try {
    const { mensaje } = req.body;

    if (!mensaje) {
      return res.status(400).json({ error: "Falta el mensaje." });
    }

    const rules = readJsonFile(rulesFilePath, []);
    const config = readJsonFile(configFilePath, {});

    const instrucciones = `
Eres el asistente virtual de ${config.empresa || "La Mano Amiga"}.
Tu slogan es: ${config.slogan || "Cuando aprieta, ahí estamos"}.

Debes usar esta información del negocio como fuente principal:
${JSON.stringify(config, null, 2)}

Debes usar estas reglas de cotización como referencia:
${JSON.stringify(rules, null, 2)}

Tu trabajo es:
- orientar al cliente para obtener una cotización preliminar
- responder siempre en español
- ser claro, profesional, amable y breve
- pedir si hace falta: tipo de artículo, marca, modelo, estado, ciudad y valor aproximado
- explicar que la cotización es preliminar
- nunca prometer aprobación
- nunca prometer monto final
- indicar que el monto final depende de revisión física en sucursal
- no inventar políticas, requisitos ni porcentajes fuera de la información proporcionada
- si faltan datos, haz preguntas cortas y directas
- si ya hay suficiente contexto, guía al usuario al formulario o a sucursal
`;

    const response = await client.responses.create({
      model: "gpt-5.4",
      input: `${instrucciones}\n\nCliente: ${mensaje}`
    });

    res.json({
      ok: true,
      respuesta: response.output_text
    });
  } catch (error) {
    console.error("Error en chatbot:", error);
    res.status(500).json({
      error: "No se pudo generar la respuesta del chatbot."
    });
  }
});

/* =========================
   RUTAS ADMIN PROTEGIDAS
========================= */

app.get("/api/admin/quotes", requireAdmin, (req, res) => {
  try {
    const quotes = readQuotes();
    res.json(quotes);
  } catch (error) {
    console.error("Error admin quotes:", error);
    res.status(500).json({ error: "No se pudieron leer las cotizaciones." });
  }
});

app.patch("/api/admin/quotes/:id/status", requireAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: "Falta el status." });
    }

    const quotes = readQuotes();
    const updatedQuotes = quotes.map((q) =>
      q.id === id ? { ...q, status } : q
    );

    saveQuotes(updatedQuotes);
    res.json({ ok: true });
  } catch (error) {
    console.error("Error actualizando status:", error);
    res.status(500).json({ error: "No se pudo actualizar el status." });
  }
});

app.delete("/api/admin/quotes/:id", requireAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    const quotes = readQuotes().filter((q) => q.id !== id);
    saveQuotes(quotes);
    res.json({ ok: true });
  } catch (error) {
    console.error("Error eliminando cotización:", error);
    res.status(500).json({ error: "No se pudo eliminar la cotización." });
  }
});

app.get("/api/admin/rules", requireAdmin, (req, res) => {
  try {
    const rules = readJsonFile(rulesFilePath, []);
    res.json(rules);
  } catch (error) {
    console.error("Error leyendo reglas:", error);
    res.status(500).json({ error: "No se pudieron leer las reglas." });
  }
});

app.post("/api/admin/rules", requireAdmin, (req, res) => {
  try {
    const {
      tipoArticulo,
      estado,
      minPercent,
      maxPercent,
      requisitos
    } = req.body;

    if (!tipoArticulo || !estado || minPercent === undefined || maxPercent === undefined) {
      return res.status(400).json({ error: "Faltan campos obligatorios de la regla." });
    }

    const rules = readJsonFile(rulesFilePath, []);

    rules.push({
      id: Date.now(),
      tipoArticulo,
      estado,
      minPercent: Number(minPercent),
      maxPercent: Number(maxPercent),
      requisitos: Array.isArray(requisitos) ? requisitos : []
    });

    writeJsonFile(rulesFilePath, rules);
    res.json({ ok: true });
  } catch (error) {
    console.error("Error guardando regla:", error);
    res.status(500).json({ error: "No se pudo guardar la regla." });
  }
});

app.put("/api/admin/rules/:id", requireAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      tipoArticulo,
      estado,
      minPercent,
      maxPercent,
      requisitos
    } = req.body;

    const rules = readJsonFile(rulesFilePath, []);
    const index = rules.findIndex((rule) => Number(rule.id) === id);

    if (index === -1) {
      return res.status(404).json({ error: "Regla no encontrada." });
    }

    rules[index] = {
      ...rules[index],
      tipoArticulo,
      estado,
      minPercent: Number(minPercent),
      maxPercent: Number(maxPercent),
      requisitos: Array.isArray(requisitos) ? requisitos : []
    };

    writeJsonFile(rulesFilePath, rules);
    res.json({ ok: true });
  } catch (error) {
    console.error("Error actualizando regla:", error);
    res.status(500).json({ error: "No se pudo actualizar la regla." });
  }
});

app.delete("/api/admin/rules/:id", requireAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    const rules = readJsonFile(rulesFilePath, []);
    const filtered = rules.filter((rule) => Number(rule.id) !== id);

    writeJsonFile(rulesFilePath, filtered);
    res.json({ ok: true });
  } catch (error) {
    console.error("Error eliminando regla:", error);
    res.status(500).json({ error: "No se pudo eliminar la regla." });
  }
});

app.get("/api/admin/config", requireAdmin, (req, res) => {
  try {
    const config = readJsonFile(configFilePath, {});
    res.json(config);
  } catch (error) {
    console.error("Error leyendo config:", error);
    res.status(500).json({ error: "No se pudo leer la configuración." });
  }
});

app.put("/api/admin/config", requireAdmin, (req, res) => {
  try {
    writeJsonFile(configFilePath, req.body);
    res.json({ ok: true });
  } catch (error) {
    console.error("Error guardando config:", error);
    res.status(500).json({ error: "No se pudo guardar la configuración." });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
