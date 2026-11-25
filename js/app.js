/* =========================================================
   UN PLAN
   app.js
   ========================================================= */

const CONFIG = {

    // Momento en que se puede abrir el regalo (hora de España).
    fechaApertura: "2026-12-10T19:00:00+01:00",

    // Datos del plan, cifrados con la palabra secreta.
    archivoSorpresa: "./data/sorpresa.json",

    storage: {
        llave: "plan_llave",
        checklist: "plan_checklist",
        pistasVistas: "plan_pistasVistas",
        simular: "plan_simularApertura"
    },

    /*
     * Una pista cada miércoles a las 19:00.
     * El texto va en base64 para que no se lea de un
     * vistazo en el código fuente antes de tiempo.
     */
    pistas: [
        { fecha: "2026-11-04T19:00:00+01:00", icono: "📸", texto: "UHJpbWVyYSBwaXN0YTogaGF6IGh1ZWNvIGVuIGVsIG3Ds3ZpbC4gVmFzIGEgaGFjZXIgbXVjaGFzIGZvdG9zLg==" },
        { fecha: "2026-11-11T19:00:00+01:00", icono: "🧳", juego: "maleta", texto: "wqFNYWxldGEgbGlzdGEhIEFsZ28gY8OzbW9kbyBwYXJhIGVsIGTDrWEgeSBhbGdvIGJvbml0byBwYXJhIHVuYSBjZW5hIGVzcGVjaWFsLg==" },
        { fecha: "2026-11-18T19:00:00+01:00", icono: "⛵", juego: "barco", texto: "SGFyw6EgZnLDrW8geSBoYWJyw6EgdW4gcsOtbyBxdWUgY3J1emFyZW1vcyBtw6FzIGRlIHVuYSB2ZXouIEdvcnJvIGJsYW5jbywgc8OtLiBCaWtpbmksIG5vLg==" },
        { fecha: "2026-11-25T19:00:00+01:00", icono: "🍷", juego: "trileros", texto: "RWwgdmlhamUgaW5jbHV5ZSB2aW5vLiBNdWNobyB2aW5vLiBUdSDDum5pY2EgbWlzacOzbjogZWxlZ2lyIGxhIG1lam9yIHV2YS4=" },
        { fecha: "2026-12-02T19:00:00+01:00", icono: "🎨", juego: "examen", texto: "SGFicsOhIGFydGUuIERlbCBxdWUgc2FsZSBlbiBsb3MgbGlicm9zIGRlbCBjb2xlLg==", extra: "VmVyZW1vcyBvYnJhcyBkZSBhcnRpc3RhcyBjb24gbm9tYnJlIGRlIFRvcnR1Z2EgTmluamEuIPCfkKI=" },
        { fecha: "2026-12-09T19:00:00+01:00", icono: "🪜", juego: "escalera", texto: "SGFicsOhIGVzY2Fsb25lcy4gTXVjaG9zLiBQZXJvIGxhcyB2aXN0YXMgbG8gY29tcGVuc2FuLiBZIGFycmliYSwgbGEgcGFsYWJyYSBzZWNyZXRhOiBUQUtPWUFLSS4gR3XDoXJkYWxhIHBhcmEgbWHDsWFuYS4=" }
    ]
};


/*
 * Nuestro año en viajes: se repasan en el regalo antes de la
 * palabra secreta. "nota" es opcional (frase a mano debajo).
 */
const RECUERDOS = [
    { foto: "assets/recuerdos/1-oropesa.jpg", lugar: "Oropesa del Mar", zona: "Castellón", sello: "OROPESA", nota: "" },
    { foto: "assets/recuerdos/2-denia.jpg", lugar: "Dénia", zona: "Alicante", sello: "DÉNIA", nota: "" },
    { foto: "assets/recuerdos/3-ourense.jpg", lugar: "Ourense", zona: "Galicia", sello: "OURENSE", nota: "" },
    { foto: "assets/recuerdos/4-santander.jpg", lugar: "Santander", zona: "Cantabria", sello: "SANTANDER", nota: "" }
];

const ANIO_RECUERDOS = 2026;


/*
 * Diferencia entre la hora del servidor y la del móvil.
 * Así adelantar el reloj del móvil no abre el regalo.
 */
let desfaseReloj = 0;

function ahora() {
    return new Date(Date.now() + desfaseReloj);
}

async function sincronizarHora(intento = 1) {

    // Si la red tarda, no hacemos esperar más de 2,5 s
    const control =
        new AbortController();

    const limite =
        setTimeout(() => control.abort(), 2500);

    try {

        const respuesta =
            await fetch(`./version.json?h=${Date.now()}`, {
                cache: "no-store",
                signal: control.signal
            });

        aplicarHoraServidor(respuesta);

    } catch (error) {

        // Un reintento (p. ej. si se cortó al activarse el modo sin conexión)
        if (intento < 2) {
            clearTimeout(limite);
            await new Promise(resolver => setTimeout(resolver, 300));
            return sincronizarHora(intento + 1);
        }
        // Sin conexión: usamos la hora del dispositivo.

    } finally {
        clearTimeout(limite);
    }
}


/*
 * La cabecera Date de cualquier respuesta del servidor dice la
 * hora de verdad (aunque el móvil esté adelantado).
 */
function aplicarHoraServidor(respuesta) {

    const fechaServidor =
        new Date(respuesta?.headers?.get("Date") || "");

    if (!Number.isNaN(fechaServidor.getTime())) {
        desfaseReloj = fechaServidor.getTime() - Date.now();
    }
}


function leerDato(tipo, clave) {
    try {
        return window[tipo].getItem(clave);
    } catch (error) {
        return null;
    }
}

function guardarDato(tipo, clave, valor) {
    try {
        window[tipo].setItem(clave, valor);
    } catch (error) {
        // Sin almacenamiento: seguimos sin guardar
    }
}

function borrarDato(tipo, clave) {
    try {
        window[tipo].removeItem(clave);
    } catch (error) {
        // Nada que borrar
    }
}


let datosViaje = null;
let restaurantesCompletos = [];
let filtroRestauranteActual = "todos";
let intervaloCuentaAtras = null;


/* =========================================================
   INICIO
   ========================================================= */

document.addEventListener("DOMContentLoaded", iniciarApp);


/* =========================================================
   ACTUALIZACIÓN AUTOMÁTICA
   Al abrir la web (o volver a ella desde segundo plano) se
   mira si hay una versión más nueva publicada; si la hay, se
   recarga una sola vez. Nunca con el regalo abierto.
   La versión la pone tools/nueva-version.mjs.
   ========================================================= */

const VERSION_WEB = "20261125162240";

async function comprobarVersionNueva() {

    // Con el regalo abierto no tocamos nada
    if (document.getElementById("gift-modal") || !navigator.onLine) {
        return;
    }

    try {

        const respuesta =
            await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });

        if (!respuesta.ok) {
            return;
        }

        aplicarHoraServidor(respuesta);

        // Con la hora buena, la tarjeta "Hoy" se pone al día
        if (datosViaje && typeof renderizarHoy === "function") {
            renderizarHoy();
        }

        const { v } =
            await respuesta.json();

        if (!v || v === VERSION_WEB) {
            return;
        }

        // Una sola recarga por versión, para no entrar en bucle
        const marca =
            `plan_recargado_${v}`;

        if (leerDato("sessionStorage", marca)) {
            return;
        }

        guardarDato("sessionStorage", marca, "1");

        // Que el service worker también se ponga al día
        try {
            const registro = await navigator.serviceWorker?.getRegistration();
            await registro?.update();
        } catch (error) {
            // No pasa nada
        }

        window.location.reload();

    } catch (error) {
        // Sin conexión o error de red: seguimos con lo que hay
    }
}

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
        comprobarVersionNueva();
    }
});

window.addEventListener("pageshow", event => {
    // Volver a la app anclada desde segundo plano
    if (event.persisted) {
        comprobarVersionNueva();
    }
});


/*
 * En la app de la pantalla de inicio, la zona de la hora es
 * transparente: cuando se baja por la página, le ponemos fondo
 * para que el contenido no pase por debajo de la hora.
 */
function marcarBajado() {
    document.body?.classList.toggle("bajado", window.scrollY > 40);
}

window.addEventListener("scroll", marcarBajado, { passive: true });

async function iniciarApp() {

    comprobarVersionNueva();

    configurarEventosGlobales();

    registrarServiceWorker();

    const parametros =
        new URLSearchParams(
            window.location.search
        );

    const modoDev =
        parametros.get("dev") === "true";

    if (modoDev) {

        console.log(
            "🔧 MODO DESARROLLADOR ACTIVADO"
        );

        guardarDato("sessionStorage", 
            CONFIG.storage.simular,
            "true"
        );

        // Olvidamos la llave para probar la sorpresa desde cero.
        borrarDato("localStorage", 
            CONFIG.storage.llave
        );
    }

    /*
     * Si ya abrió el regalo en este móvil, la llave está
     * guardada y entramos directamente al plan.
     */
    const abierto =
        await abrirConLlaveGuardada();

    if (abierto) {
        return;
    }

    // No había llave (o no sirvió): ahora sí, pantalla de espera
    document.documentElement.classList.remove("con-llave");

    await sincronizarHora();

    mostrarPantallaSorpresa();

    renderizarPistas();

    iniciarCuentaAtras();
}


/* =========================================================
   EVENTOS GLOBALES
   ========================================================= */

function configurarEventosGlobales() {

    document.addEventListener(
        "keydown",
        manejarTeclasDesarrollo
    );

    const botonAbrirRegalo =
        document.getElementById("open-gift");

    if (botonAbrirRegalo) {
        botonAbrirRegalo.addEventListener(
            "click",
            abrirRegalo
        );
    }

    const enlacesNavegacion =
        document.querySelectorAll(
            ".main-nav a"
        );

    enlacesNavegacion.forEach(enlace => {

        enlace.addEventListener(
            "click",
            manejarNavegacion
        );

    });
}


/* =========================================================
   MODO DESARROLLO
   ========================================================= */

function manejarTeclasDesarrollo(event) {

    /*
     * Ctrl + Shift + G
     * Simula que hoy es el cumpleaños.
     */
    if (
        event.ctrlKey &&
        event.shiftKey &&
        event.key.toLowerCase() === "g"
    ) {

        event.preventDefault();

        console.log(
            "🎂 Modo cumpleaños activado"
        );

        guardarDato("sessionStorage", 
            CONFIG.storage.simular,
            "true"
        );

        activarModoCumpleanos();
    }


    /*
     * Ctrl + Shift + R
     * Reinicia completamente la sorpresa.
     */
    if (
        event.ctrlKey &&
        event.shiftKey &&
        event.key.toLowerCase() === "r"
    ) {

        event.preventDefault();

        console.log(
            "🔄 Reiniciando regalo"
        );

        borrarDato("localStorage", 
            CONFIG.storage.llave
        );

        borrarDato("localStorage", 
            CONFIG.storage.checklist
        );

        borrarDato("localStorage", 
            CONFIG.storage.pistasVistas
        );

        borrarDato("sessionStorage", 
            CONFIG.storage.simular
        );

        window.location.reload();
    }
}


/* =========================================================
   ESTADO DEL VIAJE
   ========================================================= */

function comprobarViajeDesbloqueado() {

    return Boolean(
        leerDato("localStorage", 
            CONFIG.storage.llave
        )
    );
}


/* =========================================================
   PANTALLA DE ESPERA
   ========================================================= */

function mostrarPantallaSorpresa() {


    document.body.classList.remove(
        "viaje-desbloqueado"
    );

    const waitingScreen =
        document.getElementById(
            "waiting-screen"
        );

    const content =
        document.getElementById(
            "content"
        );

    const loading =
        document.getElementById(
            "loading"
        );

    if (waitingScreen) {
        waitingScreen.hidden = false;
    }

    if (content) {
        content.hidden = true;
    }

    if (loading) {
        loading.hidden = true;
    }

    ocultarNavegacion();

    actualizarHeroEspera();

    comprobarFechaReal();
}


/* =========================================================
   HERO - ESPERA
   ========================================================= */

function actualizarHeroEspera() {

    const eyebrow =
        document.querySelector(
            ".hero-eyebrow"
        );

    const titulo =
        document.querySelector(
            ".hero-title"
        );

    const subtitulo =
        document.querySelector(
            ".hero-subtitle"
        );

    if (eyebrow) {
        eyebrow.textContent =
            "🎁 Tic tac, justiciera";
    }

    if (titulo) {
        titulo.textContent =
            "Hay un plan esperándote";
    }

    if (subtitulo) {
        subtitulo.textContent =
            "Se abre el 10 de diciembre a las 19:00";
    }

    const boton =
        document.getElementById(
            "open-gift"
        );

    if (boton) {
        boton.hidden = true;
    }
}


/* =========================================================
   CUENTA ATRÁS
   ========================================================= */

function iniciarCuentaAtras() {

    actualizarCuentaAtras();

    if (intervaloCuentaAtras) {
        clearInterval(
            intervaloCuentaAtras
        );
    }

    intervaloCuentaAtras =
        setInterval(
            actualizarCuentaAtras,
            1000
        );
}


function actualizarCuentaAtras() {

    const simulandoApertura =
        leerDato("sessionStorage", 
            CONFIG.storage.simular
        ) === "true";

    if (simulandoApertura) {

        activarModoCumpleanos();
        return;
    }

    const diferencia =
        new Date(CONFIG.fechaApertura) - ahora();

    if (diferencia <= 0) {

        activarModoCumpleanos();
        return;
    }

    const dias =
        Math.floor(diferencia / 86400000);

    const horas =
        Math.floor((diferencia / 3600000) % 24);

    const minutos =
        Math.floor((diferencia / 60000) % 60);

    const segundos =
        Math.floor((diferencia / 1000) % 60);

    actualizarElemento("countdown-days", formatearNumero(dias));
    actualizarElemento("countdown-hours", formatearNumero(horas));
    actualizarElemento("countdown-minutes", formatearNumero(minutos));
    actualizarElemento("countdown-seconds", formatearNumero(segundos));

    document.getElementById("countdown")?.classList.add("listo");

    refrescarPistasSiToca();
}


/*
 * Si se desbloquea una pista (o cambia el día) con la web
 * abierta, las volvemos a pintar sin tener que recargar.
 */
let estadoPistas = "";

function refrescarPistasSiToca() {

    const momento =
        ahora();

    const disponibles =
        CONFIG.pistas.filter(pista => momento >= new Date(pista.fecha)).length;

    const dia =
        momento.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

    const estado =
        `${disponibles}|${dia}`;

    if (estadoPistas && estado !== estadoPistas) {
        renderizarPistas();
    }

    estadoPistas = estado;
}


function actualizarElemento(
    id,
    valor
) {

    const elemento =
        document.getElementById(id);

    if (!elemento || elemento.textContent.trim() === String(valor)) {
        return;
    }

    elemento.textContent =
        valor;

    // Pequeño "tic" visual cada vez que cambia el número.
    elemento.classList.remove("tick");
    void elemento.offsetWidth;
    elemento.classList.add("tick");
}


function formatearNumero(numero) {

    return String(numero)
        .padStart(2, "0");
}


/* =========================================================
   CUMPLEAÑOS
   ========================================================= */

function comprobarFechaReal() {

    if (ahora() >= new Date(CONFIG.fechaApertura)) {
        activarModoCumpleanos();
    }
}


let modoCumpleanosActivo = false;

function activarModoCumpleanos() {

    if (modoCumpleanosActivo) {
        return;
    }

    /*
     * Si el viaje ya está desbloqueado, el hero muestra
     * el destino: no volvemos a la pantalla del regalo.
     */
    if (
        document.body.classList.contains(
            "viaje-desbloqueado"
        )
    ) {

        if (intervaloCuentaAtras) {
            clearInterval(intervaloCuentaAtras);
            intervaloCuentaAtras = null;
        }

        return;
    }

    const waitingScreen =
        document.getElementById(
            "waiting-screen"
        );

    const eyebrow =
        document.querySelector(
            ".hero-eyebrow"
        );

    const titulo =
        document.querySelector(
            ".hero-title"
        );

    const subtitulo =
        document.querySelector(
            ".hero-subtitle"
        );

    if (waitingScreen) {
        waitingScreen.hidden = false;
    }

    if (eyebrow) {
        eyebrow.textContent =
            "🎂 Ya es la hora";
    }

    if (titulo) {
        titulo.textContent =
            "Felices 30";
    }

    if (subtitulo) {
        subtitulo.textContent =
            "Tu regalo te está esperando";
    }

    const boton =
        document.getElementById(
            "open-gift"
        );

    if (boton) {

        boton.hidden = false;

        boton.textContent =
            "🎁 Abrir mi regalo";

        /*
         * Añadimos una pequeña animación
         * si existe en CSS.
         */
        boton.classList.add(
            "gift-ready"
        );
    }

    // ¿Estaba la cuenta atrás en marcha delante de ella? Entonces lo celebramos
    const enDirecto =
        document.getElementById("countdown")?.classList.contains("listo") &&
        !document.getElementById("countdown")?.hidden;

    modoCumpleanosActivo = true;

    actualizarCuentaAtrasCumpleanos();

    document.body.classList.add("modo-apertura");

    if (enDirecto) {

        const contenidoHero =
            document.querySelector(".hero-content");

        contenidoHero?.classList.remove("reaparece");
        void contenidoHero?.offsetWidth;
        contenidoHero?.classList.add("reaparece");

        lanzarConfeti();
    }

    // A esta hora ya se ven todas las pistas.
    renderizarPistas();

    // Descargamos ya el regalo (cifrado): así se abre al instante
    // y queda guardado aunque luego falle la conexión.
    fetch(CONFIG.archivoSorpresa, { cache: "no-cache" }).catch(() => {});

    if (intervaloCuentaAtras) {

        clearInterval(
            intervaloCuentaAtras
        );

        intervaloCuentaAtras = null;
    }
}


function actualizarCuentaAtrasCumpleanos() {

    /*
     * El día del cumpleaños la cuenta atrás ya ha
     * terminado: en lugar de cuatro "00" la ocultamos
     * y el protagonista es el botón del regalo.
     */
    const countdown =
        document.getElementById(
            "countdown"
        );

    if (countdown) {
        countdown.hidden = true;
    }

    actualizarElemento(
        "countdown-days",
        "00"
    );

    actualizarElemento(
        "countdown-hours",
        "00"
    );

    actualizarElemento(
        "countdown-minutes",
        "00"
    );

    actualizarElemento(
        "countdown-seconds",
        "00"
    );
}


/* =========================================================
   PISTAS SEMANALES
   ========================================================= */

function obtenerPistasVistas() {

    try {
        return JSON.parse(
            leerDato("localStorage", CONFIG.storage.pistasVistas) || "[]"
        );
    } catch (error) {
        return [];
    }
}


function guardarPistaVista(indice) {

    const vistas =
        new Set(obtenerPistasVistas());

    vistas.add(indice);

    try {
        guardarDato("localStorage", 
            CONFIG.storage.pistasVistas,
            JSON.stringify([...vistas])
        );
    } catch (error) {
        // Sin almacenamiento: la carta se vuelve a tapar al recargar.
    }
}


function textoCuandoAbre(fecha) {

    const opciones = {
        timeZone: "Europe/Madrid"
    };

    const dia = fecha.toLocaleDateString("es-ES", {
        ...opciones,
        weekday: "long",
        day: "numeric",
        month: "short"
    }).replace(".", "");

    return `${dia} · 19:00`;
}


function textoCuantoFalta(fecha) {

    /*
     * Contamos días de calendario en hora de España:
     * "hoy", "mañana" o "en N días".
     */
    const diaEnEspana = momento => {

        const [anio, mes, dia] =
            momento
                .toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" })
                .split("-")
                .map(Number);

        return Date.UTC(anio, mes - 1, dia);
    };

    const dias =
        Math.round((diaEnEspana(fecha) - diaEnEspana(ahora())) / 86400000);

    if (dias <= 0) {
        return "hoy a las 19:00";
    }

    if (dias === 1) {
        return "mañana";
    }

    return `en ${dias} días`;
}


/*
 * Reduce la letra de la pista hasta que quepa en su carta
 * (en móviles pequeños las cartas son estrechas).
 */
function ajustarTextoPista(sobre) {

    const carta =
        sobre.querySelector(".sobre-carta");

    const texto =
        carta?.querySelector(".sobre-carta-texto");

    if (!carta || !texto) {
        return;
    }

    texto.style.fontSize = "";

    let tamano =
        parseFloat(getComputedStyle(texto).fontSize);

    while (carta.scrollHeight > carta.clientHeight + 1 && tamano > 10) {
        tamano -= 0.5;
        texto.style.fontSize = `${tamano}px`;
    }
}

window.addEventListener("resize", () =>
    document
        .querySelectorAll("button.sobre.abierto, button.sobre.abriendo")
        .forEach(ajustarTextoPista)
);


function renderizarPistas() {

    const seccion =
        document.getElementById("pistas");

    const lista =
        document.getElementById("pistas-lista");

    if (!seccion || !lista || comprobarViajeDesbloqueado()) {
        return;
    }

    const momento =
        ahora();

    const simulando =
        leerDato("sessionStorage", CONFIG.storage.simular) === "true";

    const vistas =
        obtenerPistasVistas();

    let siguienteMarcada =
        false;

    let abiertas =
        0;

    // Las capas del sobre, comunes a todos
    const capas = `
        <span class="sobre-fondo" aria-hidden="true"></span>
        <span class="sobre-bolsillo" aria-hidden="true"></span>
        <span class="sobre-sombra" aria-hidden="true"></span>
        <span class="sobre-solapa" aria-hidden="true"></span>
    `;

    lista.innerHTML =
        CONFIG.pistas
            .map((pista, indice) => {

                const fecha =
                    new Date(pista.fecha);

                const numero =
                    indice + 1;

                const disponible =
                    simulando || momento >= fecha;

                // ---------- Sobre cerrado con fecha ----------
                if (!disponible) {

                    const esSiguiente =
                        !siguienteMarcada;

                    siguienteMarcada = true;

                    return `
                        <li class="pista">
                            <div class="sobre bloqueado${esSiguiente ? " siguiente" : ""}">
                                ${capas}
                                <span class="sobre-sello" aria-hidden="true">🔒</span>
                                <span class="sobre-pie">
                                    <span class="sobre-numero">Pista nº ${numero}</span>
                                    <span class="sobre-fecha">${escaparHTML(textoCuandoAbre(fecha))}</span>
                                    ${
                                        esSiguiente
                                            ? `<span class="sobre-falta">${escaparHTML(textoCuantoFalta(fecha))}</span>`
                                            : ""
                                    }
                                </span>
                            </div>
                        </li>
                    `;
                }

                abiertas++;

                const abierta =
                    vistas.includes(indice);

                // ---------- Sobre disponible ----------
                return `
                    <li class="pista">
                        <button
                            type="button"
                            class="sobre${abierta ? " abierto" : " nuevo"}"
                            data-pista="${indice}"
                            aria-expanded="${abierta}"
                            aria-label="Pista ${numero}"
                        >
                            <span class="sobre-fondo" aria-hidden="true"></span>

                            <span class="sobre-carta">
                                <span class="sobre-carta-etiqueta">Pista nº ${numero}</span>
                                <span class="sobre-carta-icono" aria-hidden="true">${pista.icono}</span>
                                <span class="sobre-carta-texto">${escaparHTML(textoDeBase64(pista.texto))}${pista.extra ? `<span class="sobre-carta-extra"><span>Pista extra</span>${escaparHTML(textoDeBase64(pista.extra))}</span>` : ""}</span>
                            </span>

                            <span class="sobre-bolsillo" aria-hidden="true"></span>
                            <span class="sobre-sombra" aria-hidden="true"></span>
                            <span class="sobre-solapa" aria-hidden="true"></span>
                            <span class="sobre-sello" aria-hidden="true">✦</span>

                            <span class="sobre-pie" aria-hidden="true">
                                <span class="sobre-numero">Pista nº ${numero}</span>
                                <span class="sobre-instruccion">${pista.juego && !abierta ? "Toca para jugar" : "Toca para abrir"}</span>
                            </span>

                            ${abierta ? "" : `<span class="sobre-nueva">Nueva</span>`}
                        </button>
                    </li>
                `;
            })
            .join("");


    const contador =
        document.getElementById("pistas-contador");

    if (contador) {
        contador.textContent =
            `${abiertas} de ${CONFIG.pistas.length}`;
    }

    seccion.hidden = false;

    const enlaceBajar =
        document.querySelector("[data-hero-scroll]");

    if (enlaceBajar) {
        enlaceBajar.hidden = false;
    }


    // El cuadro del examen, descargado antes de abrir el juego
    if (lista.querySelector('button.sobre.nuevo[data-pista="4"]')) {
        new Image().src = EXAMEN_ARTE.imagen;
        new Image().src = EXAMEN_ARTE.copia;
    }

    // Las que ya estaban abiertas: texto ajustado a su tarjeta
    lista
        .querySelectorAll("button.sobre.abierto")
        .forEach(ajustarTextoPista);

    const reducir =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    lista
        .querySelectorAll("button.sobre")
        .forEach(sobre => {

            sobre.addEventListener("click", () => {

                // Una vez abierto, se queda abierto
                if (sobre.classList.contains("abierto") || sobre.classList.contains("abriendo")) {
                    return;
                }

                const pista =
                    CONFIG.pistas[Number(sobre.dataset.pista)];

                // Algunas pistas se ganan jugando antes de abrir el sobre
                if (pista?.juego) {
                    abrirJuegoPista(sobre, pista.juego);
                    return;
                }

                abrirSobre(sobre);
            });
        });
}


function abrirSobre(sobre) {

    if (!sobre || sobre.classList.contains("abierto") || sobre.classList.contains("abriendo")) {
        return;
    }

    const reducir =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    sobre.classList.remove("nuevo");
    sobre.querySelector(".sobre-nueva")?.remove();
    sobre.setAttribute("aria-expanded", "true");

    const instruccion =
        sobre.querySelector(".sobre-instruccion");

    if (instruccion) {
        instruccion.textContent = "Toca para abrir";
    }

    guardarPistaVista(Number(sobre.dataset.pista));

    if (reducir) {
        sobre.classList.add("abierto");
        ajustarTextoPista(sobre);
        return;
    }

    sobre.classList.add("abriendo");

    ajustarTextoPista(sobre);

    setTimeout(() => {
        sobre.classList.remove("abriendo");
        sobre.classList.add("abierto");
    }, 1700);
}


/* =========================================================
   MINIJUEGOS DE LAS PISTAS
   Cada pista con "juego" se gana antes de abrir su sobre.
   Todos comparten la misma ventana; al ganar, la ventana se
   va y el sobre se abre solo (y ya queda abierto siempre).
   ========================================================= */

function abrirJuegoPista(sobre, tipo) {

    const juego =
        JUEGOS_PISTAS[tipo];

    if (!juego || document.getElementById("juego-modal")) {
        return;
    }

    const reducir =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let terminado = false;
    const temporizadores = [];

    const esperar = (ms, fn) => {
        temporizadores.push(setTimeout(fn, reducir ? 0 : ms));
    };

    const modal =
        document.createElement("div");

    modal.id = "juego-modal";
    modal.className = `juego-modal juego-${tipo}`;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", juego.titulo);

    modal.innerHTML = `
        <div class="juego-velo" data-juego-cerrar></div>

        <div class="juego-cuadro">
            <button type="button" class="juego-x" data-juego-cerrar aria-label="Cerrar">×</button>

            <p class="juego-etiqueta">Pista nº ${Number(sobre.dataset.pista) + 1}</p>
            <h3 class="juego-titulo">${escaparHTML(juego.titulo)}</h3>
            <p class="juego-sub">${escaparHTML(juego.sub)}</p>

            <div class="juego-zona" data-juego-zona></div>
        </div>
    `;

    document.body.appendChild(modal);
    document.body.classList.add("juego-abierto");

    requestAnimationFrame(() => modal.classList.add("visible"));


    function cerrar(despues) {
        document.removeEventListener("keydown", alPulsarTecla);
        temporizadores.forEach(clearTimeout);
        modal.classList.remove("visible");
        modal.classList.add("saliendo");
        setTimeout(() => {
            modal.remove();
            document.body.classList.remove("juego-abierto");
            despues?.();
        }, reducir ? 0 : 520);
    }


    function alPulsarTecla(evento) {
        if (evento.key === "Escape" && !terminado) {
            cerrar();
        }
    }

    document.addEventListener("keydown", alPulsarTecla);

    modal
        .querySelectorAll("[data-juego-cerrar]")
        .forEach(boton => boton.addEventListener("click", () => {
            if (!terminado) {
                cerrar();
            }
        }));


    const api = {

        modal,
        reducir,
        esperar,

        decir(texto, tipo) {
            const mensaje = modal.querySelector("[data-juego-mensaje]");
            if (!mensaje) {
                return;
            }
            mensaje.classList.remove("bien", "mal", "cambia");
            void mensaje.offsetWidth;
            mensaje.textContent = texto;
            mensaje.classList.add("cambia");
            if (tipo) {
                mensaje.classList.add(tipo);
            }
        },

        // Ya no se puede cerrar a medias (ni perder lo ganado)
        bloquear() {
            terminado = true;
            modal.querySelector(".juego-x").hidden = true;
        },

        // Confeti, la ventana se va y se abre el sobre
        ganar({ espera = 2600, confeti = 900 } = {}) {

            api.bloquear();

            esperar(confeti, () => {
                if (!reducir) {
                    lanzarConfeti();
                }
            });

            if (espera !== null) {
                esperar(espera, api.abrirSobre);
            }
        },

        abrirSobre() {
            cerrar(() => {
                sobre.scrollIntoView?.({ block: "center", behavior: reducir ? "auto" : "smooth" });
                setTimeout(() => abrirSobre(sobre), reducir ? 0 : 450);
            });
        }
    };

    juego.montar(modal.querySelector("[data-juego-zona]"), api);
}


/* ---------------------------------------------------------
   Pista 2 · Haz la maleta
   --------------------------------------------------------- */

