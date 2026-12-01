const CLAVE_PRODUCTOS = "del_campo_productos";

const $ = id => document.getElementById(id);

const productosIniciales = [
  {
    id: "producto-1",
    nombre: "Chullo andino",
    categoria: "Textiles",
    emoji: "🧶",
    productor: "Andre",
    telefono: "51987654321",
    ubicacion: "Centro Histórico, Cusco, Perú",
    precio: "S/ 500",
    latitud: -13.5167,
    longitud: -71.9789,
    materiales: "Lana y ganchero",
    descripcion: "Ejemplo de tejido andino elaborado con dedicación y saberes artesanales que forman parte de la tradición cusqueña."
  },
  {
    id: "producto-2",
    nombre: "Cerámica tradicional",
    categoria: "Cerámica",
    emoji: "🏺",
    productor: "Miguel Huamán",
    telefono: "51987654322",
    ubicacion: "Barrio de San Blas, Cusco, Perú",
    precio: "S/ 65",
    latitud: -13.5144,
    longitud: -71.9735,
    materiales: "Arcilla y pigmentos naturales",
    descripcion: "Pieza de muestra modelada a mano, inspirada en los oficios y talleres artesanales de Cusco."
  },
  {
    id: "producto-3",
    nombre: "Canasta artesanal",
    categoria: "Tejidos",
    emoji: "🧺",
    productor: "Rosa Cárdenas",
    telefono: "51987654323",
    ubicacion: "Mercado de San Pedro, Cusco, Perú",
    precio: "S/ 45",
    latitud: -13.5215,
    longitud: -71.9820,
    materiales: "Fibras naturales",
    descripcion: "Ejemplo de canasta tejida con fibras naturales, como las piezas que se encuentran en los mercados de Cusco."
  }
];

function cargarProductos() {
  try {
    const datos = JSON.parse(
      localStorage.getItem(CLAVE_PRODUCTOS)
    );

    return Array.isArray(datos)
      ? datos
      : [...productosIniciales];

  } catch (error) {
    return [...productosIniciales];
  }
}

let productos = cargarProductos();
let mapa = null;
let marcadores = null;
let mapaSeleccionProducto = null;
let marcadorSeleccionProducto = null;
let mapaProductoQR = null;
let productoActual = null;
let clienteChat = null;
let canalChat = null;
let canalBandejaChat = null;
let productoChatActivo = null;
let conversacionChatActiva = null;
let usuarioChatActual = null;
let conversacionActualId = null;
let conversacionesBandeja = new Map();

function guardarProductos() {
  try {
    localStorage.setItem(
      CLAVE_PRODUCTOS,
      JSON.stringify(productos)
    );
    return true;
  } catch (error) {
    alert("No fue posible guardar el producto en este navegador.");
    return false;
  }
}

function seguro(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, letra => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[letra]);
}

function codificarProducto(producto) {
  const bytes = new TextEncoder().encode(
    JSON.stringify(producto)
  );

  let binario = "";

  bytes.forEach(byte => {
    binario += String.fromCharCode(byte);
  });

  return btoa(binario)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodificarProducto(codigo) {
  const base64 = codigo
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const relleno = "=".repeat(
    (4 - base64.length % 4) % 4
  );

  const binario = atob(base64 + relleno);

  const bytes = Uint8Array.from(
    binario,
    caracter => caracter.charCodeAt(0)
  );

  return JSON.parse(
    new TextDecoder().decode(bytes)
  );
}

function crearEnlaceQR(producto) {
  const url = new URL("ficha.html", window.location.href);
  url.hash = "p=" + codificarProducto(producto);

  return url.href;
}

function abrirChatProducto(id) {
  const producto = productos.find(item => item.id === id);
  if (!producto) return;

  const url = new URL("chat.html", window.location.href);
  url.searchParams.set("p", codificarProducto(producto));
  window.location.href = url.href;
}

function contenidoProducto(producto) {
  return `
    <div class="ficha-producto">

      <span class="categoria">
        ${seguro(producto.categoria)}
      </span>

      <h2 id="tituloModalQR">
        ${seguro(producto.emoji || "🎨")}
        ${seguro(producto.nombre)}
      </h2>

      <p>
        <b>Creada por</b>
        ${seguro(producto.productor)}
      </p>

      <p>
        <b>Desde</b>
        ${seguro(producto.ubicacion)}
      </p>

      <p>
        <b>Materiales</b>
        ${seguro(producto.materiales || "No especificados")}
      </p>

      <p>
        <b>Su historia</b>
        ${seguro(producto.descripcion || "Sin descripción")}
      </p>

      <p>
        <b>Precio:</b>
        ${seguro(producto.precio || "Consultar")}
      </p>

      ${contenidoChatHTML(producto)}

    </div>
  `;
}

function contenidoChatHTML(producto, nombreContacto) {
  return `
    <section id="chatProducto" class="chat-producto" aria-labelledby="tituloChat">
      <h3 id="tituloChat">Conversar con ${seguro(nombreContacto || producto.productor)}</h3>
      <p class="ayuda">Conversación privada entre las cuentas participantes.</p>
      <div id="estadoChat" class="estado-chat" role="status" aria-live="polite"></div>
      <ol id="mensajesChat" class="mensajes-chat" aria-live="polite"></ol>
      <form id="formularioChat" class="formulario-chat">
        <label class="sr-only" for="mensajeChat">Mensaje</label>
        <textarea id="mensajeChat" name="mensaje" rows="2" maxlength="1000" placeholder="Escribe un mensaje..." required></textarea>
        <button class="boton" type="submit">Enviar</button>
      </form>
    </section>
  `;
}

function clienteSupabaseChat() {
  const configuracion = window.DEL_CAMPO_SUPABASE;
  if (!configuracion || !configuracion.url || !configuracion.anonKey) {
    return null;
  }

  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    throw new Error("No se pudo cargar el servicio de chat.");
  }

  if (!clienteChat) {
    clienteChat = window.supabase.createClient(
      configuracion.url,
      configuracion.anonKey
    );
  }

  return clienteChat;
}

