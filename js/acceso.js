const appContainer = document.getElementById('app-container');

// ROUTER LOCAL ACCESO 
// Función para manejar las diferentes pantallas de acceso
// sin necesidad de recargar la página completa. 
function navigate(view) {
    appContainer.innerHTML = '';
    if (view === 'home') renderHome();
    else if (view === 'login') renderLogin();
    else if (view === 'register') renderRegister();
    else if (view === 'guestPrompt') renderGuestPrompt();
    else if (view === 'recover') renderRecover();
    else if (view === 'setup') renderSetup();
}

// VIEWS 
// Dibujo la pantalla principal de bienvenida
function renderHome() {
    appContainer.innerHTML = `
        <h1 style="font-size: 2.8rem; margin-bottom: 1.5rem; color: var(--color-sage-dark); font-weight: 800;">ESPACIO MERAKI</h1>
        <div class="form-container" style="max-width: 450px; margin: 0 auto; margin-top: 20px; gap: 1rem;">
            <button class="btn btn-primary" onclick="navigate('login')">${'Iniciar Sesión'}</button>
            <button class="btn btn-secondary" onclick="navigate('register')">${'Crear Cuenta'}</button>
            <button class="btn btn-secondary" style="border:none; text-decoration:underline; font-size:1.1rem; min-height:auto;" onclick="navigate('guestPrompt')">${'Ingresar como invitado'}</button>
        </div>
    `;
}

// Preparo el formulario para iniciar sesión
function renderLogin() {
    appContainer.innerHTML = `
        <h1>${'Iniciar Sesión'}</h1>
        <form class="form-container" autocomplete="off" onsubmit="event.preventDefault(); doLogin();" style="max-width: 500px; margin: 0 auto;">
            <input style="display:none" type="text" name="fakeusernameremembered"/>
            <input style="display:none" type="password" name="fakepasswordremembered"/>
            
            <div class="input-group">
                <label>RUT</label>
                <input type="text" id="login-rut" autocomplete="nope" required oninput="formatRUTInput(this)" maxlength="12">
            </div>
            <div class="input-group">
                <label>Contraseña</label>
                <div class="pass-wrapper">
                    <input type="password" id="login-pass" autocomplete="new-password" required>
                    <button type="button" class="pass-toggle" onmousedown="setPassVis('login-pass', true, event)" onmouseup="setPassVis('login-pass', false, event)" onmouseleave="setPassVis('login-pass', false, event)" ontouchstart="setPassVis('login-pass', true, event)" ontouchend="setPassVis('login-pass', false, event)">${UI_ICONS.EYE}</button>
                </div>
            </div>
            <button type="submit" class="btn btn-primary">${'Ingresar'}</button>
            <button type="button" class="btn btn-secondary" onclick="navigate('home')">${'Volver'}</button>
            <a href="#" onclick="event.preventDefault(); navigate('recover')" style="text-align:center; display:block; margin-top: 1.5rem; color: var(--color-sage-soft); font-weight: bold; cursor: pointer; text-decoration: underline;">¿Olvidaste tu contraseña?</a>
        </form>
    `;
    setTimeout(() => document.getElementById('login-rut').focus(), 50);
}

// ACCESO A LA CUENTA
// Tomo el RUT y la clave, encripto la clave para compararla de forma segura
// y pido permiso a la base de datos para pasar.
async function doLogin() {
    // Si ya hay un modal de error visible flotando en la pantalla, bloqueo el botón para evitar doble clics.
    if (document.getElementById('alert-overlay') || document.getElementById('confirm-overlay')) return;
    try {
        const rutInput = document.getElementById('login-rut');
        const passInput = document.getElementById('login-pass');
        if (!rutInput || !passInput) {
            alert("Error crítico: Elementos de login no encontrados en el HTML.");
            return;
        }

        const r = rutInput.value;
        const p = passInput.value;

        // Encripto la clave antes de compararla por seguridad.
        const hashed = await hashPassword(p);

        // Busco al usuario en mi base de datos SQL.
        const user = DB.login(r, hashed);

        if (user) {
            // Guardo la sesión e inicio de forma segura
            await setCurrentUser(user);
            if (user.role === 'SELLER') {
                window.location.href = 'admin.html';
            } else {
                window.location.href = 'cliente.html';
            }
        } else {
            // Falla de las credenciales, muestro un aviso
            showAlertModal("RUT o Contraseña incorrectos. Verifica que sean idénticos a los del registro inicial.", () => {
                rutInput.value = '';
                passInput.value = '';
                rutInput.focus();
            });
        }
    } catch (e) {
        // En caso de Excepción de Javascript que antes silenciaba el botón
        alert("CRASH EN JAVASCRIPT DURANTE LOGIN: " + e.message);
        console.error("Crash login", e);
    }
}