const JUEGO_MALETA = [
    { icono: "🦆", nombre: "Flotador de patito", va: false, mensaje: "¿Dónde crees que vamos?" },
    { icono: "👟", nombre: "Zapatillas cómodas", va: true, mensaje: "Imprescindibles." },
    { icono: "gorro", nombre: "Tu gorro blanco", va: "puesto", mensaje: "🤍 Ese no se mete: irá puesto. ¿Por qué? La semana que viene 😉" },
    { icono: "👗", nombre: "Vestido bonito", va: true, mensaje: "Para una noche especial…" },
    { icono: "👠", nombre: "Tacones de 12 cm", va: false, mensaje: "Ni de broma, vas a necesitar los pies." },
    { icono: "🧸", nombre: "Peluche", va: false, mensaje: "Me tienes a mí." },
    { icono: "📸", nombre: "Cámara", va: true, mensaje: "Ya te lo dije en la pista 1 😉" },
    { icono: "🍳", nombre: "Sartén", va: false, mensaje: "Esta vez no cocinas tú." }
];

// Su gorro blanco de pelo (no hay emoji de gorro de lana)
const ICONO_GORRO = `
    <svg class="icono-gorro" viewBox="0 0 48 48" aria-hidden="true">
        <defs>
            <filter id="pelo-gorro" x="-20%" y="-20%" width="140%" height="140%">
                <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" result="ruido"/>
                <feDisplacementMap in="SourceGraphic" in2="ruido" scale="2.6"/>
            </filter>
        </defs>
        <g filter="url(#pelo-gorro)">
            <path d="M9 33 C9 17 16 11 24 11 C32 11 39 17 39 33 Z" fill="#fbf8f3" stroke="#cfc6ba" stroke-width="1.4"/>
            <rect x="7" y="31" width="34" height="9" rx="4.5" fill="#f3eee6" stroke="#cfc6ba" stroke-width="1.4"/>
            <circle cx="24" cy="9" r="6.5" fill="#ffffff" stroke="#cfc6ba" stroke-width="1.4"/>
        </g>
        <path d="M15 26 q2 -6 6 -9" fill="none" stroke="#e6dfd4" stroke-width="1.6" stroke-linecap="round"/>
    </svg>
`;


function iconoObjeto(objeto) {
    return objeto.icono === "gorro" ? ICONO_GORRO : objeto.icono;
}


function montarMaleta(zona, api) {

    const necesarios =
        JUEGO_MALETA.filter(objeto => objeto.va === true).length;

    let metidos = 0;

    zona.innerHTML = `
        <div class="maleta" data-maleta aria-hidden="true">
            <div class="maleta-tapa">
                <span class="maleta-tapa-dentro"></span>
                <span class="maleta-tapa-fuera">
                    <span class="maleta-correa"></span>
                    <span class="maleta-correa"></span>
                    <span class="maleta-cierre"></span>
                </span>
            </div>
            <span class="maleta-asa"></span>
            <div class="maleta-base">
                <div class="maleta-hueco">
                    ${Array.from({ length: necesarios }, () => `<span class="maleta-sitio"></span>`).join("")}
                </div>
                <div class="maleta-frente">
                    <span class="maleta-correa"></span>
                    <span class="maleta-correa"></span>
                </div>
            </div>
        </div>

        <p class="juego-mensaje" data-juego-mensaje aria-live="polite">Toca cada cosa para meterla</p>

        <div class="maleta-objetos">
            ${JUEGO_MALETA.map((objeto, i) => `
                <button type="button" class="maleta-objeto" data-objeto="${i}" aria-label="${escaparAtributo(objeto.nombre)}">
                    <span class="maleta-objeto-icono" aria-hidden="true">${iconoObjeto(objeto)}</span>
                    <span class="maleta-objeto-nombre">${escaparHTML(objeto.nombre)}</span>
                </button>
            `).join("")}
        </div>

        <p class="juego-progreso" data-maleta-progreso>0 de ${necesarios} en la maleta</p>
    `;

    const maleta = zona.querySelector("[data-maleta]");
    const sitios = [...zona.querySelectorAll(".maleta-sitio")];
    const progreso = zona.querySelector("[data-maleta-progreso]");
    const botones = [...zona.querySelectorAll(".maleta-objeto")];


    function lanzarALaMaleta(boton, sitio, icono) {

        const origen = boton.querySelector(".maleta-objeto-icono").getBoundingClientRect();
        const destino = sitio.getBoundingClientRect();

        const pasa = () => {
            sitio.textContent = icono;
            sitio.classList.add("lleno");
        };

        if (api.reducir || !document.body.animate) {
            pasa();
            return Promise.resolve();
        }

        const vuela = document.createElement("span");
        vuela.className = "maleta-volando";
        vuela.textContent = icono;
        vuela.style.left = `${origen.left + origen.width / 2}px`;
        vuela.style.top = `${origen.top + origen.height / 2}px`;
        document.body.appendChild(vuela);

        const dx = (destino.left + destino.width / 2) - (origen.left + origen.width / 2);
        const dy = (destino.top + destino.height / 2) - (origen.top + origen.height / 2);

        const animacion = vuela.animate([
            { transform: "translate(-50%, -50%) scale(1)", offset: 0 },
            { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 70}px)) scale(1.35) rotate(-12deg)`, offset: 0.5 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.85) rotate(0deg)`, offset: 1 }
        ], { duration: 750, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" });

        return animacion.finished
            .catch(() => {})
            .then(() => {
                vuela.remove();
                pasa();
                maleta.classList.remove("recibe");
                void maleta.offsetWidth;
                maleta.classList.add("recibe");
            });
    }


    function terminar() {

        botones.forEach(boton => { boton.disabled = true; });
        api.bloquear();

        api.decir("¡Maleta lista! 🧳", "bien");
        progreso.textContent = "Cerrando…";

        api.esperar(500, () => {
            maleta.classList.add("cerrada");
            progreso.textContent = "¡Perfecta!";
        });

        api.ganar({ confeti: 1500, espera: 3000 });
    }


    botones.forEach(boton => {

        boton.addEventListener("click", () => {

            if (boton.disabled || boton.classList.contains("dentro") || boton.classList.contains("fuera")) {
                return;
            }

            const objeto = JUEGO_MALETA[Number(boton.dataset.objeto)];

            // El gorro: ni dentro ni fuera, guiño a la pista siguiente
            if (objeto.va === "puesto") {
                boton.classList.remove("puesto");
                void boton.offsetWidth;
                boton.classList.add("puesto");
                api.decir(objeto.mensaje, "bien");
                return;
            }

            if (!objeto.va) {
                boton.classList.add("fuera");
                boton.setAttribute("aria-disabled", "true");
                maleta.classList.remove("escupe");
                void maleta.offsetWidth;
                maleta.classList.add("escupe");
                api.decir(`${objeto.icono} ${objeto.mensaje}`, "mal");
                return;
            }

            const sitio = sitios[metidos];
            metidos++;

            boton.classList.add("dentro");
            boton.setAttribute("aria-disabled", "true");
            api.decir(`${objeto.icono} ${objeto.mensaje}`, "bien");
            progreso.textContent = `${metidos} de ${necesarios} en la maleta`;

            const ultimo = metidos === necesarios;

            if (ultimo) {
                botones.forEach(b => { b.disabled = true; });
            }

            lanzarALaMaleta(boton, sitio, objeto.icono).then(() => {
                if (ultimo) {
                    api.esperar(900, terminar);
                }
            });
        });
    });
}


/* ---------------------------------------------------------
   Pista 3 · Frío, frío… ¡caliente!  (adivina la temperatura)
   --------------------------------------------------------- */

const TERMOMETRO = { min: -10, max: 35, inicio: 27, aciertoMin: 0, aciertoMax: 10 };


function montarTermometro(zona, api) {

    const { min, max, inicio, aciertoMin, aciertoMax } = TERMOMETRO;

    zona.innerHTML = `
        <div class="termo" data-termo>
            <div class="termo-tubo" aria-hidden="true">
                <span class="termo-mercurio" data-termo-mercurio></span>
                <span class="termo-bulbo"></span>
                <span class="termo-escarcha"></span>
            </div>
            <div class="termo-lectura">
                <span class="termo-tiempo" data-termo-tiempo aria-hidden="true">☀️</span>
                <span class="termo-grados"><span data-termo-valor>${inicio}</span><small>ºC</small></span>
            </div>
        </div>

        <p class="juego-mensaje" data-juego-mensaje aria-live="polite">Desliza y prueba suerte</p>

        <input class="termo-control" data-termo-control type="range"
            min="${min}" max="${max}" step="1" value="${inicio}"
            aria-label="Temperatura en grados">

        <button type="button" class="gift-main-button juego-boton" data-termo-probar>
            ¿Será esta? <span aria-hidden="true">🌡️</span>
        </button>
    `;

    const termo = zona.querySelector("[data-termo]");
    const control = zona.querySelector("[data-termo-control]");
    const valor = zona.querySelector("[data-termo-valor]");
    const tiempo = zona.querySelector("[data-termo-tiempo]");
    const mercurio = zona.querySelector("[data-termo-mercurio]");
    const probar = zona.querySelector("[data-termo-probar]");

    const icono = grados =>
        grados >= 25 ? "☀️" :
        grados >= 18 ? "🌤️" :
        grados >= 11 ? "🍂" :
        grados >= 0 ? "❄️" : "🥶";

    function pintar() {
        const grados = Number(control.value);
        const fraccion = (grados - min) / (max - min);
        valor.textContent = grados;
        tiempo.textContent = icono(grados);
        termo.style.setProperty("--nivel", fraccion.toFixed(3));
        // Azul con frío; de amarillo a rojo según aprieta el calor
        const tono = grados <= 10 ? 205 : 45 - ((grados - 10) / (max - 10)) * 45;
        termo.style.setProperty("--tono", String(Math.round(tono)));
        control.style.setProperty("--relleno", `${(fraccion * 100).toFixed(1)}%`);
    }

    control.addEventListener("input", pintar);
    pintar();

    probar.addEventListener("click", () => {

        const grados = Number(control.value);

        if (grados >= aciertoMin && grados <= aciertoMax) {
            control.disabled = true;
            probar.disabled = true;
            termo.classList.add("helado");
            api.decir("❄️ ¡Brrr! Esa es. Abrígate bien.", "bien");
            api.ganar({ confeti: 1000, espera: 2900 });
            return;
        }

        termo.classList.remove("tiembla");
        void termo.offsetWidth;
        termo.classList.add("tiembla");

        if (grados >= 25) {
            api.decir("☀️ ¡Caliente, caliente! Esto no es la playa.", "mal");
        } else if (grados >= 18) {
            api.decir("🌤️ Templadito… sigue bajando.", "mal");
        } else if (grados > aciertoMax) {
            api.decir("🍂 Frío, frío… ¡pero aún no suficiente!", "mal");
        } else {
            api.decir("🥶 ¡Tanto no, que te congelas! Sube un poco.", "mal");
        }
    });
}


/* ---------------------------------------------------------
   Pista 4 · Encuentra el Godello  (trileros en la bodega)
   Tres botellas sobre una mesa de madera, bajo un foco cálido.
   Se dan la vuelta, se cruzan en arco y hay que seguir el
   Godello. Al acertar, sirve una copa.
   --------------------------------------------------------- */

const BOTELLAS = [
    { uva: "Godello", origen: "Valdeorras", tinta: "#b8862f", buena: true },
    { uva: "Tempranillo", origen: "Rioja", tinta: "#7b1f2c", mensaje: "🍷 Tempranillo. Rico, pero no es la tuya." },
    { uva: "Albariño", origen: "Rías Baixas", tinta: "#3f6b5a", mensaje: "🍾 Albariño. ¡Casi! Pero esa no es." }
];


// Todas las botellas son idénticas por fuera: solo cambia la etiqueta del frente
function svgBotella(botella, frente, id) {
    const largoUva = botella.uva.length > 8;
    return `
        <svg viewBox="0 0 64 176" aria-hidden="true">
            <defs>
                <linearGradient id="vidrio-${id}" x1="0" x2="1">
                    <stop offset="0" stop-color="#0d2117"/>
                    <stop offset="0.22" stop-color="#2c5640"/>
                    <stop offset="0.5" stop-color="#1d3d2c"/>
                    <stop offset="0.85" stop-color="#10261b"/>
                    <stop offset="1" stop-color="#081610"/>
                </linearGradient>
                <linearGradient id="capsula-${id}" x1="0" x2="1">
                    <stop offset="0" stop-color="#8a6324"/>
                    <stop offset="0.4" stop-color="#f3d58b"/>
                    <stop offset="1" stop-color="#8a6324"/>
                </linearGradient>
                <linearGradient id="papel-${id}" x1="0" x2="1">
                    <stop offset="0" stop-color="#e9dcc3"/>
                    <stop offset="0.5" stop-color="#fbf5e8"/>
                    <stop offset="1" stop-color="#e2d3b8"/>
                </linearGradient>
            </defs>

            <!-- Cristal -->
            <path d="M25 4 h14 v40 c0 9 15 15 15 36 v80 c0 8 -5 12 -12 12 h-20 c-7 0 -12 -4 -12 -12 v-80 c0 -21 15 -27 15 -36z"
                fill="url(#vidrio-${id})"/>
            <!-- Brillos del cristal -->
            <path d="M20 58 c-5 6 -7 12 -7 22 v74" stroke="rgba(255,255,255,0.32)" stroke-width="3" fill="none" stroke-linecap="round"/>
            <path d="M50 92 v58" stroke="rgba(255,255,255,0.12)" stroke-width="2" fill="none" stroke-linecap="round"/>
            <!-- Cápsula -->
            <path d="M24 2 h16 v26 h-16z" fill="url(#capsula-${id})"/>
            <path d="M24 24 h16" stroke="rgba(90,60,20,0.5)" stroke-width="1"/>

            ${frente ? `
                <!-- Etiqueta -->
                <rect x="12" y="92" width="40" height="54" rx="2" fill="url(#papel-${id})"/>
                <rect x="14.5" y="94.5" width="35" height="49" rx="1" fill="none" stroke="${botella.tinta}" stroke-width="0.8"/>
                <g fill="${botella.tinta}">
                    <circle cx="32" cy="103" r="2"/><circle cx="29.6" cy="106.6" r="2"/><circle cx="34.4" cy="106.6" r="2"/>
                    <circle cx="32" cy="110.2" r="2"/>
                </g>
                <path d="M32 101 q2 -4 5 -4" stroke="#6b7f4a" stroke-width="1" fill="none"/>
                <text x="32" y="124" text-anchor="middle" class="botella-uva" fill="${botella.tinta}"
                    ${largoUva ? `textLength="33" lengthAdjust="spacingAndGlyphs"` : ""}>${escaparHTML(botella.uva)}</text>
                <path d="M21 128 h22" stroke="${botella.tinta}" stroke-width="0.5" opacity="0.6"/>
                <text x="32" y="136" text-anchor="middle" class="botella-origen">${escaparHTML(botella.origen)}</text>
            ` : `
                <!-- Etiqueta trasera, igual en las tres -->
                <rect x="14" y="98" width="36" height="42" rx="2" fill="#13291e" stroke="#c9a14f" stroke-width="0.8"/>
                <text x="32" y="126" text-anchor="middle" class="botella-interrogacion">?</text>
            `}
        </svg>
    `;
}


function montarTrileros(zona, api) {

    zona.innerHTML = `
        <div class="bodega" data-bodega>
            <span class="bodega-foco" aria-hidden="true"></span>
            <span class="bodega-mesa" aria-hidden="true"></span>

            <div class="trile" data-trile>
                ${BOTELLAS.map((botella, i) => `
                    <button type="button" class="botella" data-botella="${i}" disabled aria-label="Botella">
                        <span class="botella-sombra" aria-hidden="true"></span>
                        <span class="botella-giro">
                            <span class="botella-cara botella-frente">${svgBotella(botella, true, `f${i}`)}</span>
                            <span class="botella-cara botella-dorso">${svgBotella(botella, false, `d${i}`)}</span>
                        </span>
                    </button>
                `).join("")}
            </div>

            <div class="copa" data-copa aria-hidden="true">
                <svg viewBox="0 0 60 96">
                    <defs>
                        <clipPath id="copa-caliz"><path d="M8 6 h44 c0 22 -6 38 -22 40 c-16 -2 -22 -18 -22 -40z"/></clipPath>
                        <linearGradient id="copa-vino" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stop-color="#f3dc8c"/>
                            <stop offset="1" stop-color="#d4a640"/>
                        </linearGradient>
                    </defs>
                    <g clip-path="url(#copa-caliz)">
                        <rect class="copa-vino" x="0" y="46" width="60" height="44" fill="url(#copa-vino)"/>
                    </g>
                    <path d="M8 6 h44 c0 22 -6 38 -22 40 c-16 -2 -22 -18 -22 -40z" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.75)" stroke-width="1.6"/>
                    <path d="M14 10 c0 14 3 24 9 30" stroke="rgba(255,255,255,0.5)" stroke-width="2" fill="none" stroke-linecap="round"/>
                    <path d="M30 46 v34" stroke="rgba(255,255,255,0.75)" stroke-width="2"/>
                    <path d="M16 88 c4 -6 24 -6 28 0z" fill="rgba(255,255,255,0.2)" stroke="rgba(255,255,255,0.75)" stroke-width="1.6"/>
                </svg>
                <span class="copa-chorro"></span>
            </div>
        </div>

        <p class="juego-mensaje" data-juego-mensaje aria-live="polite">Fíjate bien dónde está el Godello…</p>

        <button type="button" class="gift-main-button juego-boton" data-trile-empezar>
            ¡Mezcla! <span aria-hidden="true">🔀</span>
        </button>
    `;

    const bodega = zona.querySelector("[data-bodega]");
    const trile = zona.querySelector("[data-trile]");
    const botellas = [...zona.querySelectorAll(".botella")];
    const empezar = zona.querySelector("[data-trile-empezar]");

    // posiciones[i] = hueco (0, 1, 2) en el que está la botella i
    const posiciones = botellas.map((_, i) => i);
    let jugando = false;

    const xDeHueco = hueco => {
        const anchoBotella = botellas[0].offsetWidth;
        const hueco3 = (trile.clientWidth - anchoBotella * 3) / 2;
        return hueco * (anchoBotella + hueco3);
    };

    const colocar = () =>
        botellas.forEach((botella, i) => {
            botella.style.transform = `translateX(${xDeHueco(posiciones[i])}px)`;
        });

    colocar();
    requestAnimationFrame(colocar);
    window.addEventListener("resize", () => trile.isConnected && colocar());

    const deEspaldas = dorso =>
        botellas.forEach(botella => botella.classList.toggle("de-espaldas", dorso));


    // Intercambio en arco: una pasa por delante (más grande) y otra por detrás
    function cruzar(ia, ib, duracion) {

        const xa = xDeHueco(posiciones[ia]), xb = xDeHueco(posiciones[ib]);
        const delante = botellas[ia], detras = botellas[ib];

        delante.style.zIndex = "3";
        detras.style.zIndex = "1";

        const animar = (el, desde, hasta, alto, escala) => {
            if (api.reducir || !el.animate) {
                el.style.transform = `translateX(${hasta}px)`;
                return Promise.resolve();
            }
            const a = el.animate([
                { transform: `translateX(${desde}px) translateY(0) scale(1)` },
                { transform: `translateX(${(desde + hasta) / 2}px) translateY(${alto}px) scale(${escala})`, offset: 0.5 },
                { transform: `translateX(${hasta}px) translateY(0) scale(1)` }
            ], { duration: duracion, easing: "cubic-bezier(0.45, 0, 0.25, 1)" });
            return a.finished.catch(() => {}).then(() => {
                el.style.transform = `translateX(${hasta}px)`;
            });
        };

        const p = posiciones[ia];
        posiciones[ia] = posiciones[ib];
        posiciones[ib] = p;

        return Promise.all([
            animar(delante, xa, xb, 16, 1.07),
            animar(detras, xb, xa, -10, 0.93)
        ]).then(() => {
            delante.style.zIndex = "";
            detras.style.zIndex = "";
        });
    }


    async function mezclar() {

        jugando = false;
        empezar.hidden = true;
        bodega.classList.remove("servida");
        botellas.forEach(b => {
            b.disabled = true;
            b.classList.remove("fallo", "acierto", "elegible");
        });

        api.decir("Vista al frente…");
        deEspaldas(true);

        const espera = ms => new Promise(r => api.esperar(ms, r));
        await espera(900);

        // Durante los cruces manda la animación en arco, no la transición
        trile.classList.add("mezclando");

        const vueltas = api.reducir ? 0 : 7;
        for (let n = 0; n < vueltas; n++) {
            if (!trile.isConnected) {
                return;
            }
            const a = Math.floor(Math.random() * 3);
            let b = Math.floor(Math.random() * 2);
            if (b >= a) {
                b++;
            }
            // Un poco más rápido según avanza, sin pasarse
            await cruzar(a, b, 560 - n * 22);
        }

        if (api.reducir) {
            // Sin animación, al menos se recolocan al azar
            posiciones.sort(() => Math.random() - 0.5);
            colocar();
        }

        await espera(200);
        trile.classList.remove("mezclando");
        jugando = true;
        botellas.forEach(b => { b.disabled = false; b.classList.add("elegible"); });
        api.decir("¿Dónde está el Godello? 🍇");
    }

    empezar.addEventListener("click", mezclar);


    function servirCopa(botella) {

        bodega.classList.add("servida");

        // La botella se inclina de modo que su boca quede justo sobre la copa
        const copa = bodega.querySelector("[data-copa]");
        const angulo = 104;
        const rad = angulo * Math.PI / 180;
        const w = botella.offsetWidth, h = botella.offsetHeight;
        const boca = { x: (h / 2) * Math.sin(rad), y: -(h / 2) * Math.cos(rad) };
        const destino = {
            x: copa.offsetLeft + copa.offsetWidth / 2,
            y: copa.offsetTop - h * 0.05
        };
        const centroBase = {
            x: trile.offsetLeft + botella.offsetLeft + w / 2,
            y: trile.offsetTop + botella.offsetTop + h / 2
        };
        const tx = destino.x - boca.x - centroBase.x;
        const ty = destino.y - boca.y - centroBase.y;

        botella.classList.add("sirviendo");
        botella.style.transform = `translate(${tx}px, ${ty}px) rotate(${angulo}deg)`;

        // El chorro sale de la boca y cae en la copa
        const chorro = copa.querySelector(".copa-chorro");
        chorro.style.height = `${Math.max(10, copa.offsetHeight * 0.55 + h * 0.05)}px`;

        botellas.forEach(otra => {
            if (otra !== botella) {
                otra.classList.add("retirada");
            }
        });
    }


    botellas.forEach((botella, i) => {

        botella.addEventListener("click", () => {

            if (!jugando) {
                return;
            }

            jugando = false;
            botellas.forEach(b => { b.disabled = true; b.classList.remove("elegible"); });
            botella.classList.remove("de-espaldas");

            if (BOTELLAS[i].buena) {
                botella.classList.add("acierto");
                api.decir("🍇 ¡Godello! Sabía que no fallarías.", "bien");
                api.bloquear();
                api.esperar(1100, () => servirCopa(botella));
                api.esperar(3300, () => api.decir("🥂 ¡Salud, cumpleañera!", "bien"));
                api.ganar({ confeti: 3300, espera: 5200 });
                return;
            }

            botella.classList.add("fallo");
            api.decir(BOTELLAS[i].mensaje, "mal");

            // Enseña dónde estaba y revancha
            api.esperar(1500, () => {
                deEspaldas(false);
                empezar.innerHTML = `Revancha <span aria-hidden="true">🔀</span>`;
                empezar.hidden = false;
                api.decir("Ahí estaba. ¿Otra vez?");
            });
        });
    });
}


/* ---------------------------------------------------------
   Pista 5 · Examen sorpresa de Historia del Arte
   Una sala de museo: el original y la "copia del alumno".
   Primero, encontrar las 3 diferencias; después, la pregunta.
   --------------------------------------------------------- */

const EXAMEN_ARTE = {
    imagen: "assets/pistas/nenufares.jpg",
    copia: "assets/pistas/nenufares-copia.jpg",
    proporcion: 843 / 735,
    diferencias: [
        { x: 0.297, y: 0.585, nombre: "¡Un patito de goma! 🦆 Eso no lo pintó él." },
        { x: 0.845, y: 0.741, nombre: "¡El barquito de papel de la pista 3! ⛵" },
        { x: 0.595, y: 0.833, nombre: "¡Esa flor era rosa, no amarilla! 🌼" }
    ],
    fallos: ["Ahí no hay nada… mira mejor 👀", "Mmm, eso es igual en los dos.", "Frío, frío… 🧊"],
    opciones: [
        { autor: "Van Gogh", mensaje: "🌻 Ese pintaba girasoles, no nenúfares." },
        { autor: "Monet", buena: true },
        { autor: "Velázquez", mensaje: "👑 Ese pintaba meninas, no ranas." },
        { autor: "Renoir", mensaje: "😏 Era su amigo… pero no." }
    ]
};


function montarExamen(zona, api) {

    const total = EXAMEN_ARTE.diferencias.length;
    const encontradas = new Set();
    let ultimoFallo = 0;

    const cuadro = (lado, src, cartela) => `
        <figure class="museo-cuadro" data-lado="${lado}">
            <span class="museo-marco">
                <span class="museo-lienzo" data-lienzo="${lado}">
                    <img src="${escaparAtributo(src)}" alt="" draggable="false">
                </span>
            </span>
            <figcaption class="museo-cartela" data-cartela="${lado}">${cartela}</figcaption>
        </figure>
    `;

    zona.innerHTML = `
        <div class="museo" data-museo>
            <span class="museo-foco" aria-hidden="true"></span>
            ${cuadro("original", EXAMEN_ARTE.imagen, "Original")}
            ${cuadro("copia", EXAMEN_ARTE.copia, "Copia del alumno")}
            <span class="cuadro-nota" aria-hidden="true">Sobresaliente</span>
        </div>

        <div class="dif-marcador" data-dif-marcador aria-hidden="true">
            ${EXAMEN_ARTE.diferencias.map(() => `<span></span>`).join("")}
        </div>

        <p class="juego-mensaje" data-juego-mensaje aria-live="polite">
            Alguien ha copiado el cuadro… y se ha colado 3 veces. Toca las diferencias.
        </p>

        <button type="button" class="dif-ayuda" data-dif-ayuda hidden>💡 Una ayudita</button>

        <div class="examen-pregunta-bloque" data-pregunta hidden>
            <p class="examen-pregunta">¿Quién pintó <em>Los nenúfares</em>?</p>
            <div class="examen-opciones">
                ${EXAMEN_ARTE.opciones.map((opcion, i) => `
                    <button type="button" class="examen-opcion" data-opcion="${i}">${escaparHTML(opcion.autor)}</button>
                `).join("")}
            </div>
        </div>
    `;

    const museo = zona.querySelector("[data-museo]");
    const marcador = [...zona.querySelectorAll("[data-dif-marcador] span")];
    const ayuda = zona.querySelector("[data-dif-ayuda]");
    const pregunta = zona.querySelector("[data-pregunta]");
    const lienzos = [...zona.querySelectorAll("[data-lienzo]")];


    function marcarEn(lienzo, dif, clase) {
        const marca = document.createElement("span");
        marca.className = `dif-circulo ${clase}`;
        marca.style.left = `${dif.x * 100}%`;
        marca.style.top = `${dif.y * 100}%`;
        lienzo.appendChild(marca);
        return marca;
    }


    function fallo(lienzo, x, y) {
        const cruz = document.createElement("span");
        cruz.className = "dif-fallo";
        cruz.style.left = `${x * 100}%`;
        cruz.style.top = `${y * 100}%`;
        lienzo.appendChild(cruz);
        setTimeout(() => cruz.remove(), 900);

        const ahora = Date.now();
        if (ahora - ultimoFallo > 1500) {
            ultimoFallo = ahora;
            api.decir(EXAMEN_ARTE.fallos[Math.floor(Math.random() * EXAMEN_ARTE.fallos.length)], "mal");
        }
    }


    function pasarALaPregunta() {
        ayuda.hidden = true;
        api.decir("¡Las 3! Ojo de restauradora. 🔍 Ahora, la pregunta de examen…", "bien");
        api.esperar(1600, () => {
            museo.classList.add("fase-pregunta");
            museo.querySelectorAll(".dif-circulo").forEach(circulo => circulo.remove());
            zona.querySelector("[data-dif-marcador]").classList.add("completo");
            zona.querySelector('[data-cartela="original"]').innerHTML = "<em>Los nenúfares</em> · Autor: <strong>¿?</strong>";
            api.esperar(700, () => {
                pregunta.hidden = false;
                api.decir("Piénsalo bien…");
            });
        });
    }


    lienzos.forEach(lienzo => {

        lienzo.addEventListener("click", evento => {

            if (museo.classList.contains("fase-pregunta") || encontradas.size === total) {
                return;
            }

            const caja = lienzo.getBoundingClientRect();
            const x = (evento.clientX - caja.left) / caja.width;
            const y = (evento.clientY - caja.top) / caja.height;
            const radio = Math.max(24, caja.width * 0.085);

            const indice = EXAMEN_ARTE.diferencias.findIndex((dif, i) =>
                !encontradas.has(i) &&
                Math.hypot((dif.x - x) * caja.width, (dif.y - y) * caja.height) <= radio);

            if (indice < 0) {
                fallo(lienzo, x, y);
                return;
            }

            const dif = EXAMEN_ARTE.diferencias[indice];
            encontradas.add(indice);
            lienzos.forEach(l => marcarEn(l, dif, "encontrada"));
            marcador[encontradas.size - 1]?.classList.add("lleno");
            api.decir(dif.nombre, "bien");

            if (encontradas.size === total) {
                pasarALaPregunta();
            }
        });
    });


    // Si se atasca, a los 30 segundos aparece una ayudita
    api.esperar(30000, () => {
        if (encontradas.size < total && !museo.classList.contains("fase-pregunta")) {
            ayuda.hidden = false;
        }
    });

    ayuda.addEventListener("click", () => {
        const pendiente = EXAMEN_ARTE.diferencias.findIndex((_, i) => !encontradas.has(i));
        if (pendiente < 0) {
            return;
        }
        const lienzoCopia = zona.querySelector('[data-lienzo="copia"]');
        const pista = marcarEn(lienzoCopia, EXAMEN_ARTE.diferencias[pendiente], "pista");
        setTimeout(() => pista.remove(), 2200);
        api.decir("Mira por aquí… 👀");
    });


    zona.querySelectorAll(".examen-opcion").forEach((boton, i) => {

        boton.addEventListener("click", () => {

            if (boton.disabled || boton.classList.contains("tachada")) {
                return;
            }

            const opcion = EXAMEN_ARTE.opciones[i];

            if (opcion.buena) {
                zona.querySelectorAll(".examen-opcion").forEach(b => { b.disabled = true; });
                boton.classList.add("correcta");
                museo.classList.add("aprobado");
                zona.querySelector('[data-cartela="original"]').innerHTML = "<em>Los nenúfares</em> · <strong>Claude Monet</strong>, 1906";
                api.decir("🖼️ ¡Claude Monet! Matrícula de honor.", "bien");
                api.ganar({ confeti: 1300, espera: 3200 });
                return;
            }

            boton.classList.add("tachada");
            boton.setAttribute("aria-disabled", "true");
            api.decir(opcion.mensaje, "mal");
        });
    });
}