function mostrarMensajesChat(mensajes) {
  const lista = $("mensajesChat");
  if (!lista) return;

  lista.replaceChildren();

  if (!mensajes.length) {
    const vacio = document.createElement("li");
    vacio.className = "mensaje-chat-vacio";
    vacio.textContent = "Aún no hay mensajes. Inicia la conversación.";
    lista.appendChild(vacio);
    return;
  }

  mensajes.forEach(mensaje => {
    const elemento = document.createElement("li");
    elemento.className = mensaje.sender_id === usuarioChatActual
      ? "mensaje-chat mensaje-chat-propio"
      : "mensaje-chat mensaje-chat-ajeno";

    const encabezado = document.createElement("div");
    encabezado.className = "mensaje-chat-encabezado";

    const nombre = document.createElement("strong");
    nombre.textContent = mensaje.sender_nombre;

    const fecha = document.createElement("time");
    const fechaMensaje = new Date(mensaje.creado_en);
    fecha.dateTime = fechaMensaje.toISOString();
    fecha.textContent = fechaMensaje.toLocaleString("es-PE", {
      dateStyle: "short",
      timeStyle: "short"
    });

    const contenido = document.createElement("p");
    contenido.textContent = mensaje.mensaje;

    encabezado.append(nombre, fecha);
    elemento.append(encabezado, contenido);
    lista.appendChild(elemento);
  });
}

function mostrarEnlaceAccesoChat(estado, formulario, mensaje, producto) {
  if (formulario) formulario.hidden = true;
  estado.replaceChildren(document.createTextNode(mensaje + " "));

  const enlace = document.createElement("a");
  const destino = new URL("unete.html", window.location.href);
  let retorno = window.location.href;
  if (producto) {
    const urlChat = new URL("chat.html", window.location.href);
    urlChat.searchParams.set("p", codificarProducto(producto));
    retorno = urlChat.href;
  }
  destino.searchParams.set("return", retorno);
  enlace.href = destino.href;
  enlace.textContent = "Inicia sesión o crea una cuenta";
  estado.appendChild(enlace);
}

