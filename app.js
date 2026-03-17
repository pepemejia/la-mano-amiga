const quoteForm = document.getElementById("quoteForm");
const resultadoTitulo = document.getElementById("resultadoTitulo");
const resultadoTexto = document.getElementById("resultadoTexto");
const resultadoMin = document.getElementById("resultadoMin");
const resultadoMax = document.getElementById("resultadoMax");

const chatButton = document.getElementById("chatButton");
const chatButtonBottom = document.getElementById("chatButtonBottom");
const chatFloatButton = document.getElementById("chatFloatButton");
const chatWidget = document.getElementById("chatWidget");
const chatCloseButton = document.getElementById("chatCloseButton");
const chatMessages = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");

function formatearMoneda(valor) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0
  }).format(valor);
}

function abrirChatWidget() {
  chatWidget.classList.remove("hidden");
  chatInput.focus();
}

function cerrarChatWidget() {
  chatWidget.classList.add("hidden");
}

function agregarMensajeChat(texto, tipo = "bot") {
  const wrapper = document.createElement("div");
  wrapper.className = `chat-message ${tipo}`;

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble";
  bubble.textContent = texto;

  wrapper.appendChild(bubble);
  chatMessages.appendChild(wrapper);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function mostrarTyping() {
  const wrapper = document.createElement("div");
  wrapper.className = "chat-message bot";
  wrapper.id = "chatTyping";

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble";

  const typing = document.createElement("div");
  typing.className = "chat-typing";
  typing.innerHTML = "<span></span><span></span><span></span>";

  bubble.appendChild(typing);
  wrapper.appendChild(bubble);
  chatMessages.appendChild(wrapper);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function quitarTyping() {
  const typing = document.getElementById("chatTyping");
  if (typing) typing.remove();
}

if (chatFloatButton) {
  chatFloatButton.addEventListener("click", abrirChatWidget);
}

if (chatCloseButton) {
  chatCloseButton.addEventListener("click", cerrarChatWidget);
}

if (chatButton) {
  chatButton.addEventListener("click", abrirChatWidget);
}

if (chatButtonBottom) {
  chatButtonBottom.addEventListener("click", abrirChatWidget);
}

if (chatForm) {
  chatForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const mensaje = chatInput.value.trim();
    if (!mensaje) return;

    agregarMensajeChat(mensaje, "user");
    chatInput.value = "";
    mostrarTyping();

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ mensaje })
      });

      const data = await response.json();
      quitarTyping();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo obtener respuesta.");
      }

      agregarMensajeChat(data.respuesta || "No recibí respuesta del servidor.", "bot");
    } catch (error) {
      quitarTyping();
      agregarMensajeChat(
        "Ocurrió un problema al conectar con el asistente. Intenta nuevamente en unos segundos.",
        "bot"
      );
      console.error(error);
    }
  });
}

function obtenerPorcentaje(tipoArticulo, estado) {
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

if (quoteForm) {
  quoteForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const payload = {
      nombre: document.getElementById("nombre").value.trim(),
      telefono: document.getElementById("telefono").value.trim(),
      tipoArticulo: document.getElementById("tipoArticulo").value,
      marca: document.getElementById("marca").value.trim(),
      modelo: document.getElementById("modelo").value.trim(),
      estado: document.getElementById("estado").value,
      ciudad: document.getElementById("ciudad").value.trim(),
      valor: document.getElementById("valor").value,
      descripcion: document.getElementById("descripcion").value.trim()
    };

    if (
      !payload.nombre ||
      !payload.telefono ||
      !payload.tipoArticulo ||
      !payload.estado ||
      !payload.valor
    ) {
      alert("Por favor completa los campos obligatorios.");
      return;
    }

    try {
      const response = await fetch("/api/quotes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo guardar la cotización.");
      }

      const { cotizacion } = data;

      resultadoTitulo.textContent = "Tu cotización preliminar está lista";
      resultadoTexto.textContent =
        `Guardamos tu solicitud correctamente. Para tu ${cotizacion.tipoArticulo}` +
        `${cotizacion.marca ? " marca " + cotizacion.marca : ""}` +
        `${cotizacion.modelo ? " modelo " + cotizacion.modelo : ""}, ` +
        `estimamos un rango preliminar según el estado indicado.`;

      resultadoMin.textContent = formatearMoneda(cotizacion.estimadoMin);
      resultadoMax.textContent = formatearMoneda(cotizacion.estimadoMax);

      document.getElementById("quoteResult").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });

      quoteForm.reset();
    } catch (error) {
      alert(error.message);
      console.error(error);
    }
  });
}