/* ---------------------------------------------------------
   Pista 6 · ¿Hasta arriba?  (y arriba, la palabra secreta)
   --------------------------------------------------------- */

const ESCALERA = {
    // Cada rellano, una pregunta; cada acierto, dos letras de la palabra.
    rellanos: [
        {
            pregunta: "¿Dónde fue nuestra primera cita?",
            opciones: ["En Kippu", "En Fatiga", "En Malamente"],
            buena: 1,
            bien: "¡Claro que sí! En Fatiga ❤️",
            mal: "¿¡Cómo que no te acuerdas!? 😱"
        },
        {
            pregunta: "¿Nuestra película preferida?",
            opciones: ["Titanic", "El señor de los anillos", "Harry Potter"],
            buena: 2,
            bien: "¡Accio letras! 🪄",
            mal: "Eso es de muggles. Prueba otra 🧹"
        },
        {
            pregunta: "¿Quién roba la manta por la noche?",
            opciones: ["Daniel", "María", "La manta se va sola"],
            buena: 0,
            bien: "Culpable. Lo confieso 🙈",
            mal: "Buen intento, pero no cuela 😏"
        },
        {
            pregunta: "¿Quién gana siempre las discusiones?",
            opciones: ["Tú", "Tú", "Tú, justiciera"],
            buena: "todas",
            bien: "Exacto. Siempre tú. 😌"
        }
    ],
    peldanosPorTramo: 4,
    palabra: "dGFrb3lha2k="     // en base64, como las pistas
};


function montarEscalera(zona, api) {

    const palabra = textoDeBase64(ESCALERA.palabra).toUpperCase();
    const rellanos = ESCALERA.rellanos;
    const porTramo = ESCALERA.peldanosPorTramo;
    const letrasPorRellano = Math.ceil(palabra.length / rellanos.length);

    /*
     * Dibujo: tramos de peldaños con un rellano al final de cada uno.
     * "puntos" guarda dónde se pone ella en cada paso.
     */
    const ancho = 8, rellano = 12, alto = 7.5, suelo = 150;
    let x = 8, nivel = 0;
    const columnas = [];
    const puntos = [{ x: 3, y: suelo }];

    rellanos.forEach((_, tramo) => {
        for (let p = 0; p < porTramo; p++) {
            nivel++;
            columnas.push({ x, w: ancho, nivel, tramo, tipo: "peldano" });
            puntos.push({ x: x + ancho / 2, y: suelo - nivel * alto });
            x += ancho;
        }
        columnas.push({ x, w: rellano, nivel, tramo, tipo: "rellano" });
        puntos.push({ x: x + rellano / 2, y: suelo - nivel * alto });
        x += rellano;
    });

    const dibujoColumnas = columnas.map(c => `
        <rect class="${c.tipo}" data-tramo="${c.tramo}" x="${c.x.toFixed(1)}" y="${(suelo - c.nivel * alto).toFixed(1)}"
            width="${(c.w + 0.6).toFixed(1)}" height="${(c.nivel * alto).toFixed(1)}" />
        ${c.tipo === "rellano" ? `<text class="rellano-numero" x="${(c.x + c.w / 2).toFixed(1)}" y="${(suelo - c.nivel * alto + 9).toFixed(1)}" text-anchor="middle">${c.tramo + 1}</text>` : ""}
    `).join("");

    zona.innerHTML = `
        <div class="escalera" data-escalera>
            <svg class="escalera-dibujo" viewBox="0 0 200 160" aria-hidden="true">
                <defs>
                    <linearGradient id="cielo-escalera" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stop-color="#f6c79a"/>
                        <stop offset="0.6" stop-color="#f3dcc4"/>
                        <stop offset="1" stop-color="#fbf3ea"/>
                    </linearGradient>
                </defs>
                <rect class="escalera-cielo" x="0" y="0" width="200" height="160" fill="url(#cielo-escalera)"/>
                <circle class="escalera-sol" cx="150" cy="42" r="15" fill="#f7b267"/>
                <path class="escalera-tejados" d="M0 62 l10 -8 10 8 v-6 h14 l8 -10 8 10 h10 l12 -9 12 9 v-4 h16 l9 -7 9 7 h12 l11 -9 11 9 h8 l10 -8 10 8 v98 h-200z" fill="#c98a6a"/>
                ${dibujoColumnas}
            </svg>
            <span class="escalera-ella" data-escalera-ella aria-hidden="true">🚶‍♀️</span>
        </div>

        <div class="escalera-letras" data-escalera-letras aria-label="Letras conseguidas">
            ${[...palabra].map(() => `<span class="letra-hueco"></span>`).join("")}
        </div>

        <div class="escalera-reto" data-escalera-reto>
            <p class="reto-rellano" data-reto-rellano></p>
            <p class="reto-pregunta" data-reto-pregunta></p>
            <div class="reto-opciones" data-reto-opciones></div>
        </div>

        <p class="juego-mensaje" data-juego-mensaje aria-live="polite"></p>

        <div class="escalera-premio" data-escalera-premio hidden>
            <div class="pergamino">
                <span class="pergamino-antes">La palabra secreta es</span>
                <strong class="pergamino-palabra">${escaparHTML(palabra)}</strong>
                <span class="pergamino-despues">Guárdala bien. Mañana la necesitarás. 🤫</span>
            </div>
            <button type="button" class="gift-main-button juego-boton" data-escalera-guardar>
                Me la guardo <span aria-hidden="true">✦</span>
            </button>
        </div>
    `;

    const escalera = zona.querySelector("[data-escalera]");
    const ella = zona.querySelector("[data-escalera-ella]");
    const huecos = [...zona.querySelectorAll(".letra-hueco")];
    const reto = zona.querySelector("[data-escalera-reto]");
    const numeroRellano = zona.querySelector("[data-reto-rellano]");
    const pregunta = zona.querySelector("[data-reto-pregunta]");
    const opciones = zona.querySelector("[data-reto-opciones]");
    const mensaje = zona.querySelector("[data-juego-mensaje]");
    const premio = zona.querySelector("[data-escalera-premio]");

    let paso = 0;
    let actual = 0;

    function colocarla(indice) {
        const punto = puntos[indice];
        ella.style.left = `${(punto.x / 200) * 100}%`;
        ella.style.top = `${(punto.y / 160) * 100}%`;
        ella.classList.remove("paso");
        void ella.offsetWidth;
        ella.classList.add("paso");
    }

    colocarla(0);


    // Sube un tramo entero, peldaño a peldaño, hasta su rellano
    function subirTramo(tramo) {
        return new Promise(resolver => {
            const hasta = (tramo + 1) * (porTramo + 1);
            const siguiente = () => {
                if (paso >= hasta) {
                    zona
                        .querySelectorAll(`[data-tramo="${tramo}"]`)
                        .forEach(el => el.classList.add("pisado"));
                    resolver();
                    return;
                }
                paso++;
                colocarla(paso);
                api.esperar(260, siguiente);
            };
            siguiente();
        });
    }


    function darLetras(rellano) {
        const desde = rellano * letrasPorRellano;
        [...palabra].slice(desde, desde + letrasPorRellano).forEach((letra, i) => {
            const hueco = huecos[desde + i];
            api.esperar(i * 220, () => {
                hueco.textContent = letra;
                hueco.classList.add("puesta");
            });
        });
    }


    function mostrarReto(indice) {

        const datos = rellanos[indice];

        reto.classList.remove("entra");
        void reto.offsetWidth;
        reto.classList.add("entra");

        numeroRellano.textContent = `Rellano ${indice + 1} de ${rellanos.length}`;
        pregunta.textContent = datos.pregunta;
        mensaje.textContent = "";

        opciones.innerHTML = datos.opciones
            .map((texto, i) => `<button type="button" class="reto-opcion" data-reto-opcion="${i}">${escaparHTML(texto)}</button>`)
            .join("");

        opciones.querySelectorAll(".reto-opcion").forEach(boton => {

            boton.addEventListener("click", () => {

                if (boton.disabled || boton.classList.contains("tachada")) {
                    return;
                }

                const elegida = Number(boton.dataset.retoOpcion);
                const acierta = datos.buena === "todas" || datos.buena === elegida;

                if (!acierta) {
                    boton.classList.add("tachada");
                    boton.setAttribute("aria-disabled", "true");
                    api.decir(datos.mal, "mal");
                    return;
                }

                opciones.querySelectorAll(".reto-opcion").forEach(b => { b.disabled = true; });
                boton.classList.add("correcta");
                api.decir(datos.bien, "bien");
                darLetras(indice);

                api.esperar(1100, () => {

                    reto.classList.add("sale");

                    subirTramo(indice).then(() => {

                        reto.classList.remove("sale");
                        actual++;

                        if (actual < rellanos.length) {
                            mostrarReto(actual);
                        } else {
                            llegarArriba();
                        }
                    });
                });
            });
        });
    }


    function llegarArriba() {

        api.bloquear();
        reto.hidden = true;
        escalera.classList.add("arriba");
        zona.querySelector("[data-escalera-letras]").classList.add("completa");
        api.decir("¡Arriba! Mira qué vistas… 🌅", "bien");

        api.esperar(2200, () => {
            mensaje.hidden = true;
            zona.classList.add("con-premio");
            premio.hidden = false;
            api.ganar({ confeti: 300, espera: null });
        });
    }


    zona
        .querySelector("[data-escalera-guardar]")
        .addEventListener("click", event => {
            event.currentTarget.disabled = true;
            api.abrirSobre();
        });

    api.esperar(500, () => mostrarReto(0));
}


/* ---------------------------------------------------------
   Pista 3 · Río abajo  (el barquito de papel)
   Un atardecer de invierno: agua profunda con el reflejo del
   cielo, muros de piedra nevados, farolas que se reflejan en
   el agua, nieve en varias capas y un puente que se ilumina.
   Chocar solo frena: siempre se llega al puente.
   --------------------------------------------------------- */

const BARCO = {
    duracion: 26,          // segundos de travesía a velocidad normal
    velocidad: 125,        // px/s a los que baja el río
    choques: ["¡Uy, hielo! 🧊", "¡Cuidado, capitana!", "Bordeando, bordeando…", "¡Esa piedra no estaba!"],
    hitos: [
        [0.25, "Brrr… qué frío hace aquí. ❄️"],
        [0.5, "Mitad del camino. ¡Qué bien navegas!"],
        [0.78, "¡Mira! Se encienden las luces del puente…"]
    ]
};


// Sprite de luz suave (se dibuja una vez y se reutiliza: barato en el iPhone)
function spriteLuz(radio, color) {
    const lado = Math.ceil(radio * 2);
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = lado;
    const c = lienzo.getContext("2d");
    const g = c.createRadialGradient(radio, radio, 0, radio, radio, radio);
    g.addColorStop(0, color.replace("ALFA", "0.95"));
    g.addColorStop(0.25, color.replace("ALFA", "0.45"));
    g.addColorStop(1, color.replace("ALFA", "0"));
    c.fillStyle = g;
    c.fillRect(0, 0, lado, lado);
    return lienzo;
}


function montarBarco(zona, api) {

    zona.innerHTML = `
        <div class="barco-escena" data-barco-escena>
            <canvas class="barco-lienzo" data-barco-lienzo aria-label="Un río de noche con un barquito de papel" role="img"></canvas>

            <div class="barco-portada" data-barco-portada>
                <svg class="barco-portada-dibujo" viewBox="0 0 120 80" aria-hidden="true">
                    <path d="M14 46 h92 l-16 18 h-60z" fill="#fffdf8" stroke="#cdbfa9" stroke-width="1.6"/>
                    <path d="M36 46 l24 -40 l24 40z" fill="#ffffff" stroke="#cdbfa9" stroke-width="1.6"/>
                    <path d="M60 6 v40" stroke="#e2d7c6" stroke-width="1.4"/>
                    <path d="M69 30 c0-4 6-4 6 0 c0 3-6 7-6 7 c0 0-6-4-6-7 c0-4 6-4 6 0z" fill="#c0533f" transform="translate(-3 -6)"/>
                    <path d="M10 70 q10 -6 20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="#9cc3d6" stroke-width="2" stroke-linecap="round"/>
                </svg>
                <p class="barco-portada-titulo">Un barquito, un río helado<br>y un puente al final.</p>
                <p class="barco-portada-texto">Arrastra el dedo para guiarlo y esquiva el hielo.</p>
                <button type="button" class="gift-main-button juego-boton" data-barco-empezar>
                    ¡Al agua! <span aria-hidden="true">🌊</span>
                </button>
            </div>

            <div class="barco-cuenta" data-barco-cuenta aria-hidden="true"></div>
            <div class="barco-final" data-barco-final aria-hidden="true">¡Bajo el puente!</div>
        </div>

        <div class="barco-progreso" aria-hidden="true">
            <span class="barco-progreso-barra">
                <span class="barco-progreso-relleno" data-barco-barra></span>
                <span class="barco-progreso-barquito" data-barco-marca>
                    <svg viewBox="0 0 24 18"><path d="M2 9 h20 l-4 6 h-12z" fill="#fffdf8" stroke="#8f4f3a" stroke-width="1.4"/><path d="M7 9 l5 -8 l5 8z" fill="#fff" stroke="#8f4f3a" stroke-width="1.4"/></svg>
                </span>
            </span>
            <span class="barco-progreso-meta">Puente</span>
        </div>

        <p class="juego-mensaje" data-juego-mensaje aria-live="polite">Cae la tarde sobre el río…</p>
    `;

    const escena = zona.querySelector("[data-barco-escena]");
    const lienzo = zona.querySelector("[data-barco-lienzo]");
    const portada = zona.querySelector("[data-barco-portada]");
    const cuenta = zona.querySelector("[data-barco-cuenta]");
    const cartelFinal = zona.querySelector("[data-barco-final]");
    const barra = zona.querySelector("[data-barco-barra]");
    const marca = zona.querySelector("[data-barco-marca]");
    const ctx = lienzo.getContext("2d");

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let ancho = 0, alto = 0, vineta = null;

    // Luces precalculadas
    const luzFarola = spriteLuz(46, "rgba(255, 168, 82, ALFA)");
    const luzChispa = spriteLuz(10, "rgba(255, 220, 150, ALFA)");
    const copoSuave = spriteLuz(6, "rgba(255, 255, 255, ALFA)");

    function medir() {
        // clientWidth no cambia con la animación de entrada de la ventana (que escala)
        ancho = Math.max(240, escena.clientWidth);
        alto = Math.max(240, escena.clientHeight);
        lienzo.width = Math.round(ancho * dpr);
        lienzo.height = Math.round(alto * dpr);
        lienzo.style.width = `${ancho}px`;
        lienzo.style.height = `${alto}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Viñeta (bordes en penumbra), una vez por tamaño
        vineta = document.createElement("canvas");
        vineta.width = ancho;
        vineta.height = alto;
        const v = vineta.getContext("2d");
        const g = v.createRadialGradient(ancho / 2, alto * 0.55, Math.min(ancho, alto) * 0.35, ancho / 2, alto * 0.55, Math.max(ancho, alto) * 0.8);
        g.addColorStop(0, "rgba(10, 18, 30, 0)");
        g.addColorStop(1, "rgba(10, 18, 30, 0.55)");
        v.fillStyle = g;
        v.fillRect(0, 0, ancho, alto);
    }

    medir();

    // Por si el tamaño cambia al terminar de abrirse la ventana
    if (window.ResizeObserver) {
        new ResizeObserver(() => {
            if (lienzo.isConnected && (escena.clientWidth !== ancho || escena.clientHeight !== alto)) {
                medir();
            }
        }).observe(escena);
    }

    const largo = BARCO.duracion * BARCO.velocidad;

    // El río serpentea: centro y anchura según la distancia recorrida
    const centroRio = d => ancho / 2 + Math.sin(d / 520) * ancho * 0.1 + Math.sin(d / 190) * ancho * 0.035;
    const anchoRio = () => ancho * 0.6;
    const yBarco = () => alto * 0.76;

    const azar = semilla => {
        const x = Math.sin(semilla * 12.9898) * 43758.5453;
        return x - Math.floor(x);
    };

    const estado = {
        fase: "portada",       // portada · cuenta · jugando · llegada
        tiempo: 0,
        recorrido: 0,
        x: ancho / 2,
        objetivo: ancho / 2,
        giro: 0,
        frenado: 0,
        temblor: 0,
        obstaculos: [],
        particulas: [],
        estela: [],
        ondas: [],
        siguiente: 0.9,
        siguienteOnda: 0,
        hito: 0,
        ultimoChoque: 0,
        luzPuente: 0,
        copos: [0.6, 1, 1.6].flatMap((capa, n) =>
            Array.from({ length: [34, 22, 9][n] }, () => ({
                x: Math.random(), y: Math.random(), capa,
                r: [0.9, 1.6, 3.2][n] * (0.7 + Math.random() * 0.6),
                v: [16, 32, 60][n] * (0.8 + Math.random() * 0.4),
                f: Math.random() * 6
            })))
    };

    const distanciaEn = y => estado.recorrido + (yBarco() - y);
    const yDe = d => yBarco() - (d - estado.recorrido);


    function crearObstaculo() {
        const d = estado.recorrido + yBarco() + 50;
        const mitad = anchoRio() / 2 - 30;
        const hielo = Math.random() < 0.7;
        const r = hielo ? 15 + Math.random() * 13 : 11 + Math.random() * 7;
        const lados = hielo ? 8 : 7;
        const puntos = Array.from({ length: lados }, (_, i) => {
            const a = (i / lados) * Math.PI * 2;
            return [Math.cos(a) * r * (0.72 + Math.random() * 0.38), Math.sin(a) * r * (0.62 + Math.random() * 0.32)];
        });
        estado.obstaculos.push({
            d, dx: (Math.random() * 2 - 1) * mitad, r, hielo, puntos,
            giro: Math.random() * Math.PI, vgiro: (Math.random() - 0.5) * 0.4,
            fase: Math.random() * 6, roto: 0
        });
    }


    function estallido(x, y, hielo) {
        for (let i = 0; i < 16; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = 40 + Math.random() * 110;
            estado.particulas.push({
                tipo: i < 9 ? (hielo ? "esquirla" : "piedra") : "gota",
                x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
                vida: 0.6 + Math.random() * 0.4, edad: 0,
                tam: i < 9 ? 2 + Math.random() * 3 : 1.2 + Math.random() * 1.6,
                giro: Math.random() * 6
            });
        }
    }


    function chispasFinales() {
        for (let i = 0; i < 70; i++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
            const v = 60 + Math.random() * 170;
            estado.particulas.push({
                tipo: "chispa",
                x: estado.x + (Math.random() - 0.5) * 40, y: yBarco() - 10,
                vx: Math.cos(a) * v, vy: Math.sin(a) * v,
                vida: 1.4 + Math.random() * 1.2, edad: 0,
                tam: 3 + Math.random() * 5
            });
        }
    }


    // ---------- Control: arrastrar (o tocar) en cualquier sitio ----------
    let arrastrando = false;

    const apuntar = evento => {
        const caja = lienzo.getBoundingClientRect();
        estado.objetivo = Math.min(ancho - 10, Math.max(10, evento.clientX - caja.left));
    };

    lienzo.addEventListener("pointerdown", evento => {
        arrastrando = true;
        apuntar(evento);
        try { lienzo.setPointerCapture(evento.pointerId); } catch (error) { /* nada */ }
    });
    lienzo.addEventListener("pointermove", evento => {
        if (arrastrando) {
            apuntar(evento);
        }
    });
    ["pointerup", "pointercancel"].forEach(tipo =>
        lienzo.addEventListener(tipo, () => { arrastrando = false; }));


    // ---------- Dibujo ----------

    function bordesRio() {
        const izquierda = [], derecha = [];
        for (let y = -24; y <= alto + 24; y += 12) {
            const c = centroRio(distanciaEn(y)), m = anchoRio() / 2;
            izquierda.push([c - m, y]);
            derecha.push([c + m, y]);
        }
        return { izquierda, derecha };
    }


    function trazarRio(izquierda, derecha, margen = 0) {
        ctx.beginPath();
        izquierda.forEach(([x, y], i) => (i ? ctx.lineTo(x - margen, y) : ctx.moveTo(x - margen, y)));
        derecha.slice().reverse().forEach(([x, y]) => ctx.lineTo(x + margen, y));
        ctx.closePath();
    }


    function dibujarOrillas(izquierda, derecha) {

        // Nieve con un tono azulado de anochecer
        const nieve = ctx.createLinearGradient(0, 0, 0, alto);
        nieve.addColorStop(0, "#7f8ba3");
        nieve.addColorStop(0.6, "#9aa4b8");
        nieve.addColorStop(1, "#aeb5c4");
        ctx.fillStyle = nieve;
        ctx.fillRect(0, 0, ancho, alto);

        // Huellas y montoncitos de nieve, fijos al terreno
        for (let y = -30; y < alto + 30; y += 26) {
            const d = distanciaEn(y);
            const fila = Math.floor(d / 26);
            const yy = y + (((d % 26) + 26) % 26) - 13;
            for (let k = 0; k < 3; k++) {
                const px = azar(fila * 7 + k) * ancho;
                ctx.fillStyle = "rgba(120, 130, 155, 0.16)";
                ctx.beginPath();
                ctx.ellipse(px, yy, 5 + azar(fila + k) * 6, 2.2, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "rgba(225, 230, 240, 0.55)";
                ctx.beginPath();
                ctx.ellipse(px - 1, yy - 1.2, 4 + azar(fila + k) * 5, 1.6, 0, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Árboles nevados (vistos desde arriba) en las orillas
        for (let y = -60; y < alto + 80; y += 64) {
            const d = distanciaEn(y);
            const fila = Math.floor(d / 64);
            const yy = y + (((d % 64) + 64) % 64) - 32;
            [-1, 1].forEach(lado => {
                if (azar(fila * 3 + lado) < 0.35) {
                    return;
                }
                const c = centroRio(distanciaEn(yy)), m = anchoRio() / 2;
                const x = c + lado * (m + 30 + azar(fila + lado * 9) * 24);
                if (x < -10 || x > ancho + 10) {
                    return;
                }
                const r = 11 + azar(fila * 5 + lado) * 6;
                const estrella = (radio, puntas, giro) => {
                    ctx.beginPath();
                    for (let k = 0; k < puntas * 2; k++) {
                        const a = giro + (k / (puntas * 2)) * Math.PI * 2;
                        const rr = k % 2 ? radio * 0.55 : radio;
                        ctx.lineTo(x + Math.cos(a) * rr, yy + Math.sin(a) * rr);
                    }
                    ctx.closePath();
                };
                ctx.fillStyle = "rgba(20, 28, 48, 0.35)";
                ctx.beginPath(); ctx.ellipse(x + 5, yy + 6, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
                estrella(r, 9, fila);
                ctx.fillStyle = "#2f4a45";
                ctx.fill();
                estrella(r * 0.72, 8, fila + 0.3);
                ctx.fillStyle = "#3f5f57";
                ctx.fill();
                estrella(r * 0.55, 7, fila + 0.6);
                ctx.fillStyle = "rgba(240, 244, 248, 0.92)";
                ctx.fill();
                ctx.fillStyle = "#e9eef3";
                ctx.beginPath(); ctx.arc(x, yy, r * 0.18, 0, Math.PI * 2); ctx.fill();
            });
        }

        // Muro de piedra con nieve encima, a lo largo de la orilla
        trazarRio(izquierda, derecha, 11);
        ctx.fillStyle = "#8f8072";
        ctx.fill();
        trazarRio(izquierda, derecha, 8);
        ctx.fillStyle = "#b4a491";
        ctx.fill();
        trazarRio(izquierda, derecha, 5.5);
        ctx.fillStyle = "#f4f4f6";
        ctx.fill();
    }


    function dibujarAgua(izquierda, derecha) {

        ctx.save();
        trazarRio(izquierda, derecha, 0);
        ctx.clip();

        // Profundidad: más oscuro arriba, el reflejo del cielo del atardecer cerca
        const agua = ctx.createLinearGradient(0, 0, 0, alto);
        agua.addColorStop(0, "#172c45");
        agua.addColorStop(0.55, "#24486a");
        agua.addColorStop(1, "#2f5f80");
        ctx.fillStyle = agua;
        ctx.fillRect(0, 0, ancho, alto);

        const cielo = ctx.createRadialGradient(ancho * 0.5, alto * 0.08, 10, ancho * 0.5, alto * 0.08, alto * 0.75);
        cielo.addColorStop(0, `rgba(246, 168, 120, ${0.42 + estado.luzPuente * 0.2})`);
        cielo.addColorStop(0.45, "rgba(214, 120, 140, 0.16)");
        cielo.addColorStop(1, "rgba(214, 120, 140, 0)");
        ctx.fillStyle = cielo;
        ctx.fillRect(0, 0, ancho, alto);

        // Sombra del muro sobre el agua
        ctx.lineWidth = 14;
        ctx.strokeStyle = "rgba(8, 16, 30, 0.28)";
        ctx.beginPath();
        izquierda.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
        ctx.beginPath();
        derecha.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();

        // Corriente: líneas largas que fluyen hacia abajo
        ctx.lineCap = "round";
        for (let k = 0; k < 20; k++) {
            const largoLinea = 26 + azar(k) * 40;
            const periodo = alto + 80;
            const desplazamiento = (estado.recorrido * (0.9 + azar(k + 3) * 0.5) + azar(k + 7) * periodo) % periodo;
            const y = desplazamiento - 40;
            const c = centroRio(distanciaEn(y));
            const x = c + (azar(k + 11) - 0.5) * anchoRio() * 0.85;
            ctx.strokeStyle = `rgba(190, 220, 240, ${0.08 + azar(k + 5) * 0.14})`;
            ctx.lineWidth = 1 + azar(k + 2) * 1.2;
            ctx.beginPath();
            ctx.moveTo(x, y - largoLinea / 2);
            ctx.quadraticCurveTo(x + Math.sin(estado.tiempo + k) * 3, y, x, y + largoLinea / 2);
            ctx.stroke();
        }

        // Destellos que titilan
        for (let k = 0; k < 26; k++) {
            const periodo = alto + 40;
            const y = ((estado.recorrido * 1.05 + azar(k * 3) * periodo) % periodo) - 20;
            const c = centroRio(distanciaEn(y));
            const x = c + (azar(k * 5) - 0.5) * anchoRio() * 0.9;
            const brillo = Math.max(0, Math.sin(estado.tiempo * (2 + azar(k) * 3) + k));
            if (brillo > 0.55) {
                ctx.globalAlpha = (brillo - 0.55) * 1.6;
                ctx.drawImage(luzChispa, x - 5, y - 5, 10, 10);
            }
        }
        ctx.globalAlpha = 1;

        ctx.restore();
    }


    // Farolas a lo largo de los dos muros, con su reflejo temblando en el agua
    function dibujarFarolas() {
        const paso = 132;
        for (let y = -paso; y < alto + paso; y += paso) {
            const d = distanciaEn(y);
            const fila = Math.floor(d / paso);
            const yy = y + (((d % paso) + paso) % paso) - paso / 2;
            const c = centroRio(distanciaEn(yy)), m = anchoRio() / 2;
            [-1, 1].forEach(lado => {
                const x = c + lado * (m + 9);
                const parpadeo = 0.85 + Math.sin(estado.tiempo * 3 + fila + lado) * 0.08;

                // Reflejo: trazos cálidos que ondulan hacia el centro del río
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                for (let k = 1; k <= 6; k++) {
                    const rx = x - lado * (k * 7);
                    const ondula = Math.sin(estado.tiempo * 4 + k * 1.7 + fila) * 2.5;
                    ctx.fillStyle = `rgba(255, 190, 110, ${(0.5 - k * 0.07) * parpadeo})`;
                    ctx.fillRect(rx - 4 + ondula, yy - 1.4 + (k % 2 ? 2.4 : -2.4), 8 - k * 0.6, 2.6);
                }
                ctx.globalAlpha = 0.7 * parpadeo;
                ctx.drawImage(luzFarola, x - 46, yy - 46, 92, 92);
                ctx.restore();

                // La farola
                ctx.fillStyle = "#3a3633";
                ctx.beginPath(); ctx.arc(x, yy, 3.6, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#ffe2a8";
                ctx.beginPath(); ctx.arc(x, yy, 2.2, 0, Math.PI * 2); ctx.fill();
            });
        }
    }


    function dibujarObstaculos() {
        estado.obstaculos.forEach(o => {
            const y = yDe(o.d) + Math.sin(estado.tiempo * 1.6 + o.fase) * 1.2;
            const x = centroRio(o.d) + o.dx;
            o.pantalla = [x, y];
            if (y < -50 || y > alto + 50) {
                return;
            }
            o.giro += o.vgiro * 0.016;

            ctx.save();
            ctx.translate(x, y);
            ctx.globalAlpha = 1 - o.roto;
            ctx.rotate(o.giro);
            const escala = 1 + o.roto * 0.35;
            ctx.scale(escala, escala);

            // Espuma alrededor
            ctx.strokeStyle = "rgba(220, 238, 248, 0.35)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(0, 0, o.r * 1.15 + Math.sin(estado.tiempo * 3 + o.fase) * 1.5, o.r * 0.95, 0, 0, Math.PI * 2);
            ctx.stroke();

            // Sombra bajo el agua
            ctx.save();
            ctx.translate(3, 5);
            ctx.beginPath();
            o.puntos.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
            ctx.closePath();
            ctx.fillStyle = "rgba(5, 15, 30, 0.35)";
            ctx.fill();
            ctx.restore();

            ctx.beginPath();
            o.puntos.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
            ctx.closePath();

            if (o.hielo) {
                const g = ctx.createLinearGradient(-o.r, -o.r, o.r, o.r);
                g.addColorStop(0, "#ffffff");
                g.addColorStop(0.6, "#e3f1f7");
                g.addColorStop(1, "#b9d8e6");
                ctx.fillStyle = g;
                ctx.fill();
                ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
                ctx.lineWidth = 1.2;
                ctx.stroke();
                ctx.strokeStyle = "rgba(140, 190, 212, 0.75)";
                ctx.beginPath();
                ctx.moveTo(-o.r * 0.45, -o.r * 0.1); ctx.lineTo(0, o.r * 0.12); ctx.lineTo(o.r * 0.35, -o.r * 0.25);
                ctx.stroke();
            } else {
                const g = ctx.createLinearGradient(-o.r, -o.r, o.r, o.r);
                g.addColorStop(0, "#8c857c");
                g.addColorStop(1, "#4e4944");
                ctx.fillStyle = g;
                ctx.fill();
                ctx.fillStyle = "rgba(250, 250, 252, 0.92)";
                ctx.beginPath();
                ctx.ellipse(-o.r * 0.12, -o.r * 0.3, o.r * 0.55, o.r * 0.3, -0.3, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        });
    }


    function dibujarEstela() {
        // Ondas circulares que se abren
        estado.ondas.forEach(o => {
            const t = o.edad / o.vida;
            ctx.strokeStyle = `rgba(220, 238, 250, ${0.35 * (1 - t)})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(o.x, o.y, 8 + t * 26, 5 + t * 14, 0, 0, Math.PI * 2);
            ctx.stroke();
        });

        // Estela en V
        ctx.lineCap = "round";
        for (let i = 1; i < estado.estela.length; i++) {
            const a = estado.estela[i - 1], b = estado.estela[i];
            const t = i / estado.estela.length;
            ctx.strokeStyle = `rgba(235, 245, 252, ${0.42 * (1 - t)})`;
            ctx.lineWidth = 2.2 * (1 - t) + 0.4;
            [-1, 1].forEach(lado => {
                ctx.beginPath();
                ctx.moveTo(a.x + lado * (6 + (i - 1) * 1.15), a.y);
                ctx.lineTo(b.x + lado * (6 + i * 1.15), b.y);
                ctx.stroke();
            });
        }
    }


    function dibujarBarco() {
        const x = estado.x, y = yBarco();
        const vaiven = Math.sin(estado.tiempo * 3.2) * 0.04;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(estado.giro + vaiven);

        // Sombra en el agua
        ctx.fillStyle = "rgba(5, 15, 30, 0.38)";
        ctx.beginPath();
        ctx.ellipse(4, 9, 20, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Casco: dos caras de papel doblado
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#b9ab98";
        ctx.lineWidth = 1.3;
        ctx.fillStyle = "#f6f0e6";
        ctx.beginPath();
        ctx.moveTo(-20, -1); ctx.lineTo(0, -1); ctx.lineTo(0, 11); ctx.lineTo(-12, 11);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fffdf9";
        ctx.beginPath();
        ctx.moveTo(0, -1); ctx.lineTo(20, -1); ctx.lineTo(12, 11); ctx.lineTo(0, 11);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        // Vela con su pliegue
        ctx.fillStyle = "#ece4d7";
        ctx.beginPath();
        ctx.moveTo(-11, -1); ctx.lineTo(0, -27); ctx.lineTo(0, -1);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(0, -27); ctx.lineTo(11, -1); ctx.lineTo(0, -1);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        // Corazón pintado
        ctx.fillStyle = "#c0533f";
        ctx.beginPath();
        ctx.moveTo(5, -8);
        ctx.bezierCurveTo(5, -10.6, 8.6, -10.6, 8.6, -8);
        ctx.bezierCurveTo(8.6, -5.9, 5, -4.3, 5, -4.3);
        ctx.bezierCurveTo(5, -4.3, 1.4, -5.9, 1.4, -8);
        ctx.bezierCurveTo(1.4, -10.6, 5, -10.6, 5, -8);
        ctx.fill();

        ctx.restore();

        // Luz cálida sobre el barco al llegar al puente
        if (estado.luzPuente > 0) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = estado.luzPuente * 0.35;
            ctx.drawImage(luzFarola, x - 46, y - 52, 92, 92);
            ctx.restore();
        }
    }


    // El puente de piedra con arcos y farolas que se encienden al acercarse
    function dibujarPuente(capa) {
        const y = yDe(largo);
        if (y < -140 || y > alto + 90) {
            return;
        }
        const c = centroRio(largo), m = anchoRio() / 2 + 40;
        const izquierda = c - m, derecha = c + m;
        const grosor = 38;

        if (capa === "sombra") {
            const g = ctx.createLinearGradient(0, y + grosor / 2, 0, y + grosor / 2 + 34);
            g.addColorStop(0, "rgba(5, 12, 25, 0.5)");
            g.addColorStop(1, "rgba(5, 12, 25, 0)");
            ctx.fillStyle = g;
            ctx.fillRect(izquierda, y + grosor / 2, derecha - izquierda, 34);
            return;
        }

        // Tablero de piedra
        const piedra = ctx.createLinearGradient(0, y - grosor / 2, 0, y + grosor / 2);
        piedra.addColorStop(0, "#c8ab8a");
        piedra.addColorStop(1, "#a88b6c");
        ctx.fillStyle = piedra;
        ctx.fillRect(izquierda, y - grosor / 2, derecha - izquierda, grosor);

        // Adoquines
        ctx.strokeStyle = "rgba(90, 60, 40, 0.28)";
        ctx.lineWidth = 1;
        for (let fila = 0; fila < 3; fila++) {
            const yy = y - grosor / 2 + 8 + fila * 10;
            ctx.beginPath(); ctx.moveTo(izquierda, yy); ctx.lineTo(derecha, yy); ctx.stroke();
            for (let x = izquierda + (fila % 2) * 9; x < derecha; x += 18) {
                ctx.beginPath(); ctx.moveTo(x, yy - 8); ctx.lineTo(x, yy + 2); ctx.stroke();
            }
        }

        // Pretiles nevados
        ctx.fillStyle = "#8b7560";
        ctx.fillRect(izquierda, y - grosor / 2 - 5, derecha - izquierda, 6);
        ctx.fillRect(izquierda, y + grosor / 2 - 2, derecha - izquierda, 6);
        ctx.fillStyle = "#f6f6f8";
        ctx.fillRect(izquierda, y - grosor / 2 - 6, derecha - izquierda, 3.5);
        ctx.fillRect(izquierda, y + grosor / 2 - 3, derecha - izquierda, 3.5);

        // Farolas del puente
        const farolas = 4;
        for (let i = 0; i < farolas; i++) {
            const x = izquierda + 22 + i * ((derecha - izquierda - 44) / (farolas - 1));
            [y - grosor / 2 - 3, y + grosor / 2].forEach(fy => {
                if (estado.luzPuente > 0.02) {
                    ctx.save();
                    ctx.globalCompositeOperation = "lighter";
                    ctx.globalAlpha = estado.luzPuente * (0.75 + Math.sin(estado.tiempo * 4 + i) * 0.1);
                    ctx.drawImage(luzFarola, x - 40, fy - 40, 80, 80);
                    ctx.restore();
                }
                ctx.fillStyle = "#3a3633";
                ctx.beginPath(); ctx.arc(x, fy, 3.4, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = estado.luzPuente > 0.1 ? "#ffe6b0" : "#8b8178";
                ctx.beginPath(); ctx.arc(x, fy, 2, 0, Math.PI * 2); ctx.fill();
            });
        }
    }


    function dibujarParticulas(dt) {
        estado.particulas.forEach(p => {
            p.edad += dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= 0.96;
            p.vy = p.vy * 0.96 + (p.tipo === "chispa" ? -12 : 90) * dt;
            const vida = Math.max(0, 1 - p.edad / p.vida);
            if (!vida) {
                return;
            }
            if (p.tipo === "chispa") {
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                ctx.globalAlpha = vida;
                ctx.drawImage(luzChispa, p.x - p.tam, p.y - p.tam, p.tam * 2, p.tam * 2);
                ctx.restore();
            } else if (p.tipo === "gota") {
                ctx.fillStyle = `rgba(225, 242, 252, ${vida * 0.9})`;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.tam, 0, Math.PI * 2); ctx.fill();
            } else {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.giro + p.edad * 8);
                ctx.fillStyle = p.tipo === "esquirla" ? `rgba(240, 250, 255, ${vida})` : `rgba(120, 112, 104, ${vida})`;
                ctx.fillRect(-p.tam / 2, -p.tam / 2, p.tam, p.tam * 0.6);
                ctx.restore();
            }
        });
        estado.particulas = estado.particulas.filter(p => p.edad < p.vida);
    }


    function dibujarNieve(dt) {
        estado.copos.forEach(copo => {
            copo.y += (copo.v * dt) / alto;
            copo.f += dt * (0.6 + copo.capa * 0.4);
            if (copo.y > 1.05) {
                copo.y = -0.05;
                copo.x = Math.random();
            }
            const x = copo.x * ancho + Math.sin(copo.f) * 8 * copo.capa;
            const y = copo.y * alto;
            if (copo.capa > 1.2) {
                ctx.globalAlpha = 0.7;
                ctx.drawImage(copoSuave, x - copo.r * 2, y - copo.r * 2, copo.r * 4, copo.r * 4);
                ctx.globalAlpha = 1;
            } else {
                ctx.fillStyle = `rgba(255, 255, 255, ${0.55 + copo.capa * 0.3})`;
                ctx.beginPath(); ctx.arc(x, y, copo.r, 0, Math.PI * 2); ctx.fill();
            }
        });
    }


    // ---------- Bucle ----------
    let anterior = performance.now();

    function paso(momento) {

        if (!lienzo.isConnected) {
            return;     // la ventana se cerró
        }

        const dt = Math.min(0.05, (momento - anterior) / 1000);
        anterior = momento;
        estado.tiempo += dt;

        // En portada y cuenta atrás el río ya fluye, despacio
        let velocidad = 0;

        if (estado.fase === "portada" || estado.fase === "cuenta") {
            velocidad = BARCO.velocidad * 0.35;
        }

        if (estado.fase === "jugando") {

            estado.frenado = Math.max(0, estado.frenado - dt);
            velocidad = BARCO.velocidad * (estado.frenado > 0 ? 0.45 : 1);

            // Obstáculos nuevos (no en el último tramo, para el puente)
            estado.siguiente -= dt;
            if (estado.siguiente <= 0 && estado.recorrido < largo - alto * 1.1) {
                crearObstaculo();
                estado.siguiente = 0.55 + Math.random() * 0.55;
            }

            // Choques
            estado.obstaculos.forEach(o => {
                if (o.roto || !o.pantalla) {
                    return;
                }
                const [ox, oy] = o.pantalla;
                if (Math.hypot(ox - estado.x, oy - (yBarco() - 6)) < o.r + 13) {
                    o.roto = 0.01;
                    estado.frenado = 0.7;
                    estado.temblor = 0.35;
                    estado.giro = (ox < estado.x ? 1 : -1) * 0.5;
                    estallido(ox, oy, o.hielo);
                    if (momento - estado.ultimoChoque > 1200) {
                        api.decir(BARCO.choques[Math.floor(Math.random() * BARCO.choques.length)], "mal");
                        estado.ultimoChoque = momento;
                    }
                }
            });

            // Progreso y ánimos
            const fraccion = estado.recorrido / largo;
            barra.style.width = `${(fraccion * 100).toFixed(1)}%`;
            marca.style.left = `${(fraccion * 100).toFixed(1)}%`;
            const hito = BARCO.hitos[estado.hito];
            if (hito && fraccion >= hito[0]) {
                api.decir(hito[1]);
                estado.hito++;
            }
        }

        if (estado.fase === "llegada") {
            velocidad = BARCO.velocidad * 0.25;
        }

        // Avance del río (en la llegada sigue un poquito para pasar bajo el puente)
        const tope = estado.fase === "llegada" ? largo + 70 : largo;
        estado.recorrido = Math.min(tope, estado.recorrido + velocidad * dt);

        // Las luces del puente se encienden en el último tramo
        const objetivoLuz = estado.recorrido > largo * 0.78 ? 1 : 0;
        estado.luzPuente += (objetivoLuz - estado.luzPuente) * Math.min(1, dt * 1.6);

        // El barco sigue al dedo, sin salirse del agua
        const c = centroRio(estado.recorrido), m = anchoRio() / 2 - 22;
        if (estado.fase !== "jugando") {
            estado.objetivo = estado.fase === "llegada" ? centroRio(largo) : c;
        }
        estado.objetivo = Math.min(c + m, Math.max(c - m, estado.objetivo));
        const antes = estado.x;
        estado.x += (estado.objetivo - estado.x) * Math.min(1, dt * 7);
        estado.x = Math.min(c + m, Math.max(c - m, estado.x));
        const inclinacion = Math.max(-0.35, Math.min(0.35, (estado.x - antes) * 0.06));
        estado.giro += (inclinacion - estado.giro) * Math.min(1, dt * 8);

        // Estela y ondas
        estado.estela.unshift({ x: estado.x, y: yBarco() + 10 });
        estado.estela.forEach(p => { p.y += velocidad * dt; });
        estado.estela = estado.estela.slice(0, 26);
        estado.siguienteOnda -= dt;
        if (estado.siguienteOnda <= 0) {
            estado.ondas.push({ x: estado.x, y: yBarco() + 4, edad: 0, vida: 1.3 });
            estado.siguienteOnda = 0.45;
        }
        estado.ondas.forEach(o => { o.edad += dt; o.y += velocidad * dt; });
        estado.ondas = estado.ondas.filter(o => o.edad < o.vida);

        // Restos de hielo que se deshacen
        estado.obstaculos.forEach(o => {
            if (o.roto) {
                o.roto = Math.min(1, o.roto + dt * 2.6);
            }
        });
        estado.obstaculos = estado.obstaculos.filter(o => o.roto < 1 && o.d > estado.recorrido - 90);

        // ¡Bajo el puente!
        if (estado.fase === "jugando" && estado.recorrido >= largo) {
            estado.fase = "llegada";
            barra.style.width = "100%";
            marca.style.left = "100%";
            api.bloquear();
            escena.classList.add("llegada");
            chispasFinales();
            api.decir("⛵ ¡Bajo el puente! Y lo cruzaremos más de una vez…", "bien");
            api.ganar({ confeti: 900, espera: 3400 });
        }

        // ---- Pintar ----
        const temblor = estado.temblor > 0 ? (Math.random() - 0.5) * 6 * (estado.temblor / 0.35) : 0;
        estado.temblor = Math.max(0, estado.temblor - dt);

        ctx.save();
        ctx.translate(temblor, temblor * 0.6);

        const { izquierda, derecha } = bordesRio();
        dibujarOrillas(izquierda, derecha);
        dibujarAgua(izquierda, derecha);
        dibujarPuente("sombra");
        dibujarObstaculos();
        dibujarEstela();
        dibujarBarco();
        dibujarFarolas();
        dibujarPuente("tablero");
        dibujarParticulas(dt);
        dibujarNieve(dt);

        ctx.restore();

        if (vineta) {
            ctx.drawImage(vineta, 0, 0, ancho, alto);
        }

        requestAnimationFrame(paso);
    }

    requestAnimationFrame(paso);


    // ---------- Empezar: cuenta atrás ----------
    zona.querySelector("[data-barco-empezar]").addEventListener("click", event => {

        event.currentTarget.disabled = true;
        portada.classList.add("fuera");
        api.esperar(450, () => { portada.hidden = true; });

        if (api.reducir) {
            estado.fase = "jugando";
            api.decir("¡Rumbo al puente! Esquiva el hielo. 🧊");
            return;
        }

        estado.fase = "cuenta";
        const numeros = ["3", "2", "1", "¡Ya!"];
        numeros.forEach((texto, i) => {
            api.esperar(350 + i * 650, () => {
                cuenta.textContent = texto;
                cuenta.classList.remove("late");
                void cuenta.offsetWidth;
                cuenta.classList.add("late");
                if (i === numeros.length - 1) {
                    estado.fase = "jugando";
                    api.decir("¡Rumbo al puente! Esquiva el hielo. 🧊");
                }
            });
        });
    });

    window.addEventListener("resize", () => {
        if (lienzo.isConnected) {
            medir();
        }
    });

    // Cartel final sincronizado con la llegada
    const observador = new MutationObserver(() => {
        if (escena.classList.contains("llegada")) {
            cartelFinal.classList.add("visible");
            observador.disconnect();
        }
    });
    observador.observe(escena, { attributes: true, attributeFilter: ["class"] });
}