async function inicializarChat(producto, conversacionId) {
  const formulario = $("formularioChat");
  const estado = $("estadoChat");
  const lista = $("mensajesChat");
  if (!formulario || !estado || !lista) return;

  let cliente;
  try {
    cliente = clienteSupabaseChat();
  } catch (error) {
    estado.textContent = error.message;
    formulario.hidden = true;
    return;
  }

  if (!cliente) {
    estado.textContent = "El chat necesita configurar Supabase para funcionar.";
    formulario.hidden = true;
    return;
  }

  const { data: sesion, error: errorSesion } = await cliente.auth.getSession();
  if (errorSesion) {
    estado.textContent = "No se pudo verificar tu sesión. " + errorSesion.message;
    formulario.hidden = true;
    return;
  }

  const usuario = sesion.session?.user;
  if (!usuario) {
    mostrarEnlaceAccesoChat(
      estado,
      formulario,
      "Para usar el chat necesitas una cuenta.",
      producto
    );
    return;
  }

  const { data: perfil, error: errorPerfil } = await cliente
    .from("perfiles_chat")
    .select("id, nombre, tipo")
    .eq("id", usuario.id)
    .maybeSingle();

  if (errorPerfil || !perfil) {
    estado.textContent = "No se encontró tu perfil. Cierra sesión e inténtalo de nuevo.";
    console.error("Error al consultar el perfil del chat:", errorPerfil?.message);
    formulario.hidden = true;
    return;
  }

  usuarioChatActual = usuario.id;

  const { data: registroProducto, error: errorProducto } = await cliente
    .from("productos_chat")
    .select("producto_id, nombre_producto, productor, productor_id")
    .eq("producto_id", producto.id)
    .maybeSingle();

  if (errorProducto) {
    estado.textContent = "No se pudo consultar el productor. Revisa que ejecutaste el SQL actualizado.";
    console.error("Error al consultar el producto del chat:", errorProducto.message);
    formulario.hidden = true;
    return;
  }

  if (!registroProducto) {
    estado.textContent = "Este producto aún no está vinculado a una cuenta de productor. Los productos de muestra deben asignarse en Supabase.";
    formulario.hidden = true;
    return;
  }

  let conversacion = null;

  if (conversacionId) {
    const resultado = await cliente
      .from("conversaciones_chat")
      .select("id, producto_id, cliente_id, productor_id")
      .eq("id", conversacionId)
      .maybeSingle();

    if (resultado.error || !resultado.data || resultado.data.producto_id !== producto.id) {
      estado.textContent = "No tienes acceso a esta conversación.";
      console.error("Error al validar la conversación:", resultado.error?.message);
      formulario.hidden = true;
      return;
    }

    conversacion = resultado.data;
  } else if (perfil.tipo === "Productor") {
    if (registroProducto.productor_id !== usuario.id) {
      estado.textContent = "Solo el productor asignado puede responder este chat.";
      formulario.hidden = true;
      return;
    }

    const resultado = await cliente
      .from("conversaciones_chat")
      .select("id, producto_id, cliente_id, productor_id")
      .eq("producto_id", producto.id)
      .eq("productor_id", usuario.id)
      .order("creado_en", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (resultado.error) {
      estado.textContent = "No se pudo cargar la conversación.";
      console.error("Error al buscar conversación del productor:", resultado.error.message);
      formulario.hidden = true;
      return;
    }

    conversacion = resultado.data;
  } else {
    if (perfil.tipo !== "Comprador" || registroProducto.productor_id === usuario.id) {
      estado.textContent = "Esta cuenta no puede iniciar una conversación con este producto.";
      formulario.hidden = true;
      return;
    }

    const existente = await cliente
      .from("conversaciones_chat")
      .select("id, producto_id, cliente_id, productor_id")
      .eq("producto_id", producto.id)
      .eq("cliente_id", usuario.id)
      .maybeSingle();

    if (existente.error) {
      estado.textContent = "No se pudo consultar la conversación.";
      console.error("Error al buscar conversación del comprador:", existente.error.message);
      formulario.hidden = true;
      return;
    }

    conversacion = existente.data;

    if (!conversacion) {
      const nueva = await cliente
        .from("conversaciones_chat")
        .insert({
          producto_id: producto.id,
          cliente_id: usuario.id,
          productor_id: registroProducto.productor_id
        })
        .select("id, producto_id, cliente_id, productor_id")
        .single();

      if (nueva.error && nueva.error.code !== "23505") {
        estado.textContent = "No se pudo iniciar el chat. " + nueva.error.message;
        console.error("Error al crear conversación:", nueva.error.message);
        formulario.hidden = true;
        return;
      }

      if (nueva.data) {
        conversacion = nueva.data;
      } else {
        const recuperada = await cliente
          .from("conversaciones_chat")
          .select("id, producto_id, cliente_id, productor_id")
          .eq("producto_id", producto.id)
          .eq("cliente_id", usuario.id)
          .single();
        conversacion = recuperada.data;
      }
    }
  }

  if (!conversacion) {
    estado.textContent = perfil.tipo === "Productor"
      ? "Todavía no hay mensajes de clientes para este producto."
      : "No se pudo abrir la conversación.";
    formulario.hidden = true;
    return;
  }

  productoChatActivo = producto.id;
  conversacionChatActiva = conversacion.id;
  conversacionActualId = conversacion.id;
  producto.nombre = registroProducto.nombre_producto;
  producto.productor = registroProducto.productor;
  estado.textContent = "Conectando al chat...";
  formulario.hidden = false;

  if (canalChat) {
    const canalAnterior = canalChat;
    canalChat = null;
    cliente.removeChannel(canalAnterior).catch(error => {
      console.error("Error al cerrar el canal de chat anterior:", error.message);
    });
  }

  const mensajes = new Map();
  const actualizarMensajes = () => {
    mostrarMensajesChat(
      Array.from(mensajes.values())
        .sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en))
        .slice(-100)
    );
  };

  canalChat = cliente
    .channel("chat-" + conversacion.id)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "mensajes_privados",
        filter: "conversacion_id=eq." + conversacion.id
      },
      evento => {
        if (conversacionChatActiva !== conversacion.id) return;
        mensajes.set(evento.new.id, evento.new);
        actualizarMensajes();
        estado.textContent = "Chat conectado.";
      }
    )
    .subscribe(estadoConexion => {
      if (conversacionChatActiva !== conversacion.id) return;
      if (estadoConexion === "SUBSCRIBED") {
        estado.textContent = "Chat conectado.";
      } else if (estadoConexion === "CHANNEL_ERROR" || estadoConexion === "TIMED_OUT") {
        estado.textContent = "No se pudo conectar en tiempo real. Revisa la publicación de Supabase.";
      }
    });

  const resultadoMensajes = await cliente
    .from("mensajes_privados")
    .select("id, conversacion_id, sender_id, sender_nombre, mensaje, creado_en")
    .eq("conversacion_id", conversacion.id)
    .order("creado_en", { ascending: true })
    .limit(100);

  if (conversacionChatActiva !== conversacion.id) return;
  if (resultadoMensajes.error) {
    estado.textContent = "No se pudieron cargar los mensajes. " + resultadoMensajes.error.message;
    console.error("Error al cargar los mensajes privados:", resultadoMensajes.error.message);
    return;
  }

  resultadoMensajes.data.forEach(mensaje => mensajes.set(mensaje.id, mensaje));
  actualizarMensajes();

  formulario.addEventListener("submit", async event => {
    event.preventDefault();
    if (conversacionChatActiva !== conversacion.id) return;

    const campoMensaje = $("mensajeChat");
    const boton = formulario.querySelector("button[type='submit']");
    const mensaje = campoMensaje.value.trim();
    if (!mensaje || !boton) return;

    boton.disabled = true;
    estado.textContent = "Enviando mensaje...";

    let resultado;
    try {
      resultado = await cliente
        .from("mensajes_privados")
        .insert({
          conversacion_id: conversacion.id,
          sender_id: usuario.id,
          sender_nombre: perfil.nombre,
          mensaje
        })
        .select("id, conversacion_id, sender_id, sender_nombre, mensaje, creado_en")
        .single();
    } catch (error) {
      boton.disabled = false;
      estado.textContent = "No se pudo enviar el mensaje. Revisa tu conexión e inténtalo de nuevo.";
      console.error("Error de conexión al enviar un mensaje privado:", error.message);
      return;
    }

    boton.disabled = false;

    if (conversacionChatActiva !== conversacion.id) return;
    if (resultado.error) {
      estado.textContent = "No se pudo enviar el mensaje. " + resultado.error.message;
      console.error("Error al enviar un mensaje privado:", resultado.error.message);
      return;
    }

    mensajes.set(resultado.data.id, resultado.data);
    actualizarMensajes();
    campoMensaje.value = "";
    estado.textContent = "Mensaje enviado.";
  });
}