// Dibujo el formulario de registro para usuarios nuevos
function renderRegister() {
    appContainer.innerHTML = `
        <h1>${'Crear Cuenta'}</h1>
        <form class="form-container" autocomplete="off" onsubmit="event.preventDefault(); doRegister()" style="max-width: 600px; margin: 0 auto;">
            <input style="display:none" type="text" name="fakeusernameremembered"/>
            <input style="display:none" type="password" name="fakepasswordremembered"/>

            <div class="input-group">
                <label>RUT</label>
                <input type="text" id="reg-rut" autocomplete="nope" required oninput="formatRUTInput(this)" maxlength="12">
            </div>
            <div class="input-group">
                <label>Nombre</label>
                <input type="text" id="reg-nombre" autocomplete="nope" required oninput="formatNameInput(this)">
            </div>
            <div class="input-group">
                <label>Apellido</label>
                <input type="text" id="reg-apellido" autocomplete="nope" required oninput="formatNameInput(this)">
            </div>
            <div class="input-group">
                <label>Email personal (para recuperación)</label>
                <input type="email" id="reg-email" autocomplete="nope" required placeholder="ejemplo@correo.com">
            </div>
            <div class="input-group">
                <label>Contraseña</label>
                <div class="pass-wrapper">
                    <input type="password" id="reg-pass" autocomplete="new-password" required>
                    <button type="button" class="pass-toggle" onmousedown="setPassVis('reg-pass', true, event)" onmouseup="setPassVis('reg-pass', false, event)" onmouseleave="setPassVis('reg-pass', false, event)" ontouchstart="setPassVis('reg-pass', true, event)" ontouchend="setPassVis('reg-pass', false, event)">${UI_ICONS.EYE}</button>
                </div>
            </div>
            <button type="submit" class="btn btn-primary">Crear Cuenta</button>
            <button type="button" class="btn btn-secondary" onclick="navigate('home')">${'Volver'}</button>
        </form>
    `;
}

// PARA CREAR UNA CUENTA NUEVA
async function doRegister() {
    // Obtengo los valores y elimino espacios accidentales al inicio o final.
    const rut = document.getElementById('reg-rut').value.trim();
    const nombre = document.getElementById('reg-nombre').value.trim();
    const last = document.getElementById('reg-apellido').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const pass = document.getElementById('reg-pass').value;

    // VALIDACIÓN: Verifico que no falte ningún dato obligatorio
    if (!rut || !nombre || !last || !email || !pass) {
        return showAlertModal("Por favor, completa todos los campos del formulario para continuar.");
    }

    // VALIDACIÓN DE SEGURIDAD: Verifico RUT correcto, Email válido y largo de contraseña
    if (!validateRUT(rut)) return showAlertModal("RUT no válido.");
    if (!validateEmail(email)) return showAlertModal("El formato del correo electrónico no es válido.");
    if (pass.length < 6) return showAlertModal("La clave debe tener al menos 6 caracteres.");

    // Envío los datos a la base de datos SQL para su almacenamiento permanente
    if (await DB.register(rut, nombre, last, email, pass)) {
        showAlertModal("¡Cuenta creada con éxito! Ya puedes iniciar sesión.", () => {
            navigate('login');
        });
    } else {
        // Por lo general el error es por RUT duplicado, muestro aviso
        showAlertModal("El RUT ya está registrado.");
    }
}

let recoverTempUser = null;
let generatedCode = null;