const JUEGOS_PISTAS = {
    maleta: {
        titulo: "Haz la maleta, justiciera",
        sub: "Mete solo lo que vas a necesitar.",
        montar: montarMaleta
    },
    barco: {
        titulo: "Río abajo",
        sub: "Guía el barquito de papel hasta el puente.",
        montar: montarBarco
    },
    termometro: {
        titulo: "Frío, frío… ¡caliente!",
        sub: "¿Qué temperatura crees que hará?",
        montar: montarTermometro
    },
    trileros: {
        titulo: "Encuentra el Godello",
        sub: "Tres botellas, una uva. No le quites ojo.",
        montar: montarTrileros
    },
    examen: {
        titulo: "Examen sorpresa de Historia del Arte",
        sub: "Encuentra las 3 diferencias… y luego, la pregunta.",
        montar: montarExamen
    },
    escalera: {
        titulo: "¿Hasta arriba?",
        sub: "Cuatro rellanos, cuatro preguntas… y una palabra.",
        montar: montarEscalera
    }
};


/* =========================================================
   REGALO
   ========================================================= */

/* =========================================================
   ESCENAS ILUSTRADAS DEL REGALO
   Dibujos propios en SVG; nada que dé pistas del destino.
   ========================================================= */

const CHISPAS = `
    <g class="escena-chispas" fill="#ffe9c7">
        <path class="chispa" style="--d:0s" d="M14 22 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" />
        <path class="chispa" style="--d:.7s" d="M104 16 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" />
        <path class="chispa" style="--d:1.3s" d="M100 70 l1.4 3.4 3.4 1.4 -3.4 1.4 -1.4 3.4 -1.4 -3.4 -3.4 -1.4 3.4 -1.4z" />
        <path class="chispa" style="--d:.4s" d="M10 78 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z" />
    </g>
`;

const ESCENAS = {

    regalo: `
        <svg viewBox="0 0 120 110" aria-hidden="true">
            ${CHISPAS}
            <g class="regalo-caja">
                <rect x="24" y="50" width="72" height="54" rx="6" fill="#c9765b" />
                <rect x="24" y="50" width="72" height="10" fill="#000" opacity=".12" />
                <rect x="55" y="50" width="10" height="54" fill="#f3d27a" />
            </g>
            <g class="regalo-tapa">
                <rect x="18" y="36" width="84" height="17" rx="5" fill="#dc8e70" />
                <rect x="55" y="36" width="10" height="17" fill="#f6dc8e" />
                <path d="M60 36 C 46 14, 26 20, 38 33 C 44 38, 54 37, 60 36 Z" fill="#f3d27a" />
                <path d="M60 36 C 74 14, 94 20, 82 33 C 76 38, 66 37, 60 36 Z" fill="#e6b955" />
                <circle cx="60" cy="35" r="5.5" fill="#d9a441" />
            </g>
        </svg>
    `,

    maleta: `
        <svg viewBox="0 0 120 110" aria-hidden="true">
            ${CHISPAS}
            <g class="maleta">
                <path d="M47 32 V22 a7 7 0 0 1 7 -7 h12 a7 7 0 0 1 7 7 V32" fill="none" stroke="#e9dcc7" stroke-width="5" stroke-linecap="round" />
                <rect x="18" y="30" width="84" height="64" rx="11" fill="#c9765b" />
                <rect x="18" y="30" width="84" height="64" rx="11" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2" />
                <rect x="34" y="30" width="8" height="64" fill="#8f4f3a" />
                <rect x="78" y="30" width="8" height="64" fill="#8f4f3a" />
                <circle cx="60" cy="52" r="12" fill="#ffe9c7" />
                <text x="60" y="56.5" text-anchor="middle" font-family="Georgia, serif" font-size="12" font-weight="700" fill="#8f4f3a">30</text>
                <rect x="47" y="70" width="18" height="14" rx="3" fill="#f3d27a" transform="rotate(-8 56 77)" />
                <text x="56" y="81" text-anchor="middle" font-size="10" fill="#8f4f3a" transform="rotate(-8 56 77)">✦</text>
                <circle cx="94" cy="80" r="6" fill="#ffe9c7" />
                <text x="94" y="83.5" text-anchor="middle" font-size="8" fill="#c0392b">♥</text>
                <circle cx="30" cy="99" r="4" fill="#2a2048" />
                <circle cx="90" cy="99" r="4" fill="#2a2048" />
            </g>
        </svg>
    `,

    candado: `
        <svg viewBox="0 0 120 110" aria-hidden="true">
            <defs>
                <linearGradient id="oro-candado" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stop-color="#f6dc8e" />
                    <stop offset=".55" stop-color="#e6b955" />
                    <stop offset="1" stop-color="#b8862f" />
                </linearGradient>
            </defs>
            ${CHISPAS}
            <circle class="candado-halo" cx="60" cy="66" r="34" fill="#ffe9c7" opacity=".12" />
            <g class="candado">
                <path class="candado-arco" d="M41 54 V38 a19 19 0 0 1 38 0 V54" fill="none" stroke="#e6c06a" stroke-width="9" stroke-linecap="round" />
                <rect x="28" y="50" width="64" height="50" rx="11" fill="url(#oro-candado)" />
                <rect x="28" y="50" width="64" height="50" rx="11" fill="none" stroke="#fff6e8" stroke-opacity=".35" stroke-width="1.5" />
                <circle cx="60" cy="70" r="6.5" fill="#6f3828" />
                <path d="M57 72 h6 l2 15 h-10 z" fill="#6f3828" />
            </g>
        </svg>
    `
};


function crearEscena(nombre, extra = "") {

    return `
        <div class="paso-escena escena-${nombre}">
            ${ESCENAS[nombre] || ""}
            ${extra}
        </div>
    `;
}


/* =========================================================
   ÁLBUM DE RECUERDOS
   Polaroids que caen una sobre otra, con su matasellos.
   ========================================================= */

let indiceRecuerdo = -1;


/*
 * Sellos del cuaderno: uno por viaje, cada uno con su tinta.
 */
const TINTAS = ["#8f4f3a", "#3d5a80", "#5f7f5a", "#7a4c78"];

function crearSelloCuaderno(recuerdo, indice) {

    const giros = [-12, 9, -5, 14];
    const id = `arco-cuaderno-${indice}`;

    return `
        <span class="sello-cuaderno" style="--i:${indice}; --tinta:${TINTAS[indice % TINTAS.length]}; --giro:${giros[indice % giros.length]}deg">
            <svg viewBox="0 0 100 100">
                <defs>
                    <path id="${id}" d="M 17 52 A 33 33 0 0 1 83 52" />
                    <path id="${id}-b" d="M 21 56 A 30 30 0 0 0 79 56" />
                </defs>
                <circle cx="50" cy="50" r="45" />
                <circle class="interior" cx="50" cy="50" r="38" />
                <text><textPath href="#${id}" startOffset="50%" text-anchor="middle">${escaparHTML(recuerdo.sello || recuerdo.lugar)}</textPath></text>
                <text class="pie"><textPath href="#${id}-b" startOffset="50%" text-anchor="middle">${ANIO_RECUERDOS}</textPath></text>
                <text class="numero" x="50" y="60" text-anchor="middle">${indice + 1}</text>
            </svg>
        </span>
    `;
}


/*
 * El sello del viaje nº 5. Nada del destino: solo el número
 * del viaje, las fechas y sus 30.
 */
function crearSelloDorado() {

    return `
        <span class="sello-dorado">
            <svg viewBox="0 0 120 120">
                <defs>
                    <path id="arco-dorado" d="M 20 62 A 40 40 0 0 1 100 62" />
                    <path id="arco-dorado-b" d="M 24 66 A 36 36 0 0 0 96 66" />
                    <radialGradient id="tinta-dorada" cx=".35" cy=".3" r=".8">
                        <stop offset="0" stop-color="#f6dc8e" />
                        <stop offset=".6" stop-color="#d9a441" />
                        <stop offset="1" stop-color="#a8762a" />
                    </radialGradient>
                </defs>
                <circle class="fondo" cx="60" cy="60" r="56" />
                <circle class="aro" cx="60" cy="60" r="50" />
                <circle class="aro fino" cx="60" cy="60" r="43" />
                <text class="arco"><textPath href="#arco-dorado" startOffset="50%" text-anchor="middle">VIAJE Nº ${RECUERDOS.length + 1}</textPath></text>
                <text class="arco pie"><textPath href="#arco-dorado-b" startOffset="50%" text-anchor="middle">18 · 21 DIC · ${ANIO_RECUERDOS}</textPath></text>
                <text class="treinta" x="60" y="72" text-anchor="middle">30</text>
                <text class="estrella" x="60" y="40" text-anchor="middle">✦</text>
            </svg>
        </span>
    `;
}


function crearPolaroid(recuerdo, indice) {

    const figura =
        document.createElement("figure");

    // Cada foto, un poco torcida a su manera
    const giros = [-4, 3, -2, 4, -3];

    figura.className = "polaroid";
    figura.style.setProperty("--giro", `${giros[indice % giros.length]}deg`);

    figura.innerHTML = `
        <span class="cinta" aria-hidden="true"></span>

        <div class="polaroid-foto">
            <img src="${escaparAtributo(recuerdo.foto)}" alt="${escaparAtributo(recuerdo.lugar)}" draggable="false">
        </div>

        <figcaption>
            <span class="polaroid-lugar">${escaparHTML(recuerdo.lugar)}</span>
            ${
                recuerdo.nota
                    ? `<span class="polaroid-nota">${escaparHTML(recuerdo.nota)}</span>`
                    : `<span class="polaroid-zona">${escaparHTML(recuerdo.zona || "")}</span>`
            }
        </figcaption>

        <span class="matasellos" aria-hidden="true">
            <svg viewBox="0 0 100 100">
                <defs>
                    <path id="arco-${indice}" d="M 18 50 A 32 32 0 0 1 82 50" />
                </defs>
                <circle cx="50" cy="50" r="44" />
                <circle cx="50" cy="50" r="38" />
                <text><textPath href="#arco-${indice}" startOffset="50%" text-anchor="middle">${escaparHTML(recuerdo.sello || recuerdo.lugar)}</textPath></text>
                <text class="matasellos-anio" x="50" y="64" text-anchor="middle">${ANIO_RECUERDOS}</text>
                <path class="matasellos-ondas" d="M 96 40 q 8 -4 16 0 t 16 0 t 16 0 M 96 52 q 8 -4 16 0 t 16 0 t 16 0 M 96 64 q 8 -4 16 0 t 16 0 t 16 0" />
            </svg>
        </span>
    `;

    // Tocar la foto también pasa a la siguiente
    figura.addEventListener("click", () => {
        if (figura.classList.contains("actual")) {
            siguienteRecuerdo();
        }
    });

    return figura;
}


function iniciarRecuerdos() {

    const album =
        document.querySelector("#gift-modal [data-album]");

    if (!album || album.childElementCount) {
        return;
    }

    indiceRecuerdo = -1;

    // Esperamos a que el paso haya entrado
    setTimeout(siguienteRecuerdo, 420);
}


function siguienteRecuerdo() {

    const album =
        document.querySelector("#gift-modal [data-album]");

    const boton =
        document.querySelector("#gift-modal [data-recuerdo-siguiente]");

    if (!album || !boton || boton.disabled) {
        return;
    }

    // Después de la última foto: al cuaderno
    if (indiceRecuerdo >= RECUERDOS.length - 1) {

        boton.disabled = true;

        document
            .querySelector("#gift-modal .sello-misterio")
            ?.classList.add("encendido");

        // Las fotos se recogen y los sellos se elevan…
        document
            .querySelector("#gift-modal .recuerdos")
            ?.classList.add("despedida");

        const reducir =
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        setTimeout(() => {

            mostrarPasoRegalo(3).then(() =>
                // …y la palabra se puede escribir cuando acaban de sellarse
                setTimeout(
                    () => document.getElementById("gift-password-input")?.focus({ preventScroll: true }),
                    reducir ? 0 : 2500
                )
            );

        }, reducir ? 0 : 720);

        return;
    }

    indiceRecuerdo++;

    const recuerdo =
        RECUERDOS[indiceRecuerdo];

    // Las anteriores pasan a la pila, cada vez un poco más al fondo
    [...album.children].forEach((foto, i) => {
        foto.classList.remove("actual", "entrando");
        foto.classList.add("en-pila");
        foto.style.setProperty("--fondo", String(indiceRecuerdo - i));
        foto.style.setProperty("--lado", i % 2 ? "1" : "-1");
    });

    const polaroid =
        crearPolaroid(recuerdo, indiceRecuerdo);

    polaroid.classList.add("actual", "entrando");
    album.appendChild(polaroid);

    // El nombre del sitio, siempre en una línea
    const nombre =
        polaroid.querySelector(".polaroid-lugar");

    const caption =
        polaroid.querySelector("figcaption");

    if (nombre && caption) {

        let tamano =
            parseFloat(getComputedStyle(nombre).fontSize);

        while (nombre.scrollWidth > caption.clientWidth - 8 && tamano > 14) {
            tamano -= 1;
            nombre.style.fontSize = `${tamano}px`;
        }
    }

    // Solo dejamos visibles las tres últimas de la pila
    [...album.children]
        .slice(0, -3)
        .forEach(foto => foto.classList.add("oculta"));

    // Sello de abajo: cuando la foto ya se ha posado
    const selloAbajo =
        document.querySelector(`#gift-modal [data-sello="${indiceRecuerdo}"]`);

    setTimeout(
        () => selloAbajo?.classList.add("puesto"),
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1700
    );

    const contador =
        document.querySelector("#gift-modal [data-recuerdo-contador]");

    if (contador) {
        contador.textContent = `· ${indiceRecuerdo + 1} de ${RECUERDOS.length}`;
    }

    const ultimo =
        indiceRecuerdo === RECUERDOS.length - 1;

    boton.innerHTML = ultimo
        ? `¿Y el siguiente? <span aria-hidden="true">→</span>`
        : `Siguiente <span aria-hidden="true">→</span>`;

    if (ultimo) {
        document
            .querySelector("#gift-modal .sello-misterio")
            ?.classList.add("late");
    }

    // Un respiro para que no se salten fotos con dobles toques
    boton.disabled = true;
    // y para que cada foto termine de posarse antes de pasar a la siguiente
    setTimeout(() => { boton.disabled = false; }, 1900);
}