async function cargarConversacionesUsuario(cliente, usuarioId) {
  const resultadoConversaciones = await cliente
    .from("conversaciones_chat")
    .select("id, producto_id, cliente_id, productor_id, creado_en")
    .order("creado_en", { ascending: false });

  if (resultadoConversaciones.error) return { error: resultadoConversaciones.error };

  const registros = resultadoConversaciones.data;
  if (!registros.length) return { data: [] };

  const idsConversacion = registros.map(item => item.id);
  const idsProducto = [...new Set(registros.map(item => item.producto_id))];
  const idsContacto = [...new Set(registros.map(item =>
    item.cliente_id === usuarioId ? item.productor_id : item.cliente_id
  ))];

  const [resultadoProductos, resultadoPerfiles, resultadoMensajes] = await Promise.all([
    cliente
      .from("productos_chat")
      .select("producto_id, nombre_producto, productor")
      .in("producto_id", idsProducto),
    cliente
      .from("perfiles_chat")
      .select("id, nombre")
      .in("id", idsContacto),
    cliente
      .from("mensajes_privados")
      .select("conversacion_id, sender_id, mensaje, creado_en")
      .in("conversacion_id", idsConversacion)
      .order("creado_en", { ascending: false })
      .limit(1000)
  ]);

  const error = resultadoProductos.error || resultadoPerfiles.error || resultadoMensajes.error;
  if (error) return { error };

  const productosPorId = new Map(resultadoProductos.data.map(item => [item.producto_id, item]));
  const perfilesPorId = new Map(resultadoPerfiles.data.map(item => [item.id, item]));
  const ultimoMensajePorConversacion = new Map();

  resultadoMensajes.data.forEach(mensaje => {
    if (!ultimoMensajePorConversacion.has(mensaje.conversacion_id)) {
      ultimoMensajePorConversacion.set(mensaje.conversacion_id, mensaje);
    }
  });

  const data = registros.map(conversacion => {
    const producto = productosPorId.get(conversacion.producto_id);
    const contactoId = conversacion.cliente_id === usuarioId
      ? conversacion.productor_id
      : conversacion.cliente_id;
    const ultimoMensaje = ultimoMensajePorConversacion.get(conversacion.id);

    return {
      ...conversacion,
      productor: producto?.productor || "Productor",
      nombre_producto: producto?.nombre_producto || "Artesanía",
      contacto_nombre: conversacion.productor_id === usuarioId
        ? perfilesPorId.get(contactoId)?.nombre || "Comprador"
        : producto?.productor || "Productor",
      mensaje: ultimoMensaje
        ? (ultimoMensaje.sender_id === usuarioId ? "Tú: " : "") + ultimoMensaje.mensaje
        : "Inicia una conversación",
      creado_en: ultimoMensaje?.creado_en || conversacion.creado_en
    };
  });

  return { data };
}

function mostrarConversacionesChat(conversaciones) {
  const lista = $("listaConversaciones");
  if (!lista) return;

  lista.replaceChildren();

  const ordenadas = Array.from(conversaciones.values())
    .sort((a, b) => new Date(b.creado_en) - new Date(a.creado_en));

  if (!ordenadas.length) {
    const vacio = document.createElement("p");
    vacio.className = "conversaciones-vacias";
    vacio.textContent = "Aún no tienes conversaciones.";
    lista.appendChild(vacio);
    return;
  }

  ordenadas.forEach(conversacion => {
    const boton = document.createElement("button");
    boton.className = "conversacion-item";
    boton.type = "button";
    boton.setAttribute(
      "aria-label",
      `Abrir conversación con ${conversacion.contacto_nombre} sobre ${conversacion.nombre_producto}`
    );
    if (conversacion.id === conversacionActualId) {
      boton.setAttribute("aria-current", "true");
    }

    const avatar = document.createElement("span");
    avatar.className = "artesano-retrato avatar-conversacion";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "🌿";

    const resumen = document.createElement("span");
    resumen.className = "conversacion-resumen";

    const encabezado = document.createElement("span");
    encabezado.className = "conversacion-resumen-cabecera";

    const contacto = document.createElement("strong");
    contacto.className = "conversacion-productor";
    contacto.textContent = conversacion.contacto_nombre;

    const fecha = document.createElement("time");
    const fechaMensaje = new Date(conversacion.creado_en);
    fecha.dateTime = fechaMensaje.toISOString();
    fecha.textContent = fechaMensaje.toLocaleDateString("es-PE");

    const producto = document.createElement("span");
    producto.className = "conversacion-producto";
    producto.textContent = conversacion.nombre_producto;

    const mensaje = document.createElement("span");
    mensaje.className = "conversacion-ultimo-mensaje";
    mensaje.textContent = conversacion.mensaje;

    encabezado.append(contacto, fecha);
    resumen.append(encabezado, producto, mensaje);
    boton.append(avatar, resumen);
    boton.addEventListener("click", () => abrirConversacionChat(conversacion));
    lista.appendChild(boton);
  });
}

function abrirConversacionChat(conversacion) {
  const contenedor = $("conversacionActiva");
  if (!contenedor) return;

  conversacionActualId = conversacion.id || null;
  mostrarConversacionesChat(conversacionesBandeja);

  const producto = {
    id: conversacion.producto_id,
    nombre: conversacion.nombre_producto,
    productor: conversacion.productor
  };
  const contacto = conversacion.contacto_nombre || conversacion.productor;

  contenedor.innerHTML = `
    <div class="encabezado-conversacion">
      <div class="artesano-retrato avatar-conversacion" role="img" aria-label="Perfil de ${seguro(contacto)}">🌿</div>
      <div>
        <h2>${seguro(contacto)}</h2>
        <p>${seguro(producto.nombre)}</p>
      </div>
    </div>
    ${contenidoChatHTML(producto, contacto)}
  `;

  return inicializarChat(producto, conversacion.id);
}

