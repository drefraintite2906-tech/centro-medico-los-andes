/* Centro Médico Los Andes – "Mi control de salud" (aplicación independiente, publicada en GitHub Pages)
   Todo se guarda SOLO en el dispositivo del paciente (localStorage + IndexedDB para fotos/PDF).
   No hay servidor ni base de datos: el paciente decide cuándo enviar el resumen por WhatsApp. */
(function () {
  "use strict";
  var raiz = document.querySelector("[data-salud]");
  if (!raiz) return;

  var CFG = {};
  try { CFG = JSON.parse(document.getElementById("clinica-config").textContent) || {}; } catch (e) {}
  var CLINICA = CFG.nombre || "Centro Médico Los Andes";
  var WA_CLINICA = String(CFG.whatsapp || "50760568129").replace(/\D/g, "");

  var KEY = "cmla-mi-salud-v1";
  var METAS_DEF = { paSis: 130, paDia: 80, gluAyMin: 80, gluAyMax: 130, gluPostMax: 180 };
  var MOMENTOS = { ayunas: "En ayunas", antes: "Antes de comer", despues: "2 h después de comer", dormir: "Al acostarse", azar: "Al azar" };
  var BRAZOS = { izq: "brazo izq.", der: "brazo der." };
  var POSICIONES = { sentado: "sentado(a)", pie: "de pie", acostado: "acostado(a)" };
  var DIA = 86400000;
  var CONSENT_VERSION = "1.0";
  var CONSENT_FOTO_VERSION = "1.0";
  // Función de IA (Netlify). Cuando se conecte el dominio propio de la clínica hay que cambiar DOS cosas en index.html:
  // "urlIA" en #clinica-config y el origen permitido en "connect-src" de la política de seguridad (CSP); si no, la foto dejará de funcionar.
  var URL_IA = CFG.urlIA || "https://centromedicolosandes.netlify.app/api/analizar-plato";

  function $(s, el) { return (el || raiz).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || raiz).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function limpiar(s, max) { return String(s || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max || 200); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function pad(n) { return String(n).padStart(2, "0"); }
  function isoDia(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function horaInput(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function fecha(t) { var d = new Date(t); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(); }
  function fechaCorta(t) { var d = new Date(t); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1); }
  function hora(t) {
    var d = new Date(t), h = d.getHours(), m = pad(d.getMinutes());
    return (h % 12 || 12) + ":" + m + (h < 12 ? " a. m." : " p. m.");
  }
  function fechaHora(t) { return fecha(t) + " · " + hora(t); }
  function fechaISOaT(iso) { return new Date(iso + "T12:00:00").getTime(); }
  function redondear(n) { return Math.round(n); }
  function promedio(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : 0; }
  function normalizarWA(v) {
    var d = String(v || "").replace(/\D/g, "");
    if (d.length === 7 || d.length === 8) d = "507" + d; // número de Panamá sin código de país
    return d.length >= 10 ? d : "";
  }
  function normalizarCorreo(v) {
    var c = String(v || "").trim().toLowerCase();
    return /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/.test(c) ? c.slice(0, 100) : "";
  }
  function edad(iso) {
    if (!iso) return "";
    var n = new Date(iso + "T00:00:00"), h = new Date(), e = h.getFullYear() - n.getFullYear();
    if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) e--;
    return e >= 0 && e < 130 ? e : "";
  }

  /* ---------- Almacenamiento ---------- */
  function nuevo() {
    return { version: 1, perfil: { nombre: "", nacimiento: "", medico: "", whatsapp: "", correo: "", acepto: false }, metas: Object.assign({}, METAS_DEF), presiones: [], glicemias: [], examenes: [], nutri: Nutri.nuevoNutri() };
  }
  function normalizar(d) {
    var n = nuevo();
    if (!d || typeof d !== "object") return n;
    n.perfil = Object.assign(n.perfil, d.perfil || {});
    n.metas = Object.assign(n.metas, d.metas || {});
    ["presiones", "glicemias", "examenes"].forEach(function (k) { n[k] = Array.isArray(d[k]) ? d[k].filter(function (r) { return r && r.id; }) : []; });
    n.nutri = Nutri.normalizarNutri(d.nutri);
    return n;
  }
  var almacenOK = true;
  try { localStorage.setItem(KEY + "-test", "1"); localStorage.removeItem(KEY + "-test"); } catch (e) { almacenOK = false; }
  var datos = nuevo();
  try { datos = normalizar(JSON.parse(localStorage.getItem(KEY))); } catch (e) {}

  function guardar() {
    try { localStorage.setItem(KEY, JSON.stringify(datos)); return true; }
    catch (e) { mostrarAlerta("critico", ["<strong>No se pudo guardar.</strong> El almacenamiento del teléfono está lleno o bloqueado. Cree un respaldo y libere espacio."]); return false; }
  }
  var pidioPersistencia = false;
  function pedirPersistencia() {
    if (pidioPersistencia) return; pidioPersistencia = true;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  }

  // Fotos y PDF en IndexedDB (más espacio que localStorage)
  var dbPromesa = null;
  function db() {
    if (dbPromesa) return dbPromesa;
    dbPromesa = new Promise(function (ok, mal) {
      if (!window.indexedDB) return mal(new Error("Sin IndexedDB"));
      var r = indexedDB.open("cmla-mi-salud", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("archivos"); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { mal(r.error); };
    });
    return dbPromesa;
  }
  function tx(modo, fn) {
    return db().then(function (d) {
      return new Promise(function (ok, mal) {
        var t = d.transaction("archivos", modo), st = t.objectStore("archivos"), res;
        var req = fn(st);
        if (req) req.onsuccess = function () { res = req.result; };
        t.oncomplete = function () { ok(res); };
        t.onerror = function () { mal(t.error); };
        t.onabort = function () { mal(t.error); };
      });
    });
  }
  function archivoPut(id, obj) { return tx("readwrite", function (st) { return st.put(obj, id); }); }
  function archivoGet(id) { return tx("readonly", function (st) { return st.get(id); }); }
  function archivoDel(id) { return tx("readwrite", function (st) { return st.delete(id); }); }
  function archivosTodos() {
    return tx("readonly", function (st) { return st.getAllKeys(); }).then(function (keys) {
      return Promise.all((keys || []).map(function (k) { return archivoGet(k).then(function (v) { return [k, v]; }); }));
    });
  }
  function archivosBorrarTodo() { return tx("readwrite", function (st) { return st.clear(); }); }

  function leerComoDataURL(file) {
    return new Promise(function (ok, mal) {
      var fr = new FileReader();
      fr.onload = function () { ok(fr.result); };
      fr.onerror = function () { mal(fr.error); };
      fr.readAsDataURL(file);
    });
  }
  function comprimirImagen(file, maxLado, calidad) {
    return leerComoDataURL(file).then(function (url) {
      return new Promise(function (ok, mal) {
        var img = new Image();
        img.onload = function () {
          var max = maxLado || 1800, s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
          var c = document.createElement("canvas");
          c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
          var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
          x.drawImage(img, 0, 0, c.width, c.height);
          ok(c.toDataURL("image/jpeg", calidad || 0.85));
        };
        img.onerror = function () { mal(new Error("No se pudo leer la imagen")); };
        img.src = url;
      });
    });
  }
  function dataURLaBlob(url) {
    var p = url.split(","), mime = (p[0].match(/:(.*?);/) || [])[1] || "application/octet-stream";
    var bin = atob(p[1]), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  /* ---------- Clasificación (orientativa; las metas las define el médico) ---------- */
  function clasPA(p) {
    var m = datos.metas;
    if (p.sis >= 180 || p.dia >= 120) return { nivel: "critico", texto: "Muy alta" };
    if (p.sis < 90 || p.dia < 60) return { nivel: "bajo", texto: "Baja" };
    if (p.sis >= 140 || p.dia >= 90) return { nivel: "alto", texto: "Alta" };
    if (p.sis >= m.paSis || p.dia >= m.paDia) return { nivel: "medio", texto: "Sobre la meta" };
    return { nivel: "ok", texto: "En meta" };
  }
  function esAyunas(g) { return g.momento === "ayunas" || g.momento === "antes"; }
  function clasGlu(g) {
    var m = datos.metas, v = g.valor;
    if (v < 54) return { nivel: "critico", texto: "Muy baja" };
    if (v < 70) return { nivel: "bajo", texto: "Baja" };
    if (v >= 300) return { nivel: "critico", texto: "Muy alta" };
    if (esAyunas(g)) {
      if (v > m.gluAyMax) return { nivel: v >= 200 ? "alto" : "medio", texto: "Sobre la meta" };
      if (v < m.gluAyMin) return { nivel: "medio", texto: "Bajo la meta" };
      return { nivel: "ok", texto: "En meta" };
    }
    if (v >= m.gluPostMax) return { nivel: v >= 250 ? "alto" : "medio", texto: "Sobre la meta" };
    return { nivel: "ok", texto: "En meta" };
  }

  /* ---------- Alertas ---------- */
  var alerta = $("[data-alerta]");
  function mostrarAlerta(tipo, parrafos) {
    alerta.className = "salud-alerta salud-alerta--" + tipo;
    alerta.innerHTML = parrafos.map(function (p) { return "<p>" + p + "</p>"; }).join("") +
      '<button type="button" class="btn btn--sm btn--outline salud-alerta__cerrar" data-cerrar-alerta>Entendido</button>';
    alerta.hidden = false;
    alerta.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  alerta.addEventListener("click", function (e) { if (e.target.closest("[data-cerrar-alerta]")) alerta.hidden = true; });

  function alertaPresion(p) {
    if (p.sis >= 180 || p.dia >= 120) {
      mostrarAlerta("critico", [
        "<strong>Su presión está muy alta (" + p.sis + "/" + p.dia + ").</strong> Siéntese, descanse 5 minutos y vuelva a medirla.",
        "<strong>Acuda a urgencias de inmediato</strong> si sigue igual de alta o si tiene dolor de pecho, falta de aire, dolor de cabeza fuerte, visión borrosa, debilidad o adormecimiento de un lado del cuerpo, o dificultad para hablar.",
        "Si no tiene síntomas, comuníquese hoy con su médico."
      ]);
      return;
    }
    if (p.sis < 90 || p.dia < 60) {
      mostrarAlerta("aviso", ["<strong>Su presión está baja (" + p.sis + "/" + p.dia + ").</strong> Si se siente mareado(a), acuéstese y levante las piernas. Si se desmaya o tiene dolor de pecho, acuda a urgencias. Coménteselo a su médico."]);
      return;
    }
    mostrarAlerta("ok", ["Toma guardada: <strong>" + p.sis + "/" + p.dia + "</strong> (" + clasPA(p).texto.toLowerCase() + ")."]);
  }
  function alertaGlicemia(g) {
    if (g.valor < 70) {
      mostrarAlerta("critico", [
        "<strong>Su glicemia está baja (" + g.valor + " mg/dL).</strong> Tome de inmediato 15 g de azúcar: ½ vaso de jugo o refresco normal (no de dieta), o 3 cucharaditas de azúcar en agua.",
        "Vuelva a medirse en 15 minutos. Si sigue por debajo de 70, repita. Cuando suba, coma algo.",
        "<strong>Si está confundido(a), no puede tragar o se desmaya, llame a emergencias.</strong> Avise a su médico."
      ]);
      return;
    }
    if (g.valor >= 300) {
      mostrarAlerta("critico", [
        "<strong>Su glicemia está muy alta (" + g.valor + " mg/dL).</strong> Tome agua y vuelva a medirse en 1 a 2 horas. Comuníquese hoy con su médico.",
        "<strong>Acuda a urgencias</strong> si tiene vómitos, mucha sed, respiración rápida, dolor de barriga, somnolencia o confusión."
      ]);
      return;
    }
    mostrarAlerta("ok", ["Toma guardada: <strong>" + g.valor + " mg/dL</strong> (" + clasGlu(g).texto.toLowerCase() + ")."]);
  }

  /* ---------- Pestañas ---------- */
  var tabs = $$("[data-tab]"), paneles = $$("[data-panel]");
  var redibujar = {};
  function irA(nombre) {
    tabs.forEach(function (t) { var a = t.getAttribute("data-tab") === nombre; t.setAttribute("aria-selected", a ? "true" : "false"); t.tabIndex = a ? 0 : -1; });
    paneles.forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== nombre; });
    alerta.hidden = true;
    try { sessionStorage.setItem(KEY + "-tab", nombre); } catch (e) {}
    if (redibujar[nombre]) redibujar[nombre]();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { irA(t.getAttribute("data-tab")); });
    t.addEventListener("keydown", function (e) {
      var j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
      if (j === null) return;
      j = (j + tabs.length) % tabs.length; tabs[j].focus(); irA(tabs[j].getAttribute("data-tab"));
    });
  });

  /* ---------- Formularios: utilidades ---------- */
  function error(form, msg) { var e = form.querySelector("[data-form-error]"); if (e) e.textContent = msg || ""; }
  function validar(form) {
    error(form, "");
    var inv = Array.prototype.find.call(form.elements, function (el) { return el.willValidate && !el.checkValidity(); });
    if (inv) {
      var lab = form.querySelector('label[for="' + inv.id + '"]');
      var nombre = lab ? lab.textContent.replace("*", "").trim() : "un campo";
      var msg = inv.validity.valueMissing ? "Complete: " + nombre + "." :
        (inv.validity.rangeUnderflow || inv.validity.rangeOverflow) ? "Revise el valor de " + nombre + " (entre " + inv.min + " y " + inv.max + ")." :
        "Revise: " + nombre + ".";
      if (inv.type === "checkbox") msg = "Debe aceptar las condiciones para continuar.";
      error(form, msg); inv.focus(); return false;
    }
    return true;
  }
  function ponerAhora(form) {
    var d = new Date();
    if (form.elements.fecha) { form.elements.fecha.value = isoDia(d); form.elements.fecha.max = isoDia(d); }
    if (form.elements.hora) form.elements.hora.value = horaInput(d);
  }
  function tiempoDe(form) {
    var t = new Date(form.elements.fecha.value + "T" + (form.elements.hora ? form.elements.hora.value : "12:00")).getTime();
    return isNaN(t) ? Date.now() : t;
  }
  function ordenar(arr) { return arr.sort(function (a, b) { return a.t - b.t; }); }
  function num(form, n) { var v = form.elements[n].value; return v === "" ? null : Number(v); }

  /* ---------- Bienvenida y perfil ---------- */
  var bienvenida = $("[data-bienvenida]"), app = $("[data-app]");
  function consentOK() {
    var c = datos.perfil.consentimiento;
    return !!(c && c.version === CONSENT_VERSION && c.almacenamiento && c.autorizacion);
  }
  function textoConsentimiento() {
    var c = datos.perfil.consentimiento;
    if (!c) return "";
    return "Consentimiento v" + c.version + " otorgado el " + fechaHora(new Date(c.fecha).getTime()) + " por " +
      (c.otorgadoPor === "representante" ? "su representante legal (" + c.representante + ")" : "el (la) paciente");
  }
  function mostrarBienvenida() {
    app.hidden = true; bienvenida.hidden = false;
    var f = $('[data-form="bienvenida"]');
    if (datos.perfil.nombre) f.elements.nombre.value = datos.perfil.nombre;
    if (datos.perfil.medico) f.elements.medico.value = datos.perfil.medico;
    if (datos.perfil.whatsapp) f.elements.whatsapp.value = "+" + datos.perfil.whatsapp;
    if (datos.perfil.correo) f.elements.correo.value = datos.perfil.correo;
  }
  // Texto completo del consentimiento (una sola fuente: bienvenida y «Mis datos»)
  var tplConsent = document.getElementById("texto-consentimiento");
  $$("[data-consentimiento-texto]").forEach(function (box) { if (tplConsent) box.appendChild(tplConsent.content.cloneNode(true)); });
  var selOtorga = $('[name="otorgadoPor"]'), campoRep = $("[data-campo-representante]");
  selOtorga.addEventListener("change", function () {
    var r = selOtorga.value === "representante";
    campoRep.hidden = !r; campoRep.querySelector("input").required = r;
  });
  function mostrarApp() {
    bienvenida.hidden = true; app.hidden = false;
    $("[data-saludo]").textContent = "Hola, " + (datos.perfil.nombre.split(" ")[0] || "") + ".";
    var t = "presion"; try { t = sessionStorage.getItem(KEY + "-tab") || t; } catch (e) {}
    irA(t);
  }
  $('[data-form="bienvenida"]').addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.currentTarget; if (!validar(f)) return;
    datos.perfil.nombre = limpiar(f.elements.nombre.value, 80);
    datos.perfil.medico = limpiar(f.elements.medico.value, 80);
    datos.perfil.whatsapp = normalizarWA(f.elements.whatsapp.value);
    if (f.elements.correo.value.trim() && !normalizarCorreo(f.elements.correo.value)) { error(f, "Revise el correo de su médico."); f.elements.correo.focus(); return; }
    datos.perfil.correo = normalizarCorreo(f.elements.correo.value);
    var otorga = f.elements.otorgadoPor.value === "representante" ? "representante" : "paciente";
    var rep = limpiar(f.elements.representante.value, 80);
    if (otorga === "representante" && rep.length < 3) { error(f, "Escriba el nombre del representante que acepta."); f.elements.representante.focus(); return; }
    datos.perfil.consentimiento = { version: CONSENT_VERSION, fecha: new Date().toISOString(), otorgadoPor: otorga, representante: otorga === "representante" ? rep : "", almacenamiento: true, autorizacion: true };
    datos.perfil.acepto = true;
    if (guardar()) { pedirPersistencia(); llenarPerfil(); mostrarApp(); window.scrollTo({ top: 0 }); }
  });

  var formPerfil = $('[data-form="perfil"]');
  function llenarPerfil() {
    var f = formPerfil, p = datos.perfil, m = datos.metas;
    f.elements.nombre.value = p.nombre || ""; f.elements.nacimiento.value = p.nacimiento || "";
    f.elements.medico.value = p.medico || ""; f.elements.whatsapp.value = p.whatsapp ? "+" + p.whatsapp : "";
    f.elements.correo.value = p.correo || "";
    Object.keys(METAS_DEF).forEach(function (k) { f.elements[k].value = m[k]; });
    f.elements.nacimiento.max = isoDia(new Date());
    llenarNutri();
    $("[data-consentimiento-estado]").textContent = consentOK() ? textoConsentimiento() + ". Puede retirarlo cuando quiera." : "";
    $("[data-retirar-foto]").hidden = !p.consentimientoFoto;
    $("[data-destino]").textContent = "Destino: " + (p.medico ? p.medico + " · " : "") + "WhatsApp +" + (p.whatsapp || WA_CLINICA) + (p.whatsapp ? "" : " (clínica)") +
      (p.correo ? " · correo " + p.correo : "") + ". Puede cambiarlo en «Mis datos».";
  }
  var LABS = ["glucosa", "hba1c", "colesterol", "ldl", "hdl", "trigliceridos", "creatinina", "acidoUrico"];
  var CLASE_IMC = { bajo: "Bajo peso", normal: "Normal", sobrepeso: "Sobrepeso", obesidad1: "Obesidad grado I", obesidad2: "Obesidad grado II", obesidad3: "Obesidad grado III" };
  function numONull(v) { v = String(v == null ? "" : v).trim().replace(",", "."); if (v === "") return null; var x = Number(v); return isFinite(x) ? x : null; }
  function metaActual() { return Nutri.metaDiaria(datos.nutri.perfil, edad(datos.perfil.nacimiento)); }
  function pintarMeta() {
    var caja = $("[data-meta-explicacion]"); if (!caja) return;
    var p = datos.nutri.perfil, h = "", im = Nutri.imc(p.pesoKg, p.tallaCm);
    if (im && isFinite(im.valor)) h += "<p>Su índice de masa corporal (IMC) es <strong>" + String(Math.round(im.valor * 10) / 10).replace(".", ",") + "</strong>: " + esc(CLASE_IMC[im.clase] || "") + ".</p>";
    var r = metaActual();
    if (r.fuente === "medico") h += "<p><strong>Meta indicada por su médico: " + Math.round(r.kcal) + " kcal</strong></p>";
    else if (r.fuente === "calculo") {
      h += "<p><strong>Su meta diaria: " + Math.round(r.kcal) + " kcal</strong></p>";
      if (r.detalle) h += "<p class=\"small\">" + esc(r.detalle) + "</p>";
      if (r.minimoAplicado) h += "<p class=\"small\">Este es el mínimo seguro; consulte a su médico.</p>";
    } else if (r.fuente === "requiereMedico") h += "<p>Pida a su médico su meta diaria de calorías.</p>";
    else h += "<p>Complete sexo, peso, talla, fecha de nacimiento, actividad y objetivo para calcular su meta.</p>";
    caja.innerHTML = h;
  }
  function llenarNutri() {
    var f = formPerfil, p = datos.nutri.perfil;
    Array.prototype.forEach.call(f.querySelectorAll('input[name="nSexo"]'), function (r) { r.checked = r.value === p.sexo; });
    f.elements.nPeso.value = p.pesoKg == null ? "" : p.pesoKg;
    f.elements.nTalla.value = p.tallaCm == null ? "" : p.tallaCm;
    f.elements.nCintura.value = p.cinturaCm == null ? "" : p.cinturaCm;
    f.elements.nActividad.value = p.actividad || "";
    f.elements.nObjetivo.value = p.objetivo || "";
    f.elements.nMetaMedico.value = p.metaMedico == null ? "" : p.metaMedico;
    Array.prototype.forEach.call(f.querySelectorAll('input[name="nCond"]'), function (c) { c.checked = (p.condiciones || []).indexOf(c.value) >= 0; });
    LABS.forEach(function (k) {
      var l = p.labs && p.labs[k];
      f.elements["lab_" + k].value = l && l.v != null ? l.v : "";
      f.elements["labf_" + k].value = l && l.fecha ? l.fecha : "";
      f.elements["labf_" + k].max = isoDia(new Date());
    });
    pintarMeta();
  }
  function guardarNutri(f) {
    var p = datos.nutri.perfil, sx = f.querySelector('input[name="nSexo"]:checked');
    p.sexo = sx ? sx.value : "";
    p.pesoKg = numONull(f.elements.nPeso.value);
    p.tallaCm = numONull(f.elements.nTalla.value);
    p.cinturaCm = numONull(f.elements.nCintura.value);
    p.actividad = f.elements.nActividad.value || "";
    p.objetivo = f.elements.nObjetivo.value || "";
    p.metaMedico = numONull(f.elements.nMetaMedico.value);
    p.condiciones = Array.prototype.filter.call(f.querySelectorAll('input[name="nCond"]'), function (c) { return c.checked; }).map(function (c) { return c.value; });
    p.labs = p.labs || {};
    LABS.forEach(function (k) {
      var v = numONull(f.elements["lab_" + k].value);
      p.labs[k] = v == null ? null : { v: v, fecha: f.elements["labf_" + k].value || isoDia(new Date()) };
    });
    if (p.pesoKg != null) {
      var ps = datos.nutri.pesos, ult = ps.length ? ps[ps.length - 1] : null;
      if (!ult || ult.kg !== p.pesoKg) ps.push({ id: uid(), t: Date.now(), kg: p.pesoKg });
    }
  }
  formPerfil.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.currentTarget; if (!validar(f)) return;
    var wa = f.elements.whatsapp.value.trim();
    if (wa && !normalizarWA(wa)) { error(f, "Revise el número de WhatsApp de su médico."); return; }
    var correo = f.elements.correo.value.trim();
    if (correo && !normalizarCorreo(correo)) { error(f, "Revise el correo electrónico de su médico."); return; }
    if (Number(f.elements.gluAyMin.value) >= Number(f.elements.gluAyMax.value)) { error(f, "La glicemia en ayunas «desde» debe ser menor que «hasta»."); return; }
    datos.perfil.nombre = limpiar(f.elements.nombre.value, 80);
    datos.perfil.nacimiento = f.elements.nacimiento.value || "";
    datos.perfil.medico = limpiar(f.elements.medico.value, 80);
    datos.perfil.whatsapp = normalizarWA(wa);
    datos.perfil.correo = normalizarCorreo(correo);
    Object.keys(METAS_DEF).forEach(function (k) { datos.metas[k] = Number(f.elements[k].value); });
    guardarNutri(f);
    if (guardar()) {
      llenarPerfil(); pintarTodo(); mostrarApp(); irA("datos");
      // Si la meta cambió y cruza un umbral hoy, se avisa ya (nunca se repite un umbral mostrado)
      if (!revisarAlertas(isoDia(new Date()), ["Cambios guardados."])) mostrarAlerta("ok", ["Cambios guardados."]);
    }
  });

  /* ---------- Presión ---------- */
  var formPA = $('[data-form="presion"]');
  formPA.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.currentTarget; if (!validar(f)) return;
    var p = { id: uid(), t: tiempoDe(f), sis: num(f, "sis"), dia: num(f, "dia"), pulso: num(f, "pulso"), brazo: f.elements.brazo.value, posicion: f.elements.posicion.value, nota: limpiar(f.elements.nota.value, 140) };
    if (p.sis <= p.dia) { error(f, "La sistólica (número alto) debe ser mayor que la diastólica (número bajo)."); return; }
    if (p.t > Date.now() + 5 * 60000) { error(f, "La fecha y hora no pueden estar en el futuro."); return; }
    datos.presiones.push(p); ordenar(datos.presiones);
    if (!guardar()) { datos.presiones = datos.presiones.filter(function (x) { return x.id !== p.id; }); return; }
    pedirPersistencia();
    var brazo = f.elements.brazo.value, pos = f.elements.posicion.value;
    f.reset(); f.elements.brazo.value = brazo; f.elements.posicion.value = pos; ponerAhora(f);
    pintarPresion(); alertaPresion(p);
  });

  /* ---------- Glicemia ---------- */
  var formGlu = $('[data-form="glicemia"]');
  formGlu.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.currentTarget; if (!validar(f)) return;
    var g = { id: uid(), t: tiempoDe(f), valor: num(f, "valor"), momento: f.elements.momento.value, nota: limpiar(f.elements.nota.value, 140) };
    if (g.t > Date.now() + 5 * 60000) { error(f, "La fecha y hora no pueden estar en el futuro."); return; }
    datos.glicemias.push(g); ordenar(datos.glicemias);
    if (!guardar()) { datos.glicemias = datos.glicemias.filter(function (x) { return x.id !== g.id; }); return; }
    pedirPersistencia();
    f.reset(); ponerAhora(f);
    pintarGlicemia(); alertaGlicemia(g);
  });

  /* ---------- Exámenes ---------- */
  var formEx = $('[data-form="examenes"]');
  formEx.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.currentTarget; if (!validar(f)) return;
    var archivos = Array.prototype.slice.call(f.elements.archivos.files || []);
    if (archivos.length > 3) { error(f, "Puede adjuntar hasta 3 archivos por examen."); return; }
    var grande = archivos.find(function (a) { return a.type === "application/pdf" && a.size > 8 * 1024 * 1024; });
    if (grande) { error(f, "El PDF «" + grande.name + "» es muy grande (máximo 8 MB)."); return; }
    var btn = f.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Guardando…";
    var ex = { id: uid(), fecha: f.elements.fecha.value, t: fechaISOaT(f.elements.fecha.value), nombre: limpiar(f.elements.nombre.value, 60), resultado: limpiar(f.elements.resultado.value, 40), unidad: limpiar(f.elements.unidad.value, 15), laboratorio: limpiar(f.elements.laboratorio.value, 60), nota: limpiar(f.elements.nota.value, 140), archivos: [] };
    Promise.all(archivos.map(function (a) {
      var id = uid(), esPDF = a.type === "application/pdf";
      return (esPDF ? leerComoDataURL(a) : comprimirImagen(a)).then(function (url) {
        return archivoPut(id, { tipo: esPDF ? "pdf" : "jpg", nombre: limpiar(a.name, 80), url: url }).then(function () { ex.archivos.push({ id: id, tipo: esPDF ? "pdf" : "jpg" }); });
      });
    })).then(function () {
      datos.examenes.push(ex); ordenar(datos.examenes);
      if (!guardar()) { datos.examenes = datos.examenes.filter(function (x) { return x.id !== ex.id; }); return; }
      pedirPersistencia();
      f.reset(); ponerAhora(f); pintarExamenes();
      mostrarAlerta("ok", ["Examen guardado: <strong>" + esc(ex.nombre) + "</strong>" + (ex.archivos.length ? " con " + ex.archivos.length + " archivo(s)." : ".")]);
    }).catch(function () {
      ex.archivos.forEach(function (a) { archivoDel(a.id).catch(function () {}); });
      error(f, "No se pudo guardar el archivo. Intente con una foto más pequeña o libere espacio en el teléfono.");
    }).then(function () { btn.disabled = false; btn.textContent = "Guardar resultado"; });
  });

  /* ---------- Listas ---------- */
  var mostrarTodo = {};
  function lista(tipo, arr, filaFn) {
    var ul = $('[data-lista="' + tipo + '"]');
    var rec = arr.slice().reverse();
    if (!rec.length) { ul.innerHTML = '<li class="salud-vacio">Aún no hay registros.</li>'; quitarMas(ul); return; }
    var lim = mostrarTodo[tipo] ? rec.length : 15;
    ul.innerHTML = rec.slice(0, lim).map(filaFn).join("");
    quitarMas(ul);
    if (rec.length > lim) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn btn--outline btn--sm salud-mas"; b.textContent = "Ver todos (" + rec.length + ")";
      b.addEventListener("click", function () { mostrarTodo[tipo] = true; lista(tipo, arr, filaFn); });
      ul.after(b);
    }
  }
  function quitarMas(ul) { var n = ul.nextElementSibling; if (n && n.classList.contains("salud-mas")) n.remove(); }
  function btnBorrar(tipo, id) { return '<button type="button" class="reg__borrar" data-borrar="' + tipo + '" data-id="' + esc(id) + '" aria-label="Eliminar registro">×</button>'; }

  function filaPA(p) {
    var c = clasPA(p), extra = [];
    if (p.brazo && BRAZOS[p.brazo]) extra.push(BRAZOS[p.brazo]);
    if (p.posicion && p.posicion !== "sentado" && POSICIONES[p.posicion]) extra.push(POSICIONES[p.posicion]);
    return '<li class="reg"><div class="reg__main"><strong class="reg__valor">' + p.sis + "/" + p.dia + " <small>mmHg</small></strong>" +
      (p.pulso ? '<span class="reg__extra">Pulso ' + p.pulso + "</span>" : "") +
      '<span class="badge badge--' + c.nivel + '">' + c.texto + "</span></div>" +
      btnBorrar("presiones", p.id) +
      '<div class="reg__meta">' + fechaHora(p.t) + (extra.length ? " · " + extra.join(", ") : "") + "</div>" +
      (p.nota ? '<div class="reg__nota">' + esc(p.nota) + "</div>" : "") + "</li>";
  }
  function filaGlu(g) {
    var c = clasGlu(g);
    return '<li class="reg"><div class="reg__main"><strong class="reg__valor">' + g.valor + " <small>mg/dL</small></strong>" +
      '<span class="reg__extra">' + esc(MOMENTOS[g.momento] || "") + "</span>" +
      '<span class="badge badge--' + c.nivel + '">' + c.texto + "</span></div>" +
      btnBorrar("glicemias", g.id) +
      '<div class="reg__meta">' + fechaHora(g.t) + "</div>" +
      (g.nota ? '<div class="reg__nota">' + esc(g.nota) + "</div>" : "") + "</li>";
  }
  function filaEx(x) {
    return '<li class="reg"><div class="reg__main"><strong class="reg__valor">' + esc(x.nombre) + "</strong>" +
      (x.resultado ? '<span class="reg__extra">' + esc(x.resultado) + (x.unidad ? " " + esc(x.unidad) : "") + "</span>" : "") + "</div>" +
      btnBorrar("examenes", x.id) +
      '<div class="reg__meta">' + fecha(x.t) + (x.laboratorio ? " · " + esc(x.laboratorio) : "") + "</div>" +
      (x.nota ? '<div class="reg__nota">' + esc(x.nota) + "</div>" : "") +
      (x.archivos && x.archivos.length ? '<div class="reg__fotos">' + x.archivos.map(function (a) {
        return '<button type="button" data-ver="' + esc(a.id) + '" aria-label="Ver archivo">' + (a.tipo === "pdf" ? "PDF" : '<img data-mini="' + esc(a.id) + '" alt="">') + "</button>";
      }).join("") + "</div>" : "") + "</li>";
  }
  function cargarMiniaturas() {
    $$("[data-mini]").forEach(function (img) {
      archivoGet(img.getAttribute("data-mini")).then(function (a) { if (a && a.url) img.src = a.url; }).catch(function () {});
    });
  }

  raiz.addEventListener("click", function (e) {
    var b = e.target.closest("[data-borrar]");
    if (b) {
      var tipo = b.getAttribute("data-borrar"), id = b.getAttribute("data-id");
      if (!window.confirm("¿Eliminar este registro? No se puede deshacer.")) return;
      var r = datos[tipo].find(function (x) { return x.id === id; });
      datos[tipo] = datos[tipo].filter(function (x) { return x.id !== id; });
      if (r && r.archivos) r.archivos.forEach(function (a) { archivoDel(a.id).catch(function () {}); });
      guardar(); pintarTodo(); return;
    }
    var v = e.target.closest("[data-ver]");
    if (v) verArchivo(v.getAttribute("data-ver"));
  });

  var visor = null;
  function verArchivo(id) {
    archivoGet(id).then(function (a) {
      if (!a) return;
      if (a.tipo === "pdf") {
        var u = URL.createObjectURL(dataURLaBlob(a.url));
        window.open(u, "_blank", "noopener");
        setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
        return;
      }
      if (!visor) {
        visor = document.createElement("dialog"); visor.className = "salud-visor";
        visor.innerHTML = '<img alt="Resultado del examen"><button type="button" class="btn btn--white">Cerrar</button>';
        visor.addEventListener("click", function () { visor.close(); });
        document.body.appendChild(visor);
      }
      visor.querySelector("img").src = a.url;
      if (visor.showModal) visor.showModal();
    }).catch(function () {});
  }

  /* ---------- Estadísticas ---------- */
  function desde(dias) { return dias ? Date.now() - dias * DIA : 0; }
  function filtrar(arr, dias) { var d = desde(dias); return arr.filter(function (r) { return r.t >= d; }); }
  function statsPA(arr) {
    if (!arr.length) return null;
    var m = datos.metas, pul = arr.filter(function (p) { return p.pulso; }).map(function (p) { return p.pulso; });
    var man = arr.filter(function (p) { return new Date(p.t).getHours() < 12; }), tar = arr.filter(function (p) { return new Date(p.t).getHours() >= 12; });
    var max = arr.reduce(function (a, b) { return b.sis > a.sis || (b.sis === a.sis && b.dia > a.dia) ? b : a; });
    var min = arr.reduce(function (a, b) { return b.sis < a.sis ? b : a; });
    function prom(a) { return a.length ? redondear(promedio(a.map(function (p) { return p.sis; }))) + "/" + redondear(promedio(a.map(function (p) { return p.dia; }))) : ""; }
    var sobre = arr.filter(function (p) { return p.sis >= m.paSis || p.dia >= m.paDia; }).length;
    return {
      n: arr.length, prom: prom(arr), pulso: pul.length ? redondear(promedio(pul)) : "", max: max, min: min, sobre: sobre,
      pct: redondear(sobre * 100 / arr.length), manana: prom(man), nMan: man.length, tarde: prom(tar), nTar: tar.length,
      criticas: arr.filter(function (p) { return p.sis >= 180 || p.dia >= 120; }).length,
      bajas: arr.filter(function (p) { return p.sis < 90 || p.dia < 60; }).length
    };
  }
  function grupoGlu(arr, nombre, filtro) {
    var a = arr.filter(filtro);
    if (!a.length) return null;
    var v = a.map(function (g) { return g.valor; });
    return { nombre: nombre, n: a.length, prom: redondear(promedio(v)), min: Math.min.apply(null, v), max: Math.max.apply(null, v),
      fuera: a.filter(function (g) { var c = clasGlu(g).nivel; return c !== "ok"; }).length };
  }
  function statsGlu(arr) {
    if (!arr.length) return null;
    return {
      n: arr.length,
      grupos: [
        grupoGlu(arr, "En ayunas / antes de comer", esAyunas),
        grupoGlu(arr, "2 h después de comer", function (g) { return g.momento === "despues"; }),
        grupoGlu(arr, "Al acostarse / al azar", function (g) { return g.momento === "dormir" || g.momento === "azar"; })
      ].filter(Boolean),
      bajas: arr.filter(function (g) { return g.valor < 70; }).length,
      muyAltas: arr.filter(function (g) { return g.valor >= 300; }).length
    };
  }
  function stat(valor, etiqueta) { return '<div class="salud-stat"><strong>' + valor + "</strong><span>" + etiqueta + "</span></div>"; }

  /* ---------- Gráficas (canvas, sin librerías) ---------- */
  var COL = { navy: "#102D54", blue: "#3276AC", rojo: "#C0392B", naranja: "#D9822B", gris: "#7F8C8D", linea: "#DCE4EE", texto: "#5B6B7F", ok: "#1E8449", morado: "#6C4AB6" };
  function pasoBonito(rango, n) {
    var bruto = rango / n, p = [5, 10, 20, 25, 50, 100];
    for (var i = 0; i < p.length; i++) if (p[i] >= bruto) return p[i];
    return 100;
  }
  function grafica(ctx, x, y, w, h, op) {
    var f = op.f || 12, fuente = "Inter, Arial, sans-serif";
    var pl = f * 3.2, pr = f * 0.8, pt = f * 1.2, pb = f * 2.4;
    var gx = x + pl, gy = y + pt, gw = w - pl - pr, gh = h - pt - pb;
    var pts = [];
    op.series.forEach(function (s) { pts = pts.concat(s.puntos); });
    ctx.save();
    ctx.font = f + "px " + fuente; ctx.textBaseline = "middle";
    if (!pts.length) {
      ctx.fillStyle = COL.texto; ctx.textAlign = "center";
      ctx.fillText("Sin registros en este período", x + w / 2, y + h / 2);
      ctx.restore(); return;
    }
    var tMin = op.tMin != null ? op.tMin : Math.min.apply(null, pts.map(function (p) { return p.t; }));
    var tMax = op.tMax != null ? op.tMax : Math.max.apply(null, pts.map(function (p) { return p.t; }));
    if (tMax - tMin < DIA) { tMin -= DIA / 2; tMax += DIA / 2; }
    var vals = pts.map(function (p) { return p.v; }).concat(op.refs.map(function (r) { return r.v; }));
    var vMin = Math.min(op.yMin, Math.min.apply(null, vals)), vMax = Math.max(op.yMax, Math.max.apply(null, vals));
    var paso = pasoBonito(vMax - vMin, 5);
    vMin = Math.floor((vMin - paso * 0.3) / paso) * paso; vMax = Math.ceil((vMax + paso * 0.3) / paso) * paso;
    function X(t) { return gx + (t - tMin) / (tMax - tMin) * gw; }
    function Y(v) { return gy + gh - (v - vMin) / (vMax - vMin) * gh; }

    // Cuadrícula y eje Y
    ctx.lineWidth = Math.max(1, f * 0.08); ctx.strokeStyle = COL.linea; ctx.fillStyle = COL.texto; ctx.textAlign = "right";
    for (var v = vMin; v <= vMax + 0.01; v += paso) {
      ctx.beginPath(); ctx.moveTo(gx, Y(v)); ctx.lineTo(gx + gw, Y(v)); ctx.stroke();
      ctx.fillText(String(v), gx - f * 0.5, Y(v));
    }
    // Eje X (fechas)
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    var nX = Math.max(2, Math.min(6, Math.floor(gw / (f * 5.5))));
    for (var i = 0; i <= nX; i++) {
      var t = tMin + (tMax - tMin) * i / nX;
      ctx.fillText(fechaCorta(t), Math.min(Math.max(X(t), gx + f * 1.5), gx + gw - f * 1.5), gy + gh + f * 0.7);
    }
    // Líneas de meta
    ctx.setLineDash([f * 0.5, f * 0.4]); ctx.textBaseline = "bottom"; ctx.textAlign = "right"; ctx.font = (f * 0.85) + "px " + fuente;
    op.refs.forEach(function (r) {
      ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1, f * 0.12);
      ctx.beginPath(); ctx.moveTo(gx, Y(r.v)); ctx.lineTo(gx + gw, Y(r.v)); ctx.stroke();
    });
    ctx.setLineDash([]);
    // Series
    var radio = pts.length > 60 ? f * 0.22 : f * 0.32;
    op.series.forEach(function (s) {
      if (!s.puntos.length) return;
      ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = f * 0.18; ctx.lineJoin = "round";
      if (s.linea !== false && s.puntos.length > 1) {
        ctx.globalAlpha = s.linea === "suave" ? 0.35 : 0.9;
        ctx.beginPath();
        s.puntos.forEach(function (p, k) { if (k) ctx.lineTo(X(p.t), Y(p.v)); else ctx.moveTo(X(p.t), Y(p.v)); });
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      s.puntos.forEach(function (p) { ctx.beginPath(); ctx.arc(X(p.t), Y(p.v), radio, 0, Math.PI * 2); ctx.fill(); });
    });
    // Etiquetas de las metas (encima de los datos para que se lean)
    ctx.textBaseline = "bottom"; ctx.textAlign = "right"; ctx.font = (f * 0.85) + "px " + fuente;
    op.refs.forEach(function (r) {
      var tw = ctx.measureText(r.texto).width;
      ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fillRect(gx + gw - tw - f * 0.5, Y(r.v) - f * 1.15, tw + f * 0.4, f * 1);
      ctx.fillStyle = r.color; ctx.fillText(r.texto, gx + gw - f * 0.2, Y(r.v) - f * 0.15);
    });
    // Leyenda
    ctx.font = (f * 0.9) + "px " + fuente; ctx.textBaseline = "middle"; ctx.textAlign = "left";
    var lx = gx, ly = y + f * 0.2;
    op.series.forEach(function (s) {
      if (!s.puntos.length) return;
      ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(lx + f * 0.35, ly, f * 0.32, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.navy; ctx.fillText(s.nombre, lx + f * 0.9, ly);
      lx += f * 1.6 + ctx.measureText(s.nombre).width;
    });
    ctx.restore();
  }
  function opcionesPA(arr, f, tMin, tMax) {
    var m = datos.metas;
    return { f: f, tMin: tMin, tMax: tMax, yMin: 60, yMax: 150,
      series: [
        { nombre: "Sistólica", color: COL.rojo, puntos: arr.map(function (p) { return { t: p.t, v: p.sis }; }) },
        { nombre: "Diastólica", color: COL.blue, puntos: arr.map(function (p) { return { t: p.t, v: p.dia }; }) }
      ],
      refs: [{ v: m.paSis, color: COL.rojo, texto: "Meta < " + m.paSis }, { v: m.paDia, color: COL.blue, texto: "Meta < " + m.paDia }] };
  }
  function opcionesGlu(arr, f, tMin, tMax) {
    var m = datos.metas;
    function de(fn) { return arr.filter(fn).map(function (g) { return { t: g.t, v: g.valor }; }); }
    return { f: f, tMin: tMin, tMax: tMax, yMin: 60, yMax: 200,
      series: [
        { nombre: "Ayunas/antes de comer", color: COL.blue, linea: "suave", puntos: de(esAyunas) },
        { nombre: "Después de comer", color: COL.naranja, linea: "suave", puntos: de(function (g) { return g.momento === "despues"; }) },
        { nombre: "Otros", color: COL.gris, linea: false, puntos: de(function (g) { return g.momento === "dormir" || g.momento === "azar"; }) }
      ],
      refs: [{ v: m.gluPostMax, color: COL.naranja, texto: "< " + m.gluPostMax + " después de comer" }, { v: m.gluAyMax, color: COL.blue, texto: "Ayunas ≤ " + m.gluAyMax }, { v: 70, color: COL.morado, texto: "70 (baja)" }] };
  }
  function dibujarEnPantalla(canvas, opFn, dibujo) {
    var box = canvas.parentNode;
    if (!box.offsetWidth) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 3), w = box.offsetWidth, h = 240;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    (dibujo || grafica)(ctx, 0, 0, w, h, opFn(w < 420 ? 11 : 12));
  }

  /* ---------- Pintar pestañas ---------- */
  function pintarPresion() {
    var arr = filtrar(datos.presiones, 30), s = statsPA(arr);
    $('[data-stats="presion"]').innerHTML = s ?
      stat(s.prom, "Promedio (" + s.n + " tomas)") + (s.pulso ? stat(s.pulso, "Pulso promedio") : "") +
      stat(s.max.sis + "/" + s.max.dia, "Más alta") + stat(s.pct + " %", "Sobre la meta") :
      '<p class="salud-vacio">Aún no hay tomas en los últimos 30 días.</p>';
    var cv = $('[data-grafica="presion"]');
    cv.parentNode.hidden = !arr.length;
    redibujar.presion = function () { dibujarEnPantalla(cv, function (f) { return opcionesPA(arr, f, Date.now() - 30 * DIA, Date.now()); }); };
    redibujar.presion();
    lista("presion", datos.presiones, filaPA);
  }
  function pintarGlicemia() {
    var arr = filtrar(datos.glicemias, 30), s = statsGlu(arr);
    $('[data-stats="glicemia"]').innerHTML = s ?
      s.grupos.map(function (g) { return stat(g.prom, "Prom. " + g.nombre.toLowerCase() + " (" + g.n + ")"); }).join("") + stat(s.bajas, "Bajas (< 70)") :
      '<p class="salud-vacio">Aún no hay tomas en los últimos 30 días.</p>';
    var cv = $('[data-grafica="glicemia"]');
    cv.parentNode.hidden = !arr.length;
    redibujar.glicemia = function () { dibujarEnPantalla(cv, function (f) { return opcionesGlu(arr, f, Date.now() - 30 * DIA, Date.now()); }); };
    redibujar.glicemia();
    lista("glicemia", datos.glicemias, filaGlu);
  }
  function pintarExamenes() { lista("examenes", datos.examenes, filaEx); cargarMiniaturas(); }
  function pintarTodo() { pintarPresion(); pintarGlicemia(); pintarExamenes(); pintarComidas(); vistaPrevia.hidden = true; }
  var tRes;
  window.addEventListener("resize", function () {
    clearTimeout(tRes);
    tRes = setTimeout(function () { ["presion", "glicemia"].forEach(function (k) { if (redibujar[k]) redibujar[k](); }); if (dibujarSemana) dibujarSemana(); }, 150);
  });

  /* ---------- Comidas (calorías del día) ---------- */
  var TIEMPOS = ["desayuno", "almuerzo", "merienda", "cena", "otro"];
  var TIEMPO_TXT = { desayuno: "Desayuno", almuerzo: "Almuerzo", merienda: "Merienda", cena: "Cena", otro: "Otro" };
  var FUENTES_COMIDA = ["foto", "porciones", "tabla", "manual"];
  var CAMPOS_N = ["g", "kcal", "carb", "prot", "grasa", "grasaSat", "sodio"];
  var DIAS_SEM = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  var MESES_C = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var TIPO_ALERTA = { 80: "aviso", 100: "ok", 110: "aviso" }; // 110 % en ámbar: el rojo «critico» queda para crisis
  var RE_ISO = /^\d{4}-\d{2}-\d{2}$/;
  var diaVista = null; // null = hoy (se recalcula siempre, por si cambia la fecha con la app abierta)
  var dibujarSemana = null;

  function hoyISO() { return isoDia(new Date()); }
  function diaActual() { var h = hoyISO(); return diaVista && diaVista < h ? diaVista : h; }
  function sumarDias(iso, n) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return isoDia(d); }
  function etiquetaDia(iso) {
    var d = new Date(iso + "T12:00:00"), h = hoyISO();
    var t = DIAS_SEM[d.getDay()] + " " + d.getDate() + " " + MESES_C[d.getMonth()];
    if (iso === h) return "Hoy · " + t;
    if (iso === sumarDias(h, -1)) return "Ayer · " + t;
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function nFin(x) { x = Number(x); return isFinite(x) && x > 0 ? x : 0; }
  function miles(n) { return String(Math.round(nFin(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
  function metaKcal(r) { return r && typeof r.kcal === "number" && isFinite(r.kcal) && r.kcal > 0 ? r.kcal : null; }
  function multTexto(m) {
    var ent = Math.floor(m + 1e-9), fr = m - ent, g = { 0.25: "¼", 0.5: "½", 0.75: "¾" }[Math.round(fr * 100) / 100];
    if (Math.abs(fr) < 0.01) return String(ent);
    return g ? (ent ? ent : "") + g : String(Math.round(m * 100) / 100).replace(".", ",");
  }
  function comidasDe(dia) { return datos.nutri.comidas.filter(function (c) { return c.dia === dia; }); }

  // Tabla de alimentos: se carga una sola vez y queda en memoria
  var ALIM = null, ALIM_POR_ID = {}, alimRevisado = true, alimPromesa = null;
  function cargarAlimentos() {
    if (alimPromesa) return alimPromesa;
    alimPromesa = fetch("assets/alimentos.json").then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      ALIM = Array.isArray(j && j.alimentos) ? j.alimentos : [];
      alimRevisado = !!(j && j.revisado);
      ALIM_POR_ID = {};
      ALIM.forEach(function (a) { if (a && typeof a.id === "string") ALIM_POR_ID["_" + a.id] = a; });
      return ALIM;
    }).catch(function (e) { alimPromesa = null; throw e; });
    return alimPromesa;
  }
  function alimentoPorId(id) { return typeof id === "string" && ALIM ? ALIM_POR_ID["_" + id] || null : null; }

  // Porciones: «base» = una porción (multiplicador 1); el ítem guarda mult y porcionBase para poder re-escalar
  function multDe(it) { var m = Number(it && it.mult); return isFinite(m) && m > 0 ? m : 1; }
  function baseDe(it) {
    var m0 = multDe(it), b = { id: it.alimentoId, nombre: it.nombre, porcion: it.porcionBase || it.porcion || "", etiquetas: it.etiquetas || [] };
    CAMPOS_N.forEach(function (k) { b[k] = nFin(it[k]) / m0; });
    return b;
  }
  // «2 taza» -> «2 tazas», «1½ unidad mediana» -> «1½ unidades medianas»
  var ADJ_PORCION = /^(mediana|mediano|pequeña|pequeño|grande|hondo|honda|preparado)$/;
  function pluralPalabra(w) { return /s$/.test(w) ? w : /ón$/.test(w) ? w.slice(0, -2) + "ones" : /[aeiouáéó]$/.test(w) ? w + "s" : w + "es"; }
  function pluralPorcion(s) {
    var m = /^(\d+(?:[.,]\d+)?)?([¼½¾⅓⅔])?\s+(\S+)(\s+\S+)?(.*)$/.exec(s || "");
    if (!m || (!m[1] && !m[2])) return s;
    var q = (m[1] ? parseFloat(m[1].replace(",", ".")) : 0) + (m[2] ? 0.5 : 0);
    if (!(q > 1)) return s;
    var adj = m[4] && ADJ_PORCION.test(m[4].trim()) ? " " + pluralPalabra(m[4].trim()) : m[4] || "";
    return (m[1] || "") + (m[2] || "") + " " + pluralPalabra(m[3]) + adj + m[5];
  }
  function itemDesde(base, m, orig) {
    var n = Nutri.escalar(base, m);
    n.porcion = pluralPorcion(n.porcion);
    n.nombre = limpiar(n.nombre, 80);
    n.mult = m;
    n.porcionBase = typeof base.porcion === "string" ? base.porcion : "";
    if (n.alimentoId == null) delete n.alimentoId;
    if (orig && orig.confianza) n.confianza = String(orig.confianza);
    return n;
  }
  function multValido(v) { v = Number(String(v).replace(",", ".")); return isFinite(v) && v >= 0.1 && v <= 20 ? Math.round(v * 100) / 100 : null; }
  function controlPorcion(m, extra) {
    return '<div class="nutri-mult"' + (extra || "") + ">" + [0.5, 1, 1.5, 2].map(function (x) {
      return '<button type="button" data-mult="' + x + '" aria-pressed="' + (x === m ? "true" : "false") + '">' + multTexto(x) + "</button>";
    }).join("") + '<label class="nutri-mult__libre">× <input type="number" inputmode="decimal" min="0.1" max="20" step="0.25" value="' + m + '" data-mult-libre aria-label="Otra cantidad de porciones"></label></div>';
  }
  function marcarMult(caja, m) {
    Array.prototype.forEach.call(caja.querySelectorAll("[data-mult]"), function (b) { b.setAttribute("aria-pressed", Number(b.getAttribute("data-mult")) === m ? "true" : "false"); });
  }

  // Sin soporte de <dialog> (iOS < 15.4, WebView antiguos): se abre como capa fija con fondo y se emite «close» a mano
  var capaDialogo = 1000;
  function abrirDialogo(d) {
    if (typeof d.showModal === "function") { if (!d.open) d.showModal(); return; }
    if (d.hasAttribute("open")) return;
    d.classList.add("nutri-dialogo--sin-modal"); d.style.zIndex = String(++capaDialogo);
    d.setAttribute("open", "");
  }
  function cerrarDialogo(d) {
    if (typeof d.close === "function" && typeof d.showModal === "function") { if (d.open) d.close(); return; }
    if (!d.hasAttribute("open")) return;
    d.removeAttribute("open"); capaDialogo = Math.max(1000, capaDialogo - 1);
    var ev; try { ev = new Event("close"); } catch (e) { ev = document.createEvent("Event"); ev.initEvent("close", false, false); }
    d.dispatchEvent(ev);
  }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var abiertos = $$(".nutri-dialogo--sin-modal[open]");
    if (abiertos.length) cerrarDialogo(abiertos.reduce(function (a, b) { return Number(b.style.zIndex) > Number(a.style.zIndex) ? b : a; }));
  });
  $$(".nutri-dialogo").forEach(function (d) {
    d.addEventListener("click", function (e) { if (e.target.closest("[data-cerrar-dialogo]")) cerrarDialogo(d); });
  });

  /* Alertas de 80/100/110 %: solo para el día de hoy, una vez por umbral */
  function revisarAlertas(dia, previos) {
    var hoy = hoyISO();
    if (dia !== hoy) return false;
    var meta = metaKcal(metaActual());
    if (!meta) return false;
    var kcal = Nutri.totalesDia(datos.nutri.comidas, hoy).kcal;
    var ad = datos.nutri.alertasDia, ya = Array.isArray(ad[hoy]) ? ad[hoy] : [];
    var nuevos = Nutri.alertasPorMostrar(Nutri.nivelAlerta(kcal, meta), ya);
    if (!nuevos.length) return false;
    var nivel = nuevos[nuevos.length - 1];
    ad[hoy] = ya.concat(nuevos);
    var limite = sumarDias(hoy, -30);
    Object.keys(ad).forEach(function (k) { if (k < limite) delete ad[k]; });
    guardar();
    mostrarAlerta(TIPO_ALERTA[nivel] || "aviso", (previos || []).concat(["<strong>" + esc(Nutri.textoAlerta(nivel, kcal, meta)) + "</strong>"]));
    try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) {}
    return true;
  }

  function limpiarItem(it) {
    var o = {};
    Object.keys(it || {}).forEach(function (k) { if (k !== "__proto__" && k !== "constructor" && k !== "prototype") o[k] = it[k]; });
    o.nombre = limpiar(o.nombre, 80) || "Alimento";
    o.porcion = limpiar(o.porcion, 60);
    if (o.porcionBase != null) o.porcionBase = limpiar(o.porcionBase, 60);
    if (o.confianza != null) o.confianza = limpiar(o.confianza, 10);
    CAMPOS_N.forEach(function (k) { o[k] = nFin(o[k]); });
    o.etiquetas = Array.isArray(o.etiquetas) ? o.etiquetas.filter(function (x) { return typeof x === "string"; }) : [];
    return o;
  }
  function agregarComida(comida) {
    if (!comida || !Array.isArray(comida.items) || !comida.items.length) return false;
    var hoy = hoyISO(), dia = RE_ISO.test(comida.dia || "") && comida.dia <= hoy ? comida.dia : hoy;
    var c = {
      id: comida.id || uid(), t: typeof comida.t === "number" && isFinite(comida.t) ? comida.t : (dia === hoy ? Date.now() : fechaISOaT(dia)),
      dia: dia, tiempo: TIEMPOS.indexOf(comida.tiempo) >= 0 ? comida.tiempo : "otro",
      fuente: FUENTES_COMIDA.indexOf(comida.fuente) >= 0 ? comida.fuente : "manual",
      items: comida.items.map(limpiarItem)
    };
    var fr = datos.nutri.frecuentes, antes = JSON.stringify(fr);
    datos.nutri.comidas.push(c); ordenar(datos.nutri.comidas);
    c.items.forEach(function (it) {
      if (typeof it.alimentoId === "string" && /^[a-z0-9_]{1,60}$/.test(it.alimentoId)) fr[it.alimentoId] = nFin(fr[it.alimentoId]) + 1;
    });
    if (!guardar()) {
      datos.nutri.comidas = datos.nutri.comidas.filter(function (x) { return x.id !== c.id; });
      datos.nutri.frecuentes = JSON.parse(antes);
      return false;
    }
    pedirPersistencia();
    pintarComidas(dia);
    revisarAlertas(dia);
    return true;
  }

  /* Pantalla del día */
  var pc = {
    titulo: $("[data-comidas-titulo]"), fecha: $("[data-comidas-fecha]"), aviso: $("[data-comidas-meta-aviso]"),
    total: $("[data-comidas-total]"), barra: $("[data-comidas-barra]"), macros: $("[data-comidas-macros]"),
    avisos: $("[data-comidas-avisos]"), lista: $("[data-comidas-lista]"), stats: $('[data-stats="comidas"]'), cv: $('[data-grafica="comidas"]'),
    sig: $('[data-comidas-mover="1"]')
  };
  function pintarComidas(diaISO) {
    var hoy = hoyISO();
    if (diaISO !== undefined) diaVista = RE_ISO.test(diaISO || "") && diaISO < hoy ? diaISO : null;
    var dia = diaActual(), r = metaActual(), meta = metaKcal(r);
    var cs = comidasDe(dia), tot = Nutri.totalesDia(datos.nutri.comidas, dia);
    pc.titulo.textContent = etiquetaDia(dia);
    pc.sig.disabled = dia >= hoy;
    pc.fecha.max = hoy; pc.fecha.value = dia;

    if (r.fuente === "incompleto" || r.fuente === "requiereMedico") {
      pc.aviso.innerHTML = '<div class="note note--info comidas-aviso-meta"><div><p>' +
        (r.fuente === "incompleto" ? "<strong>Complete su perfil</strong> nutricional (sexo, peso, talla, fecha de nacimiento, actividad y objetivo) para calcular su meta diaria de calorías." :
          "<strong>Pida a su médico su meta diaria de calorías</strong> y anótela en «Mis datos».") +
        '</p><button type="button" class="btn btn--outline btn--sm" data-ir-datos>Ir a «Mis datos»</button></div></div>';
    } else pc.aviso.innerHTML = "";

    var pct = meta ? Math.round(tot.kcal / meta * 100) : null;
    pc.total.innerHTML = "<strong>" + miles(tot.kcal) + "</strong>" + (meta ? " / " + miles(meta) + " kcal <span class=\"comidas-total__pct\">" + pct + " %</span>" : " kcal");
    pc.barra.hidden = !meta;
    if (meta) {
      pc.barra.max = meta; pc.barra.value = Math.min(tot.kcal, meta);
      pc.barra.className = "comidas-barra" + (pct > 110 ? " comidas-barra--rojo" : pct >= 90 ? " comidas-barra--verde" : pct >= 80 ? " comidas-barra--ambar" : "");
      pc.barra.textContent = pct + " %";
    }
    pc.macros.innerHTML = "Carbohidratos " + miles(tot.carb) + " g · Proteína " + miles(tot.prot) + " g · Grasa " + miles(tot.grasa) + " g · Sodio ~" + miles(tot.sodio) + " mg";

    // Los avisos hablan de «hoy»: solo se muestran al ver el día de hoy
    var av = dia === hoy ? Nutri.avisosCondicion(datos.nutri.perfil, tot, cs, hoy) : [];
    pc.avisos.innerHTML = av.length ? '<div class="note note--warn comidas-avisos"><ul>' + av.map(function (a) { return "<li>" + esc(a.texto) + "</li>"; }).join("") + "</ul></div>" : "";

    if (!cs.length) pc.lista.innerHTML = '<p class="salud-vacio">Aún no hay comidas anotadas ' + (dia === hoy ? "hoy" : "este día") + ".</p>";
    else pc.lista.innerHTML = TIEMPOS.map(function (ti) {
      var filas = [], kc = 0;
      cs.forEach(function (c) {
        if ((TIEMPOS.indexOf(c.tiempo) >= 0 ? c.tiempo : "otro") !== ti) return;
        c.items.forEach(function (it, i) {
          kc += nFin(it.kcal);
          var baja = it.confianza === "baja";
          filas.push('<li class="comida-item' + (baja ? " comida-item--baja" : "") + '"><div class="comida-item__txt"><strong>' + esc(it.nombre) + "</strong>" +
            "<span>" + (it.porcion ? esc(it.porcion) + " · " : "") + miles(it.kcal) + " kcal" + (baja ? " · revise la porción" : "") + "</span></div>" +
            '<div class="comida-item__acciones">' + (it.alimentoId ? "" : '<button type="button" class="btn btn--outline btn--sm" data-comida-editar data-cid="' + esc(c.id) + '" data-idx="' + i + '" aria-label="Editar ' + esc(it.nombre) + '">Editar</button>') +
            '<button type="button" class="btn btn--outline btn--sm" data-comida-porcion data-cid="' + esc(c.id) + '" data-idx="' + i + '" aria-label="Cambiar porción de ' + esc(it.nombre) + '">Porción</button>' +
            '<button type="button" class="reg__borrar" data-comida-borrar data-cid="' + esc(c.id) + '" data-idx="' + i + '" aria-label="Eliminar ' + esc(it.nombre) + '">×</button></div></li>');
        });
      });
      if (!filas.length) return "";
      return '<section class="comidas-tiempo"><h3 class="h4">' + TIEMPO_TXT[ti] + " <span>" + miles(kc) + " kcal</span></h3>" +
        '<ul class="salud-lista">' + filas.join("") + "</ul></section>";
    }).join("");

    // Últimos 7 días (terminan hoy)
    var dias = [];
    for (var i = 6; i >= 0; i--) dias.push(sumarDias(hoy, -i));
    var st = Nutri.statsPeriodo(datos.nutri.comidas, meta, dias);
    pc.stats.innerHTML = st.n ?
      stat(miles(st.prom), "Promedio kcal (" + st.n + " día" + (st.n === 1 ? "" : "s") + ")") +
      (meta ? stat(st.dentro + " de " + st.n, "Días dentro de la meta (±10 %)") : "") +
      stat(st.pct.carb + " / " + st.pct.prot + " / " + st.pct.grasa + " %", "Carbohidratos / proteína / grasa") :
      '<p class="salud-vacio">Aún no hay comidas en los últimos 7 días.</p>';
    var barras = dias.map(function (d) {
      var k = Nutri.totalesDia(datos.nutri.comidas, d).kcal, dt = new Date(d + "T12:00:00");
      return { v: k, etiqueta: DIAS_SEM[dt.getDay()].slice(0, 3) + " " + dt.getDate(), hoy: d === hoy };
    });
    pc.cv.parentNode.hidden = !st.n;
    dibujarSemana = function () { dibujarEnPantalla(pc.cv, function (f) { return { f: f, barras: barras, meta: meta }; }, graficaBarras); };
    dibujarSemana();
  }
  redibujar.comidas = function () { pintarComidas(); cargarAlimentos().catch(function () {}); };

  function graficaBarras(ctx, x, y, w, h, op) {
    var f = op.f || 12, fuente = "Inter, Arial, sans-serif";
    var pl = f * 3.2, pr = f * 0.8, pt = f * 1.4, pb = f * 2.2;
    var gx = x + pl, gy = y + pt, gw = w - pl - pr, gh = h - pt - pb;
    var vals = op.barras.map(function (b) { return b.v; }), meta = op.meta;
    ctx.save();
    ctx.font = f + "px " + fuente; ctx.textBaseline = "middle";
    var vMax = Math.max(meta || 0, Math.max.apply(null, vals));
    if (!(vMax > 0)) { ctx.fillStyle = COL.texto; ctx.textAlign = "center"; ctx.fillText("Sin registros en este período", x + w / 2, y + h / 2); ctx.restore(); return; }
    var pasos = [100, 200, 250, 500, 1000, 2000, 5000], paso = pasos[pasos.length - 1];
    for (var p = 0; p < pasos.length; p++) if (pasos[p] >= vMax / 4) { paso = pasos[p]; break; }
    vMax = Math.ceil(vMax * 1.08 / paso) * paso;
    function Y(v) { return gy + gh - v / vMax * gh; }
    ctx.lineWidth = Math.max(1, f * 0.08); ctx.strokeStyle = COL.linea; ctx.fillStyle = COL.texto; ctx.textAlign = "right";
    for (var v = 0; v <= vMax + 0.01; v += paso) {
      ctx.beginPath(); ctx.moveTo(gx, Y(v)); ctx.lineTo(gx + gw, Y(v)); ctx.stroke();
      ctx.fillText(String(v), gx - f * 0.5, Y(v));
    }
    var n = op.barras.length, slot = gw / n, bw = Math.min(slot * 0.62, f * 3.5);
    op.barras.forEach(function (b, i) {
      var cx = gx + slot * i + slot / 2, q = meta ? b.v / meta : 0;
      ctx.fillStyle = !meta ? COL.blue : q > 1.1 ? COL.rojo : q >= 0.9 ? COL.ok : q >= 0.8 ? COL.naranja : COL.blue;
      if (b.v > 0) ctx.fillRect(cx - bw / 2, Y(b.v), bw, gy + gh - Y(b.v));
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.font = (b.hoy ? "600 " : "") + f + "px " + fuente; ctx.fillStyle = b.hoy ? COL.navy : COL.texto;
      ctx.fillText(b.etiqueta, cx, gy + gh + f * 0.6);
      if (b.v > 0) { ctx.textBaseline = "bottom"; ctx.font = (f * 0.8) + "px " + fuente; ctx.fillStyle = COL.navy; ctx.fillText(String(Math.round(b.v)), cx, Y(b.v) - f * 0.2); }
    });
    if (meta) {
      ctx.setLineDash([f * 0.5, f * 0.4]); ctx.strokeStyle = COL.naranja; ctx.lineWidth = Math.max(1, f * 0.12);
      ctx.beginPath(); ctx.moveTo(gx, Y(meta)); ctx.lineTo(gx + gw, Y(meta)); ctx.stroke(); ctx.setLineDash([]);
      var txt = "Meta " + Math.round(meta); ctx.font = (f * 0.85) + "px " + fuente; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      var tw = ctx.measureText(txt).width, ty = Math.max(Y(meta), gy + f * 1.1);
      ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fillRect(gx + gw - tw - f * 0.5, ty - f * 1.15, tw + f * 0.4, f * 1);
      ctx.fillStyle = COL.naranja; ctx.fillText(txt, gx + gw - f * 0.2, ty - f * 0.15);
    }
    ctx.restore();
  }

  $("[data-comidas-mover=\"-1\"]").addEventListener("click", function () { pintarComidas(sumarDias(diaActual(), -1)); });
  pc.sig.addEventListener("click", function () { pintarComidas(sumarDias(diaActual(), 1)); });
  pc.fecha.addEventListener("change", function () { if (RE_ISO.test(pc.fecha.value)) pintarComidas(pc.fecha.value); });
  $("[data-panel=\"comidas\"]").addEventListener("click", function (e) {
    if (e.target.closest("[data-ir-datos]")) { irA("datos"); return; }
    var b = e.target.closest("[data-comida-borrar]");
    if (b) { borrarItem(b.getAttribute("data-cid"), Number(b.getAttribute("data-idx"))); return; }
    var eb = e.target.closest("[data-comida-editar]");
    if (eb) { abrirEditar(eb.getAttribute("data-cid"), Number(eb.getAttribute("data-idx"))); return; }
    var pb = e.target.closest("[data-comida-porcion]");
    if (pb) abrirPorcion(pb.getAttribute("data-cid"), Number(pb.getAttribute("data-idx")));
  });
  function buscarComida(cid) { return datos.nutri.comidas.find(function (c) { return c.id === cid; }) || null; }
  function borrarItem(cid, idx) {
    var c = buscarComida(cid); if (!c || !c.items[idx]) return;
    if (!window.confirm("¿Quitar «" + c.items[idx].nombre + "» de este día?")) return;
    var snap = JSON.stringify(datos.nutri.comidas);
    c.items.splice(idx, 1);
    if (!c.items.length) datos.nutri.comidas = datos.nutri.comidas.filter(function (x) { return x.id !== cid; });
    if (!guardar()) datos.nutri.comidas = JSON.parse(snap);
    pintarComidas(c.dia);
  }

  /* Cambiar la porción de un alimento ya anotado */
  var dlgPorcion = $("[data-dialogo-porcion]"), edPorcion = null;
  function previewPorcion() {
    var n = itemDesde(edPorcion.base, edPorcion.mult, edPorcion.item);
    $("[data-porcion-kcal]", dlgPorcion).textContent = (n.porcion ? n.porcion + " · " : "") + miles(n.kcal) + " kcal";
  }
  function abrirPorcion(cid, idx) {
    var c = buscarComida(cid); if (!c || !c.items[idx]) return;
    var it = c.items[idx];
    // Si viene de la tabla, se re-escala desde el alimento original; si no, en proporción a los valores actuales
    edPorcion = { cid: cid, idx: idx, item: it, mult: multDe(it), base: alimentoPorId(it.alimentoId) || baseDe(it) };
    $("[data-porcion-nombre]", dlgPorcion).innerHTML = "<strong>" + esc(it.nombre) + "</strong>" + (it.porcionBase ? ' <span class="muted">(1 porción = ' + esc(it.porcionBase) + ")</span>" : "");
    $("[data-porcion-control]", dlgPorcion).innerHTML = controlPorcion(edPorcion.mult);
    previewPorcion();
    abrirDialogo(dlgPorcion);
  }
  function usarMult(caja, e, fijar) {
    var b = e.target.closest("[data-mult]"), libre = caja.querySelector("[data-mult-libre]");
    var m = b ? Number(b.getAttribute("data-mult")) : multValido(libre.value);
    if (m == null) return null;
    if (b) libre.value = m;
    marcarMult(caja, m); fijar(m);
    return m;
  }
  dlgPorcion.addEventListener("click", function (e) {
    if (!edPorcion) return;
    var caja = e.target.closest(".nutri-mult");
    if (caja && e.target.closest("[data-mult]")) usarMult(caja, e, function (m) { edPorcion.mult = m; previewPorcion(); });
    if (e.target.closest("[data-porcion-guardar]")) {
      var c = buscarComida(edPorcion.cid); if (!c || !c.items[edPorcion.idx]) { cerrarDialogo(dlgPorcion); return; }
      var snap = JSON.stringify(datos.nutri.comidas);
      c.items[edPorcion.idx] = limpiarItem(itemDesde(edPorcion.base, edPorcion.mult, edPorcion.item));
      cerrarDialogo(dlgPorcion);
      if (!guardar()) { datos.nutri.comidas = JSON.parse(snap); pintarComidas(c.dia); return; }
      pintarComidas(c.dia); revisarAlertas(c.dia);
    }
  });
  dlgPorcion.addEventListener("input", function (e) {
    if (!edPorcion || !e.target.matches("[data-mult-libre]")) return;
    usarMult(e.target.closest(".nutri-mult"), e, function (m) { edPorcion.mult = m; previewPorcion(); });
  });
  dlgPorcion.addEventListener("close", function () { edPorcion = null; });

  /* Editar nombre y valores de un alimento anotado a mano o por foto (los de la tabla solo cambian de porción) */
  var dlgEditar = $("[data-dialogo-editar]"), formEditar = $('[data-form="editar"]', dlgEditar), edItem = null;
  var CAMPOS_EDIT = ["kcal", "carb", "prot", "grasa", "grasaSat", "sodio"];
  function abrirEditar(cid, idx) {
    var c = buscarComida(cid); if (!c || !c.items[idx] || c.items[idx].alimentoId) return;
    var it = c.items[idx], f = formEditar;
    edItem = { cid: cid, idx: idx };
    f.reset(); error(f, "");
    f.elements.nombre.value = it.nombre || "";
    CAMPOS_EDIT.forEach(function (k) { var v = nFin(it[k]); f.elements[k].value = v ? Math.round(v * 10) / 10 : ""; });
    abrirDialogo(dlgEditar);
  }
  formEditar.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = formEditar; if (!edItem || !validar(f)) return;
    var nombre = limpiar(f.elements.nombre.value, 80);
    if (!nombre) { error(f, "Escriba el nombre del alimento."); f.elements.nombre.focus(); return; }
    var c = buscarComida(edItem.cid); if (!c || !c.items[edItem.idx]) { cerrarDialogo(dlgEditar); return; }
    var snap = JSON.stringify(datos.nutri.comidas), it = {};
    Object.keys(c.items[edItem.idx]).forEach(function (k) { it[k] = c.items[edItem.idx][k]; });
    it.nombre = nombre;
    CAMPOS_EDIT.forEach(function (k) { it[k] = nFin(numONull(f.elements[k].value)); });
    if (it.kcal) it.kcal = Math.round(it.kcal);
    if (it.grasaSat > it.grasa) it.grasaSat = it.grasa;
    c.items[edItem.idx] = limpiarItem(it);
    cerrarDialogo(dlgEditar);
    if (!guardar()) { datos.nutri.comidas = JSON.parse(snap); pintarComidas(c.dia); return; }
    pintarComidas(c.dia); revisarAlertas(c.dia);
  });
  dlgEditar.addEventListener("close", function () { edItem = null; });

  /* Diálogo de confirmación (tabla, a mano y foto) */
  var dlgConf = $("[data-dialogo-confirmar]"), conf = null;
  var confLista = $("[data-conf-items]", dlgConf), confTiempo = $("[data-conf-tiempo]", dlgConf), confAgregar = $("[data-conf-agregar]", dlgConf);
  function filaConf(r, i) {
    var n = itemDesde(r.base, r.mult, r.item), baja = r.item.confianza === "baja";
    return '<li class="nutri-conf__item' + (baja ? " nutri-conf__item--baja" : "") + '" data-fila="' + i + '">' +
      '<div class="nutri-conf__cab"><strong>' + esc(n.nombre) + '</strong><button type="button" class="reg__borrar" data-conf-quitar="' + i + '" aria-label="Quitar ' + esc(n.nombre) + '">×</button></div>' +
      (baja ? '<p class="small nutri-conf__baja">Estimación poco segura: revise el alimento y la porción.</p>' : "") +
      controlPorcion(r.mult, ' data-fila-mult="' + i + '"') +
      '<p class="small nutri-conf__kcal" data-conf-kcal="' + i + '">' + (n.porcion ? esc(n.porcion) + " · " : "") + miles(n.kcal) + " kcal</p></li>";
  }
  function totalConf() {
    var t = 0;
    conf.filas.forEach(function (r) { t += itemDesde(r.base, r.mult, r.item).kcal; });
    $("[data-conf-total]", dlgConf).innerHTML = conf.filas.length ? "Total: <strong>" + miles(t) + " kcal</strong>" : "Agregue al menos un alimento.";
    confAgregar.disabled = !conf.filas.length;
  }
  var confNota = $("[data-conf-nota]", dlgConf);
  function pintarConf() {
    confLista.innerHTML = conf.filas.map(filaConf).join("");
    // Recordatorio de que los valores son aproximados (foto: estimación de la IA; tabla sin revisión clínica)
    var notas = [];
    if (conf.fuente === "foto") notas.push("Estimación aproximada por IA; revise las porciones.");
    if (conf.fuente === "porciones") notas.push("Cálculo por porciones (Sistema de Intercambio de Alimentos ADA/INCAP); valores aproximados.");
    if (!alimRevisado && conf.filas.some(function (r) { return r.item && r.item.alimentoId; })) notas.push("Valores aproximados, pendientes de revisión clínica.");
    confNota.textContent = notas.join(" ");
    confNota.hidden = !notas.length;
    totalConf();
  }
  function abrirConfirmacion(items, fuente) {
    var dia = diaActual();
    conf = { fuente: FUENTES_COMIDA.indexOf(fuente) >= 0 ? fuente : "manual", dia: dia, filas: [] };
    (items || []).forEach(function (it) { if (it) conf.filas.push({ item: it, base: baseDe(it), mult: multDe(it) }); });
    $("[data-conf-dia]", dlgConf).textContent = "Se agregará a: " + etiquetaDia(dia);
    confTiempo.value = Nutri.tiempoPorHora(new Date());
    pintarConf();
    abrirDialogo(dlgConf);
  }
  function agregarFilaConf(it) { conf.filas.push({ item: it, base: baseDe(it), mult: multDe(it) }); pintarConf(); }
  function actualizarFilaConf(i) {
    var r = conf.filas[i], n = itemDesde(r.base, r.mult, r.item), el = confLista.querySelector('[data-conf-kcal="' + i + '"]');
    if (el) el.textContent = (n.porcion ? n.porcion + " · " : "") + miles(n.kcal) + " kcal";
    totalConf();
  }
  dlgConf.addEventListener("click", function (e) {
    if (!conf) return;
    var q = e.target.closest("[data-conf-quitar]");
    if (q) { conf.filas.splice(Number(q.getAttribute("data-conf-quitar")), 1); pintarConf(); return; }
    var caja = e.target.closest("[data-fila-mult]");
    if (caja && e.target.closest("[data-mult]")) {
      var i = Number(caja.getAttribute("data-fila-mult"));
      usarMult(caja, e, function (m) { conf.filas[i].mult = m; actualizarFilaConf(i); });
      return;
    }
    if (e.target.closest("[data-conf-otro]")) { abrirBusqueda(true); return; }
    if (e.target.closest("[data-conf-agregar]")) {
      if (!conf.filas.length) return;
      var c = { dia: conf.dia, tiempo: confTiempo.value, fuente: conf.fuente,
        items: conf.filas.map(function (r) { return itemDesde(r.base, r.mult, r.item); }) };
      cerrarDialogo(dlgConf);
      agregarComida(c);
    }
  });
  dlgConf.addEventListener("input", function (e) {
    if (!conf || !e.target.matches("[data-mult-libre]")) return;
    var caja = e.target.closest("[data-fila-mult]"), i = Number(caja.getAttribute("data-fila-mult"));
    usarMult(caja, e, function (m) { conf.filas[i].mult = m; actualizarFilaConf(i); });
  });
  dlgConf.addEventListener("close", function () { conf = null; });

  /* Buscar en la tabla */
  var dlgBuscar = $("[data-dialogo-alimento]"), buscarQ = $("[data-buscar-q]", dlgBuscar), buscarRes = $("[data-buscar-res]", dlgBuscar);
  var buscarParaConf = false, ultimos = [], buscarAviso = $("[data-buscar-aviso]", dlgBuscar);
  function pintarBusqueda() {
    if (!ALIM) { buscarRes.innerHTML = '<p class="salud-vacio">Cargando la tabla de alimentos…</p>'; return; }
    $("[data-tabla-nota]", dlgBuscar).hidden = alimRevisado;
    var q = buscarQ.value.trim();
    ultimos = Nutri.buscar(ALIM, q, datos.nutri.frecuentes);
    if (!ultimos.length) {
      buscarRes.innerHTML = q ? '<p class="salud-vacio">No lo encontramos. Pruebe con otra palabra' + (buscarParaConf ? "." : ' o <button type="button" class="nutri-enlace" data-ir-manual>anótelo a mano</button>.') + "</p>" :
        '<p class="salud-vacio">Escriba el nombre del alimento. Aquí aparecerán también los que usa con frecuencia.</p>';
      return;
    }
    buscarRes.innerHTML = (q ? "" : '<p class="small muted">Sus alimentos frecuentes</p>') + '<ul class="nutri-resultados__lista">' + ultimos.map(function (a, i) {
      return '<li><button type="button" data-res="' + i + '"><strong>' + esc(a.nombre) + "</strong><span>" + esc(a.porcion) + " · " + miles(a.kcal) + " kcal</span></button></li>";
    }).join("") + "</ul>";
  }
  function abrirBusqueda(paraConf) {
    buscarParaConf = !!paraConf;
    buscarQ.value = "";
    buscarAviso.hidden = true; buscarAviso.textContent = "";
    pintarBusqueda();
    abrirDialogo(dlgBuscar);
    if (!ALIM) cargarAlimentos().then(pintarBusqueda).catch(function () {
      buscarRes.innerHTML = '<p class="salud-vacio">No se pudo cargar la tabla de alimentos. Revise su conexión e intente de nuevo.</p>';
    });
    setTimeout(function () { try { buscarQ.focus(); } catch (e) {} }, 30);
  }
  buscarQ.addEventListener("input", pintarBusqueda);
  dlgBuscar.addEventListener("close", function () { buscarParaConf = false; });
  dlgBuscar.addEventListener("click", function (e) {
    if (e.target.closest("[data-ir-manual]")) { cerrarDialogo(dlgBuscar); abrirManual(); return; }
    var b = e.target.closest("[data-res]");
    if (!b) return;
    var a = ultimos[Number(b.getAttribute("data-res"))]; if (!a) return;
    var it = itemDesde(a, 1);
    var paraConf = buscarParaConf;
    cerrarDialogo(dlgBuscar);
    if (paraConf && conf) agregarFilaConf(it); else abrirConfirmacion([it], "tabla");
  });

  /* Anotar a mano */
  var dlgManual = $("[data-dialogo-manual]"), formManual = $('[data-form="manual"]', dlgManual);
  function abrirManual() { formManual.reset(); error(formManual, ""); abrirDialogo(dlgManual); }
  formManual.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = formManual; if (!validar(f)) return;
    var nombre = limpiar(f.elements.nombre.value, 60);
    if (!nombre) { error(f, "Escriba qué comió."); f.elements.nombre.focus(); return; }
    var it = { nombre: nombre, porcion: "1 porción", g: 0, kcal: nFin(numONull(f.elements.kcal.value)), carb: nFin(numONull(f.elements.carb.value)),
      prot: nFin(numONull(f.elements.prot.value)), grasa: nFin(numONull(f.elements.grasa.value)), grasaSat: 0, sodio: nFin(numONull(f.elements.sodio.value)), etiquetas: [] };
    cerrarDialogo(dlgManual);
    abrirConfirmacion([itemDesde(it, 1)], "manual");
  });

  $("[data-comidas-buscar]").addEventListener("click", function () { abrirBusqueda(false); });
  $("[data-comidas-manual]").addEventListener("click", abrirManual);

  /* Foto del plato: la foto se ve solo en pantalla (no se guarda) y el paciente cuenta las porciones con su mano
     (Sistema de Intercambio de Alimentos ADA/INCAP). Opcional: análisis con IA, con su propio consentimiento. */
  var dlgConsFoto = $("[data-consent-foto]"), dlgFoto = $("[data-dialogo-foto]"), inpFoto = $("[data-foto-plato]");
  var fotoTiempo = $("[data-foto-tiempo]", dlgFoto), fotoNota = $("[data-foto-nota]", dlgFoto), fotoEstado = $("[data-foto-estado]", dlgFoto);
  var fotoElegir = $("[data-foto-elegir]", dlgFoto), fotoPrev = $("[data-foto-prev]", dlgFoto), fotoIA = $("[data-foto-ia]", dlgFoto);
  var porcLista = $("[data-porc-lista]", dlgFoto), porcTotal = $("[data-porc-total]", dlgFoto), porcError = $("[data-porc-error]", dlgFoto);
  var fotoCtl = null, fotoOcupada = false, fotoArchivo = null, fotoURL = null, iaPendiente = false, porc = {};
  function dispositivoId() {
    var d = datos.nutri.dispositivo;
    if (typeof d === "string" && /^[a-z0-9]{8,40}$/.test(d)) return d;
    var abc = "abcdefghijklmnopqrstuvwxyz0123456789", s = "", i, a = null;
    try { if (window.crypto && crypto.getRandomValues) a = crypto.getRandomValues(new Uint8Array(20)); } catch (e) {}
    for (i = 0; i < 20; i++) s += abc.charAt((a ? a[i] : Math.floor(Math.random() * 256)) % 36);
    datos.nutri.dispositivo = s; guardar();
    return s;
  }
  function fotoOcupar(si, texto) {
    fotoOcupada = si; fotoElegir.disabled = si; fotoIA.disabled = si; fotoTiempo.disabled = si; fotoNota.disabled = si;
    fotoEstado.textContent = texto != null ? texto : (si ? "Analizando la foto…" : "");
  }
  function quitarFoto() {
    if (fotoURL) { try { URL.revokeObjectURL(fotoURL); } catch (e) {} }
    fotoURL = null; fotoArchivo = null; fotoPrev.removeAttribute("src"); fotoPrev.hidden = true;
  }
  function pintarPorc() {
    porcLista.innerHTML = Nutri.PORCIONES.map(function (g) {
      var n = porc[g.id] || 0, txt = n ? (Math.floor(n) || "") + (n % 1 ? "½" : "") : "0";
      return '<div class="porc-fila' + (n ? " is-activa" : "") + '"><div class="porc-fila__txt"><strong>' + esc(g.nombre) + '</strong><span>' + esc(g.mano) + " · " + g.kcal + ' kcal</span></div>' +
        '<button type="button" class="porc-btn" data-porc-menos="' + g.id + '" aria-label="Menos ' + esc(g.nombre) + '"' + (n ? "" : " disabled") + '>−</button>' +
        '<span class="porc-num" aria-live="polite">' + txt + '</span>' +
        '<button type="button" class="porc-btn" data-porc-mas="' + g.id + '" aria-label="Más ' + esc(g.nombre) + '">+</button></div>';
    }).join("");
    var it = Nutri.porPorciones(porc), k = 0, c = 0, pr = 0, gr = 0;
    it.forEach(function (x) { k += x.kcal; c += x.carb; pr += x.prot; gr += x.grasa; });
    porcTotal.textContent = it.length ? "Total aproximado: " + miles(k) + " kcal · Carbohidratos " + Math.round(c) + " g · Proteína " + Math.round(pr) + " g · Grasa " + Math.round(gr) + " g" : "";
  }
  porcLista.addEventListener("click", function (e) {
    var b = e.target.closest("[data-porc-mas],[data-porc-menos]"); if (!b) return;
    var id = b.getAttribute("data-porc-mas") || b.getAttribute("data-porc-menos");
    var n = (porc[id] || 0) + (b.hasAttribute("data-porc-mas") ? 0.5 : -0.5);
    porc[id] = Math.max(0, Math.min(20, n));
    porcError.textContent = "";
    pintarPorc();
  });
  function abrirFoto() {
    fotoOcupar(false); fotoNota.value = ""; porc = {}; porcError.textContent = ""; iaPendiente = false;
    quitarFoto(); pintarPorc();
    fotoTiempo.value = Nutri.tiempoPorHora(new Date());
    abrirDialogo(dlgFoto);
  }
  $("[data-comidas-foto]").addEventListener("click", abrirFoto);
  fotoElegir.addEventListener("click", function () { if (!fotoOcupada) inpFoto.click(); });
  inpFoto.addEventListener("change", function () {
    var file = inpFoto.files && inpFoto.files[0];
    inpFoto.value = "";
    if (!file || fotoOcupada) return;
    quitarFoto();
    fotoArchivo = file;
    try { fotoURL = URL.createObjectURL(file); fotoPrev.src = fotoURL; fotoPrev.hidden = false; } catch (e) {}
    fotoElegir.textContent = "📷 Cambiar foto";
  });
  $("[data-porc-agregar]", dlgFoto).addEventListener("click", function () {
    var items = Nutri.porPorciones(porc);
    if (!items.length) { porcError.textContent = "Indique al menos una porción con los botones +."; return; }
    var tiempo = fotoTiempo.value;
    cerrarDialogo(dlgFoto);
    abrirConfirmacion(items, "porciones");
    confTiempo.value = tiempo;
  });
  dlgFoto.addEventListener("close", function () {
    if (fotoCtl) { try { fotoCtl.abort(); } catch (e) {} }
    fotoOcupar(false); quitarFoto(); fotoElegir.textContent = "📷 Tomar o elegir foto";
  });
  // IA opcional: consentimiento propio antes de enviar la imagen
  fotoIA.addEventListener("click", function () {
    if (fotoOcupada) return;
    if (!fotoArchivo) { fotoEstado.textContent = "Primero tome o elija la foto."; return; }
    var c = datos.perfil.consentimientoFoto;
    if (c && c.version === CONSENT_FOTO_VERSION) analizarIA(fotoArchivo);
    else { iaPendiente = true; abrirDialogo(dlgConsFoto); }
  });
  dlgConsFoto.addEventListener("click", function (e) {
    if (e.target.closest("[data-consent-foto-acepto]")) {
      datos.perfil.consentimientoFoto = { version: CONSENT_FOTO_VERSION, fecha: new Date().toISOString() };
      if (!guardar()) { delete datos.perfil.consentimientoFoto; return; }
      $("[data-retirar-foto]").hidden = false;
      cerrarDialogo(dlgConsFoto);
      if (iaPendiente && fotoArchivo && dlgFoto.hasAttribute("open")) analizarIA(fotoArchivo);
      iaPendiente = false;
    } else if (e.target.closest("[data-consent-foto-no]")) {
      iaPendiente = false; cerrarDialogo(dlgConsFoto);
    }
  });
  var ETIQ_OK = ["carne_roja", "visceras", "mariscos", "bebida_azucarada", "fritura", "alcohol"];
  function itemFoto(x) {
    function nu(v) { return typeof v === "number" && isFinite(v) && v >= 0 ? v : 0; }
    function st(v, n) { return typeof v === "string" ? v.slice(0, n) : ""; }
    return { nombre: st(x.nombre, 80), porcion: st(x.porcion, 80), g: nu(x.g), kcal: nu(x.kcal), carb: nu(x.carb), prot: nu(x.prot),
      grasa: nu(x.grasa), grasaSat: nu(x.grasaSat), sodio: nu(x.sodio),
      etiquetas: Array.isArray(x.etiquetas) ? x.etiquetas.filter(function (e, i, a) { return ETIQ_OK.indexOf(e) >= 0 && a.indexOf(e) === i; }) : [],
      confianza: x.confianza === "alta" || x.confianza === "media" ? x.confianza : "baja" };
  }
  function analizarIA(file) {
    var MSG_ERR = "No se pudo analizar con IA. Cuente las porciones con su mano y toque «Revisar y agregar».";
    if (navigator.onLine === false) { fotoEstado.textContent = "Sin internet. " + MSG_ERR; return; }
    fotoOcupar(true);
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    fotoCtl = ctl;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 45000);
    function fin() { clearTimeout(timer); if (fotoCtl === ctl) fotoCtl = null; }
    comprimirImagen(file, 1024, 0.7).then(function (url) {
      var cuerpo = { imagen: url.split(",")[1], tiempo: fotoTiempo.value, dispositivo: dispositivoId() };
      var nota = limpiar(fotoNota.value, 120); if (nota) cuerpo.nota = nota;
      return fetch(URL_IA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo), signal: ctl ? ctl.signal : undefined });
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) { return { ok: r.ok, status: r.status, json: j }; });
    }).then(function (r) {
      fin();
      if (!dlgFoto.hasAttribute("open")) return;
      if (!r.ok) {
        fotoOcupar(false, r.status === 429 && r.json && r.json.error === "limite_dia" ? "Llegó al límite de fotos con IA de hoy. Cuente las porciones con su mano." : MSG_ERR);
        return;
      }
      var items = r.json && Array.isArray(r.json.items) ? r.json.items.filter(function (x) { return x && typeof x === "object"; }).map(itemFoto) : [];
      if (!items.length) {
        fotoOcupar(false, r.json && typeof r.json.motivo === "string" && r.json.motivo ? r.json.motivo.slice(0, 200) : MSG_ERR);
        return;
      }
      var tiempo = fotoTiempo.value;
      fotoOcupar(false); cerrarDialogo(dlgFoto);
      abrirConfirmacion(items, "foto");
      confTiempo.value = tiempo;
    }).catch(function () {
      fin();
      if (dlgFoto.hasAttribute("open")) fotoOcupar(false, MSG_ERR);
    });
  }

  /* ---------- Resumen para el médico ---------- */
  function textoPeriodo(dias) {
    var hoy = Date.now();
    if (!dias) {
      var todos = datos.presiones.concat(datos.glicemias, datos.examenes, datos.nutri.comidas).map(function (r) { return r.t; });
      return todos.length ? fecha(Math.min.apply(null, todos)) + " al " + fecha(hoy) : "Todo";
    }
    return fecha(hoy - dias * DIA) + " al " + fecha(hoy);
  }
  var AVISO_TXT = { carb_dia: "Carbohidratos altos en el día", carb_comida: "Comida con muchos carbohidratos", proteina: "Proteína alta", sodio: "Sodio alto", grasa_sat: "Grasa saturada alta", gota: "Alimentos que suben el ácido úrico" };
  // Datos de la sección «Alimentación» (la usan el texto y la imagen); null si no hay registros en el período
  function datosAlimentacion(dias) {
    var cs = filtrar(datos.nutri.comidas, dias);
    if (!cs.length) return null;
    var np = datos.nutri.perfil, hoy = hoyISO(), meta = metaActual();
    var ini = dias ? isoDia(new Date(Date.now() - dias * DIA)) : cs.reduce(function (m, c) { return c.dia < m ? c.dia : m; }, hoy);
    var lista = [], d = ini;
    while (d <= hoy && lista.length < 4000) { lista.push(d); d = sumarDias(d, 1); }
    var st = Nutri.statsPeriodo(datos.nutri.comidas, meta.kcal, lista);
    var cuenta = {}, labs = false;
    lista.forEach(function (dia) {
      var delDia = datos.nutri.comidas.filter(function (c) { return c.dia === dia; });
      if (!delDia.length) return;
      Nutri.avisosCondicion(np, Nutri.totalesDia(datos.nutri.comidas, dia), delDia, dia).forEach(function (a) {
        if (a.clave === "labs_viejos") labs = true; else cuenta[a.clave] = (cuenta[a.clave] || 0) + 1;
      });
    });
    var top = Object.keys(cuenta).sort(function (a, b) { return cuenta[b] - cuenta[a]; }).slice(0, 3).map(function (k) {
      return (AVISO_TXT[k] || k) + ": " + cuenta[k] + (cuenta[k] === 1 ? " día" : " días");
    });
    var metaTxt = meta.fuente === "medico" ? "Meta indicada por el médico: " + meta.kcal + " kcal" :
      meta.fuente === "calculo" ? "Meta calculada: " + meta.kcal + " kcal" + (meta.detalle ? " (" + meta.detalle + ")" : "") : "Meta: sin definir";
    var im = Nutri.imc(np.pesoKg, np.tallaCm);
    var imTxt = im && isFinite(im.valor) ? "IMC actual: " + String(Math.round(im.valor * 10) / 10).replace(".", ",") + " (" + (CLASE_IMC[im.clase] || "") + ")" : "";
    var ps = filtrar(datos.nutri.pesos, dias).sort(function (a, b) { return a.t - b.t; });
    var pesoTxt = ps.length ? "Peso: " + ps[0].kg + (ps.length > 1 ? " → " + ps[ps.length - 1].kg : "") + " kg" : "";
    var dm = st.n === 1 ? "día" : "días";
    return { st: st, meta: meta, metaTxt: metaTxt, imTxt: imTxt, pesoTxt: pesoTxt, top: top, labs: labs,
      promTxt: "Promedio: " + miles(st.prom) + " kcal por día (" + st.n + " " + dm + " con registros)",
      metaDias: meta.kcal ? "Días debajo / dentro / encima de la meta: " + st.debajo + " / " + st.dentro + " / " + st.encima : "",
      macros: "Carbohidratos " + st.pct.carb + " % · Proteína " + st.pct.prot + " % · Grasa " + st.pct.grasa + " %" };
  }
  function resumenTexto(dias) {
    var p = datos.perfil, m = datos.metas, L = [];
    var pa = filtrar(datos.presiones, dias), gl = filtrar(datos.glicemias, dias), ex = filtrar(datos.examenes, dias);
    var sp = statsPA(pa), sg = statsGlu(gl), e = edad(p.nacimiento);
    L.push("🔒 *INFORMACIÓN CONFIDENCIAL DE SALUD* – uso exclusivo del médico tratante");
    L.push("*Resumen de control en casa*");
    L.push("Paciente: " + p.nombre + (e !== "" ? " (" + e + " años)" : ""));
    if (p.medico) L.push("Para: " + p.medico);
    L.push("Período: " + textoPeriodo(dias));
    L.push("");
    L.push("*Presión arterial*" + (sp ? " (" + sp.n + " tomas)" : ""));
    if (sp) {
      L.push("• Promedio: " + sp.prom + " mmHg" + (sp.pulso ? " · pulso " + sp.pulso : ""));
      if (sp.nMan && sp.nTar) L.push("• Mañana: " + sp.manana + " (" + sp.nMan + ") · Tarde/noche: " + sp.tarde + " (" + sp.nTar + ")");
      L.push("• Más alta: " + sp.max.sis + "/" + sp.max.dia + " (" + fechaHora(sp.max.t) + ")");
      L.push("• Más baja: " + sp.min.sis + "/" + sp.min.dia + " (" + fechaHora(sp.min.t) + ")");
      L.push("• Sobre la meta (< " + m.paSis + "/" + m.paDia + "): " + sp.sobre + " de " + sp.n + " (" + sp.pct + " %)");
      if (sp.criticas) L.push("• ⚠️ Tomas de 180/120 o más: " + sp.criticas);
      if (sp.bajas) L.push("• Tomas bajas (< 90/60): " + sp.bajas);
    } else L.push("• Sin tomas en el período.");
    L.push("");
    L.push("*Glicemia*" + (sg ? " (" + sg.n + " tomas)" : ""));
    if (sg) {
      sg.grupos.forEach(function (g) { L.push("• " + g.nombre + ": promedio " + g.prom + " mg/dL (rango " + g.min + "–" + g.max + ", n=" + g.n + ", fuera de meta " + g.fuera + ")"); });
      L.push("• Bajas (< 70): " + sg.bajas + (sg.muyAltas ? " · ⚠️ Muy altas (≥ 300): " + sg.muyAltas : ""));
    } else L.push("• Sin tomas en el período.");
    L.push("");
    L.push("*Exámenes*");
    if (ex.length) ex.slice().reverse().forEach(function (x) { L.push("• " + fecha(x.t) + " – " + x.nombre + (x.resultado ? ": " + x.resultado + (x.unidad ? " " + x.unidad : "") : "") + (x.archivos && x.archivos.length ? " 📎" : "")); });
    else L.push("• Sin exámenes en el período.");
    L.push("");
    L.push("*Alimentación*");
    var al = datosAlimentacion(dias);
    if (al) {
      L.push("• " + al.metaTxt);
      if (al.imTxt) L.push("• " + al.imTxt);
      if (al.pesoTxt) L.push("• " + al.pesoTxt);
      L.push("• " + al.promTxt);
      if (al.metaDias) L.push("• " + al.metaDias);
      L.push("• " + al.macros);
      al.top.forEach(function (t) { L.push("• Aviso: " + t); });
      if (al.labs) L.push("• Laboratorios con más de 6 meses: actualice sus exámenes.");
    } else L.push("• Sin registros en el período.");
    L.push("");
    L.push("_Datos anotados por el paciente en «Mi control de salud» de " + CLINICA + ". No han sido verificados por la clínica._");
    if (consentOK()) L.push("_" + textoConsentimiento() + ": autoriza a la clínica y a su médico tratante a recibir esta información, usarla para su atención e incorporarla a su expediente, bajo confidencialidad._");
    return L.join("\n");
  }

  // Imagen del reporte (1080 px de ancho; dos pasadas: medir y dibujar)
  function recortar(ctx, s, max) {
    s = String(s || "");
    if (ctx.measureText(s).width <= max) return s;
    while (s.length && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
    return s + "…";
  }
  function dibujarReporte(ctx, dias) {
    var W = 1080, M = 56, y = 0, F = "Inter, Arial, sans-serif", H = "Montserrat, Inter, Arial, sans-serif";
    var p = datos.perfil, m = datos.metas;
    var pa = filtrar(datos.presiones, dias), gl = filtrar(datos.glicemias, dias), ex = filtrar(datos.examenes, dias);
    var sp = statsPA(pa), sg = statsGlu(gl), e = edad(p.nacimiento);
    var tMin = dias ? Date.now() - dias * DIA : null, tMax = dias ? Date.now() : null;

    function txt(s, x, yy, font, color, align) { ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, yy); }
    function titulo(s) { y += 30; txt(s, M, y + 34, "700 34px " + H, COL.navy); y += 52; ctx.fillStyle = COL.blue; ctx.fillRect(M, y, 70, 5); y += 26; }
    function tarjetas(items) {
      var n = items.length, g = 16, w = (W - 2 * M - g * (n - 1)) / n, h = 112;
      items.forEach(function (it, i) {
        var x = M + i * (w + g);
        ctx.fillStyle = it.fondo || "#EAF2F9"; ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, w, h, 16); else ctx.rect(x, y, w, h);
        ctx.fill();
        txt(it.valor, x + 20, y + 52, "700 36px " + H, it.color || COL.navy);
        ctx.font = "19px " + F; txt(recortar(ctx, it.etiqueta, w - 32), x + 20, y + 90, "19px " + F, COL.texto);
      });
      y += h + 18;
    }
    function linea(s, color, negrita) { ctx.font = (negrita ? "600 " : "") + "24px " + F; txt(recortar(ctx, s, W - 2 * M), M, y + 26, ctx.font, color || "#1B2635"); y += 38; }
    function tabla(cols, filas) {
      var x0 = M, anchoTot = W - 2 * M;
      ctx.fillStyle = "#102D54"; ctx.fillRect(x0, y, anchoTot, 46);
      var x = x0;
      cols.forEach(function (c) { txt(c.t, x + 12, y + 31, "600 21px " + F, "#fff"); x += c.w * anchoTot; });
      y += 46;
      filas.forEach(function (f, i) {
        ctx.fillStyle = i % 2 ? "#F4F6F8" : "#FFFFFF"; ctx.fillRect(x0, y, anchoTot, 42);
        var xx = x0;
        f.forEach(function (celda, j) {
          var c = typeof celda === "object" ? celda : { t: celda };
          ctx.font = (c.b ? "600 " : "") + "21px " + F;
          txt(recortar(ctx, c.t, cols[j].w * anchoTot - 20), xx + 12, y + 29, ctx.font, c.color || "#1B2635");
          xx += cols[j].w * anchoTot;
        });
        y += 42;
      });
      y += 10;
    }
    var colorNivel = { ok: COL.ok, medio: "#8A5A00", alto: "#A83C12", critico: COL.rojo, bajo: COL.morado };

    // Encabezado: logo sobre blanco y título en franja azul
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, W, 100000);
    var top = 0;
    if (logoImg) {
      var lh = 150, lw = Math.min(W - 2 * M, lh * logoImg.naturalWidth / logoImg.naturalHeight);
      lh = lw * logoImg.naturalHeight / logoImg.naturalWidth;
      ctx.drawImage(logoImg, M, 24, lw, lh);
      txt("CONFIDENCIAL", W - M, 24 + lh / 2 - 6, "800 28px " + H, COL.rojo, "right");
      txt("Uso exclusivo del médico tratante", W - M, 24 + lh / 2 + 28, "20px " + F, COL.texto, "right");
      top = lh + 48;
    }
    ctx.fillStyle = COL.navy; ctx.fillRect(0, top, W, 150);
    ctx.fillStyle = COL.blue; ctx.fillRect(0, top + 150, W, 8);
    if (!logoImg) txt(CLINICA.toUpperCase(), M, top + 40, "600 22px " + F, "#A9CBEA");
    txt("Resumen de control en casa", M, top + (logoImg ? 78 : 92), "800 48px " + H, "#FFFFFF");
    txt("Presión arterial · Glicemia · Exámenes · Alimentación", M, top + (logoImg ? 122 : 132), "24px " + F, "rgba(255,255,255,.85)");
    y = top + 200;
    txt(p.nombre + (e !== "" ? "  ·  " + e + " años" : ""), M, y, "700 34px " + H, COL.navy); y += 44;
    linea("Período: " + textoPeriodo(dias) + "   ·   Generado: " + fechaHora(Date.now()), COL.texto);
    if (p.medico) linea("Para: " + p.medico, COL.texto);

    // Presión
    titulo("Presión arterial");
    if (sp) {
      tarjetas([
        { valor: sp.prom, etiqueta: "Promedio (" + sp.n + ")" },
        { valor: sp.pulso ? String(sp.pulso) : "—", etiqueta: "Pulso promedio" },
        { valor: sp.max.sis + "/" + sp.max.dia, etiqueta: "Más alta · " + fechaCorta(sp.max.t), color: colorNivel[clasPA(sp.max).nivel] },
        { valor: sp.pct + " %", etiqueta: "Sobre la meta", color: sp.pct > 50 ? COL.rojo : COL.navy }
      ]);
      if (sp.nMan && sp.nTar) linea("Promedio mañana: " + sp.manana + " (" + sp.nMan + ")   ·   Tarde/noche: " + sp.tarde + " (" + sp.nTar + ")");
      linea("Más baja: " + sp.min.sis + "/" + sp.min.dia + " (" + fechaHora(sp.min.t) + ")" + (sp.criticas ? "   ·   ⚠ 180/120 o más: " + sp.criticas : "") + (sp.bajas ? "   ·   Bajas: " + sp.bajas : ""), sp.criticas ? COL.rojo : null, !!sp.criticas);
      y += 6; grafica(ctx, M - 10, y, W - 2 * M + 10, 400, opcionesPA(pa, 22, tMin, tMax)); y += 410;
    } else linea("Sin tomas de presión en este período.", COL.texto);

    // Glicemia
    titulo("Glicemia");
    if (sg) {
      var corto = { "En ayunas / antes de comer": "Ayunas", "2 h después de comer": "Post comida", "Al acostarse / al azar": "Otros" };
      var tg = sg.grupos.map(function (g) { return { valor: String(g.prom), etiqueta: corto[g.nombre] + " (" + g.n + ")" }; });
      tg.push({ valor: String(sg.bajas), etiqueta: "Bajas (< 70)", color: sg.bajas ? COL.morado : COL.navy });
      tarjetas(tg);
      sg.grupos.forEach(function (g) { linea(g.nombre + ": rango " + g.min + "–" + g.max + " mg/dL · fuera de meta " + g.fuera + " de " + g.n); });
      if (sg.muyAltas) linea("⚠ Glicemias de 300 o más: " + sg.muyAltas, COL.rojo, true);
      y += 6; grafica(ctx, M - 10, y, W - 2 * M + 10, 400, opcionesGlu(gl, 22, tMin, tMax)); y += 410;
    } else linea("Sin tomas de glicemia en este período.", COL.texto);

    // Exámenes
    titulo("Exámenes");
    if (ex.length) {
      tabla([{ t: "Fecha", w: 0.17 }, { t: "Examen", w: 0.43 }, { t: "Resultado", w: 0.25 }, { t: "Adjunto", w: 0.15 }],
        ex.slice().reverse().map(function (x) { return [fecha(x.t), { t: x.nombre, b: true }, (x.resultado || "—") + (x.unidad ? " " + x.unidad : ""), x.archivos && x.archivos.length ? x.archivos.length + " archivo(s)" : "—"]; }));
    } else linea("Sin exámenes en este período.", COL.texto);

    // Alimentación
    titulo("Alimentación");
    var al = datosAlimentacion(dias);
    if (al) {
      var tl = [{ valor: miles(al.st.prom), etiqueta: "kcal por día (" + al.st.n + ")" }];
      if (al.meta.kcal) tl.push({ valor: miles(al.meta.kcal), etiqueta: "Meta (kcal)" }, { valor: al.st.dentro + " de " + al.st.n, etiqueta: "Días en meta", color: COL.ok });
      tl.push({ valor: al.st.pct.carb + "/" + al.st.pct.prot + "/" + al.st.pct.grasa, etiqueta: "% Carb / Prot / Grasa" });
      tarjetas(tl);
      linea(al.metaTxt);
      if (al.metaDias) linea(al.metaDias);
      if (al.imTxt) linea(al.imTxt);
      if (al.pesoTxt) linea(al.pesoTxt);
      al.top.forEach(function (t) { linea("Aviso: " + t, COL.naranja, true); });
      if (al.labs) linea("Laboratorios con más de 6 meses: actualice sus exámenes.", COL.texto);
    } else linea("Sin registros de alimentación en este período.", COL.texto);

    // Detalle
    var LIM = 30;
    if (pa.length) {
      titulo("Detalle de presión" + (pa.length > LIM ? " (últimas " + LIM + " de " + pa.length + ")" : ""));
      tabla([{ t: "Fecha y hora", w: 0.30 }, { t: "PA", w: 0.13 }, { t: "Pulso", w: 0.09 }, { t: "Estado", w: 0.19 }, { t: "Nota", w: 0.29 }],
        pa.slice(-LIM).reverse().map(function (r) { var c = clasPA(r); return [fechaHora(r.t), { t: r.sis + "/" + r.dia, b: true }, r.pulso || "—", { t: c.texto, color: colorNivel[c.nivel], b: true }, [BRAZOS[r.brazo], r.posicion !== "sentado" ? POSICIONES[r.posicion] : "", r.nota].filter(Boolean).join(" · ") || ""]; }));
    }
    if (gl.length) {
      titulo("Detalle de glicemia" + (gl.length > LIM ? " (últimas " + LIM + " de " + gl.length + ")" : ""));
      var MCORTO = { ayunas: "Ayunas", antes: "Antes de comer", despues: "2 h post comida", dormir: "Al acostarse", azar: "Al azar" };
      tabla([{ t: "Fecha y hora", w: 0.30 }, { t: "mg/dL", w: 0.10 }, { t: "Momento", w: 0.22 }, { t: "Estado", w: 0.19 }, { t: "Nota", w: 0.19 }],
        gl.slice(-LIM).reverse().map(function (r) { var c = clasGlu(r); return [fechaHora(r.t), { t: String(r.valor), b: true }, MCORTO[r.momento] || "", { t: c.texto, color: colorNivel[c.nivel], b: true }, r.nota || ""]; }));
    }

    // Pie
    y += 24;
    ctx.fillStyle = "#F4F6F8"; ctx.fillRect(0, y, W, 230);
    txt("Datos anotados por el paciente en «Mi control de salud». No han sido verificados por la clínica.", M, y + 48, "20px " + F, COL.texto);
    txt("Metas: PA < " + m.paSis + "/" + m.paDia + " · Glicemia ayunas " + m.gluAyMin + "–" + m.gluAyMax + " · 2 h después de comer < " + m.gluPostMax + " mg/dL", M, y + 82, "20px " + F, COL.texto);
    ctx.font = "600 20px " + F;
    txt(recortar(ctx, consentOK() ? textoConsentimiento() + "." : "Sin consentimiento registrado.", W - 2 * M), M, y + 128, ctx.font, COL.navy);
    txt("Autoriza a la clínica y a su médico tratante a recibir esta información, usarla para su atención e", M, y + 160, "20px " + F, COL.texto);
    txt("incorporarla a su expediente. Información confidencial de salud (Ley 81 de 2019 y Ley 68 de 2003).", M, y + 190, "20px " + F, COL.texto);
    return y + 230;
  }
  function generarImagen(dias) {
    var c = document.createElement("canvas");
    c.width = 1080; c.height = 10;
    var alto = dibujarReporte(c.getContext("2d"), dias); // pasada de medición
    c.height = Math.min(Math.ceil(alto), 14000);
    dibujarReporte(c.getContext("2d"), dias);
    return c;
  }

  /* ---------- Logo para el reporte ---------- */
  var logoImg = null, logoPromesa = null;
  function cargarLogo() {
    if (logoPromesa) return logoPromesa;
    logoPromesa = new Promise(function (ok) {
      if (!CFG.logo) return ok(null);
      var img = new Image();
      img.onload = function () { logoImg = img; ok(img); };
      img.onerror = function () { ok(null); };
      img.src = CFG.logo;
    });
    return logoPromesa;
  }

  /* ---------- Enviar ---------- */
  var vistaPrevia = $("[data-preview]"), preparado = null;
  var ayudaCompartir = $("[data-compartir-ayuda]");
  function nombreArchivo(s) { return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 40); }
  function waDestino() { return datos.perfil.whatsapp || WA_CLINICA; }

  $("[data-preparar]").addEventListener("click", function () {
    var btn = this, dias = Number($("[data-periodo]").value), conFotos = $("[data-incluir-fotos]").checked;
    var hay = filtrar(datos.presiones, dias).length + filtrar(datos.glicemias, dias).length + filtrar(datos.examenes, dias).length + filtrar(datos.nutri.comidas, dias).length;
    if (!hay) { mostrarAlerta("aviso", ["No hay registros en el período elegido. Elija un período más largo o anote sus tomas primero."]); return; }
    btn.disabled = true; btn.textContent = "Preparando…";
    var listo = Promise.all([document.fonts && document.fonts.ready ? document.fonts.ready : null, cargarLogo()]);
    listo.then(function () {
      var canvas = generarImagen(dias), texto = resumenTexto(dias);
      var hoy = isoDia(new Date()), base = "resumen-salud-" + nombreArchivo(datos.perfil.nombre) + "-" + hoy;
      var archivosEx = conFotos ? filtrar(datos.examenes, dias).reduce(function (acc, x) {
        (x.archivos || []).forEach(function (a, i) { acc.push({ id: a.id, nombre: "examen-" + x.fecha + "-" + nombreArchivo(x.nombre) + (i ? "-" + (i + 1) : "") + "." + a.tipo }); });
        return acc;
      }, []) : [];
      return Promise.all([
        new Promise(function (ok) { canvas.toBlob(ok, "image/png"); }),
        Promise.all(archivosEx.map(function (a) { return archivoGet(a.id).then(function (v) { return v ? new File([dataURLaBlob(v.url)], a.nombre, { type: v.tipo === "pdf" ? "application/pdf" : "image/jpeg" }) : null; }).catch(function () { return null; }); }))
      ]).then(function (r) {
        var png = new File([r[0]], base + ".png", { type: "image/png" });
        preparado = { texto: texto, png: png, archivos: [png].concat(r[1].filter(Boolean)), url: canvas.toDataURL("image/png") };
        $("[data-preview-img]").src = preparado.url;
        $("[data-preview-texto]").textContent = texto;
        var puede = navigator.canShare && navigator.canShare({ files: preparado.archivos });
        ayudaCompartir.textContent = puede ?
          "«Compartir» abre el menú del teléfono: elija WhatsApp, Gmail, Outlook, Telegram u otra aplicación y luego a su médico. Se enviarán " + preparado.archivos.length + " archivo(s) y el texto." :
          "Este navegador no permite compartir archivos directamente: al compartir o enviar por correo se guardará la imagen en su equipo para que la adjunte.";
        vistaPrevia.hidden = false;
        vistaPrevia.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }).catch(function () {
      mostrarAlerta("critico", ["No se pudo preparar el resumen. Intente de nuevo."]);
    }).then(function () { btn.disabled = false; btn.textContent = "Preparar resumen"; });
  });

  function descargar(url, nombre) {
    var a = document.createElement("a"); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  }
  function abrirWA(texto) {
    var u = "https://wa.me/" + waDestino() + "?text=" + encodeURIComponent(texto);
    var movil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    if (movil) window.location.href = u; else window.open(u, "_blank", "noopener");
  }
  $("[data-compartir]").addEventListener("click", function () {
    if (!preparado) return;
    if (navigator.canShare && navigator.canShare({ files: preparado.archivos })) {
      // El texto va como mensaje junto con la imagen y los adjuntos
      navigator.share({ files: preparado.archivos, text: preparado.texto, title: "Resumen de control en casa" }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        // Algunos teléfonos rechazan varios archivos: intentar solo con la imagen
        navigator.share({ files: [preparado.png], text: preparado.texto }).catch(function () {});
      });
      return;
    }
    descargar(preparado.url, preparado.png.name);
    mostrarAlerta("aviso", ["Se guardó la imagen del resumen en su equipo (" + esc(preparado.png.name) + "). Adjúntela en el mensaje o correo para su médico. También puede usar «Enviar por correo» o «Enviar el texto al WhatsApp de mi médico»."]);
  });
  function textoPlano(t) { return t.replace(/[*_]/g, "").replace(/🔒 /g, ""); }
  $("[data-enviar-correo]").addEventListener("click", function () {
    if (!preparado) return;
    var p = datos.perfil, asunto = "Resumen de control en casa – " + p.nombre + " – CONFIDENCIAL";
    var cuerpo = textoPlano(preparado.texto) + "\n\nSe adjunta la imagen del resumen con gráficas.";
    if (navigator.canShare && navigator.canShare({ files: preparado.archivos })) {
      // Con adjuntos: el paciente elige su aplicación de correo en el menú del teléfono
      if (p.correo && navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(p.correo).catch(function () {});
      mostrarAlerta("aviso", [p.correo ? "Elija su aplicación de correo (Gmail, Outlook…). El correo de su médico, <strong>" + esc(p.correo) + "</strong>, quedó copiado: péguelo en «Para»." : "Elija su aplicación de correo (Gmail, Outlook…) y escriba el correo de su médico en «Para»."]);
      navigator.share({ files: preparado.archivos, title: asunto, text: cuerpo }).catch(function () {});
      return;
    }
    // Sin poder adjuntar automáticamente: se guarda la imagen y se abre el correo con el texto
    descargar(preparado.url, preparado.png.name);
    window.location.href = "mailto:" + encodeURIComponent(p.correo || "") + "?subject=" + encodeURIComponent(asunto) + "&body=" + encodeURIComponent(cuerpo);
    mostrarAlerta("aviso", ["Se abrió su correo con el resumen y se guardó la imagen (" + esc(preparado.png.name) + "). Adjúntela antes de enviar."]);
  });
  $("[data-imprimir]").addEventListener("click", function () {
    if (!preparado) return;
    var img = document.querySelector("[data-imprimir-img]");
    img.onload = function () { window.print(); };
    if (img.src === preparado.url && img.complete) window.print(); else img.src = preparado.url;
  });
  $("[data-enviar-texto]").addEventListener("click", function () { if (preparado) abrirWA(preparado.texto); });
  $("[data-descargar]").addEventListener("click", function () { if (preparado) descargar(preparado.url, preparado.png.name); });
  $("[data-periodo]").addEventListener("change", function () { vistaPrevia.hidden = true; });
  $("[data-incluir-fotos]").addEventListener("change", function () { vistaPrevia.hidden = true; });

  /* ---------- Respaldo ---------- */
  $("[data-exportar]").addEventListener("click", function () {
    archivosTodos().catch(function () { return []; }).then(function (pares) {
      var arch = {}; pares.forEach(function (p) { arch[p[0]] = p[1]; });
      var json = JSON.stringify({ app: "cmla-mi-salud", exportado: new Date().toISOString(), datos: datos, archivos: arch });
      var nombre = "respaldo-mi-salud-" + nombreArchivo(datos.perfil.nombre) + "-" + isoDia(new Date()) + ".json";
      var file = new File([json], nombre, { type: "application/json" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: "Respaldo de Mi control de salud" }).catch(function (err) {
          if (!err || err.name !== "AbortError") { var u = URL.createObjectURL(file); descargar(u, nombre); setTimeout(function () { URL.revokeObjectURL(u); }, 30000); }
        });
      } else {
        var u = URL.createObjectURL(file); descargar(u, nombre); setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
      }
      datos.perfil.ultimoRespaldo = new Date().toISOString(); guardar();
    });
  });
  $("[data-importar]").addEventListener("change", function () {
    var input = this, file = input.files && input.files[0];
    if (!file) return;
    file.text().then(function (t) {
      var j = JSON.parse(t);
      if (!j || j.app !== "cmla-mi-salud" || !j.datos) throw new Error("formato");
      var nuevoDatos = normalizar(j.datos);
      var resumen = nuevoDatos.presiones.length + " tomas de presión, " + nuevoDatos.glicemias.length + " de glicemia, " + nuevoDatos.examenes.length + " exámenes y " + nuevoDatos.nutri.comidas.length + " comidas";
      if (!window.confirm("¿Restaurar el respaldo de " + (nuevoDatos.perfil.nombre || "paciente") + " (" + resumen + ")? Reemplazará los datos actuales de este teléfono.")) return;
      return archivosBorrarTodo().catch(function () {}).then(function () {
        return Promise.all(Object.keys(j.archivos || {}).map(function (k) {
          var a = j.archivos[k];
          return a && typeof a.url === "string" && /^data:(image\/jpeg|application\/pdf);base64,/.test(a.url) ? archivoPut(k, a) : null;
        }));
      }).then(function () {
        datos = nuevoDatos; guardar(); llenarPerfil(); pintarTodo();
        if (!consentOK()) { mostrarBienvenida(); return; }
        mostrarApp(); irA("datos");
        mostrarAlerta("ok", ["Respaldo restaurado: " + resumen + "."]);
      });
    }).catch(function () {
      mostrarAlerta("critico", ["El archivo no es un respaldo válido de «Mi control de salud»."]);
    }).then(function () { input.value = ""; });
  });
  $("[data-retirar]").addEventListener("click", function () {
    if (!window.confirm("Al retirar su consentimiento se borrarán de este teléfono todos sus registros, fotos y datos, y dejará de usar la aplicación.\n\nLa información que ya envió a su médico forma parte de su expediente clínico; para consultarla, corregirla u oponerse a su uso, comuníquese con la clínica.\n\n¿Desea retirar su consentimiento?")) return;
    borrarTodoYRecargar();
  });
  $("[data-retirar-foto]").addEventListener("click", function () {
    var c = datos.perfil.consentimientoFoto;
    if (!c) return;
    if (!window.confirm("¿Retirar el permiso de «Foto del plato»? Ya no se enviarán fotos para estimar calorías. Sus comidas anotadas no se borran; si quiere volver a usar la foto, se le pedirá el permiso otra vez.")) return;
    delete datos.perfil.consentimientoFoto;
    if (!guardar()) { datos.perfil.consentimientoFoto = c; return; }
    llenarPerfil();
    mostrarAlerta("ok", ["Permiso de «Foto del plato» retirado."]);
  });
  $("[data-borrar-todo]").addEventListener("click", function () {
    if (!window.confirm("¿Borrar TODOS sus datos de este teléfono? Se perderán sus registros y fotos. Esta acción no se puede deshacer.")) return;
    if (!window.confirm("Confirme otra vez: ¿borrar todo?")) return;
    borrarTodoYRecargar();
  });
  function borrarTodoYRecargar() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    archivosBorrarTodo().catch(function () {}).then(function () { window.location.reload(); });
  }

  /* ---------- Instalación (Android/Chrome) ---------- */
  var eventoInstalar = null, btnInstalar = $("[data-instalar]");
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); eventoInstalar = e; btnInstalar.hidden = false; });
  btnInstalar.addEventListener("click", function () { if (!eventoInstalar) return; eventoInstalar.prompt(); eventoInstalar = null; btnInstalar.hidden = true; });
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(function () {}); });
  }

  /* ---------- Inicio ---------- */
  [formPA, formGlu, formEx].forEach(ponerAhora);
  if (!almacenOK) { $("[data-sin-almacen]").hidden = false; return; }
  llenarPerfil();
  pintarTodo();
  if (consentOK() && datos.perfil.nombre) mostrarApp(); else mostrarBienvenida();

  // Recordatorio de respaldo: si hay datos y pasó más de un mes
  var ult = datos.perfil.ultimoRespaldo ? new Date(datos.perfil.ultimoRespaldo).getTime() : 0;
  var total = datos.presiones.length + datos.glicemias.length + datos.examenes.length + datos.nutri.comidas.length;
  if (consentOK() && total >= 10 && Date.now() - ult > 30 * DIA) {
    mostrarAlerta("aviso", ["Le recomendamos <strong>crear un respaldo</strong> de sus datos (pestaña «Mis datos»). Si cambia o pierde el teléfono, podrá recuperarlos."]);
  }
})();