function abrirRegalo() {

    console.log(
        "🎁 Abriendo regalo..."
    );

    const boton =
        document.getElementById(
            "open-gift"
        );

    if (boton) {
        boton.classList.add(
            "gift-opening"
        );

        boton.hidden = true;
    }

    crearModalRegalo();

    /*
     * MUY IMPORTANTE:
     * El CSS comienza con visibility:hidden.
     * Por eso tenemos que añadir .visible.
     */
    requestAnimationFrame(() => {

        const modal =
            document.getElementById(
                "gift-modal"
            );

        if (modal) {
            modal.classList.add(
                "visible"
            );
        }

    });

    mostrarPasoRegalo(1);

    document.body.classList.add(
        "gift-open"
    );
}


/* =========================================================
   CREAR MODAL
   ========================================================= */

function crearModalRegalo() {

    const modalExistente =
        document.getElementById("gift-modal");

    if (modalExistente) {
        modalExistente.remove();
    }

    const modal =
        document.createElement("div");

    modal.id = "gift-modal";
    modal.className = "gift-modal";

    /*
     * Los pasos 1 a 3 no dicen nada del destino.
     * El paso 4 se rellena después de descifrar el plan
     * con la palabra secreta.
     */
    modal.innerHTML = `

        <div class="gift-modal-overlay" data-gift-close></div>

        <div
            class="gift-modal-content"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gift-title"
        >

            <div class="gift-progress" aria-hidden="true">
                <span></span><span></span><span></span><span></span><span></span>
            </div>


            <div class="gift-step con-escena" data-step="1">

                ${crearEscena("regalo")}

                <p class="gift-small">Hoy toca celebrar</p>

                <h2 id="gift-title">30 años, justiciera</h2>

                <p>
                    Antes de tu regalo, un pequeño viaje
                    por nuestro año. Cuatro escapadas,
                    cuatro recuerdos…
                </p>

                <button type="button" class="gift-main-button" data-gift-next="2">
                    Empezar <span aria-hidden="true">→</span>
                </button>

            </div>


            <div class="gift-step recuerdos" data-step="2" hidden>

                <p class="gift-small">
                    Nuestro ${ANIO_RECUERDOS}
                    <span class="recuerdos-contador" data-recuerdo-contador></span>
                </p>

                <div class="album" data-album aria-live="polite"></div>

                <div class="sellos" aria-hidden="true">
                    ${RECUERDOS.map((_, i) => `<span class="sello" data-sello="${i}">${i + 1}</span>`).join("")}
                    <span class="sello sello-misterio">?</span>
                </div>

                <button type="button" class="gift-main-button" data-recuerdo-siguiente>
                    Siguiente <span aria-hidden="true">→</span>
                </button>

            </div>


            <form class="gift-step gift-password cuaderno-paso" data-step="3" hidden novalidate>

                <p class="gift-small">Cuaderno de viajes · ${ANIO_RECUERDOS}</p>

                <div class="cuaderno" aria-hidden="true">

                    <div class="cuaderno-sellos">
                        ${RECUERDOS.map(crearSelloCuaderno).join("")}
                    </div>

                    <div class="visado" data-visado>
                        <svg class="visado-hueco" viewBox="0 0 120 120">
                            <circle class="visado-circulo" cx="60" cy="60" r="54" pathLength="1" />
                        </svg>
                        <span class="visado-interrogacion">?</span>
                        <span class="visado-texto">Viaje nº ${RECUERDOS.length + 1}</span>
                        ${crearSelloDorado()}
                    </div>

                </div>

                <h2>Dime la palabra secreta</h2>

                <p>La que encontraste en lo alto de la escalera. 😉</p>

                <label class="visually-hidden" for="gift-password-input">
                    Palabra secreta
                </label>

                <input
                    id="gift-password-input"
                    class="gift-password-input"
                    type="text"
                    autocomplete="off"
                    autocapitalize="none"
                    spellcheck="false"
                    placeholder="Escríbela aquí"
                    required
                >

                <p class="gift-password-error" role="alert" aria-live="assertive"></p>

                <button type="submit" class="gift-main-button">
                    Sellar <span aria-hidden="true">✦</span>
                </button>

            </form>


            <div class="gift-step gift-reveal con-escena" data-step="4" hidden></div>


            <div class="gift-step gift-ticket" data-step="5" hidden></div>

        </div>
    `;

    document.body.appendChild(modal);

    // Las fotos se descargan ya, para que aparezcan sin esperas
    RECUERDOS.forEach(recuerdo => {
        const imagen = new Image();
        imagen.src = recuerdo.foto;
    });

    modal
        .querySelector("[data-recuerdo-siguiente]")
        .addEventListener("click", siguienteRecuerdo);


    modal
        .querySelectorAll("[data-gift-next]")
        .forEach(boton => {

            boton.addEventListener("click", () => {

                const paso =
                    Number(boton.dataset.giftNext);

                mostrarPasoRegalo(paso);

                if (paso === 2) {
                    iniciarRecuerdos();
                }

                if (paso === 3) {
                    setTimeout(
                        () => document.getElementById("gift-password-input")?.focus(),
                        350
                    );
                }
            });
        });


    modal
        .querySelector(".gift-password")
        .addEventListener("submit", comprobarPalabraSecreta);


    /*
     * Cerrar tocando fuera o con Escape (salvo al final).
     */
    modal
        .querySelector("[data-gift-close]")
        .addEventListener("click", () => {
            if (sePuedeCerrarRegalo()) {
                cerrarModalRegalo();
            }
        });

    document.addEventListener("keydown", manejarEscapeModal);
}


/* =========================================================
   PASOS DEL REGALO
   ========================================================= */

let colaPasos = Promise.resolve();

/*
 * Los cambios de paso van en cola: si se toca dos veces
 * seguidas, el segundo espera a que termine el primero.
 */
function mostrarPasoRegalo(numeroPaso) {

    colaPasos =
        colaPasos.then(() => cambiarPasoRegalo(numeroPaso));

    return colaPasos;
}


function cambiarPasoRegalo(
    numeroPaso
) {

    const pasos =
        [...document.querySelectorAll("#gift-modal .gift-step")];

    const contenido =
        document.querySelector("#gift-modal .gift-modal-content");

    const actual =
        pasos.find(paso => !paso.hidden);

    const reducir =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const mostrar = () => {

        pasos.forEach(paso => {

            const activo =
                Number(paso.dataset.step) === numeroPaso;

            paso.hidden = !activo;
            paso.classList.remove("saliendo");

            if (activo) {
                // Reiniciamos la animación de entrada del paso
                paso.classList.remove("entrando");
                void paso.offsetWidth;
                paso.classList.add("entrando");
            }
        });

        contenido?.setAttribute("data-paso", String(numeroPaso));

        document
            .querySelectorAll("#gift-modal .gift-progress span")
            .forEach((punto, indice) => {
                punto.classList.toggle("activo", indice < numeroPaso);
            });
    };

    // Ya estamos en ese paso: nada que hacer
    if (actual && Number(actual.dataset.step) === numeroPaso) {
        return Promise.resolve();
    }

    // El paso actual sale hacia la izquierda y entra el siguiente
    if (actual && !reducir) {

        actual.classList.add("saliendo");

        return new Promise(resolver =>
            setTimeout(() => {
                mostrar();
                resolver();
            }, 380)
        );
    }

    mostrar();

    return Promise.resolve();
}


/* =========================================================
   CERRAR MODAL
   ========================================================= */

/*
 * El regalo solo se puede cerrar antes de escribir la palabra:
 * después, cerrar la dejaría sin botón y sin plan.
 */
function sePuedeCerrarRegalo() {

    const comprobando =
        document.querySelector("#gift-modal .gift-password button:disabled");

    return !datosViaje && !comprobando;
}


function manejarEscapeModal(event) {

    if (event.key !== "Escape" || !sePuedeCerrarRegalo()) {
        return;
    }

    cerrarModalRegalo();
}


function cerrarModalRegalo() {

    const modal =
        document.getElementById(
            "gift-modal"
        );

    if (!modal) {
        return;
    }

    modal.classList.remove(
        "visible"
    );

    document.body.classList.remove(
        "gift-open"
    );

    const boton =
        document.getElementById(
            "open-gift"
        );

    if (
        boton &&
        !comprobarViajeDesbloqueado()
    ) {

        boton.hidden = false;

        boton.classList.remove(
            "gift-opening"
        );
    }

    setTimeout(() => {

        if (modal) {
            modal.remove();
        }

    }, 520);

    document.removeEventListener(
        "keydown",
        manejarEscapeModal
    );
}


/* =========================================================
   REVELAR VIAJE
   ========================================================= */

async function comprobarPalabraSecreta(event) {

    event.preventDefault();

    const formulario =
        event.currentTarget;

    const entrada =
        formulario.querySelector("input");

    const error =
        formulario.querySelector(".gift-password-error");

    const boton =
        formulario.querySelector("button");

    // Enter dos veces seguidas: ignoramos el segundo
    if (boton.disabled) {
        return;
    }

    const palabra =
        entrada.value;

    if (!palabra.trim()) {
        entrada.focus();
        return;
    }

    boton.disabled = true;
    boton.textContent = "Sellando…";
    error.textContent = "";

    try {

        const { datos, llave } =
            await descifrarSorpresa({ palabra });

        guardarDato("localStorage", CONFIG.storage.llave, llave);

        prepararDatosViaje(datos);

        // El candado se abre antes de pasar a la postal
        formulario.classList.add("desbloqueado");
        boton.textContent = "¡Sellado!";

        const reducir =
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        await new Promise(resolver => setTimeout(resolver, reducir ? 0 : 1900));

        mostrarRevelacion();

    } catch (fallo) {

        boton.disabled = false;
        boton.innerHTML = `Sellar <span aria-hidden="true">✦</span>`;

        error.textContent =
            fallo?.name === "OperationError"
                ? "Esa no es… pídemela otra vez 😘"
                : "No he podido abrirlo. ¿Tienes conexión?";

        formulario.classList.remove("error");
        void formulario.offsetWidth;
        formulario.classList.add("error");

        entrada.select();
    }
}


/*
 * Paso 4: el destino, letra a letra.
 */
/*
 * Paso 4: el destino está tapado por una postal dorada
 * que hay que rascar con el dedo.
 */
function mostrarRevelacion() {

    const revelacion =
        datosViaje?.revelacion || {};

    const paso =
        document.querySelector('#gift-modal [data-step="4"]');

    if (!paso) {
        abrirViaje();
        return;
    }

    const letras =
        [...(revelacion.destino || "")]
            .map((letra, indice) =>
                `<span style="--i:${indice}">${letra === " " ? "&nbsp;" : escaparHTML(letra)}</span>`
            )
            .join("");

    // Fondo de la ciudad: a sangre en todo el cuadro, invisible hasta rascar
    const contenidoModal =
        paso.closest(".gift-modal-content");

    if (contenidoModal && !contenidoModal.querySelector(".revelacion-fondo")) {
        contenidoModal.insertAdjacentHTML(
            "afterbegin",
            `<div class="revelacion-fondo" aria-hidden="true"></div>`
        );
    }

    paso.innerHTML = `

        <div class="paso-escena escena-estrellas">
            <span class="escena-icono" data-icono-revelacion>✨</span>
        </div>

        <p class="gift-small">Nos vamos a…</p>

        <div class="rasca">

            <div class="rasca-premio" aria-hidden="true">
                <h1 class="gift-destination">${letras}</h1>
                <p class="gift-dates">${escaparHTML(revelacion.fechas || "")}</p>
            </div>

            <canvas class="rasca-capa" aria-hidden="true"></canvas>

        </div>

        <!-- Antes y después ocupan el mismo hueco: el cuadro no salta -->
        <div class="rasca-pie">

            <div class="rasca-antes">

                <p class="rasca-ayuda">
                    <span aria-hidden="true">👆</span> Rasca con el dedo
                </p>

                <button type="button" class="rasca-saltar" data-rasca-saltar>
                    Descubrir sin rascar
                </button>

            </div>

            <div class="rasca-despues" aria-hidden="true">

                <p>${escaparHTML(revelacion.frase || "")}</p>

                <button type="button" class="gift-main-button" data-gift-reveal tabindex="-1">
                    ${escaparHTML(datosViaje?.billete?.boton_mas || "Ver nuestra escapada")}
                </button>

            </div>

        </div>
    `;

    paso
        .querySelector("[data-gift-reveal]")
        .addEventListener(
            "click",
            datosViaje?.billete ? mostrarPasoBillete : revelarViaje
        );

    // Esperamos a que el paso esté visible y tenga tamaño
    // para ajustar el texto y pintar la postal
    mostrarPasoRegalo(4).then(() =>
        requestAnimationFrame(() =>
            requestAnimationFrame(() => {
                ajustarDestinoAlAncho(paso);
                prepararRasca(paso, revelacion);
            })
        )
    );
}


/*
 * El nombre del destino, siempre en una línea y tan grande
 * como quepa en la postal (sirve para cualquier nombre).
 */
function ajustarDestinoAlAncho(paso) {

    const caja =
        paso.querySelector(".rasca-premio");

    const titulo =
        caja?.querySelector(".gift-destination");

    if (!caja || !titulo) {
        return;
    }

    const disponible =
        caja.clientWidth - 32;

    let tamano = 60;

    titulo.style.fontSize = `${tamano}px`;

    while (titulo.scrollWidth > disponible && tamano > 24) {
        tamano -= 2;
        titulo.style.fontSize = `${tamano}px`;
    }
}


function prepararRasca(paso, revelacion) {

    const caja =
        paso.querySelector(".rasca");

    const lienzo =
        paso.querySelector(".rasca-capa");

    const contexto =
        lienzo?.getContext?.("2d");

    // Sin canvas (muy raro): se descubre directamente
    if (!caja || !contexto) {
        descubrirDestino(paso, revelacion);
        return;
    }

    const escala =
        Math.min(window.devicePixelRatio || 1, 2);

    const { width, height } =
        caja.getBoundingClientRect();

    lienzo.width = Math.round(width * escala);
    lienzo.height = Math.round(height * escala);
    contexto.scale(escala, escala);

    pintarPostalDorada(contexto, width, height);

    caja.classList.add("lista");


    let rascando = false;
    let ultimo = null;
    let trazos = 0;
    let terminado = false;

    // Más o menos la mitad de la yema de un dedo
    const radio =
        Math.max(13, Math.min(18, width / 20));

    // Hay que rascar casi toda la postal (88 %) para descubrirla
    const UMBRAL = 0.88;

    const punto = event => {
        const r = lienzo.getBoundingClientRect();
        return { x: event.clientX - r.left, y: event.clientY - r.top };
    };

    const rascar = (desde, hasta) => {

        contexto.globalCompositeOperation = "destination-out";
        contexto.lineCap = "round";
        contexto.lineJoin = "round";
        contexto.lineWidth = radio * 2;

        contexto.beginPath();
        contexto.moveTo(desde.x, desde.y);
        contexto.lineTo(hasta.x, hasta.y);
        contexto.stroke();

        contexto.beginPath();
        contexto.arc(hasta.x, hasta.y, radio, 0, Math.PI * 2);
        contexto.fill();
    };

    /*
     * Porcentaje rascado, mirando una rejilla de puntos
     * (rápido incluso en móviles antiguos).
     */
    const porcentajeRascado = () => {

        const datos =
            contexto.getImageData(0, 0, lienzo.width, lienzo.height).data;

        const paso = 12;
        let total = 0;
        let vacios = 0;

        for (let y = 0; y < lienzo.height; y += paso) {
            for (let x = 0; x < lienzo.width; x += paso) {
                total++;
                if (datos[(y * lienzo.width + x) * 4 + 3] < 40) {
                    vacios++;
                }
            }
        }

        return total ? vacios / total : 1;
    };

    const terminar = () => {

        if (terminado) {
            return;
        }

        terminado = true;
        descubrirDestino(paso, revelacion);
    };

    /*
     * Se puede empezar a rascar desde cualquier punto del paso
     * (no solo encima de la postal): lo normal es empezar el
     * gesto un poco fuera y entrar arrastrando.
     */
    paso.classList.add("por-rascar");

    paso.addEventListener("pointerdown", event => {

        if (terminado || event.target.closest("button, a")) {
            return;
        }

        rascando = true;
        ultimo = punto(event);

        // A partir de aquí todos los movimientos van a la postal
        lienzo.setPointerCapture?.(event.pointerId);

        rascar(ultimo, ultimo);
        caja.classList.add("rascando");
        paso.querySelector(".rasca-ayuda")?.classList.add("oculta");
    });

    lienzo.addEventListener("pointermove", event => {

        if (!rascando || terminado) {
            return;
        }

        const ahora = punto(event);
        rascar(ultimo, ahora);
        ultimo = ahora;

        // Comprobamos cada pocos movimientos
        if (++trazos % 8 === 0 && porcentajeRascado() > UMBRAL) {
            terminar();
        }
    });

    const soltar = () => {

        if (!rascando) {
            return;
        }

        rascando = false;
        caja.classList.remove("rascando");

        if (!terminado && porcentajeRascado() > UMBRAL) {
            terminar();
        }
    };

    lienzo.addEventListener("pointerup", soltar);
    lienzo.addEventListener("pointercancel", soltar);

    paso
        .querySelector("[data-rasca-saltar]")
        ?.addEventListener("click", terminar);
}


function pintarPostalDorada(c, w, h) {

    // Oro con brillo diagonal
    const oro = c.createLinearGradient(0, 0, w, h);
    oro.addColorStop(0, "#b8862f");
    oro.addColorStop(0.35, "#f3d27a");
    oro.addColorStop(0.5, "#fff1c4");
    oro.addColorStop(0.65, "#e6b955");
    oro.addColorStop(1, "#a8762a");

    c.fillStyle = oro;
    c.fillRect(0, 0, w, h);

    // Purpurina
    for (let i = 0; i < (w * h) / 90; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        c.fillStyle = Math.random() > 0.5
            ? `rgba(255, 250, 230, ${0.25 + Math.random() * 0.5})`
            : `rgba(120, 80, 20, ${0.08 + Math.random() * 0.15})`;
        c.fillRect(x, y, 1.2, 1.2);
    }

    // Marco interior
    c.strokeStyle = "rgba(255, 248, 225, 0.65)";
    c.lineWidth = 1.5;
    c.setLineDash([5, 5]);
    c.strokeRect(9, 9, w - 18, h - 18);
    c.setLineDash([]);

    // Texto
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "rgba(110, 70, 18, 0.85)";
    c.font = `700 ${Math.round(Math.min(30, w / 10))}px "Cormorant Garamond", Georgia, serif`;
    c.fillText("✦ Rasca aquí ✦", w / 2, h / 2 - 6);

    c.font = `600 ${Math.round(Math.min(12, w / 26))}px Inter, Arial, sans-serif`;
    c.fillStyle = "rgba(110, 70, 18, 0.7)";
    c.fillText("TU DESTINO", w / 2, h / 2 + 24);
}


function descubrirDestino(paso, revelacion) {

    paso.classList.remove("por-rascar");

    // Aparece la ciudad de fondo
    paso.classList.add("descubierto");
    paso.closest(".gift-modal-content")?.classList.add("ciudad");

    const caja =
        paso.querySelector(".rasca");

    caja?.classList.add("descubierta");
    caja?.querySelector(".rasca-premio")?.removeAttribute("aria-hidden");

    const titulo =
        caja?.querySelector(".gift-destination");

    titulo?.setAttribute("aria-label", revelacion.destino || "");

    const icono =
        paso.querySelector("[data-icono-revelacion]");

    if (icono) {
        icono.textContent = revelacion.icono || "✨";
    }

    paso.querySelector(".rasca-pie")?.classList.add("descubierta");
    paso.querySelector(".rasca-antes")?.setAttribute("aria-hidden", "true");
    paso.querySelector("[data-rasca-saltar]")?.setAttribute("tabindex", "-1");

    // La capa dorada se desvanece y luego desaparece
    const capa =
        paso.querySelector(".rasca-capa");

    setTimeout(() => capa?.remove(), 700);

    const despues =
        paso.querySelector(".rasca-despues");

    despues?.removeAttribute("aria-hidden");
    despues?.querySelector("[data-gift-reveal]")?.removeAttribute("tabindex");

    lanzarConfeti();

    setTimeout(
        () => paso.querySelector("[data-gift-reveal]")?.focus({ preventScroll: true }),
        900
    );
}


/* =========================================================
   BILLETE (segunda sorpresa)
   Todos los textos vienen de los datos cifrados.
   ========================================================= */

/*
 * Código de barras decorativo: anchos de barra a partir
 * del texto, siempre iguales para el mismo texto.
 */
function barrasDesdeTexto(texto) {

    const barras = [];

    [...String(texto || "plan")].forEach(caracter => {

        let codigo =
            caracter.charCodeAt(0);

        for (let i = 0; i < 4; i++) {
            barras.push({ ancho: 1 + (codigo % 3), hueco: 1 + ((codigo >> 2) % 2) });
            codigo = Math.floor(codigo / 3) + 7;
        }
    });

    return barras;
}


/*
 * "ancho" de un campo: true o 3 = fila entera, 2 = dos columnas.
 */
function columnasCampo(campo) {
    return campo.ancho === true ? 3 : Math.min(3, Math.max(1, Number(campo.ancho) || 1));
}


function crearBilleteHTML(billete) {

    let x = 0;

    const barras =
        barrasDesdeTexto(billete.codigo_barras)
            .map(barra => {
                const rect = `<rect x="${x}" width="${barra.ancho}" height="40" />`;
                x += barra.ancho + barra.hueco;
                return rect;
            })
            .join("");

    const campos =
        (billete.campos || [])
            .map(campo => `
                <div class="billete-campo" style="grid-column: span ${columnasCampo(campo)}">
                    <span>${escaparHTML(campo.etiqueta)}</span>
                    <strong>${escaparHTML(campo.valor)}</strong>
                </div>
            `)
            .join("");

    const ciudad = lugar => `
        <div class="billete-ciudad">
            <strong>${escaparHTML(lugar?.codigo || "")}</strong>
            <span>${escaparHTML(lugar?.ciudad || "")}</span>
            ${lugar?.hora ? `<em>${escaparHTML(lugar.hora)}</em>` : ""}
        </div>
    `;

    // Ojo: div y no header/footer, para no heredar estilos de la web.
    return `
        <article class="billete" aria-label="${escaparAtributo(billete.titulo || "")}">

            <div class="billete-cabecera">
                <span>${escaparHTML(billete.titulo || "")}</span>
                <span aria-hidden="true">${escaparHTML(billete.icono || "")}</span>
            </div>

            <div class="billete-ruta">

                ${ciudad(billete.origen)}

                <div class="billete-trayecto" aria-hidden="true">
                    <svg viewBox="0 0 100 30" preserveAspectRatio="none">
                        <path d="M 4 26 Q 50 -6 96 26" />
                    </svg>
                    <span class="billete-icono-ruta">${escaparHTML(billete.icono || "")}</span>
                </div>

                ${ciudad(billete.destino)}

            </div>

            <div class="billete-campos">${campos}</div>

            <div class="billete-corte" aria-hidden="true"></div>

            <div class="billete-pie">
                <svg class="billete-barras" viewBox="0 0 ${x} 40" preserveAspectRatio="none" aria-hidden="true">
                    ${barras}
                </svg>
                <p>${escaparHTML(billete.nota || "")}</p>
            </div>

        </article>
    `;
}


function mostrarPasoBillete() {

    const billete =
        datosViaje?.billete;

    const paso =
        document.querySelector('#gift-modal [data-step="5"]');

    if (!billete || !paso) {
        revelarViaje();
        return;
    }

    paso.innerHTML = `

        <p class="gift-small">${escaparHTML(billete.intro_pequena || "")}</p>

        <h2>${escaparHTML(billete.intro_titulo || "")}</h2>

        <div class="billete-impresora">
            ${crearBilleteHTML(billete)}
        </div>

        <div class="billete-acciones">

            <button type="button" class="gift-secondary-button" data-guardar-billete>
                ${escaparHTML(billete.boton_guardar || "Guardar")}
            </button>

            <button type="button" class="gift-main-button" data-gift-reveal>
                Ver la escapada
            </button>

        </div>
    `;

    paso
        .querySelector("[data-guardar-billete]")
        .addEventListener("click", () => guardarBillete(billete));

    paso
        .querySelector("[data-gift-reveal]")
        .addEventListener("click", revelarViaje);

    mostrarPasoRegalo(5);

    setTimeout(lanzarConfeti, 1600);
}


/*
 * Ver el billete otra vez desde el plan (Inicio).
 */
function abrirBilleteSuelto() {

    const billete =
        datosViaje?.billete;

    if (!billete) {
        return;
    }

    document.getElementById("billete-modal")?.remove();

    const modal =
        document.createElement("div");

    modal.id = "billete-modal";
    modal.className = "gift-modal visible";

    modal.innerHTML = `
        <div class="gift-modal-overlay" data-cerrar-billete></div>

        <div class="gift-modal-content billete-suelto" role="dialog" aria-modal="true"
             aria-label="${escaparAtributo(billete.titulo || "")}">

            <div class="billete-impresora">
                ${crearBilleteHTML(billete)}
            </div>

            <div class="billete-acciones">
                <button type="button" class="gift-secondary-button" data-guardar-billete>
                    ${escaparHTML(billete.boton_guardar || "Guardar")}
                </button>
                <button type="button" class="gift-main-button" data-cerrar-billete>
                    Cerrar
                </button>
            </div>

        </div>
    `;

    document.body.appendChild(modal);
    document.body.classList.add("gift-open");

    const cerrar = () => {
        modal.remove();
        document.body.classList.remove("gift-open");
        document.removeEventListener("keydown", alPulsarTecla);
    };

    const alPulsarTecla = event => {
        if (event.key === "Escape") {
            cerrar();
        }
    };

    modal
        .querySelectorAll("[data-cerrar-billete]")
        .forEach(elemento => elemento.addEventListener("click", cerrar));

    modal
        .querySelector("[data-guardar-billete]")
        .addEventListener("click", () => guardarBillete(billete));

    document.addEventListener("keydown", alPulsarTecla);

    modal.querySelector("[data-cerrar-billete].gift-main-button")?.focus();
}


function colocarBotonBillete() {

    const billete =
        datosViaje?.billete;

    const destino =
        document.getElementById("trip-info");

    if (!billete || !destino || document.getElementById("abrir-billete")) {
        return;
    }

    const boton =
        document.createElement("button");

    boton.type = "button";
    boton.id = "abrir-billete";
    boton.className = "billete-abrir";
    boton.textContent = billete.boton_abrir || "Ver billete";
    boton.addEventListener("click", abrirBilleteSuelto);

    destino.insertAdjacentElement("afterend", boton);
}


/*
 * Guardar el billete como imagen: lo dibujamos en un canvas
 * y lo compartimos (en el móvil sale "Guardar imagen") o,
 * si no se puede, se descarga.
 */