async function inicializarBandejaChat() {
  const estado = $("estadoBandejaChat");
  const lista = $("listaConversaciones");
  if (!estado || !lista) return;

  conversacionesBandeja = new Map();
  const codigoProducto = new URLSearchParams(window.location.search).get("p");
  if (codigoProducto) {
    try {
      const producto = decodificarProducto(codigoProducto);
      if (!producto || !producto.id || !producto.nombre || !producto.productor) {
        throw new Error("Los datos del productor no son válidos.");
      }

      await abrirConversacionChat({
        producto_id: producto.id,
        nombre_producto: producto.nombre,
        productor: producto.productor
      });
    } catch (error) {
      estado.textContent = "No se pudo abrir el chat de este productor.";
      console.error("Error al abrir el chat desde el catálogo:", error.message);
      return;
    }
  }

  let cliente;
  try {
    cliente = clienteSupabaseChat();
  } catch (error) {
    estado.textContent = error.message;
    return;
  }

  if (!cliente) {
    estado.textContent = "El chat necesita configurar Supabase.";
    return;
  }

  const { data: sesion, error: errorSesion } = await cliente.auth.getSession();
  if (errorSesion) {
    estado.textContent = "No se pudo verificar tu sesión. " + errorSesion.message;
    return;
  }

  const usuario = sesion.session?.user;
  if (!usuario) {
    mostrarEnlaceAccesoChat(estado, null, "Inicia sesión para ver tus conversaciones.");
    return;
  }

  const { data: perfil, error: errorPerfil } = await cliente
    .from("perfiles_chat")
    .select("id, nombre, tipo")
    .eq("id", usuario.id)
    .maybeSingle();

  if (errorPerfil || !perfil) {
    estado.textContent = "No se encontró tu perfil. Revisa que el esquema de Supabase esté instalado.";
    console.error("Error al cargar el perfil de la bandeja:", errorPerfil?.message);
    return;
  }

  usuarioChatActual = usuario.id;
  const actualizarBandeja = async () => {
    const resultado = await cargarConversacionesUsuario(cliente, usuario.id);
    if (resultado.error) {
      estado.textContent = "No se pudieron cargar las conversaciones. " + resultado.error.message;
      console.error("Error al cargar la bandeja privada:", resultado.error.message);
      return;
    }

    conversacionesBandeja = new Map(resultado.data.map(item => [item.id, item]));
    mostrarConversacionesChat(conversacionesBandeja);
    estado.textContent = "";
  };

  estado.textContent = "Cargando conversaciones...";
  await actualizarBandeja();

  canalBandejaChat = cliente
    .channel("bandeja-" + usuario.id)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "conversaciones_chat"
      },
      () => actualizarBandeja()
    )
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "mensajes_privados"
      },
      evento => {
        const resumen = conversacionesBandeja.get(evento.new.conversacion_id);
        if (!resumen) {
          actualizarBandeja();
          return;
        }

        resumen.mensaje =
          (evento.new.sender_id === usuario.id ? "Tú: " : "") + evento.new.mensaje;
        resumen.creado_en = evento.new.creado_en;
        conversacionesBandeja.set(resumen.id, resumen);
        mostrarConversacionesChat(conversacionesBandeja);
      }
    )
    .subscribe(estadoConexion => {
      if (estadoConexion === "CHANNEL_ERROR" || estadoConexion === "TIMED_OUT") {
        estado.textContent = "No se pudo actualizar la bandeja en tiempo real.";
      }
    });
}

function mostrarProductos() {

  const listaProductos = $("listaProductos");
  const campoBusqueda = $("busqueda");
  const filtroCategoria = $("filtroCategoria");

  if (!listaProductos || !campoBusqueda || !filtroCategoria) return;

  const busqueda = campoBusqueda.value.trim().toLowerCase();
  const categoria = filtroCategoria.value;

  const encontrados = productos.filter(producto => {

    const coincideCategoria =
      !categoria || producto.categoria === categoria;

    const texto = `
      ${producto.nombre}
      ${producto.productor}
      ${producto.ubicacion}
    `.toLowerCase();

    return coincideCategoria &&
      texto.includes(busqueda);
  });

  if (encontrados.length === 0) {
    listaProductos.innerHTML = `
      <div class="estado-vacio">
        <span class="estado-vacio-icono" aria-hidden="true">🌾</span>
        <h3>Aún no encontramos esa historia</h3>
        <p>Prueba con otra palabra o categoría; quizá la próxima pieza especial esté esperándote un poco más allá.</p>
        <button class="boton boton-secundario" type="button" onclick="limpiarFiltros()">Volver a recorrer el catálogo</button>
      </div>
    `;
    actualizarMapa();
    return;
  }

  listaProductos.innerHTML =
    encontrados.map(producto => `

      <article class="producto">

        <div class="producto-imagen">
          ${seguro(producto.emoji || "🎨")}
        </div>

        <div class="producto-info">

          <div class="artesano-ficha">
            <div class="artesano-retrato" role="img" aria-label="Espacio reservado para el retrato de ${seguro(producto.productor)}">🌿</div>
            <div>
              <span class="artesano-etiqueta">HECHO POR</span>
              <p class="nombre-artesano">${seguro(producto.productor)}</p>
            </div>
          </div>

          <h3>${seguro(producto.nombre)}</h3>

          <p class="historia-producto">
            ${seguro(producto.descripcion || "Cada pieza guarda el tiempo, el cuidado y los saberes de quien la crea.")}
          </p>

          <p>
            <span aria-hidden="true">📍</span> ${seguro(producto.ubicacion)}
          </p>

          <div class="producto-pie">
            <span class="categoria">${seguro(producto.categoria)}</span>
            <span class="precio">${seguro(producto.precio || "Consultar con el artesano")}</span>
          </div>

          <div class="acciones">

            <button
              class="boton"
              onclick="verProducto('${seguro(producto.id)}')"
              type="button"
            >
              Conocer su historia
            </button>

            <button
              class="boton boton-secundario"
              onclick="abrirChatProducto('${seguro(producto.id)}')"
              type="button"
            >
              💬 Contactar al productor
            </button>

          </div>
        </div>

      </article>

    `).join("");

  actualizarMapa();
}

function limpiarFiltros() {
  const campoBusqueda = $("busqueda");
  const filtroCategoria = $("filtroCategoria");

  if (!campoBusqueda || !filtroCategoria) return;

  campoBusqueda.value = "";
  filtroCategoria.value = "";
  mostrarProductos();
}