// Dibujo todo el flujo de recuperación de contraseña
function renderRecover() {
    appContainer.innerHTML = `
        <h1>Recuperación de Cuenta</h1>
        <p>Valida tu identidad para enviarte un código de acceso a tu correo</p>
        
        <!-- PASO 1: Identificar por RUT -->
        <form class="form-container" id="recover-step-1" autocomplete="off" onsubmit="event.preventDefault(); doPrepareRecovery();" style="max-width: 500px; margin: 0 auto;">
            <div class="input-group">
                <label>Tu RUT único registrado</label>
                <input type="text" id="rec-rut" autocomplete="nope" required oninput="formatRUTInput(this)" maxlength="12">
            </div>
            <button type="submit" class="btn btn-primary">Buscar mi cuenta ${UI_ICONS.SEARCH}</button>
            
            <div style="margin: 1.5rem 0; text-align:center; border-top: 1px solid #eee; padding-top: 1.5rem;">
                <p style="font-size:0.9rem; color:#666; margin-bottom:1rem;">O pide ayuda presencial:</p>
                <button type="button" class="btn btn-secondary" style="width:100%; border: 2px solid var(--color-mint-primary); color: var(--color-sage-dark);" onclick="doStaffRescue()">${UI_ICONS.HANDSHAKE} Solicitar ayuda en caja</button>
            </div>

            <button type="button" class="btn btn-secondary" onclick="navigate('login')">${'Volver'}</button>
        </form>

        <!-- PASO 2: Validar Código de Email -->
        <form class="form-container" id="recover-step-2" autocomplete="off" onsubmit="event.preventDefault(); doVerifyCode();" style="max-width: 500px; margin: 0 auto; display:none;">
            <div style="text-align:center; font-size: 3rem;">${UI_ICONS.EMAIL}</div>
            <h2 style="text-align:center; color: var(--color-sage-dark);">Verifica tu Email</h2>
            <p id="rec-hint" style="font-size:1rem; margin-bottom:1rem; text-align:center;"></p>
            <div class="input-group">
                <label>Código de 6 dígitos enviado</label>
                <input type="text" id="rec-code" placeholder="000000" required maxlength="6" style="text-align:center; font-size: 2rem;">
            </div>
            <button type="submit" class="btn btn-primary">Validar Código</button>
            <button type="button" class="btn btn-secondary" onclick="navigate('recover')">Intentar otro RUT</button>
        </form>

        <!-- PASO 3: Cambio de Clave -->
        <form class="form-container" id="recover-step-3" autocomplete="off" onsubmit="event.preventDefault(); doResetPassword();" style="max-width: 500px; margin: 0 auto; display:none;">
            <div style="text-align:center; font-size: 3rem;">${UI_ICONS.UNLOCK}</div>
            <h2 style="text-align:center; color: var(--color-sage-dark);">Código Correcto</h2>
            <div class="input-group" style="margin-top: 1rem;">
                <label>Ingresa tu nueva contraseña</label>
                <div class="pass-wrapper">
                    <input type="password" id="rec-newpass" required minlength="6">
                    <button type="button" class="pass-toggle" onmousedown="setPassVis('rec-newpass', true, event)" onmouseup="setPassVis('rec-newpass', false, event)" onmouseleave="setPassVis('rec-newpass', false, event)" ontouchstart="setPassVis('rec-newpass', true, event)" ontouchend="setPassVis('rec-newpass', false, event)">${UI_ICONS.EYE}</button>
                </div>
            </div>
            <button type="submit" class="btn btn-primary" style="background:var(--color-mint-primary); color:var(--color-sage-dark);">Cambiar Contraseña ${UI_ICONS.CHECK}</button>
        </form>
    `;
}