async function guardarBillete(billete) {

    try {
        await document.fonts?.ready;
    } catch (error) {
        // Sin fuentes web: usamos las del sistema.
    }

    // Formato vertical de móvil (9:16)
    const W = 1080;
    const H = 1920;

    const lienzo =
        document.createElement("canvas");

    lienzo.width = W;
    lienzo.height = H;

    const c =
        lienzo.getContext("2d");

    const serif = '"Cormorant Garamond", Georgia, serif';
    const sans = 'Inter, "Helvetica Neue", Arial, sans-serif';

    const colores = {
        fondo1: "#231a3d",
        fondo2: "#15122a",
        papel: "#fffdf8",
        primario: "#8f4f3a",
        texto: "#292621",
        suave: "#756f67",
        borde: "#e5ded2"
    };

    const redondeado = (x, y, w, h, r) => {
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.closePath();
    };

    // Fondo de noche
    const degradado = c.createLinearGradient(0, 0, 0, H);
    degradado.addColorStop(0, colores.fondo1);
    degradado.addColorStop(1, colores.fondo2);
    c.fillStyle = degradado;
    c.fillRect(0, 0, W, H);

    // Estrellitas
    c.fillStyle = "rgba(255, 246, 232, 0.7)";
    for (let i = 0; i < 90; i++) {
        const sx = (i * 137.5) % W;
        const sy = (i * 89.3) % H;
        c.fillRect(sx, sy, i % 4 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2);
    }

    // Cuántas filas de campos hay (rejilla de 3 columnas)
    let filas = 0;
    let enFila = 3;
    (billete.campos || []).forEach(campo => {
        const columnas = columnasCampo(campo);
        if (enFila + columnas > 3) {
            filas++;
            enFila = 0;
        }
        enFila += columnas;
    });

    // El billete mide lo que necesita y va centrado
    const bw = W - 180;
    const bh = 570 + filas * 150 + 10 + 290;
    const bx = 90;
    const by = Math.round((H - bh) / 2);

    // Reduce la letra hasta que el texto quepa en su hueco
    const ajustar = (texto, peso, tamano, familia, maximo) => {
        let t = tamano;
        do {
            c.font = `${peso} ${t}px ${familia}`;
            t -= 2;
        } while (c.measureText(texto).width > maximo && t > 30);
    };
    c.save();
    c.shadowColor = "rgba(0, 0, 0, 0.35)";
    c.shadowBlur = 50;
    c.shadowOffsetY = 20;
    redondeado(bx, by, bw, bh, 44);
    c.fillStyle = colores.papel;
    c.fill();
    c.restore();

    // Cabecera
    c.save();
    redondeado(bx, by, bw, bh, 44);
    c.clip();
    c.fillStyle = colores.primario;
    c.fillRect(bx, by, bw, 130);
    c.restore();

    c.fillStyle = "#ffe9c7";
    c.font = `700 34px ${sans}`;
    c.textBaseline = "middle";
    c.textAlign = "left";
    c.fillText((billete.titulo || "").toUpperCase(), bx + 60, by + 65);
    c.textAlign = "right";
    c.font = `56px ${sans}`;
    c.fillText(billete.icono || "", bx + bw - 60, by + 65);

    // Ruta
    const ry = by + 300;
    c.fillStyle = colores.texto;
    c.font = `700 130px ${serif}`;
    c.textAlign = "left";
    c.fillText(billete.origen?.codigo || "", bx + 60, ry);
    c.textAlign = "right";
    c.fillText(billete.destino?.codigo || "", bx + bw - 60, ry);

    c.fillStyle = colores.suave;
    c.font = `500 36px ${sans}`;
    c.textAlign = "left";
    c.fillText(billete.origen?.ciudad || "", bx + 64, ry + 95);
    c.textAlign = "right";
    c.fillText(billete.destino?.ciudad || "", bx + bw - 64, ry + 95);

    c.fillStyle = colores.primario;
    c.font = `700 52px ${serif}`;
    c.textAlign = "left";
    c.fillText(billete.origen?.hora || "", bx + 62, ry + 160);
    c.textAlign = "right";
    c.fillText(billete.destino?.hora || "", bx + bw - 62, ry + 160);

    // Arco punteado con el icono, entre el final de un código y el inicio del otro
    c.font = `700 130px ${serif}`;
    const finOrigen = bx + 60 + c.measureText(billete.origen?.codigo || "").width + 24;
    const inicioDestino = bx + bw - 60 - c.measureText(billete.destino?.codigo || "").width - 24;
    const centroArco = (finOrigen + inicioDestino) / 2;
    c.save();
    c.strokeStyle = colores.primario;
    c.lineWidth = 4;
    c.setLineDash([4, 14]);
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(finOrigen, ry + 10);
    c.quadraticCurveTo(centroArco, ry - 110, inicioDestino, ry + 10);
    c.stroke();
    c.restore();
    c.fillStyle = colores.primario;
    c.font = `60px ${sans}`;
    c.textAlign = "center";
    c.fillText(billete.icono || "", centroArco, ry - 60);

    // Campos en una rejilla de 3 columnas
    const anchoColumna = (bw - 120) / 3;
    let fy = ry + 270;
    let ocupadas = 0;

    (billete.campos || []).forEach(campo => {

        const columnas =
            columnasCampo(campo);

        if (ocupadas + columnas > 3) {
            ocupadas = 0;
            fy += 150;
        }

        const x = bx + 60 + ocupadas * anchoColumna;

        c.textAlign = "left";
        c.fillStyle = colores.suave;
        c.font = `600 28px ${sans}`;
        c.fillText((campo.etiqueta || "").toUpperCase(), x, fy);

        c.fillStyle = colores.texto;
        ajustar(campo.valor || "", 700, columnas === 3 ? 62 : 54, serif, anchoColumna * columnas - 24);
        c.fillText(campo.valor || "", x, fy + 62);

        ocupadas += columnas;
    });

    fy += 150;

    // Línea de corte con muescas
    const cy = by + 570 + filas * 150 + 10;
    c.save();
    c.strokeStyle = colores.borde;
    c.lineWidth = 4;
    c.setLineDash([16, 14]);
    c.beginPath();
    c.moveTo(bx + 50, cy);
    c.lineTo(bx + bw - 50, cy);
    c.stroke();
    c.restore();
    c.fillStyle = colores.fondo2;
    c.beginPath(); c.arc(bx, cy, 34, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(bx + bw, cy, 34, 0, Math.PI * 2); c.fill();

    // Código de barras
    const barras = barrasDesdeTexto(billete.codigo_barras);
    const total = barras.reduce((suma, b) => suma + b.ancho + b.hueco, 0);
    const escala = (bw - 160) / total;
    let x = bx + 80;
    c.fillStyle = colores.texto;
    barras.forEach(barra => {
        c.fillRect(x, cy + 60, barra.ancho * escala, 110);
        x += (barra.ancho + barra.hueco) * escala;
    });

    c.fillStyle = colores.suave;
    c.font = `italic 600 40px ${serif}`;
    c.textAlign = "center";
    c.fillText(billete.nota || "", W / 2, cy + 230);

    const blob =
        await new Promise(resolve => lienzo.toBlob(resolve, "image/png"));

    if (!blob) {
        return;
    }

    const nombre =
        billete.archivo || "billete.png";

    const archivo =
        new File([blob], nombre, { type: "image/png" });

    try {

        if (navigator.canShare?.({ files: [archivo] })) {
            await navigator.share({ files: [archivo], title: billete.titulo || "" });
            return;
        }

    } catch (error) {
        if (error?.name === "AbortError") {
            return;
        }
    }

    const enlace =
        document.createElement("a");

    enlace.href = URL.createObjectURL(blob);
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();

    setTimeout(() => URL.revokeObjectURL(enlace.href), 4000);
}


async function revelarViaje() {

    abrirViaje();

    const modal =
        document.getElementById("gift-modal");

    if (modal) {

        modal.classList.remove("visible");
        modal.classList.add("closing");

        setTimeout(() => {

            modal.remove();

            document.body.classList.remove("gift-open");

            document.removeEventListener("keydown", manejarEscapeModal);

        }, 560);
    }
}


/* =========================================================
   CARGA DE DATOS
   ========================================================= */

/*
 * Base64 <-> bytes
 */
function aBase64(bytes) {

    let binario = "";

    bytes.forEach(byte => {
        binario += String.fromCharCode(byte);
    });

    return btoa(binario);
}

function deBase64(texto) {
    return Uint8Array.from(atob(texto), caracter => caracter.charCodeAt(0));
}

function textoDeBase64(texto) {
    return new TextDecoder().decode(deBase64(texto));
}


/*
 * Igual que en tools/cifrar.mjs: sin mayúsculas, tildes
 * ni espacios de sobra.
 */
function normalizarPalabra(palabra) {

    return String(palabra || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}


/*
 * Descarga el plan cifrado y lo abre con la palabra
 * secreta (o con la llave ya guardada en este móvil).
 * Devuelve los datos y la llave para guardarla.
 */
async function descifrarSorpresa({ palabra, llaveGuardada }) {

    if (!window.crypto?.subtle) {
        throw new Error("Este navegador no permite abrir el regalo (hace falta https).");
    }

    const respuesta =
        await fetch(CONFIG.archivoSorpresa, { cache: "no-cache" });

    if (!respuesta.ok) {
        throw new Error(`Error HTTP ${respuesta.status}`);
    }

    const paquete =
        await respuesta.json();

    let clave;

    if (llaveGuardada) {

        clave = await crypto.subtle.importKey(
            "raw",
            deBase64(llaveGuardada),
            "AES-GCM",
            true,
            ["decrypt"]
        );

    } else {

        const base = await crypto.subtle.importKey(
            "raw",
            new TextEncoder().encode(normalizarPalabra(palabra)),
            "PBKDF2",
            false,
            ["deriveKey"]
        );

        clave = await crypto.subtle.deriveKey(
            {
                name: "PBKDF2",
                hash: "SHA-256",
                salt: deBase64(paquete.sal),
                iterations: paquete.iteraciones
            },
            base,
            { name: "AES-GCM", length: 256 },
            true,
            ["decrypt"]
        );
    }

    // Si la palabra no es la buena, esto lanza OperationError.
    const descifrado = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: deBase64(paquete.iv) },
        clave,
        deBase64(paquete.datos)
    );

    const llave =
        aBase64(new Uint8Array(await crypto.subtle.exportKey("raw", clave)));

    return {
        datos: JSON.parse(new TextDecoder().decode(descifrado)),
        llave
    };
}


async function abrirConLlaveGuardada() {

    const llave =
        leerDato("localStorage", CONFIG.storage.llave);

    if (!llave) {
        return false;
    }

    try {

        const { datos } =
            await descifrarSorpresa({ llaveGuardada: llave });

        prepararDatosViaje(datos);

        abrirViaje();

        return true;

    } catch (error) {

        console.warn("No se ha podido abrir con la llave guardada:", error);

        // Si es un fallo de red no borramos la llave.
        if (error?.name === "OperationError") {
            borrarDato("localStorage", CONFIG.storage.llave);
        }

        return false;
    }
}


function prepararDatosViaje(datos) {

    const imagen =
        datos.imagen_hero;

    delete datos.imagen_hero;

    datosViaje = datos;

    if (imagen) {
        document.documentElement.style.setProperty(
            "--imagen-viaje",
            `url("${imagen}")`
        );
    }

    if (datos.revelacion?.titulo_pagina) {
        document.title = datos.revelacion.titulo_pagina;
    }
}


function abrirViaje() {

    saltarA(0);

    if (intervaloCuentaAtras) {
        clearInterval(intervaloCuentaAtras);
        intervaloCuentaAtras = null;
    }

    document.body.classList.remove("modo-apertura");

    // Barra del navegador en terracota, como el plan
    document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", "#8f4f3a");

    const pistas =
        document.getElementById("pistas");

    if (pistas) {
        pistas.hidden = true;
    }

    const enlaceBajar =
        document.querySelector("[data-hero-scroll]");

    if (enlaceBajar) {
        enlaceBajar.hidden = true;
    }

    renderizarAplicacion();

    colocarBotonBillete();

    activarViajeDesbloqueado();

    // Quitamos la marca de "cargando" cuando el hero ya tiene su
    // tamaño final, para que no se anime su altura
    requestAnimationFrame(() =>
        requestAnimationFrame(() => {

            const raiz =
                document.documentElement;

            // Volvía con la llave: la página entra con un fundido
            if (raiz.classList.contains("con-llave")) {
                document.body.classList.add("entrada-suave");
                raiz.classList.remove("con-llave");
            }
        })
    );
}


/* =========================================================
   VIAJE DESBLOQUEADO
   ========================================================= */

function activarViajeDesbloqueado() {


    document.body.classList.add(
        "viaje-desbloqueado"
    );

    const waitingScreen =
        document.getElementById(
            "waiting-screen"
        );

    const content =
        document.getElementById(
            "content"
        );

    const loading =
        document.getElementById(
            "loading"
        );

    if (waitingScreen) {
        waitingScreen.hidden = true;
    }

    if (loading) {
        loading.hidden = true;
    }

    if (content) {
        content.hidden = false;
    }

    actualizarHeroViaje();

    mostrarNavegacion();

    // Si recarga estando en una sección (#comer…), se queda en ella
    const desdeEnlace =
        window.location.hash.replace("#", "");

    const existe =
        desdeEnlace && document.getElementById(`page-${desdeEnlace}`);

    mostrarPagina(
        existe ? desdeEnlace : "inicio"
    );
}


/* =========================================================
   HERO - VIAJE
   ========================================================= */

function actualizarHeroViaje() {

    const hero =
        document.getElementById(
            "hero"
        );

    const eyebrow =
        document.querySelector(
            ".hero-eyebrow"
        );

    const titulo =
        document.querySelector(
            ".hero-title"
        );

    const subtitulo =
        document.querySelector(
            ".hero-subtitle"
        );

    if (eyebrow) {

        eyebrow.textContent =
            "ESCAPADA DE CUMPLEAÑOS";
    }

    const revelacion =
        datosViaje?.revelacion || {};

    if (titulo) {

        titulo.textContent =
            revelacion.destino || "";
    }

    if (subtitulo) {

        subtitulo.textContent =
            revelacion.fechas || "";
    }

    if (hero) {

        hero.classList.add(
            "hero-trip-revealed"
        );
    }

    const countdown =
        document.getElementById(
            "countdown"
        );

    if (countdown) {
        countdown.hidden = true;
    }
}


/* =========================================================
   LOADING
   ========================================================= */

/* =========================================================
   NAVEGACIÓN
   ========================================================= */

function mostrarNavegacion() {

    const nav =
        document.getElementById(
            "main-nav"
        );

    if (nav) {
        nav.hidden = false;
    }
}


function ocultarNavegacion() {

    const nav =
        document.getElementById(
            "main-nav"
        );

    if (nav) {
        nav.hidden = true;
    }
}


function manejarNavegacion(event) {

    event.preventDefault();

    const enlace =
        event.currentTarget;

    /*
     * Tu HTML utiliza data-section.
     */
    const destino =
        enlace.dataset.section ||
        obtenerPaginaDesdeHref(
            enlace.getAttribute(
                "href"
            )
        );

    if (destino) {

        mostrarPagina(
            destino
        );
    }
}


function obtenerPaginaDesdeHref(
    href
) {

    if (!href) {
        return null;
    }

    return href
        .replace("#", "")
        .replace("page-", "");
}


function mostrarPagina(
    nombrePagina
) {

    /*
     * Tu HTML no utiliza .trip-page.
     * Utilizamos data-page, que sí existe.
     */
    const paginas =
        document.querySelectorAll(
            "[data-page]"
        );

    paginas.forEach(
        pagina => {
            pagina.hidden = true;
        }
    );


    const pagina =
        document.getElementById(
            `page-${nombrePagina}`
        );

    if (pagina) {
        pagina.hidden = false;

        animarEntradaPagina(
            pagina
        );
    }


    /*
     * Estado activo del menú.
     */
    const enlaces =
        document.querySelectorAll(
            ".main-nav a"
        );

    enlaces.forEach(
        enlace => {

            const destino =
                enlace.dataset.section ||
                obtenerPaginaDesdeHref(
                    enlace.getAttribute(
                        "href"
                    )
                );

            enlace.classList.toggle(
                "active",
                destino === nombrePagina
            );
        }
    );


    // Recordamos la sección para que al recargar se quede ahí
    try {
        history.replaceState(
            null,
            "",
            nombrePagina === "inicio"
                ? window.location.pathname + window.location.search
                : `#${nombrePagina}`
        );
    } catch (error) {
        // Sin historial (vista previa): no pasa nada
    }

    // Si estaba más abajo, subimos sin animación al principio
    // de la sección (justo debajo del menú), no hasta arriba del todo
    const contenido =
        document.getElementById("content");

    const menu =
        document.getElementById("main-nav");

    if (contenido) {

        const inicioSeccion =
            contenido.getBoundingClientRect().top + window.scrollY - (menu?.offsetHeight || 0);

        if (window.scrollY > inicioSeccion) {
            saltarA(Math.max(0, inicioSeccion));
        }
    }
}


/*
 * Desplazamiento inmediato. La web tiene scroll-behavior: smooth
 * en CSS, así que hay que desactivarlo un instante.
 */
function saltarA(posicion) {

    const raiz =
        document.documentElement;

    const anterior =
        raiz.style.scrollBehavior;

    raiz.style.scrollBehavior = "auto";
    window.scrollTo(0, posicion);
    raiz.style.scrollBehavior = anterior;
}


function animarEntradaPagina(pagina) {

    pagina.classList.remove(
        "page-enter"
    );

    requestAnimationFrame(() => {

        pagina.classList.add(
            "page-enter"
        );
    });
}


/* =========================================================
   RENDER PRINCIPAL
   ========================================================= */

/* =========================================================
   HOTEL
   Todos los nombres y datos vienen de los datos cifrados;
   aquí solo hay maquetación.
   ========================================================= */

function renderizarHotel() {

    const contenedor =
        document.getElementById("hotel-info");

    const hotel =
        datosViaje?.hotel_detalle;

    if (!contenedor || !hotel) {
        return;
    }

    const textos =
        hotel.textos || {};

    const enlaces =
        hotel.enlaces || {};

    const fotos =
        (hotel.fotos || []).filter(foto => foto?.src);

    const flecha = (dir, etiqueta) => `
        <button type="button" class="hotel-flecha ${dir}" data-galeria="${dir}" aria-label="${etiqueta}">
            <span aria-hidden="true">${dir === "anterior" ? "‹" : "›"}</span>
        </button>
    `;

    const galeria =
        fotos.length
            ? `
                <div class="hotel-galeria-marco">

                    <div class="hotel-galeria" tabindex="0" aria-label="Fotos del hotel">
                        ${fotos.map((foto, i) => `
                            <figure class="hotel-foto">
                                <img
                                    src="${escaparAtributo(foto.src)}"
                                    alt="${escaparAtributo(foto.alt || foto.texto || "")}"
                                    style="object-position: ${escaparAtributo(foto.posicion || "center")}"
                                    ${i > 0 ? 'loading="lazy"' : ""}
                                >
                                ${foto.texto ? `<figcaption>${escaparHTML(foto.texto)}</figcaption>` : ""}
                            </figure>
                        `).join("")}
                    </div>

                    ${fotos.length > 1 ? flecha("anterior", "Foto anterior") + flecha("siguiente", "Foto siguiente") : ""}

                    ${fotos.length > 1 ? `<span class="hotel-contador"><b>1</b> / ${fotos.length}</span>` : ""}

                </div>

                ${
                    fotos.length > 1
                        ? `<div class="hotel-puntos">
                               ${fotos.map((foto, i) => `
                                   <button type="button" data-ir-foto="${i}" aria-label="Foto ${i + 1}"${i === 0 ? ' class="activo"' : ""}></button>
                               `).join("")}
                           </div>`
                        : ""
                }
            `
            : "";

    const boton = (url, texto, clase) =>
        url
            ? `<a class="${clase}" href="${escaparAtributo(url)}" target="_blank" rel="noopener noreferrer">${escaparHTML(texto || "")}</a>`
            : "";

    contenedor.innerHTML = `

        <div class="section-header hotel-header">
            <span class="section-eyebrow">${escaparHTML(hotel.eyebrow || "")}</span>
            <h2>${escaparHTML(hotel.nombre || "")}</h2>
            <p>${escaparHTML(hotel.descripcion || "")}</p>
        </div>

        ${galeria}

        <div class="hotel-tarjeta">

            <div class="hotel-mapa" data-mapa>
                <a class="hotel-mapa-aviso" href="${escaparAtributo(enlaces.maps || "#")}" target="_blank" rel="noopener noreferrer">
                    <span aria-hidden="true">📍</span>
                    <span data-mapa-texto>${escaparHTML(textos.maps || "")}</span>
                </a>
            </div>

            <div class="hotel-datos">

                <p class="hotel-direccion">📍 ${escaparHTML(hotel.direccion || "")}</p>

                <h3 class="hotel-subtitulo">${escaparHTML(textos.a_pie || "")}</h3>

                <ul class="hotel-a-pie">
                    ${(hotel.a_pie || []).map(lugar => `
                        <li>
                            <span aria-hidden="true">${escaparHTML(lugar.icono || "")}</span>
                            <strong>${escaparHTML(lugar.lugar || "")}</strong>
                            <em>${escaparHTML(String(lugar.minutos ?? ""))} min</em>
                        </li>
                    `).join("")}
                </ul>

                <div class="hotel-horarios">
                    ${(hotel.horarios || []).map(h => `
                        <div>
                            <span aria-hidden="true">${escaparHTML(h.icono || "")}</span>
                            <small>${escaparHTML(h.etiqueta || "")}</small>
                            <strong>${escaparHTML(h.valor || "")}</strong>
                        </div>
                    `).join("")}
                </div>

                <div class="hotel-botones">
                    ${boton(enlaces.como_llegar, textos.como_llegar, "hotel-boton principal")}
                    ${boton(enlaces.maps, textos.maps, "hotel-boton")}
                    ${boton(enlaces.web, textos.web, "hotel-boton")}
                </div>

            </div>

        </div>
    `;

    contenedor.hidden = false;


    /*
     * Google Maps dentro de la tarjeta. Sin conexión dejamos
     * el aviso con el enlace en lugar de un mapa roto.
     */
    const cajaMapa =
        contenedor.querySelector("[data-mapa]");

    const ponerMapa = () => {

        if (!enlaces.mapa_embed || cajaMapa.querySelector("iframe")) {
            return;
        }

        if (!navigator.onLine) {
            cajaMapa.querySelector("[data-mapa-texto]").textContent =
                textos.mapa_offline || "";
            return;
        }

        cajaMapa.insertAdjacentHTML("beforeend", `
            <iframe
                src="${escaparAtributo(enlaces.mapa_embed)}"
                title="${escaparAtributo(hotel.nombre || "")}"
                loading="lazy"
                referrerpolicy="no-referrer-when-downgrade"
                allowfullscreen
            ></iframe>
        `);
    };

    ponerMapa();
    window.addEventListener("online", ponerMapa, { once: true });


    /*
     * Galería: flechas, puntos y contador
     */
    const galeriaEl =
        contenedor.querySelector(".hotel-galeria");

    if (galeriaEl && fotos.length > 1) {

        const puntos =
            contenedor.querySelectorAll("[data-ir-foto]");

        const contador =
            contenedor.querySelector(".hotel-contador b");

        const indiceActual = () =>
            Math.round(galeriaEl.scrollLeft / galeriaEl.clientWidth);

        const irA = indice => {

            const destino =
                (indice + fotos.length) % fotos.length;

            const reducir =
                window.matchMedia("(prefers-reduced-motion: reduce)").matches;

            galeriaEl.scrollTo({
                left: destino * galeriaEl.clientWidth,
                behavior: reducir ? "auto" : "smooth"
            });
        };

        galeriaEl.addEventListener("scroll", () => {

            const indice =
                indiceActual();

            puntos.forEach((punto, i) => punto.classList.toggle("activo", i === indice));

            if (contador) {
                contador.textContent = indice + 1;
            }

        }, { passive: true });

        contenedor
            .querySelector('[data-galeria="anterior"]')
            .addEventListener("click", () => irA(indiceActual() - 1));

        contenedor
            .querySelector('[data-galeria="siguiente"]')
            .addEventListener("click", () => irA(indiceActual() + 1));

        puntos.forEach(punto =>
            punto.addEventListener("click", () => irA(Number(punto.dataset.irFoto)))
        );

        galeriaEl.addEventListener("keydown", event => {

            if (event.key === "ArrowLeft") {
                event.preventDefault();
                irA(indiceActual() - 1);
            }

            if (event.key === "ArrowRight") {
                event.preventDefault();
                irA(indiceActual() + 1);
            }
        });
    }


    /*
     * La tarjeta del hotel de arriba lleva hasta aquí
     */
    const tarjeta =
        document.querySelector("[data-viaje-hotel]")?.closest(".ficha-tramo, .trip-card");

    if (tarjeta && !tarjeta.dataset.enlazada) {

        tarjeta.dataset.enlazada = "true";
        tarjeta.classList.add("trip-card-enlace");
        tarjeta.setAttribute("role", "button");
        tarjeta.setAttribute("tabindex", "0");

        const irAlHotel = () =>
            contenedor.scrollIntoView({ behavior: "smooth", block: "start" });

        tarjeta.addEventListener("click", irAlHotel);
        tarjeta.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                irAlHotel();
            }
        });
    }
}


/* =========================================================
   MODO "HOY"
   Antes del viaje: cuenta atrás. Durante: qué toca ahora.
   ========================================================= */

let intervaloHoy = null;

// Diciembre: hora de invierno (UTC+1) en todo el viaje.
const ZONA_VIAJE = "+01:00";


function momentoActividad(fecha, hora) {

    if (!fecha || !/^\d{1,2}:\d{2}$/.test(hora || "")) {
        return null;
    }

    const [h, m] = hora.split(":");

    return new Date(`${fecha}T${h.padStart(2, "0")}:${m}:00${ZONA_VIAJE}`);
}


/*
 * "≈ 2 h 30 min" -> 150, "45 min" -> 45, "—" -> 0
 */
function minutosDeDuracion(texto) {

    const horas = /(\d+)\s*h/.exec(texto || "");
    const minutos = /(\d+)\s*min/.exec(texto || "");

    return (horas ? Number(horas[1]) * 60 : 0) + (minutos ? Number(minutos[1]) : 0);
}


function textoDentroDe(minutos) {

    if (minutos < 1) {
        return "ya";
    }

    if (minutos < 60) {
        return `en ${minutos} min`;
    }

    const h = Math.floor(minutos / 60);
    const m = minutos % 60;

    return m ? `en ${h} h ${m} min` : `en ${h} h`;
}


/*
 * Actividades de un día con su inicio y su fin.
 */
function actividadesConHorario(dia) {

    const lista =
        (dia?.actividades || [])
            .filter(actividad => typeof actividad === "object")
            .map(actividad => ({
                ...actividad,
                inicio: momentoActividad(dia.fecha, actividad.hora)
            }))
            .filter(actividad => actividad.inicio);

    lista.forEach((actividad, i) => {

        const siguiente =
            lista[i + 1]?.inicio;

        const duracion =
            minutosDeDuracion(actividad.duracion);

        if (duracion) {

            // Termina al acabar su duración (o antes, si empieza la siguiente)
            const porDuracion =
                new Date(actividad.inicio.getTime() + duracion * 60000);

            actividad.fin =
                siguiente && siguiente < porDuracion ? siguiente : porDuracion;

        } else {

            // Sin duración: hasta la siguiente, o una hora si es la última
            actividad.fin =
                siguiente || new Date(actividad.inicio.getTime() + 3600000);
        }
    });

    return lista;
}


function filaActividadHoy(actividad, etiqueta, extra) {

    const mapa =
        actividad.google_maps
            ? `<a class="hoy-mapa" href="${escaparAtributo(actividad.google_maps)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir en Maps">📍</a>`
            : "";

    return `
        <li class="hoy-fila${etiqueta === "Ahora" ? " ahora" : ""}">
            <span class="hoy-icono" aria-hidden="true">${escaparHTML(obtenerIconoActividad(actividad.tipo))}</span>
            <div class="hoy-texto">
                <small>
                    ${escaparHTML(etiqueta)}
                    ${extra ? `<b>${escaparHTML(extra)}</b>` : ""}
                </small>
                <strong>${escaparHTML(actividad.titulo || "")}</strong>
                ${actividad.ubicacion ? `<span>${escaparHTML(actividad.ubicacion)}</span>` : ""}
            </div>
            <span class="hoy-hora">${escaparHTML(actividad.hora || "")}</span>
            ${mapa}
        </li>
    `;
}


function renderizarHoy() {

    const contenedor =
        document.getElementById("next-plan");

    const itinerario =
        datosViaje?.viaje?.itinerario || [];

    if (!contenedor || !itinerario.length) {
        return;
    }

    const momento =
        ahora();

    const dias =
        itinerario.map(dia => ({ ...dia, actividadesHorario: actividadesConHorario(dia) }));

    const primera =
        dias[0].actividadesHorario[0];

    const ultimoDia =
        dias[dias.length - 1];

    const finViaje =
        ultimoDia.actividadesHorario.at(-1)?.fin ||
        new Date(`${ultimoDia.fecha}T23:59:00${ZONA_VIAJE}`);

    const diaEnZona = fecha =>
        fecha.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

    const hoyTexto =
        diaEnZona(momento);


    // Después del viaje: nada
    if (momento > finViaje) {
        contenedor.hidden = true;
        return;
    }


    // ---------- Antes del viaje ----------
    if (primera && momento < primera.inicio) {

        const diasQueFaltan =
            Math.round(
                (Date.parse(dias[0].fecha) - Date.parse(hoyTexto)) / 86400000
            );

        const titular =
            diasQueFaltan <= 0
                ? "¡Hoy nos vamos!"
                : diasQueFaltan === 1
                    ? "¡Mañana nos vamos!"
                    : `Nos vamos en ${diasQueFaltan} días`;

        const diaSemana =
            primera.inicio.toLocaleDateString("es-ES", {
                weekday: "long", day: "numeric", timeZone: "Europe/Madrid"
            });

        contenedor.innerHTML = `
            <article class="hoy hoy-antes">
                <span class="hoy-eyebrow">✨ Cuenta atrás</span>
                <h3>${escaparHTML(titular)}</h3>
                ${
                    diasQueFaltan > 0
                        ? `<div class="hoy-dias" aria-hidden="true">
                               ${Array.from({ length: Math.min(diasQueFaltan, 14) }, () => "<span></span>").join("")}
                               ${diasQueFaltan > 14 ? `<em>+${diasQueFaltan - 14}</em>` : ""}
                           </div>`
                        : ""
                }
                <ul class="hoy-lista">
                    ${filaActividadHoy(primera, "Primera parada", diaSemana)}
                </ul>
            </article>
        `;

        contenedor.hidden = false;
        return;
    }


    // ---------- Durante el viaje ----------
    let indiceDia =
        dias.findIndex(dia => dia.fecha === hoyTexto);

    if (indiceDia === -1) {
        indiceDia = 0;
    }

    const dia =
        dias[indiceDia];

    const lista =
        dia.actividadesHorario;

    const actual =
        lista.find(a => a.inicio <= momento && momento < a.fin);

    const proximas =
        lista.filter(a => a.inicio > momento).slice(0, actual ? 2 : 3);

    let filas = "";

    if (actual) {
        filas += filaActividadHoy(actual, "Ahora", `hasta las ${actual.fin.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })}`);
    }

    proximas.forEach((actividad, i) => {

        const minutos =
            Math.round((actividad.inicio - momento) / 60000);

        filas += filaActividadHoy(
            actividad,
            i === 0 ? "Siguiente" : "Después",
            i === 0 ? textoDentroDe(minutos) : ""
        );
    });

    // Se acabó el día: adelanto de mañana
    const manana =
        dias[indiceDia + 1];

    if (!actual && !proximas.length && manana?.actividadesHorario[0]) {
        filas += filaActividadHoy(manana.actividadesHorario[0], "Mañana", manana.titulo || "");
    }

    if (!filas) {
        contenedor.hidden = true;
        return;
    }

    // De noche, cuando solo queda el adelanto de mañana, el enlace lleva a mañana
    const diaEnlace =
        !actual && !proximas.length && manana ? manana : dia;

    const fechaBonita =
        new Date(`${dia.fecha}T12:00:00${ZONA_VIAJE}`)
            .toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Madrid" });

    contenedor.innerHTML = `
        <article class="hoy hoy-durante">
            <span class="hoy-eyebrow">
                <i class="hoy-directo" aria-hidden="true"></i>
                Hoy · ${escaparHTML(fechaBonita)}
            </span>
            <h3>${escaparHTML(dia.titulo || "")}</h3>
            <ul class="hoy-lista">${filas}</ul>
            <button type="button" class="hoy-ver-dia" data-ver-dia="${escaparAtributo(String(diaEnlace.numero || indiceDia + 1))}">
                ${diaEnlace === dia ? "Ver todo el día →" : "Ver el plan de mañana →"}
            </button>
        </article>
    `;

    contenedor.hidden = false;

    contenedor
        .querySelector("[data-ver-dia]")
        .addEventListener("click", event => abrirDiaItinerario(event.currentTarget.dataset.verDia));
}