function verProducto(id) {

  const producto = productos.find(
    item => item.id === id
  );

  if (!producto || !$("detalleProducto") || !$("modalQR")) return;

  productoActual = producto;

  $("detalleProducto").innerHTML = `

    ${contenidoProducto(producto)}

    <div class="qr-contenedor">

      <div class="qr-historia">
        <h3>La historia de esta artesanía merece conocerse.</h3>
        <p>
          Escanea este código QR para descubrir quién elaboró
          el producto, dónde nació y qué materiales se utilizaron.
        </p>
        <p class="ayuda">Este mapa muestra el lugar guardado para la artesanía.</p>
        <div id="mapaProductoQR" class="mapa-producto-qr" role="application" aria-label="Ubicación de la artesanía"></div>
      </div>

      <div class="qr">

        <h3>Código QR</h3>

        <div id="codigoQR"></div>

        <button
          class="boton boton-secundario"
          onclick="descargarQR()"
          type="button"
        >
          Descargar QR
        </button>

      </div>

    </div>
  `;

  inicializarChat(producto);

  $("modalQR").classList.add("visible");

  $("modalQR").setAttribute(
    "aria-hidden",
    "false"
  );

  mostrarMapaProductoQR(producto);

  const contenedor = $("codigoQR");
  if (!contenedor) return;

  contenedor.innerHTML = "";

  if (typeof QRCode === "undefined") {
    contenedor.textContent =
      "No se pudo cargar el generador QR. Comprueba Internet.";
    return;
  }

  new QRCode(contenedor, {
    text: crearEnlaceQR(producto),
    width: 170,
    height: 170,
    correctLevel: QRCode.CorrectLevel.M
  });
}

function descargarQR() {
  if (!productoActual) return;

  const canvas = document.querySelector(
    "#codigoQR canvas"
  );

  const imagen = document.querySelector(
    "#codigoQR img"
  );

  const contenido = canvas
    ? canvas.toDataURL("image/png")
    : imagen?.src;

  if (!contenido) {
    alert("Espera a que se genere el código QR.");
    return;
  }

  const enlace = document.createElement("a");

  enlace.href = contenido;

  enlace.download =
    `DEL-CAMPO-QR-${productoActual.nombre.replace(
      /[^a-z0-9]/gi, "-"
    )}.png`;

  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
}

function cerrarModal() {
  const modal = $("modalQR");
  if (!modal) return;

  modal.classList.remove("visible");

  modal.setAttribute(
    "aria-hidden",
    "true"
  );
}

function abrirFichaQR() {

  const hash = window.location.hash;
  const contenidoFicha = $("contenidoFichaQR");

  if (!hash.startsWith("#p=") || !contenidoFicha) {
    return false;
  }

  try {

    const producto = decodificarProducto(
      hash.slice(3)
    );

    if (
      !producto ||
      !producto.id ||
      !producto.nombre ||
      !producto.productor
    ) {
      throw new Error("Datos del QR inválidos");
    }

    contenidoFicha.innerHTML = `

      <span class="etiqueta-verde">
        TRAZABILIDAD DEL PRODUCTO
      </span>

      ${contenidoProducto(producto)}

      <p class="ayuda">
        Esta es la ficha de origen compartida mediante
        el código QR de DEL CAMPO.
      </p>

    `;

    inicializarChat(producto);

    document.title =
      producto.nombre + " | DEL CAMPO";

    return true;

  } catch (error) {

    console.error("Error al leer QR:", error);

    contenidoFicha.innerHTML = `
      <p class="aviso-local">
        No pudimos leer la información de este código QR.
        Solicita al productor un código actualizado.
      </p>
    `;

    return true;
  }
}

function crearMapa(contenedor, centro, zoom) {
  const nuevoMapa = L.map(contenedor).setView(centro, zoom);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(nuevoMapa);
  return nuevoMapa;
}

function mostrarMapaProductoQR(producto) {
  const contenedor = $("mapaProductoQR");
  if (!contenedor) return;

  if (mapaProductoQR) {
    mapaProductoQR.remove();
    mapaProductoQR = null;
  }

  const lat = Number(producto.latitud);
  const lng = Number(producto.longitud);
  if (typeof L === "undefined") {
    contenedor.textContent = "No se pudo cargar el mapa.";
    return;
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    contenedor.textContent = "Este producto aún no tiene una ubicación registrada.";
    return;
  }

  mapaProductoQR = crearMapa(contenedor, [lat, lng], 14);
  L.marker([lat, lng])
    .addTo(mapaProductoQR)
    .bindPopup(`${seguro(producto.ubicacion)}`)
    .openPopup();
}

function iniciarMapa() {
  const contenedor = $("map");
  if (!contenedor) return;
  if (typeof L === "undefined") {
    contenedor.textContent = "No se pudo cargar el mapa. Comprueba tu conexión.";
    return;
  }

  mapa = crearMapa(contenedor, [-13.5167, -71.9789], 13);
  marcadores = L.layerGroup().addTo(mapa);
  actualizarMapa();
}

function actualizarMapa() {
  if (!mapa || !marcadores || typeof L === "undefined") return;
  marcadores.clearLayers();

  productos.forEach(producto => {
    const lat = Number(producto.latitud);
    const lng = Number(producto.longitud);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    L.marker([lat, lng])
      .addTo(marcadores)
      .bindPopup(`
        <b>${seguro(producto.nombre)}</b><br>
        Productor: ${seguro(producto.productor)}<br>
        ${seguro(producto.ubicacion)}
      `);
  });
}