// Inicio el proceso de recuperación de clave
async function doPrepareRecovery() {
    const rut = document.getElementById('rec-rut').value;
    if (!validateRUT(rut)) {
        return showAlertModal("El RUT ingresado no tiene un formato válido.");
    }
    const user = DB.getUsers().find(u => u.rut === rut);

    if (!user || !user.email) {
        return showAlertModal("No encontramos una cuenta con ese RUT o no tiene un email asociado.");
    }

    recoverTempUser = user;
    generatedCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Simulo envío o uso EmailJS si está configurado
    document.getElementById('rec-hint').innerText = `Hemos enviado un código a: ${user.email.substring(0, 3)}***@${user.email.split('@')[1]}`;

    // INTEGRACIÓN EMAILJS REAL
    // Uso este servicio externo para enviar correos electrónicos sin tener un servidor propio.
    try {
        emailjs.init("5PseiV9ubqpMDBSLI");

        await emailjs.send("service_1khjzyyd", "template_y3z50tx", {
            to_name: user.nombre,
            to_email: user.email,
            recovery_code: generatedCode
        });

        showAlertModal(`¡Código enviado! Revisa tu bandeja de entrada en ${user.email.substring(0, 3)}***@${user.email.split('@')[1]}`);

        document.getElementById('recover-step-1').style.display = 'none';
        document.getElementById('recover-step-2').style.display = 'flex';
    } catch (err) {
        console.error("Error EmailJS:", err);
        showAlertModal("No pudimos enviar el correo automático. Por favor utiliza la opción 'Solicitar ayuda en caja' para un rescate inmediato.");
    }
}

// Permito que un cliente recupere su clave presencialmente si el personal pone el PIN
function doStaffRescue() {
    const rut = document.getElementById('rec-rut').value;
    if (!rut) return showAlertModal("Primero ingresa tu RUT para que el personal sepa qué cuenta restablecer.");

    const user = DB.getUsers().find(u => u.rut === rut);
    if (!user) return showAlertModal("No encontramos ninguna cuenta con ese RUT.");

    showPinModal("Solicita al encargado que ingrese el PIN maestro para autorizar el cambio de tu contraseña.", (pin) => {
        if (pin === '2024') { // PIN Maestro por defecto
            recoverTempUser = user;
            document.getElementById('recover-step-1').style.display = 'none';
            document.getElementById('recover-step-3').style.display = 'flex';
        } else {
            showAlertModal("PIN incorrecto. Solo el personal autorizado puede realizar esta acción.");
        }
    });
}

// Valido el código enviado al email
function doVerifyCode() {
    const entered = document.getElementById('rec-code').value;
    if (entered === generatedCode) {
        document.getElementById('recover-step-2').style.display = 'none';
        document.getElementById('recover-step-3').style.display = 'flex';
    } else {
        showAlertModal("Código incorrecto o expirado.");
    }
}

// Guardo la nueva contraseña si todo salió bien
async function doResetPassword() {
    const np = document.getElementById('rec-newpass').value;
    if (np.length < 6) {
        return showAlertModal(`${UI_ICONS.SHIELD} Seguridad: La nueva contraseña debe tener al menos 6 caracteres.`);
    }
    if (await DB.updateUserPassword(recoverTempUser.rut, np)) {
        showAlertModal("¡Éxito! Contraseña reescrita en nuestra tienda.", () => {
            recoverTempUser = null;
            generatedCode = null;
            navigate('login');
        });
    }
}

// Muestro el panel para ingresar el nombre si eres invitado
function renderGuestPrompt() {
    appContainer.innerHTML = `
        <h1>Invitado</h1>
        <p>Por favor, dinos cómo te llamas para tu orden</p>
        <form class="form-container" autocomplete="off" onsubmit="event.preventDefault(); doGuest()" style="max-width: 500px; margin: 0 auto;">
            <input style="display:none" type="text" name="fakeusernameremembered"/>
            <div class="input-group">
                <label>Tu nombre para el pedido (Obligatorio)</label>
                <input type="text" id="guest-name" style="font-size:2rem; text-align:center;" autocomplete="off" required oninput="formatNameInput(this)">
            </div>
            <button type="submit" class="btn btn-primary">Ingresar al Menú</button>
            <button type="button" class="btn btn-secondary" onclick="navigate('home')">Volver</button>
        </form>
    `;
}

// Guardo nombre y dejo entrar como invitado
async function doGuest() {
    const n = document.getElementById('guest-name').value.trim();
    const guestUser = { rut: 'invitado', nombre: n, role: 'CLIENT' };
    await setCurrentUser(guestUser);
    window.location.href = 'cliente.html';
}