function abrirDiaItinerario(numero) {

    mostrarPagina("itinerario");

    const boton =
        document.querySelector(`.itinerary-day-toggle[aria-controls="itinerary-day-${CSS.escape(numero)}"]`);

    if (!boton) {
        return;
    }

    if (boton.getAttribute("aria-expanded") !== "true") {
        boton.click();
    }

    setTimeout(
        () => boton.scrollIntoView({ behavior: "smooth", block: "start" }),
        120
    );
}


function iniciarModoHoy() {

    renderizarHoy();

    clearInterval(intervaloHoy);

    // Se actualiza cada minuto ("en 25 min", "Ahora"…)
    intervaloHoy = setInterval(renderizarHoy, 60000);
}


function renderizarAplicacion() {

    if (!datosViaje) {
        return;
    }

    renderizarDatosGenerales();

    renderizarHotel();

    aplicarEleccionesComida();

    iniciarModoHoy();

    renderizarRestaurantes();

    renderizarItinerario();

    renderizarChecklist();

    iniciarTiempo();
}


/* =========================================================
   ¿DÓNDE COMEMOS?  Desplegable de recomendaciones
   Cada comida del itinerario trae varias ideas; la que se
   elige se guarda en el móvil y pasa a ser el plan (título,
   ubicación, Maps y modo "Hoy").
   ========================================================= */

const CLAVE_COMIDAS = "plan_comidas";


function leerEleccionesComida() {
    try {
        return JSON.parse(leerDato("localStorage", CLAVE_COMIDAS) || "{}") || {};
    } catch (error) {
        return {};
    }
}


function mapsDeRecomendacion(rec) {
    const consulta = [rec.nombre, rec.direccion, rec.ciudad].filter(Boolean).join(", ");
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`;
}


function actividadesConRecomendaciones() {
    return (datosViaje?.viaje?.itinerario || [])
        .flatMap(dia => dia.actividades || [])
        .filter(act => act && act.id && Array.isArray(act.recomendaciones) && act.recomendaciones.length);
}


function aplicarEleccionesComida() {

    const elecciones = leerEleccionesComida();

    actividadesConRecomendaciones().forEach(act => {

        if (!act._base) {
            act._base = {
                titulo: act.titulo,
                ubicacion: act.ubicacion,
                google_maps: act.google_maps
            };
        }

        // Lo elegido en el móvil manda; si no, la opción por defecto del plan
        const guardado = elecciones[act.id];
        const indice =
            Number.isInteger(guardado) ? guardado :
            Number.isInteger(act.elegido) ? act.elegido : -1;

        const rec = act.recomendaciones[indice];

        act._elegido = rec ? indice : null;

        if (rec) {
            act.titulo = (act.titulo_con_sitio || "{sitio}").replace("{sitio}", rec.nombre);
            act.ubicacion = rec.direccion ? `${rec.nombre} — ${rec.direccion}` : rec.nombre;
            act.google_maps = mapsDeRecomendacion(rec);
        } else {
            act.titulo = act._base.titulo;
            act.ubicacion = act._base.ubicacion;
            act.google_maps = act._base.google_maps;
        }
    });
}


const TONOS_POSTAL = ["#f3dcc4", "#e2e6d6", "#efd5cc", "#e8dcc6"];


function crearEleccionComidaHTML(actividad, abierta) {

    const recs = actividad?.recomendaciones;

    if (!actividad?.id || !Array.isArray(recs) || !recs.length) {
        return "";
    }

    const elegida = Number.isInteger(actividad._elegido) ? recs[actividad._elegido] : null;

    const resumen = elegida
        ? `<span class="eleccion-texto">Elegido: <strong>${escaparHTML(elegida.nombre)}</strong></span><span class="eleccion-cambiar">Cambiar</span>`
        : `<span class="eleccion-texto">¿Dónde? <strong>${recs.length} ideas</strong> para elegir</span><span class="eleccion-cambiar">Ver</span>`;

    const postales = recs.map((rec, i) => {

        const esta = actividad._elegido === i;
        const [emoji, plato] = Array.isArray(rec.plato) ? rec.plato : ["🍽️", ""];

        return `
            <article class="postal-comida${esta ? " elegida" : ""}${rec.aviso ? " con-aviso" : ""}" data-postal="${i}"
                aria-label="${escaparAtributo(`${i + 1} de ${recs.length}: ${rec.nombre}`)}">

                <div class="postal-foto${rec.foto ? " con-foto" : ""}" style="--tono:${TONOS_POSTAL[i % TONOS_POSTAL.length]}">
                    ${rec.foto
                        ? `<img src="${escaparAtributo(rec.foto)}" alt="${escaparAtributo(rec.nombre)}" loading="lazy" draggable="false">`
                        : `<span class="postal-emoji" aria-hidden="true">${escaparHTML(emoji)}</span>`}
                    ${plato ? `<span class="postal-plato">${escaparHTML(plato)}</span>` : ""}
                    ${esta ? `<span class="postal-sello">Elegido</span>` : ""}
                </div>

                <div class="postal-cuerpo">

                    <div class="eleccion-cabecera">
                        <h5>${escaparHTML(rec.nombre)}</h5>
                        ${rec.precio && rec.precio !== "—" ? `<span class="eleccion-precio">${escaparHTML(rec.precio)}</span>` : ""}
                    </div>

                    <p class="eleccion-meta">
                        ${escaparHTML(rec.zona || "")}
                        ${rec.reservar ? `<span class="eleccion-reservar">Reservar</span>` : ""}
                    </p>

                    <p class="postal-antojo">${escaparHTML(rec.antojo || rec.nota || "")}</p>

                    ${Array.isArray(rec.ambiente) && rec.ambiente.length ? `
                        <ul class="postal-ambiente">
                            ${rec.ambiente.map(tag => `<li>${escaparHTML(tag)}</li>`).join("")}
                        </ul>
                    ` : ""}

                    ${rec.ideal ? `<p class="postal-ideal"><span>Ideal si</span> ${escaparHTML(rec.ideal)}</p>` : ""}

                    ${rec.curiosidad ? `<p class="postal-curiosidad"><span aria-hidden="true">💡</span> ${escaparHTML(rec.curiosidad)}</p>` : ""}

                    ${rec.aviso ? `<p class="eleccion-aviso">⚠️ ${escaparHTML(rec.aviso)}</p>` : ""}

                    <div class="eleccion-botones">
                        <button type="button" class="eleccion-elegir"
                            data-elegir="${escaparAtributo(actividad.id)}" data-indice="${i}"
                            aria-pressed="${esta}">
                            ${esta ? "✓ Elegido" : "Elegir este"}
                        </button>
                        <a class="eleccion-maps" href="${escaparAtributo(mapsDeRecomendacion(rec))}"
                            target="_blank" rel="noopener noreferrer">Ver fotos y mapa →</a>
                    </div>
                </div>
            </article>
        `;
    }).join("");

    return `
        <details class="eleccion${elegida ? " con-eleccion" : ""}" ${abierta ? "open" : ""}
            data-inicio="${Number.isInteger(actividad._elegido) ? actividad._elegido : 0}">
            <summary>
                <span class="eleccion-icono" aria-hidden="true">🍽️</span>
                ${resumen}
                <span class="eleccion-flecha" aria-hidden="true"></span>
            </summary>

            <div class="postales" data-postales tabindex="0" aria-label="Desliza para ver más sitios">
                ${postales}
            </div>

            ${recs.length > 1 ? `
                <div class="postales-puntos" aria-hidden="true">
                    ${recs.map((_, i) => `<span class="${i === (Number.isInteger(actividad._elegido) ? actividad._elegido : 0) ? "activo" : ""}"></span>`).join("")}
                </div>
            ` : ""}

            ${elegida ? `
                <button type="button" class="eleccion-quitar" data-elegir="${escaparAtributo(actividad.id)}" data-indice="-1">
                    Aún no lo tengo claro
                </button>
            ` : ""}
        </details>
    `;
}


// Al abrir: la postal elegida a la vista. Al deslizar: los puntos siguen.
function prepararPostales(contenedor) {

    if (!contenedor || contenedor.dataset.postalesListas) {
        return;
    }

    contenedor.dataset.postalesListas = "1";

    const irA = (carrusel, indice, suave) => {
        const postal = carrusel.children[indice];
        if (postal) {
            carrusel.scrollTo({
                left: postal.offsetLeft - carrusel.offsetLeft - parseFloat(getComputedStyle(carrusel).paddingLeft || 0),
                behavior: suave ? "smooth" : "auto"
            });
        }
    };

    contenedor.addEventListener("toggle", evento => {
        const detalles = evento.target;
        if (!detalles.matches?.("details.eleccion") || !detalles.open) {
            return;
        }
        const carrusel = detalles.querySelector("[data-postales]");
        requestAnimationFrame(() => irA(carrusel, Number(detalles.dataset.inicio) || 0, false));
    }, true);

    contenedor.addEventListener("scroll", evento => {
        const carrusel = evento.target;
        if (!carrusel.matches?.("[data-postales]")) {
            return;
        }
        const primera = carrusel.firstElementChild;
        if (!primera) {
            return;
        }
        const paso = primera.getBoundingClientRect().width + 12;
        const actual = Math.round(carrusel.scrollLeft / paso);
        carrusel
            .closest("details")
            ?.querySelectorAll(".postales-puntos span")
            .forEach((punto, i) => punto.classList.toggle("activo", i === actual));
    }, true);
}


function elegirComida(id, indice) {

    const actividad =
        actividadesConRecomendaciones().find(act => act.id === id);

    if (!actividad || !Number.isInteger(indice)) {
        return;
    }

    const elecciones = leerEleccionesComida();

    // Tocar la ya elegida no hace nada; -1 = sin elegir (también por encima del defecto)
    if (indice >= 0 && actividad._elegido === indice) {
        return;
    }

    elecciones[id] = indice >= 0 ? indice : -1;
    guardarDato("localStorage", CLAVE_COMIDAS, JSON.stringify(elecciones));

    aplicarEleccionesComida();

    // Solo se repinta esa actividad, para no cerrar los días abiertos
    const viejo =
        document.querySelector(`#itinerary-list [data-actividad="${CSS.escape(id)}"]`);

    if (viejo) {
        const plantilla = document.createElement("template");
        plantilla.innerHTML = crearActividadHTML(actividad, { eleccionAbierta: indice < 0 }).trim();
        const nuevo = plantilla.content.firstElementChild;
        if (nuevo) {
            viejo.replaceWith(nuevo);
            nuevo.classList.add("recien-elegido");
        }
    }

    // El modo "Hoy" también cambia de sitio
    if (typeof renderizarHoy === "function") {
        renderizarHoy();
    }
}


/* =========================================================
   EL TIEMPO DURANTE EL VIAJE
   Previsión real (Open-Meteo, sin claves). Los lugares van en
   los datos cifrados, así que antes de la revelación no existe.
   Se guarda la última previsión para verla sin conexión.
   ========================================================= */

const CLAVE_TIEMPO = "plan_tiempo";
const TIEMPO_CADUCA = 60 * 60 * 1000;      // se refresca cada hora
const TIEMPO_DIAS_PREVISION = 15;          // hasta dónde llega la previsión

let tiempoViaje = null;
let pidiendoTiempo = null;
let tiempoIniciado = false;


const TIEMPO_CODIGOS = [
    [[0], "☀️", "Despejado"],
    [[1], "🌤️", "Casi despejado"],
    [[2], "⛅", "Intervalos de nubes"],
    [[3], "☁️", "Nublado"],
    [[45, 48], "🌫️", "Niebla"],
    [[51, 53, 55, 56, 57], "🌦️", "Llovizna"],
    [[61, 63, 66], "🌧️", "Lluvia"],
    [[65, 67], "🌧️", "Lluvia fuerte"],
    [[71, 73, 75, 77], "❄️", "Nieve"],
    [[80, 81, 82], "🌦️", "Chubascos"],
    [[85, 86], "🌨️", "Chubascos de nieve"],
    [[95, 96, 99], "⛈️", "Tormenta"]
];


function describirTiempo(codigo) {
    const fila = TIEMPO_CODIGOS.find(([codigos]) => codigos.includes(codigo));
    return fila ? { icono: fila[1], texto: fila[2] } : { icono: "🌡️", texto: "Previsión" };
}


function diasDelViaje() {
    return (datosViaje?.viaje?.itinerario || [])
        .map(dia => dia.fecha)
        .filter(Boolean);
}


function lugarDelDia(fecha) {
    const config = datosViaje?.tiempo;
    if (!config) {
        return null;
    }
    const id = config.por_dia?.[fecha] || config.defecto;
    return config.lugares?.[id] ? { id, ...config.lugares[id] } : null;
}


function fechaEnEspana(momento) {
    return momento.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
}


function iniciarTiempo() {

    if (!datosViaje?.tiempo) {
        return;
    }

    // La última previsión guardada, para que aparezca al instante
    if (!tiempoViaje) {
        try {
            tiempoViaje = JSON.parse(leerDato("localStorage", CLAVE_TIEMPO) || "null");
        } catch (error) {
            tiempoViaje = null;
        }
    }

    pintarTiempo();
    actualizarTiempo();

    if (!tiempoIniciado) {
        tiempoIniciado = true;
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") {
                actualizarTiempo();
            }
        });
        // Mientras la web esté abierta, también se refresca sola
        setInterval(actualizarTiempo, TIEMPO_CADUCA);
    }
}


async function actualizarTiempo() {

    const config = datosViaje?.tiempo;
    const fechas = diasDelViaje();

    if (!config || !fechas.length || pidiendoTiempo) {
        return;
    }

    const hoy = fechaEnEspana(ahora());

    // Viaje terminado o todavía muy lejos: no hay nada que pedir
    const diasHastaInicio = Math.round((Date.parse(fechas[0]) - Date.parse(hoy)) / 86400000);
    if (hoy > fechas[fechas.length - 1] || diasHastaInicio > TIEMPO_DIAS_PREVISION) {
        pintarTiempo();
        return;
    }

    if (tiempoViaje?.guardado && Date.now() - tiempoViaje.guardado < TIEMPO_CADUCA) {
        return;
    }

    const ids = Object.keys(config.lugares || {});
    if (!ids.length) {
        return;
    }

    const parametros = new URLSearchParams({
        latitude: ids.map(id => config.lugares[id].lat).join(","),
        longitude: ids.map(id => config.lugares[id].lon).join(","),
        daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
        timezone: config.zona || "auto",
        forecast_days: "16"
    });

    pidiendoTiempo = fetch(`https://api.open-meteo.com/v1/forecast?${parametros}`, { cache: "no-store" })
        .then(respuesta => {
            if (!respuesta.ok) {
                throw new Error(`HTTP ${respuesta.status}`);
            }
            return respuesta.json();
        })
        .then(json => {

            // Con varios lugares, la respuesta es una lista en el mismo orden
            const lista = Array.isArray(json) ? json : [json];
            const porLugar = {};

            lista.forEach((datos, i) => {
                const diario = datos?.daily;
                if (!diario?.time) {
                    return;
                }
                porLugar[ids[i]] = {};
                diario.time.forEach((fecha, j) => {
                    porLugar[ids[i]][fecha] = {
                        codigo: diario.weather_code?.[j],
                        max: diario.temperature_2m_max?.[j],
                        min: diario.temperature_2m_min?.[j],
                        lluvia: diario.precipitation_probability_max?.[j]
                    };
                });
            });

            const dias = {};
            fechas.forEach(fecha => {
                const lugar = lugarDelDia(fecha);
                const dato = lugar && porLugar[lugar.id]?.[fecha];
                if (dato && Number.isFinite(dato.max)) {
                    dias[fecha] = { ...dato, lugar: lugar.nombre };
                }
            });

            // Si aún no hay ningún día del viaje en la previsión, no pisamos lo guardado
            if (!Object.keys(dias).length) {
                return;
            }

            tiempoViaje = { guardado: Date.now(), dias };
            guardarDato("localStorage", CLAVE_TIEMPO, JSON.stringify(tiempoViaje));
            pintarTiempo();
        })
        .catch(() => {
            // Sin conexión o sin servicio: se queda la última previsión
        })
        .finally(() => {
            pidiendoTiempo = null;
        });
}


function textoHaceCuanto(marca) {
    const minutos = Math.round((Date.now() - marca) / 60000);
    if (minutos < 2) return "ahora mismo";
    if (minutos < 60) return `hace ${minutos} min`;
    const horas = Math.round(minutos / 60);
    if (horas < 24) return `hace ${horas} h`;
    const dias = Math.round(horas / 24);
    return dias === 1 ? "hace 1 día" : `hace ${dias} días`;
}


function pintarTiempo() {
    pintarTiraTiempo();
    pintarTiempoItinerario();
}


function pintarTiraTiempo() {

    const tira = document.getElementById("tiempo-viaje");
    const fechas = diasDelViaje();

    if (!tira || !datosViaje?.tiempo || !fechas.length) {
        return;
    }

    const hoy = fechaEnEspana(ahora());

    // Después del viaje ya no hace falta
    if (hoy > fechas[fechas.length - 1]) {
        tira.hidden = true;
        return;
    }

    const lugarPrincipal =
        datosViaje.tiempo.lugares?.[datosViaje.tiempo.defecto]?.nombre || "";

    const dias = tiempoViaje?.dias || {};
    const hayDatos = fechas.some(fecha => dias[fecha]);

    let cuerpo;

    if (!hayDatos) {

        const desde = new Date(`${fechas[0]}T12:00:00`);
        desde.setDate(desde.getDate() - TIEMPO_DIAS_PREVISION);

        const cuando = desde.toLocaleDateString("es-ES", { day: "numeric", month: "long" });

        cuerpo = `
            <p class="tiempo-espera">
                <span aria-hidden="true">🌤️</span>
                La previsión aparecerá aquí a partir del ${escaparHTML(cuando)}.
            </p>
        `;

    } else {

        cuerpo = `
            <ol class="tiempo-dias">
                ${fechas.map(fecha => {

                    const dato = dias[fecha];
                    const fechaDia = new Date(`${fecha}T12:00:00`);
                    const nombre = fechaDia.toLocaleDateString("es-ES", { weekday: "short" }).replace(".", "");
                    const numero = fechaDia.getDate();

                    if (!dato) {
                        return `
                            <li class="tiempo-dia sin-dato${fecha === hoy ? " hoy" : ""}">
                                <span class="tiempo-nombre">${escaparHTML(nombre)} ${numero}</span>
                                <span class="tiempo-icono" aria-hidden="true">·</span>
                                <span class="tiempo-temp">Pronto</span>
                            </li>
                        `;
                    }

                    const { icono, texto } = describirTiempo(dato.codigo);
                    const lluvia = Number.isFinite(dato.lluvia) ? Math.round(dato.lluvia) : null;

                    return `
                        <li class="tiempo-dia${fecha === hoy ? " hoy" : ""}"
                            aria-label="${escaparAtributo(`${nombre} ${numero}: ${texto}, máxima ${Math.round(dato.max)} grados, mínima ${Math.round(dato.min)}`)}">
                            <span class="tiempo-nombre">${fecha === hoy ? "Hoy" : `${escaparHTML(nombre)} ${numero}`}</span>
                            <span class="tiempo-icono" aria-hidden="true">${icono}</span>
                            <span class="tiempo-temp"><strong>${Math.round(dato.max)}º</strong> ${Math.round(dato.min)}º</span>
                            ${lluvia !== null && lluvia >= 20 ? `<span class="tiempo-lluvia">💧 ${lluvia}%</span>` : `<span class="tiempo-lluvia vacia"></span>`}
                            ${dato.lugar !== lugarPrincipal ? `<span class="tiempo-lugar">${escaparHTML(dato.lugar)}</span>` : ""}
                        </li>
                    `;
                }).join("")}
            </ol>
            <p class="tiempo-pie">Actualizado ${escaparHTML(textoHaceCuanto(tiempoViaje.guardado))}</p>
        `;
    }

    tira.innerHTML = `
        <div class="tiempo-cabecera">
            <span class="section-eyebrow">🌡️ El tiempo</span>
            <h3>${escaparHTML(lugarPrincipal ? `Así estará ${lugarPrincipal}` : "Así estará el tiempo")}</h3>
        </div>
        ${cuerpo}
    `;

    tira.hidden = false;
}


function pintarTiempoItinerario() {

    const dias = tiempoViaje?.dias || {};

    document
        .querySelectorAll("#itinerary-list .itinerary-day[data-fecha]")
        .forEach(articulo => {

            articulo.querySelector(".tiempo-chip")?.remove();
            articulo.querySelector(".tiempo-aviso")?.remove();

            const dato = dias[articulo.dataset.fecha];
            const etiqueta = articulo.querySelector(".itinerary-day-label");

            if (!dato || !etiqueta) {
                return;
            }

            const { icono, texto } = describirTiempo(dato.codigo);
            const lluvia = Number.isFinite(dato.lluvia) ? Math.round(dato.lluvia) : 0;

            const chip = document.createElement("span");
            chip.className = "tiempo-chip";
            chip.title = texto;
            chip.innerHTML = `
                <span aria-hidden="true">${icono}</span>
                <strong>${Math.round(dato.max)}º</strong>/${Math.round(dato.min)}º
                ${lluvia >= 20 ? `<span class="tiempo-chip-lluvia">💧${lluvia}%</span>` : ""}
            `;
            etiqueta.insertAdjacentElement("afterend", chip);

            if (lluvia >= 60) {
                const aviso = document.createElement("p");
                aviso.className = "tiempo-aviso";
                aviso.textContent = "☔ Ese día pinta a lluvia: mejor llevar paraguas.";
                const titulo = articulo.querySelector(".itinerary-day-header h3");
                (titulo?.parentElement || articulo).appendChild(aviso);
            }
        });
}


/* =========================================================
   DATOS GENERALES
   ========================================================= */

function renderizarDatosGenerales() {

    const viaje =
        datosViaje.viaje || {};

    const destino =
        viaje.destino ||
        "";

    const fechas =
        viaje.fechas ||
        {};

    const hotel =
        viaje.hotel ||
        {};


    /*
     * DESTINO
     */
    const destinoElemento =
        document.querySelector(
            "[data-viaje-destino]"
        );

    if (destinoElemento) {

        destinoElemento.textContent =
            destino;
    }


    /*
     * FECHAS
     */
    const fechasElemento =
        document.querySelector(
            "[data-viaje-fechas]"
        );

    const inicioObj =
        crearFechaLocal(fechas.inicio);

    const finObj =
        crearFechaLocal(fechas.fin);

    if (fechasElemento && inicioObj && finObj) {

        fechasElemento.textContent =
            formatearRangoFechas(
                inicioObj,
                finObj
            );
    }


    /*
     * Detalle: "3 noches · de viernes a lunes"
     */
    const detalleFechas =
        document.querySelector(
            "[data-viaje-fechas-detalle]"
        );

    if (detalleFechas && inicioObj && finObj) {

        const noches =
            fechas.noches ||
            Math.round(
                (finObj - inicioObj) / 86400000
            );

        const diaSemana = fecha =>
            fecha.toLocaleDateString(
                "es-ES",
                { weekday: "long" }
            );

        detalleFechas.textContent =
            `${noches} ${noches === 1 ? "noche" : "noches"} · ` +
            `de ${diaSemana(inicioObj)} a ${diaSemana(finObj)}`;
    }


    /*
     * Mini calendario del icono
     */
    const mesElemento =
        document.querySelector(
            "[data-viaje-mes]"
        );

    const diaElemento =
        document.querySelector(
            "[data-viaje-dia]"
        );

    if (inicioObj && mesElemento && diaElemento) {

        mesElemento.textContent =
            inicioObj
                .toLocaleDateString(
                    "es-ES",
                    { month: "short" }
                )
                .replace(".", "");

        diaElemento.textContent =
            inicioObj.getDate();
    }


    /*
     * HOTEL
     */
    const hotelElemento =
        document.querySelector(
            "[data-viaje-hotel]"
        );

    if (hotelElemento) {

        const hotelNombre =
            typeof hotel === "string"
                ? hotel
                : hotel.nombre;

        hotelElemento.textContent =
            hotelNombre ||
            "";
    }


    const destinoTexto =
        document.querySelector("[data-viaje-destino-texto]");

    if (destinoTexto && datosViaje.revelacion?.destino_texto) {
        destinoTexto.textContent =
            datosViaje.revelacion.destino_texto;
    }


    const hotelTexto =
        document.querySelector("[data-viaje-hotel-texto]");

    if (hotelTexto && datosViaje.revelacion?.hotel_texto) {
        hotelTexto.textContent =
            datosViaje.revelacion.hotel_texto;
    }
}


/*
 * "2026-12-18" -> Date a mediodía local
 * (evita saltos de día por la zona horaria).
 */
function crearFechaLocal(fecha) {

    if (!fecha) {
        return null;
    }

    const fechaObj =
        new Date(`${fecha}T12:00:00`);

    return Number.isNaN(fechaObj.getTime())
        ? null
        : fechaObj;
}


/*
 * Mismo mes:      "18 – 21 de diciembre"
 * Distinto mes:   "30 de diciembre – 2 de enero"
 */
function formatearRangoFechas(inicio, fin) {

    const mes = fecha =>
        fecha.toLocaleDateString(
            "es-ES",
            { month: "long" }
        );

    if (
        inicio.getMonth() === fin.getMonth() &&
        inicio.getFullYear() === fin.getFullYear()
    ) {
        return `${inicio.getDate()} – ${fin.getDate()} de ${mes(fin)}`;
    }

    return `${inicio.getDate()} de ${mes(inicio)} – ` +
        `${fin.getDate()} de ${mes(fin)}`;
}


function formatearFecha(
    fecha
) {

    if (!fecha) {
        return "";
    }

    const fechaObj =
        new Date(
            `${fecha}T12:00:00`
        );

    if (
        Number.isNaN(
            fechaObj.getTime()
        )
    ) {
        return fecha;
    }

    return fechaObj.toLocaleDateString(
        "es-ES",
        {
            day: "numeric",
            month: "long",
            year: "numeric"
        }
    );
}


/* =========================================================
   RESTAURANTES
   ========================================================= */

function prepararRestaurantes() {

    const gastronomia =
        datosViaje?.guia_gastronomica;

    if (!gastronomia) {
        return [];
    }

    const restaurantes = [];


    /*
     * RESTAURANTES DESTACADOS
     */
    if (
        Array.isArray(
            gastronomia.restaurantes_destacados
        )
    ) {

        gastronomia.restaurantes_destacados
            .forEach(restaurante => {

                restaurantes.push({

                    ...restaurante,

                    categoriaFiltro:
                        obtenerCategoriaRestaurante(
                            restaurante,
                            "restaurante"
                        )
                });
            });
    }


    /*
     * STREET FOOD
     *
     * En tu JSON actual está integrado
     * dentro de restaurantes_destacados,
     * pero dejamos este soporte por si
     * posteriormente lo separamos.
     */
    if (
        Array.isArray(
            gastronomia.street_food
        )
    ) {

        gastronomia.street_food
            .forEach(restaurante => {

                restaurantes.push({

                    ...restaurante,

                    categoriaFiltro:
                        "street-food"
                });
            });
    }


    /*
     * APERITIVO
     */
    if (
        Array.isArray(
            gastronomia.aperitivo
        )
    ) {

        gastronomia.aperitivo
            .forEach(restaurante => {

                restaurantes.push({

                    ...restaurante,

                    categoriaFiltro:
                        "aperitivo"
                });
            });
    }


    /*
     * DESAYUNOS
     */
    if (
        Array.isArray(
            gastronomia.desayunos
        )
    ) {

        gastronomia.desayunos
            .forEach(restaurante => {

                restaurantes.push({

                    ...restaurante,

                    categoriaFiltro:
                        "desayuno"
                });
            });
    }


    /*
     * ELIMINAR DUPLICADOS
     */
    const vistos =
        new Set();

    return restaurantes.filter(
        restaurante => {

            const nombre =
                restaurante.nombre;

            if (
                !nombre ||
                vistos.has(nombre)
            ) {
                return false;
            }

            vistos.add(nombre);

            return true;
        }
    );
}


function obtenerCategoriaRestaurante(
    restaurante,
    categoriaPorDefecto
) {

    const categoria = (
        restaurante.categoria ||
        restaurante.tipo ||
        ""
    )
        .toString()
        .toLowerCase();


    if (
        categoria.includes(
            "street"
        ) ||
        categoria.includes(
            "street_food"
        ) ||
        categoria.includes(
            "sandwich"
        ) ||
        categoria.includes(
            "panino"
        )
    ) {
        return "street-food";
    }


    if (
        categoria.includes(
            "aperitivo"
        ) ||
        categoria.includes(
            "bar"
        )
    ) {
        return "aperitivo";
    }


    if (
        categoria.includes(
            "desayuno"
        ) ||
        categoria.includes(
            "breakfast"
        ) ||
        categoria.includes(
            "café"
        ) ||
        categoria.includes(
            "cafe"
        )
    ) {
        return "desayuno";
    }


    if (
        categoria.includes(
            "helad"
        )
    ) {
        return "helado";
    }


    return categoriaPorDefecto;
}