function seleccionarUbicacionProducto(latlng, centrar = true) {
  const latitud = $("latitudProducto");
  const longitud = $("longitudProducto");
  const estado = $("estadoUbicacion");
  const enlaceGoogleMaps = $("abrirGoogleMaps");
  if (!latitud || !longitud) return;

  const { lat, lng } = latlng;
  latitud.value = String(lat);
  longitud.value = String(lng);

  if (!marcadorSeleccionProducto) {
    marcadorSeleccionProducto = L.marker([lat, lng], {
      draggable: true
    }).addTo(mapaSeleccionProducto);
    marcadorSeleccionProducto.on("dragend", () => {
      seleccionarUbicacionProducto(marcadorSeleccionProducto.getLatLng(), false);
    });
  } else {
    marcadorSeleccionProducto.setLatLng([lat, lng]);
  }

  if (centrar) {
    mapaSeleccionProducto.setView([lat, lng], Math.max(mapaSeleccionProducto.getZoom(), 13));
  }

  if (estado) {
    estado.textContent = "Ubicación seleccionada. Puedes arrastrar el marcador para ajustarla.";
  }

  if (enlaceGoogleMaps) {
    enlaceGoogleMaps.href =
      `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    enlaceGoogleMaps.removeAttribute("aria-disabled");
    enlaceGoogleMaps.removeAttribute("tabindex");
  }
}

function limpiarUbicacionProducto() {
  const latitud = $("latitudProducto");
  const longitud = $("longitudProducto");
  const estado = $("estadoUbicacion");
  const enlaceGoogleMaps = $("abrirGoogleMaps");

  if (marcadorSeleccionProducto) {
    marcadorSeleccionProducto.remove();
    marcadorSeleccionProducto = null;
  }

  if (latitud) latitud.value = "";
  if (longitud) longitud.value = "";
  if (estado) estado.textContent = "Aún no has seleccionado una ubicación.";
  if (enlaceGoogleMaps) {
    enlaceGoogleMaps.href = "https://www.google.com/maps/";
    enlaceGoogleMaps.setAttribute("aria-disabled", "true");
    enlaceGoogleMaps.tabIndex = -1;
  }
  if (mapaSeleccionProducto) {
    mapaSeleccionProducto.setView([-13.5167, -71.9789], 12);
  }
}

function iniciarSelectorUbicacion() {
  const contenedor = $("mapaSeleccionProducto");
  if (!contenedor) return;

  const estado = $("estadoUbicacion");
  if (typeof L === "undefined") {
    contenedor.textContent = "No se pudo cargar el mapa. Comprueba tu conexión.";
    if (estado) estado.textContent = "El mapa no está disponible en este momento.";
    return;
  }

  mapaSeleccionProducto = crearMapa(contenedor, [-13.5167, -71.9789], 12);
  mapaSeleccionProducto.on("click", event => {
    seleccionarUbicacionProducto(event.latlng);
  });

  const botonUbicacionActual = $("btnUbicacionActual");
  if (botonUbicacionActual) {
    botonUbicacionActual.addEventListener("click", () => {
      if (!navigator.geolocation) {
        if (estado) estado.textContent = "Tu navegador no permite compartir la ubicación.";
        return;
      }

      botonUbicacionActual.disabled = true;
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          seleccionarUbicacionProducto({
            lat: coords.latitude,
            lng: coords.longitude
          });
          botonUbicacionActual.disabled = false;
        },
        () => {
          if (estado) {
            estado.textContent =
              "No pudimos obtener tu ubicación. Revisa los permisos o elige un punto en el mapa.";
          }
          botonUbicacionActual.disabled = false;
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }
}

function limpiarTelefono(numero) {
  return String(numero || "").replace(/\D/g, "");
}

function redirigirTrasAcceso() {
  const retorno = new URLSearchParams(window.location.search).get("return");
  if (!retorno) return;

  const destino = new URL(retorno, window.location.href);
  if (destino.origin === window.location.origin) {
    window.location.replace(destino.href);
  }
}

function inicializarAutenticacion() {
  const botonAcceso = $("btnCorreo");
  const estado = $("authStatus");
  if (!botonAcceso || !estado) return;

  const botonCerrarSesion = $("btnCerrarSesion");
  let cliente;
  try {
    cliente = clienteSupabaseChat();
  } catch (error) {
    estado.textContent = error.message;
    return;
  }

  if (!cliente) {
    estado.textContent = "Configura Supabase para crear cuentas e iniciar sesión.";
    return;
  }

  cliente.auth.getSession().then(async ({ data, error }) => {
    if (error) {
      estado.textContent = "No se pudo comprobar la sesión. " + error.message;
      return;
    }

    if (!data.session) return;

    const { data: perfil } = await cliente
      .from("perfiles_chat")
      .select("nombre, tipo")
      .eq("id", data.session.user.id)
      .maybeSingle();

    estado.textContent = perfil
      ? `Sesión iniciada como ${perfil.nombre} (${perfil.tipo}).`
      : "Sesión iniciada.";
    if (botonCerrarSesion) botonCerrarSesion.hidden = false;
  });

  botonAcceso.addEventListener("click", async () => {
    estado.textContent = "Iniciando sesión...";
    const { data, error } = await cliente.auth.signInWithPassword({
      email: $("emailLogin").value.trim(),
      password: $("passLogin").value
    });

    if (error) {
      estado.textContent = "No se pudo iniciar sesión. " + error.message;
      console.error("Error al iniciar sesión:", error.message);
      return;
    }

    estado.textContent = "Sesión iniciada.";
    redirigirTrasAcceso();
    if (botonCerrarSesion) botonCerrarSesion.hidden = false;
  });

  if (botonCerrarSesion) {
    botonCerrarSesion.addEventListener("click", async () => {
      const { error } = await cliente.auth.signOut();
      if (error) {
        estado.textContent = "No se pudo cerrar sesión. " + error.message;
        console.error("Error al cerrar sesión:", error.message);
        return;
      }

      estado.textContent = "Sesión cerrada.";
      botonCerrarSesion.hidden = true;
    });
  }
}

function inicializarFormularioUsuario() {
  const formularioUsuario = $("formUsuario");
  if (!formularioUsuario) return;

  formularioUsuario.addEventListener("submit", async event => {
    event.preventDefault();

    const estado = $("mensajeUsuario");
    const usuario = {
      tipo: $("tipoUsuario").value,
      nombre: $("nombreUsuario").value.trim(),
      telefono: limpiarTelefono($("telefonoUsuario").value),
      localidad: $("localidadUsuario").value.trim(),
      correo: $("emailRegistro").value.trim(),
      contrasena: $("contrasenaRegistro").value
    };

    if (usuario.telefono.length < 8) {
      estado.textContent = "Ingresa un número de teléfono válido.";
      return;
    }

    let cliente;
    try {
      cliente = clienteSupabaseChat();
    } catch (error) {
      estado.textContent = error.message;
      return;
    }

    if (!cliente) {
      estado.textContent = "Configura Supabase para crear una cuenta.";
      return;
    }

    estado.textContent = "Creando cuenta...";
    const { data, error } = await cliente.auth.signUp({
      email: usuario.correo,
      password: usuario.contrasena,
      options: {
        data: {
          nombre: usuario.nombre,
          tipo: usuario.tipo,
          telefono: usuario.telefono,
          localidad: usuario.localidad
        }
      }
    });

    if (error) {
      estado.textContent = "No se pudo crear la cuenta. " + error.message;
      console.error("Error al registrar usuario:", error.message);
      return;
    }

    if (data.session) {
      estado.textContent = `Cuenta creada para ${usuario.nombre}.`;
      redirigirTrasAcceso();
    } else {
      estado.textContent = "Cuenta creada. Confirma tu correo antes de iniciar sesión.";
    }
  });
}

function inicializarFormularioProducto() {
  const formularioProducto = $("formProducto");
  if (!formularioProducto) return;

  formularioProducto.addEventListener("submit", async function(event) {
    event.preventDefault();

    let cliente;
    try {
      cliente = clienteSupabaseChat();
    } catch (error) {
      alert(error.message);
      return;
    }

    if (!cliente) {
      alert("Configura Supabase antes de publicar productos.");
      return;
    }

    const { data: sesion, error: errorSesion } = await cliente.auth.getSession();
    if (errorSesion || !sesion.session) {
      alert("Inicia sesión con una cuenta de productor para publicar.");
      return;
    }

    const { data: perfil, error: errorPerfil } = await cliente
      .from("perfiles_chat")
      .select("id, tipo")
      .eq("id", sesion.session.user.id)
      .maybeSingle();

    if (errorPerfil || !perfil || perfil.tipo !== "Productor") {
      alert("Solo una cuenta de productor puede publicar productos.");
      if (errorPerfil) console.error("Error al verificar el productor:", errorPerfil.message);
      return;
    }

    const telefono = limpiarTelefono(
      $("telefonoProductor").value
    );

    if (telefono.length < 8) {
      alert("Ingresa un WhatsApp válido con código de país.");
      return;
    }

    const latitud = $("latitudProducto").value;
    const longitud = $("longitudProducto").value;
    if (!latitud || !longitud) {
      const estado = $("estadoUbicacion");
      const selector = $("mapaSeleccionProducto");
      if (estado) estado.textContent = "Selecciona un punto en el mapa antes de publicar.";
      if (selector) {
        selector.focus();
        selector.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    const producto = {

      id: "art-" + Date.now(),

      nombre: $("nombreProducto").value.trim(),

      categoria: $("categoriaProducto").value,

      productor: $("nombreProductor").value.trim(),

      telefono: telefono,

      ubicacion: $("ubicacionProducto").value.trim(),

      precio: $("precioProducto").value.trim(),

      latitud: Number(latitud),

      longitud: Number(longitud),

      materiales: $("materialesProducto").value.trim(),

      descripcion: $("descripcionProducto").value.trim(),

      emoji: "🎨"
    };

    if (
      !Number.isFinite(producto.latitud) ||
      producto.latitud < -90 ||
      producto.latitud > 90 ||
      !Number.isFinite(producto.longitud) ||
      producto.longitud < -180 ||
      producto.longitud > 180
    ) {
      alert("Las coordenadas de ubicación no son válidas.");
      return;
    }

    productos.unshift(producto);
    if (!guardarProductos()) {
      productos.shift();
      return;
    }

    const { error: errorProducto } = await cliente
      .from("productos_chat")
      .insert({
        producto_id: producto.id,
        nombre_producto: producto.nombre,
        productor: producto.productor,
        productor_id: perfil.id
      });

    if (errorProducto) {
      productos.shift();
      guardarProductos();
      alert("No se pudo vincular el producto a tu cuenta. " + errorProducto.message);
      console.error("Error al guardar el propietario del producto:", errorProducto.message);
      return;
    }

    mostrarProductos();

    formularioProducto.reset();
    limpiarUbicacionProducto();

    // MOSTRAR AUTOMÁTICAMENTE EL QR
    verProducto(producto.id);
  });
}

function inicializarCatalogo() {
  const listaProductos = $("listaProductos");
  if (!listaProductos) return;

  const busqueda = $("busqueda");
  const filtroCategoria = $("filtroCategoria");

  if (busqueda) {
    busqueda.addEventListener("input", mostrarProductos);
  }

  if (filtroCategoria) {
    filtroCategoria.addEventListener("change", mostrarProductos);
  }

  mostrarProductos();
}

function inicializarModalQR() {
  const modal = $("modalQR");
  if (!modal) return;

  const botonCerrar = $("cerrarModal");
  if (botonCerrar) {
    botonCerrar.addEventListener("click", cerrarModal);
  }

  modal.addEventListener("click", function(event) {
    if (event.target === modal) cerrarModal();
  });

  document.addEventListener("keydown", function(event) {
    if (event.key === "Escape") cerrarModal();
  });
}

function inicializarPagina() {
  const hashQR = window.location.hash;

  if (hashQR.startsWith("#p=")) {
    if (!$("contenidoFichaQR")) {
      const destinoFicha = new URL("ficha.html", window.location.href);
      destinoFicha.hash = hashQR.slice(1);
      window.location.replace(destinoFicha.href);
      return;
    }

    abrirFichaQR();
    return;
  }

  if ($("contenidoFichaQR")) return;

  if ($("listaConversaciones")) {
    inicializarBandejaChat();
    return;
  }

  inicializarModalQR();
  inicializarCatalogo();

  if ($("map")) {
    iniciarMapa();
  }

  if ($("mapaSeleccionProducto")) {
    iniciarSelectorUbicacion();
  }

  inicializarFormularioUsuario();
  inicializarAutenticacion();
  inicializarFormularioProducto();
}

document.addEventListener("DOMContentLoaded", inicializarPagina);