// Muestro esta pantalla si es la primera vez que se usa el sistema y la BD está vacía
function renderSetup() {
    appContainer.innerHTML = `
        <div style="max-width:500px; margin: 2rem auto; text-align:center;">
            <div style="font-size: 5rem; margin-bottom: 1rem;">${UI_ICONS.BUILDING}</div>
            <h1 style="color:var(--color-sage-dark);">Configuración Inicial</h1>
            <p>Se ha detectado una base de datos nueva (SQL 3FN). Por favor, registra la cuenta del Propietario / Vendedor Principal para comenzar.</p>
            
            <form class="form-container" id="setup-form" onsubmit="event.preventDefault(); doInitialSetup();" style="text-align:left; margin-top:2rem;">
                <div class="input-group">
                    <label>Tu RUT único</label>
                    <input type="text" id="setup-rut" required oninput="formatRUTInput(this)">
                </div>
                <div class="input-group">
                    <label>Nombre Completo</label>
                    <input type="text" id="setup-nombre" required placeholder="Ej: Administrador" oninput="formatNameInput(this)">
                </div>
                <div class="input-group">
                    <label>Tu Email personal</label>
                    <input type="email" id="setup-email" required placeholder="admin@tienda.com">
                </div>
                <div class="input-group">
                    <label>Contraseña Maestra (mín 6 caracteres)</label>
                    <div class="pass-wrapper">
                        <input type="password" id="setup-pass" required placeholder="******">
                        <button type="button" class="pass-toggle" onmousedown="setPassVis('setup-pass', true, event)" onmouseup="setPassVis('setup-pass', false, event)" onmouseleave="setPassVis('setup-pass', false, event)" ontouchstart="setPassVis('setup-pass', true, event)" ontouchend="setPassVis('setup-pass', false, event)">${UI_ICONS.EYE}</button>
                    </div>
                </div>
                <button type="submit" class="btn btn-primary" style="width:100%; margin-top:1rem; background:var(--color-mint-primary); color:var(--color-sage-dark);">Finalizar Instalación y Crear Vendedor Principal</button>
            </form>
        </div>
    `;
}

// Proceso la configuración inicial y creo al administrador/vendedor
async function doInitialSetup() {
    const r = document.getElementById('setup-rut').value;
    const n = document.getElementById('setup-nombre').value;
    const em = document.getElementById('setup-email').value;
    const p = document.getElementById('setup-pass').value;

    if (!validateRUT(r)) return showAlertModal("RUT de Vendedor inválido.");
    if (!validateEmail(em)) return showAlertModal("Formato de Email de Vendedor inválido.");
    if (p.length < 6) return showAlertModal("La contraseña debe tener al menos 6 caracteres");

    // Declaro los datos del administrador/vendedor
    const rootUser = {
        rut: r,
        nombre: n,
        apellido: '(Propietario)',
        email: em,
        pass: p,
        role: 'SELLER' // Rol con máximos privilegios
    };

    // Al ser el primer inicio, uso createStaff que inserta con el ID de rol correspondiente
    if (await DB.createStaff(rootUser)) {
        showAlertModal("¡Configuración SQL Exitosa! Ya puedes iniciar sesión.", () => {
            navigate('login');
        });
    } else {
        showAlertModal("Error al crear el usuario inicial.");
    }
}

// AUTO-ARRANQUE DEL SISTEMA
// Me aseguro que este bloque sea lo primero que se ejecuta cuando se abre la página. 
// Me encargo de preparar la base de datos y decidir qué pantalla mostrar segun si estas logueado o no.
(async () => {
    // Inicializo el motor SQL y cargo todos los datos guardados en el navegador.
    await initDb();

    // Si es la primera vez que se abre la app y no hay nada en la DB, mando al usuario al proceso de instalación inicial.
    if (DB.isDbEmpty()) {
        navigate('setup');
        return;
    }

    // Si ya existe la DB, verifico si el usuario dejó su sesión abierta.
    const user = await verifySession();
    if (user) {
        // Si hay una sesión válida, lo mando directo a su panel correspondiente (administrador/vendedor o Cliente).
        const target = (user.role === 'SELLER') ? 'admin.html' : 'cliente.html';
        window.location.replace(target);
    } else {
        // Si no hay sesión, le muestro la pantalla de bienvenida para que elija su camino.
        navigate('home');
    }
})();