/* =========================================================
   FILTROS RESTAURANTES
   ========================================================= */

function configurarFiltrosRestaurantes() {

    // Quitamos el degradado de "hay más" cuando se llega al final
    const fila =
        document.getElementById("restaurant-filters");

    if (fila && !fila.dataset.degradado) {

        fila.dataset.degradado = "true";

        const comprobar = () =>
            fila.classList.toggle(
                "al-final",
                fila.scrollLeft + fila.clientWidth >= fila.scrollWidth - 4
            );

        fila.addEventListener("scroll", comprobar, { passive: true });
        window.addEventListener("resize", comprobar);
        requestAnimationFrame(comprobar);
    }

    const filtros =
        document.querySelectorAll(
            "[data-restaurant-filter]"
        );

    if (!filtros.length) {
        return;
    }

    filtros.forEach(
        filtro => {

            filtro.addEventListener(
                "click",
                () => {

                    const categoria =
                        filtro.dataset
                            .restaurantFilter;

                    filtroRestauranteActual =
                        categoria;


                    filtros.forEach(
                        elemento => {

                            elemento.classList.toggle(
                                "active",
                                elemento === filtro
                            );
                        }
                    );


                    renderizarRestaurantesFiltrados();
                }
            );
        }
    );
}


function renderizarRestaurantesFiltrados() {

    const contenedor =
        document.getElementById(
            "restaurant-list"
        );

    if (!contenedor) {
        return;
    }


    let restaurantes =
        restaurantesCompletos;


    if (
        filtroRestauranteActual !==
        "todos"
    ) {

        restaurantes =
            restaurantesCompletos.filter(
                restaurante =>
                    restaurante.categoriaFiltro ===
                    filtroRestauranteActual
            );
    }


    contenedor.innerHTML = "";


    if (!restaurantes.length) {

        contenedor.innerHTML = `

            <div class="empty-state">

                <span>
                    🍝
                </span>

                <h3>
                    Aún no tenemos sitios aquí
                </h3>

                <p>
                    Pronto añadiremos nuestras
                    recomendaciones.
                </p>

            </div>
        `;

        actualizarContadorRestaurantes(
            0
        );

        return;
    }


    restaurantes.forEach(
        restaurante => {

            contenedor.appendChild(
                crearTarjetaRestaurante(
                    restaurante
                )
            );
        }
    );


    actualizarContadorRestaurantes(
        restaurantes.length
    );
}


function actualizarContadorRestaurantes(
    cantidad
) {

    const elemento =
        document.getElementById(
            "restaurant-results-info"
        );

    if (!elemento) {
        return;
    }

    const palabra =
        cantidad === 1
            ? "sitio"
            : "sitios";

    elemento.innerHTML = `
        <span>
            ${cantidad}
            ${palabra}
            seleccionado${cantidad === 1 ? "" : "s"}
        </span>
    `;
}


function renderizarRestaurantes() {

    const contenedor =
        document.getElementById(
            "restaurant-list"
        );

    if (!contenedor) {
        return;
    }

    restaurantesCompletos =
        prepararRestaurantes();

    filtroRestauranteActual =
        "todos";

    configurarFiltrosRestaurantes();

    renderizarRestaurantesFiltrados();

    renderizarPlanComidas();
}


/* =========================================================
   PLAN DE COMIDAS POR DÍA
   ========================================================= */

const MOMENTOS_COMIDA = [
    { clave: "desayuno", icono: "☕", nombre: "Desayuno" },
    { clave: "comida", icono: "🍝", nombre: "Comida" },
    { clave: "aperitivo", icono: "🥂", nombre: "Aperitivo" },
    { clave: "cena", icono: "🍷", nombre: "Cena" }
];


/*
 * "Sábado" -> "sabado", "L'Ortone" -> "l'ortone"
 */
function normalizarTexto(texto) {

    return String(texto || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .trim();
}


function renderizarPlanComidas() {

    const contenedor =
        document.getElementById("meal-plan");

    const plan =
        datosViaje?.guia_gastronomica?.plan_comidas;

    if (!contenedor || !plan) {
        return;
    }


    /*
     * Fecha de cada día a partir del itinerario
     * (el plan solo tiene "viernes", "sábado"...).
     */
    const itinerario =
        datosViaje?.viaje?.itinerario || [];

    const dias =
        Object.keys(plan)
            .filter(dia =>
                MOMENTOS_COMIDA.some(
                    momento => (plan[dia]?.[momento.clave] || []).length
                )
            )
            .map(dia => {

                const diaItinerario =
                    itinerario.find(
                        item =>
                            normalizarTexto(item.dia) ===
                            normalizarTexto(dia)
                    );

                return {
                    clave: dia,
                    fecha: crearFechaLocal(diaItinerario?.fecha),
                    comidas: plan[dia]
                };
            });

    if (!dias.length) {
        return;
    }


    /*
     * Si hoy es un día del viaje, abrimos ese día.
     */
    const hoy =
        new Date();

    const esHoy = fecha =>
        fecha &&
        fecha.getFullYear() === hoy.getFullYear() &&
        fecha.getMonth() === hoy.getMonth() &&
        fecha.getDate() === hoy.getDate();

    const indiceInicial =
        Math.max(
            0,
            dias.findIndex(dia => esHoy(dia.fecha))
        );


    const nombresRestaurantes =
        new Set(
            restaurantesCompletos.map(
                restaurante => normalizarTexto(restaurante.nombre)
            )
        );


    const etiquetaDia = dia => {

        const nombre =
            dia.clave.charAt(0).toUpperCase() +
            dia.clave.slice(1, 3);

        return dia.fecha
            ? `${nombre} ${dia.fecha.getDate()}`
            : nombre;
    };


    const crearChip = (sitio, indice) => {

        const enLista =
            nombresRestaurantes.has(normalizarTexto(sitio));

        const clases =
            `meal-plan-chip${indice === 0 ? " is-main" : ""}`;

        return enLista
            ? `<button type="button" class="${clases}"
                   data-ir-restaurante="${escaparAtributo(sitio)}">
                   ${escaparHTML(sitio)}
               </button>`
            : `<span class="${clases}">${escaparHTML(sitio)}</span>`;
    };


    const crearPanel = (dia, indice) => `

        <div
            class="meal-plan-panel"
            role="tabpanel"
            id="meal-plan-panel-${indice}"
            aria-labelledby="meal-plan-tab-${indice}"
            ${indice === indiceInicial ? "" : "hidden"}
        >
            ${MOMENTOS_COMIDA
                .filter(momento => (dia.comidas?.[momento.clave] || []).length)
                .map(momento => `

                    <div class="meal-plan-row">

                        <span class="meal-plan-moment">
                            <span aria-hidden="true">${momento.icono}</span>
                            ${momento.nombre}
                        </span>

                        <div class="meal-plan-options">
                            ${dia.comidas[momento.clave]
                                .map(crearChip)
                                .join("")}
                        </div>

                    </div>
                `)
                .join("")}
        </div>
    `;


    contenedor.innerHTML = `

        <div class="meal-plan-header">

            <h3>
                Qué toca cada día
            </h3>

            <p>
                El primero es el plan A; el resto, alternativas.
            </p>

        </div>


        <div class="meal-plan-tabs" role="tablist" aria-label="Días del viaje">

            ${dias
                .map((dia, indice) => `

                    <button
                        type="button"
                        role="tab"
                        class="meal-plan-tab"
                        id="meal-plan-tab-${indice}"
                        aria-controls="meal-plan-panel-${indice}"
                        aria-selected="${indice === indiceInicial}"
                    >
                        ${escaparHTML(etiquetaDia(dia))}
                        ${esHoy(dia.fecha) ? `<span class="meal-plan-today">hoy</span>` : ""}
                    </button>
                `)
                .join("")}

        </div>


        ${dias.map(crearPanel).join("")}
    `;

    contenedor.hidden = false;


    /*
     * Cambio de pestaña
     */
    const pestanas =
        contenedor.querySelectorAll(".meal-plan-tab");

    const paneles =
        contenedor.querySelectorAll(".meal-plan-panel");

    pestanas.forEach((pestana, indice) => {

        pestana.addEventListener("click", () => {

            pestanas.forEach((otra, i) =>
                otra.setAttribute("aria-selected", String(i === indice))
            );

            paneles.forEach((panel, i) => {
                panel.hidden = i !== indice;
            });
        });
    });


    /*
     * Chip -> bajar hasta la tarjeta del restaurante
     */
    contenedor.addEventListener("click", event => {

        const chip =
            event.target.closest("[data-ir-restaurante]");

        if (chip) {
            irARestaurante(chip.dataset.irRestaurante);
        }
    });
}


function irARestaurante(nombre) {

    const clave =
        normalizarTexto(nombre);

    const buscarTarjeta = () =>
        document.querySelector(
            `.restaurant-card[data-restaurante="${CSS.escape(clave)}"]`
        );

    let tarjeta =
        buscarTarjeta();


    /*
     * Si un filtro la está ocultando, volvemos a "Todos".
     */
    if (!tarjeta && filtroRestauranteActual !== "todos") {

        filtroRestauranteActual =
            "todos";

        document
            .querySelectorAll("[data-restaurant-filter]")
            .forEach(filtro =>
                filtro.classList.toggle(
                    "active",
                    filtro.dataset.restaurantFilter === "todos"
                )
            );

        renderizarRestaurantesFiltrados();

        // Que el botón "Todos" vuelva a verse en la fila de filtros.
        const filaFiltros =
            document.getElementById("restaurant-filters");

        if (filaFiltros) {
            filaFiltros.scrollLeft = 0;
        }

        tarjeta =
            buscarTarjeta();
    }

    if (!tarjeta) {
        return;
    }

    const detalles =
        tarjeta.querySelector("details");

    if (detalles) {
        detalles.open = true;
    }

    const reducirMovimiento =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    tarjeta.scrollIntoView({
        behavior: reducirMovimiento ? "auto" : "smooth",
        block: "center"
    });

    tarjeta.classList.remove("is-highlighted");
    void tarjeta.offsetWidth;
    tarjeta.classList.add("is-highlighted");

    setTimeout(
        () => tarjeta.classList.remove("is-highlighted"),
        2200
    );
}


/* =========================================================
   TARJETA RESTAURANTE
   ========================================================= */

function crearTarjetaRestaurante(
    restaurante
) {

    const tarjeta =
        document.createElement(
            "article"
        );

    tarjeta.className =
        "restaurant-card";

    tarjeta.dataset.restaurante =
        normalizarTexto(restaurante.nombre);


    const contenido =
        document.createElement(
            "div"
        );

    contenido.className =
        "restaurant-card-content";


    const nombre =
        restaurante.nombre ||
        "Restaurante";

    const zona =
        restaurante.zona ||
        "";

    const direccion =
        restaurante.direccion ||
        "";

    const descripcion =
        restaurante.descripcion ||
        restaurante.tipo ||
        "";

    const precio =
        restaurante.precio ||
        "";

    const calidad =
        restaurante.calidad;

    const romanticismo =
        restaurante.romanticismo;

    const platos =
        restaurante.platos_recomendados ||
        restaurante.recomendado ||
        restaurante.recomendados ||
        restaurante.especialidades ||
        [];


    const listaPlatos =
        Array.isArray(platos)
            ? platos.filter(Boolean)
            : (
                typeof platos === "string" &&
                platos.trim()
                    ? [platos.trim()]
                    : []
            );


    const mapsUrl =
        obtenerGoogleMapsUrl(
            restaurante
        );


    /*
     * Diseño compacto:
     * - Siempre visible: nombre, precio, zona, tipo y notas.
     * - Plegado: qué pedir + dirección (con <details>,
     *   accesible y sin JavaScript extra).
     * - Botón pequeño de Maps en la misma fila.
     */
    const notasHTML = [
        calidad
            ? `<span class="restaurant-score" title="Calidad de la comida (sobre 10)">
                   <span aria-hidden="true">⭐</span>
                   ${escaparHTML(String(calidad))}
                   <span class="restaurant-score-label">calidad</span>
               </span>`
            : "",
        romanticismo
            ? `<span class="restaurant-score" title="Lo romántico que es el sitio (sobre 10)">
                   <span aria-hidden="true">❤️</span>
                   ${escaparHTML(String(romanticismo))}
                   <span class="restaurant-score-label">romántico</span>
               </span>`
            : ""
    ].join("");


    const detallesHTML =
        listaPlatos.length || direccion
            ? `
                <details class="restaurant-details">

                    <summary>
                        Qué pedir
                        ${
                            listaPlatos.length
                                ? `<span class="restaurant-details-count">${listaPlatos.length}</span>`
                                : ""
                        }
                    </summary>

                    <div class="restaurant-details-body">

                        ${
                            listaPlatos.length
                                ? `
                                    <ul class="restaurant-dishes">
                                        ${listaPlatos
                                            .map(
                                                plato =>
                                                    `<li>${escaparHTML(plato)}</li>`
                                            )
                                            .join("")}
                                    </ul>
                                `
                                : ""
                        }

                        ${
                            direccion
                                ? `
                                    <p class="restaurant-address">
                                        📍 ${escaparHTML(direccion)}
                                    </p>
                                `
                                : ""
                        }

                    </div>

                </details>
            `
            : "";


    contenido.innerHTML = `

        <div class="restaurant-header">

            <h3>
                ${escaparHTML(nombre)}
            </h3>

            ${
                precio
                    ? `
                        <span class="restaurant-price" title="Precio orientativo">
                            ${escaparHTML(precio)}
                        </span>
                    `
                    : ""
            }

        </div>


        <p class="restaurant-subtitle">
            ${
                zona
                    ? `<span class="restaurant-zone">${escaparHTML(zona)}</span>`
                    : ""
            }
            ${
                descripcion
                    ? `<span class="restaurant-description">${escaparHTML(descripcion)}</span>`
                    : ""
            }
        </p>


        ${
            notasHTML
                ? `<div class="restaurant-meta">${notasHTML}</div>`
                : ""
        }


        ${
            detallesHTML || mapsUrl
                ? `
                    <div class="restaurant-footer">

                        ${detallesHTML}

                        ${
                            mapsUrl
                                ? `
                                    <a
                                        class="restaurant-maps"
                                        href="${escaparAtributo(mapsUrl)}"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label="Abrir ${escaparAtributo(nombre)} en Google Maps"
                                    >
                                        📍 Maps
                                    </a>
                                `
                                : ""
                        }

                    </div>
                `
                : ""
        }

    `;


    tarjeta.appendChild(
        contenido
    );

    return tarjeta;
}


/* =========================================================
   GOOGLE MAPS
   ========================================================= */

function obtenerGoogleMapsUrl(
    restaurante
) {

    if (
        restaurante.google_maps
    ) {
        return restaurante.google_maps;
    }

    if (
        restaurante.googleMaps
    ) {
        return restaurante.googleMaps;
    }

    if (
        restaurante.maps
    ) {
        return restaurante.maps;
    }


    const nombre =
        restaurante.nombre ||
        "";

    const direccion =
        restaurante.direccion ||
        restaurante.zona ||
        "";


    if (!nombre) {
        return null;
    }


    const query =
        encodeURIComponent(
            `${nombre} ${direccion} ${datosViaje?.revelacion?.maps_sufijo || ""}`.trim()
        );


    return (
        "https://www.google.com/maps/search/" +
        `?api=1&query=${query}`
    );
}


/* =========================================================
   ITINERARIO
   ========================================================= */

function renderizarItinerario() {

    const contenedor =
        document.getElementById(
            "itinerary-list"
        );

    if (!contenedor) {
        return;
    }


    const itinerario =
        datosViaje.viaje?.itinerario ||
        datosViaje.itinerario ||
        [];


    if (!Array.isArray(itinerario)) {
        return;
    }


    contenedor.innerHTML = "";

    prepararPostales(contenedor);

    if (!contenedor.dataset.eleccionLista) {
        contenedor.dataset.eleccionLista = "1";
        contenedor.addEventListener("click", evento => {
            const boton = evento.target.closest("[data-elegir]");
            if (boton) {
                elegirComida(boton.dataset.elegir, Number(boton.dataset.indice));
            }
        });
    }


    itinerario.forEach(
        dia => {

            const elemento =
                crearElementoItinerario(
                    dia
                );

            if (elemento) {

                contenedor.appendChild(
                    elemento
                );
            }
        }
    );

    pintarTiempo();
}


function crearElementoItinerario(
    dia
) {

    const elemento =
        document.createElement(
            "article"
        );

    elemento.className =
        "itinerary-day";

    if (dia.fecha) {
        elemento.dataset.fecha = dia.fecha;
    }


    const numero =
        dia.numero ||
        "";

    const fecha =
        dia.fecha ||
        "";

    const titulo =
        dia.titulo ||
        dia.nombre ||
        "";

    const descripcion =
        dia.descripcion ||
        "";


    const actividades =
        dia.actividades ||
        [];


    let actividadesHTML = "";


    if (
        Array.isArray(
            actividades
        )
    ) {

        actividadesHTML =
            actividades
                .map(
                    crearActividadHTML
                )
                .join("");
    }


    elemento.innerHTML = `

        <div class="itinerary-day-header">

            ${
                numero
                    ? `
                        <div class="itinerary-day-number">
                            ${escaparHTML(
                                String(
                                    numero
                                )
                            )}
                        </div>
                    `
                    : ""
            }


            <div>

                <span class="itinerary-day-label">

                    ${
                        fecha
                            ? escaparHTML(
                                formatearFecha(
                                    fecha
                                )
                            )
                            : ""
                    }

                </span>


                <h3>
                    ${escaparHTML(
                        titulo
                    )}
                </h3>


                ${
                    descripcion
                        ? `
                            <p class="itinerary-day-description">
                                ${escaparHTML(
                                    descripcion
                                )}
                            </p>
                        `
                        : ""
                }

            </div>

        </div>


        <div class="itinerary-timeline">

            ${actividadesHTML}

        </div>
    `;


    const cabecera =
        elemento.querySelector(
            ".itinerary-day-header"
        );

    const timeline =
        elemento.querySelector(
            ".itinerary-timeline"
        );

    if (cabecera && timeline) {

        const abierto =
            Number(numero) === 1;

        const idPanel =
            `itinerary-day-${
                numero ||
                fecha ||
                "plan"
            }`;

        const boton =
            document.createElement(
                "button"
            );

        const panel =
            document.createElement(
                "div"
            );

        boton.type = "button";
        boton.className =
            "itinerary-day-toggle";

        boton.setAttribute(
            "aria-expanded",
            String(abierto)
        );

        boton.setAttribute(
            "aria-controls",
            idPanel
        );

        panel.id = idPanel;
        panel.className =
            `itinerary-day-panel${
                abierto
                    ? ""
                    : " is-collapsed"
            }`;

        panel.setAttribute(
            "aria-hidden",
            String(!abierto)
        );

        panel.inert =
            !abierto;

        const contenidoPanel =
            document.createElement(
                "div"
            );

        contenidoPanel.className =
            "itinerary-day-panel-inner";

        const indicador =
            document.createElement(
                "span"
            );

        indicador.className =
            "itinerary-day-chevron";

        indicador.setAttribute(
            "aria-hidden",
            "true"
        );

        indicador.textContent = "↓";

        cabecera.before(boton);
        boton.append(cabecera, indicador);
        timeline.before(panel);
        contenidoPanel.append(timeline);
        panel.append(contenidoPanel);

        boton.addEventListener(
            "click",
            () => {

                const expandido =
                    boton.getAttribute(
                        "aria-expanded"
                    ) === "true";

                boton.setAttribute(
                    "aria-expanded",
                    String(!expandido)
                );

                panel.classList.toggle(
                    "is-collapsed",
                    expandido
                );

                panel.setAttribute(
                    "aria-hidden",
                    String(expandido)
                );

                panel.inert =
                    expandido;
            }
        );
    }

    return elemento;
}


/* =========================================================
   ACTIVIDAD ITINERARIO
   ========================================================= */

function crearActividadHTML(
    actividad,
    { eleccionAbierta = false } = {}
) {

    if (
        typeof actividad ===
        "string"
    ) {

        return `

            <div class="itinerary-item">

                <div class="itinerary-content">

                    <div class="itinerary-main">

                        <p class="itinerary-description">
                            ${escaparHTML(
                                actividad
                            )}
                        </p>

                    </div>

                </div>

            </div>
        `;
    }


    const hora =
        actividad.hora ||
        "";

    const titulo =
        actividad.titulo ||
        actividad.nombre ||
        "";

    const tipo =
        actividad.tipo ||
        "";

    // "—" significa sin duración: no mostramos la etiqueta
    const duracion =
        String(actividad.duracion || "")
            .replace(/^[\s—–-]*$/, "");

    const descripcion =
        actividad.descripcion ||
        "";

    const ubicacion =
        actividad.ubicacion ||
        "";

    const reserva =
        actividad.reserva === true;

    const especial =
        actividad.especial === true;

    const googleMaps =
        actividad.google_maps ||
        "";


    let opcionesHTML = "";

    const eleccionHTML =
        crearEleccionComidaHTML(actividad, eleccionAbierta);


    if (
        Array.isArray(
            actividad.opciones
        ) &&
        actividad.opciones.length
    ) {

        opcionesHTML = `

            <div class="itinerary-options">

                <span>
                    Opciones
                </span>

                <div>

                    ${actividad.opciones
                        .map(
                            opcion =>
                                `<span>${escaparHTML(opcion)}</span>`
                        )
                        .join("")}

                </div>

            </div>
        `;
    }


    return `

        <div
            class="itinerary-item ${
                especial
                    ? "itinerary-special"
                    : ""
            }"
            ${actividad.id ? `data-actividad="${escaparAtributo(actividad.id)}"` : ""}
        >

            ${
                hora
                    ? `
                        <div class="itinerary-time-column">

                            <span class="itinerary-time">
                                ${escaparHTML(
                                    hora
                                )}
                            </span>

                        </div>
                    `
                    : ""
            }


            <div class="itinerary-content">

                <div class="itinerary-icon">

                    ${obtenerIconoActividad(
                        tipo
                    )}

                </div>


                <div class="itinerary-main">


                    <div class="itinerary-title-row">

                        <h4>
                            ${escaparHTML(
                                titulo
                            )}
                        </h4>

                    </div>


                    <div class="itinerary-badges">

                        ${
                            tipo
                                ? `
                                    <span class="itinerary-type">
                                        ${escaparHTML(
                                            traducirTipoActividad(
                                                tipo
                                            )
                                        )}
                                    </span>
                                `
                                : ""
                        }


                        ${
                            duracion
                                ? `
                                    <span class="itinerary-duration">
                                        ${escaparHTML(
                                            duracion
                                        )}
                                    </span>
                                `
                                : ""
                        }


                        ${
                            reserva
                                ? `
                                    <span class="itinerary-reservation">
                                        🎟️ Reserva
                                    </span>
                                `
                                : ""
                        }


                        ${
                            especial
                                ? `
                                    <span class="itinerary-special-badge">
                                        ❤️ Especial
                                    </span>
                                `
                                : ""
                        }

                    </div>


                    ${
                        descripcion
                            ? `
                                <p class="itinerary-description">
                                    ${escaparHTML(
                                        descripcion
                                    )}
                                </p>
                            `
                            : ""
                    }


                    ${
                        ubicacion
                            ? `
                                <p class="itinerary-location">
                                    📍 ${escaparHTML(
                                        ubicacion
                                    )}
                                </p>
                            `
                            : ""
                    }


                    ${opcionesHTML}


                    ${
                        googleMaps
                            ? `
                                <div class="itinerary-map-button">

                                    <a
                                        href="${escaparAtributo(
                                            googleMaps
                                        )}"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="maps-button"
                                    >
                                        Ver ubicación →
                                    </a>

                                </div>
                            `
                            : ""
                    }

                </div>

            </div>

            ${eleccionHTML}

        </div>
    `;
}


function obtenerIconoActividad(
    tipo
) {

    const iconos = {
        // Los tipos que delatan el viaje vienen en los datos cifrados.
        ...(datosViaje?.tipos_extra?.iconos || {}),

        transporte: "🚆",

        hotel: "🏨",

        paseo: "🚶",

        restaurante: "🍝",

        comida: "🥪",

        desayuno: "☕",

        aperitivo: "🥂",

        monumento: "🏛️",

        museo: "🎨",

        tour: "🗺️",

        helado: "🍦",

        mirador: "🌅",

        descanso: "☕",

        cafe: "☕",
    };


    return (
        iconos[tipo] ||
        "✨"
    );
}


function traducirTipoActividad(
    tipo
) {

    const traducciones = {
        ...(datosViaje?.tipos_extra?.nombres || {}),

        transporte: "Transporte",

        hotel: "Hotel",

        paseo: "Paseo",

        restaurante: "Restaurante",

        comida: "Comida",

        desayuno: "Desayuno",

        aperitivo: "Aperitivo",

        monumento: "Monumento",

        museo: "Museo",

        tour: "Tour",

        helado: "Helado",

        mirador: "Mirador",

        descanso: "Descanso",

        cafe: "Café",
    };


    return (
        traducciones[tipo] ||
        tipo
    );
}


/* =========================================================
   CHECKLIST
   ========================================================= */

function renderizarChecklist() {

    const contenedor =
        document.getElementById(
            "checklist-list"
        );

    if (!contenedor) {
        return;
    }


    const gastronomia =
        datosViaje.guia_gastronomica ||
        {};


    const checklistComidas =
        Array.isArray(
            gastronomia.checklist_comidas
        )
            ? gastronomia.checklist_comidas
            : [];


    const checklistExperiencias =
        Array.isArray(
            gastronomia.checklist_experiencias
        )
            ? gastronomia.checklist_experiencias
            : [];


    let elementos = [];


    elementos = [

        ...checklistComidas.map(
            elemento => ({
                texto:
                    typeof elemento ===
                    "string"
                        ? elemento
                        : elemento.nombre ||
                          elemento.texto ||
                          elemento.item ||
                          "",
                categoria:
                    "Comida"
            })
        ),

        ...checklistExperiencias.map(
            elemento => ({
                texto:
                    typeof elemento ===
                    "string"
                        ? elemento
                        : elemento.nombre ||
                          elemento.texto ||
                          elemento.item ||
                          "",
                categoria:
                    "Experiencia"
            })
        )

    ];


    contenedor.innerHTML = "";


    if (!elementos.length) {

        contenedor.innerHTML = `

            <div class="empty-state">

                <span>
                    📝
                </span>

                <h3>
                    La lista del viaje
                </h3>

                <p>
                    Todavía no hay elementos añadidos.
                </p>

            </div>
        `;

        return;
    }


    const estadoGuardado =
        obtenerEstadoChecklist();


    elementos.forEach(
        (elemento, index) => {

            if (!elemento.texto) {
                return;
            }


            const item =
                document.createElement(
                    "label"
                );

            item.className =
                "checklist-item";


            const id =
                `check-${index}`;


            const marcado =
                estadoGuardado[index] ===
                true;


            item.innerHTML = `

                <input
                    type="checkbox"
                    id="${id}"
                    ${
                        marcado
                            ? "checked"
                            : ""
                    }
                >

                <div class="checklist-content">

                    <small>
                        ${escaparHTML(
                            elemento.categoria
                        )}
                    </small>

                    <strong>
                        ${escaparHTML(
                            elemento.texto
                        )}
                    </strong>

                </div>
            `;


            const checkbox =
                item.querySelector(
                    "input"
                );


            checkbox.addEventListener(
                "change",
                () => {

                    guardarEstadoChecklist(
                        index,
                        checkbox.checked
                    );
                }
            );


            contenedor.appendChild(
                item
            );
        }
    );
}


/* =========================================================
   CHECKLIST STORAGE
   ========================================================= */

function obtenerEstadoChecklist() {

    try {

        const guardado =
            leerDato("localStorage", 
                CONFIG.storage.checklist
            );

        return guardado
            ? JSON.parse(
                guardado
            )
            : {};

    } catch (error) {

        console.error(
            "Error leyendo checklist:",
            error
        );

        return {};
    }
}


function guardarEstadoChecklist(
    index,
    valor
) {

    const estado =
        obtenerEstadoChecklist();


    estado[index] =
        valor;


    guardarDato("localStorage", 
        CONFIG.storage.checklist,
        JSON.stringify(
            estado
        )
    );
}


/* =========================================================
   UTILIDADES HTML
   ========================================================= */

function escaparHTML(
    valor
) {

    return String(valor)
        .replace(
            /&/g,
            "&amp;"
        )
        .replace(
            /</g,
            "&lt;"
        )
        .replace(
            />/g,
            "&gt;"
        )
        .replace(
            /"/g,
            "&quot;"
        )
        .replace(
            /'/g,
            "&#039;"
        );
}


function escaparAtributo(
    valor
) {

    return escaparHTML(
        valor
    );
}


/* =========================================================
   CONFETI
   ========================================================= */

function lanzarConfeti() {

    const cantidad =
        80;


    for (
        let i = 0;
        i < cantidad;
        i++
    ) {

        crearParticulaConfeti();
    }
}


function crearParticulaConfeti() {

    const confeti =
        document.createElement(
            "div"
        );


    confeti.className =
        "confetti";


    const tamaño =
        Math.random() * 8 + 5;

    const izquierda =
        Math.random() * 100;

    const duracion =
        Math.random() * 2 + 2;

    const retraso =
        Math.random() * 0.5;


    confeti.style.width =
        `${tamaño}px`;

    confeti.style.height =
        `${tamaño * 0.55}px`;

    confeti.style.left =
        `${izquierda}vw`;

    confeti.style.top =
        "-20px";

    confeti.style.animationDuration =
        `${duracion}s`;

    confeti.style.animationDelay =
        `${retraso}s`;


    document.body.appendChild(
        confeti
    );


    setTimeout(
        () => {

            confeti.remove();

        },
        (
            duracion +
            retraso
        ) * 1000 + 500
    );
}


/* =========================================================
   SERVICE WORKER
   ========================================================= */

function registrarServiceWorker() {

    if (!("serviceWorker" in navigator)) {
        return;
    }

    navigator.serviceWorker
        .register("./service-worker.js")
        .catch(() => {
            // Sin modo sin conexión: la web funciona igual
        });
}


