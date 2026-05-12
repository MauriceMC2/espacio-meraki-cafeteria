// ICONOS
// Centralizo aquí todos los iconos y dibujos de la app. 
// Si algún día quiero cambiar un icono en toda la web, solo lo cambio aquí y listo.
const UI_ICONS = {
    // Sistema y UI (Mantengo solo los necesarios para navegación y feedback)
    CALENDAR: "\u{1F4C5}",
    CHECK: "\u{2705}",
    EYE: "\u{1F441}",
    STAR: "\u{2728}",
    CROWN: "\u{1F3C6}",
    BOX: "\u{1F4E6}",
    CARD: "\u{1F4B3}",
    KEY: "\u{1F511}",
    SEARCH: "\u{1F50E}",
    HANDSHAKE: "\u{1F91D}",
    EMAIL: "\u{1F4E7}",
    UNLOCK: "\u{1F513}",
    SHIELD: "\u{1F6E1}\u{FE0F}",
    BUILDING: "\u{1F3E2}",
    BELL: "\u{1F6CE}\u{FE0F}",
    LOCK: "\u{1F512}",
    CLIPBOARD: "\u{1F4CB}",
    CHART: "\u{1F4CA}",
    TREND: "\u{1F4C8}",
    USERS: "\u{1F465}",
    ARCHIVE: "\u{1F4DC}",
    TOOLS: "\u{1F6E0}\u{FE0F}",
    DOWNLOAD: "\u{1F4E5}",
    UPLOAD: "\u{1F4E4}",
    ADD: "\u{2795}",
    CAMERA: "\u{1F4F7}",
    SAVE: "\u{1F4BE}",
    TRASH: "\u{1F5D1}\u{FE0F}",
    CROSS: "\u{274C}",
    PIN: "\u{1F4CC}",
    MEDAL: "\u{1F947}",
    CLOCK: "\u{23F0}",
    WARNING: "\u{26A0}\u{FE0F}",
    DIAMOND: "\u{1F48E}",
    COFFEE: "\u{2615}"
};

// SEGURIDAD DE LA SESIÓN (CRYPTOGRAPHY)
// Esta es mi clave secreta. La uso para firmar digitalmente cada sesión.
// Esto evita que un usuario malintencionado edite su rol en el almacenamiento del navegador.
const _S_KEY = 'K10SC0-S3CUR3-SALT-2024';

// Esta función genera una huella única de los datos del usuario + mi llave secreta.
async function generateSignature(data) {
    // Convierte el objeto en texto y le suma la clave secreta al final.
    const text = JSON.stringify(data) + _S_KEY;

    // Intenta usar la API de Criptografía del navegador.
    if (window.crypto && window.crypto.subtle) {
        try {
            const msgUint8 = new TextEncoder().encode(text);
            const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
            // Retorna el hash convertido a una cadena.
            return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (e) { console.error("Crypto error:", e); }
    }

    // Si el navegador no permite Crypto, usa una función de respaldo.
    return sha256_fallback(text);
}

// Función que verifica si la sesión es auténtica. 
// Compara la huella digital guardada con una nueva generada al momento.
async function verifySession() {
    // Recupera el dato del usuario y la firma que se guardaron anteriormente.
    const raw = sessionStorage.getItem('currentUser');
    const sig = sessionStorage.getItem('sessionSig');
    if (!raw || !sig) return null;

    // Se aplica la firma directamente sobre la cadena
    // Evita que el navegador cambie el orden de los datos y rompa la firma de seguridad.
    const textToSign = raw + _S_KEY;

    let expectedSig;
    if (window.crypto && window.crypto.subtle) {
        try {
            const msgUint8 = new TextEncoder().encode(textToSign);
            const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
            expectedSig = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (e) {
            expectedSig = sha256_fallback(textToSign);
        }
    } else {
        expectedSig = sha256_fallback(textToSign);
    }

    if (sig !== expectedSig) {
        console.error('Violación de seguridad: Firma de sesión inválida.');
        setCurrentUser(null);
        return null;
    }
    return JSON.parse(raw);
}

function getCurrentUser() {
    const u = sessionStorage.getItem('currentUser');
    return u ? JSON.parse(u) : null;
}

async function setCurrentUser(user) {
    if (user) {
        const rawString = JSON.stringify(user);
        sessionStorage.setItem('currentUser', rawString);

        // Se firma la cadena exactamente como se guarda.
        const textToSign = rawString + _S_KEY;
        let sig;
        if (window.crypto && window.crypto.subtle) {
            try {
                const msgUint8 = new TextEncoder().encode(textToSign);
                const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
                sig = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
            } catch (e) {
                sig = sha256_fallback(textToSign);
            }
        } else {
            sig = sha256_fallback(textToSign);
        }

        sessionStorage.setItem('sessionSig', sig);
    } else {
        sessionStorage.removeItem('currentUser');
        sessionStorage.removeItem('sessionSig');
    }
}

// Guardia de acceso centralizado
async function checkAccess(requiredRoles = null) {
    const user = await verifySession();

    const page = window.location.pathname.split('/').pop();

    if (!user) {
        if (page !== 'acceso.html' && page !== 'index.html') {
            window.location.replace('acceso.html');
        }
        return null;
    }

    if (requiredRoles) {
        const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
        if (!roles.includes(user.role)) {
            // Intento de acceso no autorizado
            showAlertModal('Acceso denegado: No tienes permisos suficientes para esta área.', () => {
                // Redirigir a su área correspondiente según rol
                if (user.role === 'SELLER') window.location.replace('admin.html');
                else window.location.replace('cliente.html');
            });
            return null;
        }
    }
    return user;
}

// SEGURIDAD DE CONTRASEÑA
// Nunca guardo contraseñas en texto plano por ética y seguridad. 
// Las convierto en una cadena irreversible (Hash SHA-256).
async function hashPassword(password) {
    // Refuerza la contraseña con un código secreto para mayor seguridad.
    const salt = 'S4LT-C4F3';
    const text = password + salt;

    // Intenta usar la Web Crypto API, que es el estándar más seguro.
    if (window.crypto && window.crypto.subtle) {
        try {
            const msgUint8 = new TextEncoder().encode(text);
            const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
            return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (e) {
            console.error("Error en Web Crypto:", e);
        }
    }

    // En caso de que no esté disponible, uso mi función de respaldo (fallback).
    return sha256_fallback(text);
}

function sha256_fallback(ascii) {
    function rightRotate(value, amount) {
        return (value >>> amount) | (value << (32 - amount));
    }

    var mathPow = Math.pow;
    var maxWord = mathPow(2, 32);
    var lengthProperty = 'length';
    var i, j;
    var result = '';

    var words = [];
    var asciiBitLength = ascii[lengthProperty] * 8;

    var hash = sha256_fallback.h = sha256_fallback.h || [];
    var k = sha256_fallback.k = sha256_fallback.k || [];
    var primeCounter = k[lengthProperty];

    var isFull = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
        if (!isFull[candidate]) {
            for (i = 0; i < 313; i += candidate) {
                isFull[i] = candidate;
            }
            hash[primeCounter] = (mathPow(candidate, .5) * maxWord) | 0;
            k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
        }
    }

    ascii += '\x80';
    while (ascii[lengthProperty] % 64 - 56) ascii += '\x00';
    for (i = 0; i < ascii[lengthProperty]; i++) {
        j = ascii.charCodeAt(i);
        if (j >> 8) return;
        words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words[lengthProperty]] = ((asciiBitLength / maxWord) | 0);
    words[words[lengthProperty]] = (asciiBitLength | 0);

    for (j = 0; j < words[lengthProperty]; j += 16) {
        var w = words.slice(j, j + 16);
        var oldHash = hash;
        hash = hash.slice(0, 8);

        for (i = 0; i < 64; i++) {
            var i2 = i + j;
            var w15 = w[i - 15], w2 = w[i - 2];

            var a = hash[0], e = hash[4];
            var temp1 = hash[7]
                + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
                + ((e & hash[5]) ^ ((~e) & hash[6]))
                + k[i]
                + (w[i] = (i < 16) ? w[i] : (
                    w[i - 16]
                    + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
                    + w[i - 7]
                    + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
                ) | 0
                );
            var temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
                + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

            hash = [(temp1 + temp2) | 0].concat(hash);
            hash[4] = (hash[4] + temp1) | 0;
        }

        for (i = 0; i < 8; i++) {
            hash[i] = (hash[i] + oldHash[i]) | 0;
        }
    }

    for (i = 0; i < 8; i++) {
        for (j = 3; j + 1; j--) {
            var b = (hash[i] >> (j * 8)) & 255;
            result += (b < 16 ? '0' : '') + b.toString(16);
        }
    }
    return result;
}

const formatCLP = (num) => {
    try {
        if (num === null || num === undefined) return '$ 0';
        return '$ ' + Math.round(Number(num)).toLocaleString('es-CL');
    } catch (e) { return '$ ' + Math.round(Number(num || 0)).toLocaleString('es-CL'); }
};

function formatRUTInput(elem) {
    if (/[a-jL-ZñÑ]/.test(elem.value.toUpperCase())) return;
    let value = elem.value.replace(/[^0-9kK]/g, '').toUpperCase();
    if (value.length > 1) {
        let dv = value.slice(-1);
        let rut = value.slice(0, -1);
        rut = rut.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
        elem.value = rut + '-' + dv;
    } else {
        elem.value = value;
    }
}

function formatNameInput(elem) {
    const start = elem.selectionStart;
    const value = elem.value;

    // Procesa cada palabra para que empiece con Mayúscula y siga con minúscula
    const formatted = value.split(' ').map(word => {
        if (word.length === 0) return '';
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    }).join(' ');

    if (value !== formatted) {
        elem.value = formatted;
        // Mantiene el cursor en su sitio
        elem.setSelectionRange(start, start);
    }
}

// SISTEMA DE MODALES PERSONALIZADOS
// Usa cuadro de diálogo propio con CSS para coincidir con la estética de Espacio Meraki.
function showConfirmModal(message, callback, yesText = 'Sí, salir', noText = 'Mejor no') {
    const modalHtml = `
        <div id="confirm-overlay" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); display:flex; justify-content:center; align-items:center; z-index:9999;">
            <div style="background:white; padding:2.5rem 2rem; border-radius:var(--radius-lg); text-align:center; max-width:90%; width:420px; box-shadow: 0 10px 30px rgba(0,0,0,0.2);">
                <div style="font-size: 4rem; margin-bottom: 0.5rem;">${UI_ICONS.BELL}</div>
                <h2 style="margin-bottom:2rem; color:var(--color-sage-dark); font-size: 1.6rem; font-weight: bold;">${message}</h2>
                <div style="display:flex; justify-content:center; gap:1rem;">
                    <button id="btn-cancel-confirm" class="btn btn-secondary" style="flex:1; padding: 1.2rem; min-height: auto; font-size: 1.2rem;">${noText}</button>
                    <button id="btn-ok-confirm" class="btn btn-primary" style="flex:1; padding: 1.2rem; background: var(--color-danger); color: white; border: none; min-height: auto; font-size: 1.2rem;">${yesText}</button>
                </div>
            </div>
        </div>
    `;
    const overlayDiv = document.createElement('div');
    overlayDiv.innerHTML = modalHtml;
    document.body.appendChild(overlayDiv);

    document.getElementById('btn-cancel-confirm').onclick = () => {
        document.body.removeChild(overlayDiv);
        if (typeof callback === 'function') callback(false);
    };
    document.getElementById('btn-ok-confirm').onclick = () => {
        document.body.removeChild(overlayDiv);
        if (typeof callback === 'function') callback(true);
    };

    const handleKeyConfirm = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            document.getElementById('btn-ok-confirm').click();
            document.removeEventListener('keydown', handleKeyConfirm);
        }
    };
    document.addEventListener('keydown', handleKeyConfirm);
}

function showAlertModal(message, callback) {
    const modalHtml = `
        <div id="alert-overlay" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); display:flex; justify-content:center; align-items:center; z-index:9999;">
            <div style="background:white; padding:2.5rem 2rem; border-radius:var(--radius-lg); text-align:center; max-width:90%; width:400px; box-shadow: 0 10px 30px rgba(0,0,0,0.2);">
                <div style="font-size: 3.5rem; margin-bottom: 0.5rem;">${UI_ICONS.BELL}</div>
                <h2 style="margin-bottom:1.5rem; color:var(--color-sage-dark); font-size: 1.4rem; font-weight: bold;">${message}</h2>
                <button id="btn-ok-alert" class="btn btn-primary" style="width: 100%; padding: 1.2rem; min-height: auto; font-size: 1.2rem; background: var(--color-mint-primary); color: var(--color-sage-dark);">Entendido</button>
            </div>
        </div>
    `;
    const overlayDiv = document.createElement('div');
    overlayDiv.innerHTML = modalHtml;
    document.body.appendChild(overlayDiv);
    document.getElementById('btn-ok-alert').onclick = () => {
        document.body.removeChild(overlayDiv);
        if (typeof callback === 'function') callback();
    };

    setTimeout(() => document.getElementById('btn-ok-alert').focus(), 10);

    const handleKeyAlert = (e) => {
        if (e.key === 'Enter' || e.key === 'Escape') {
            e.preventDefault();
            const btn = document.getElementById('btn-ok-alert');
            if (btn) btn.click();
            document.removeEventListener('keydown', handleKeyAlert);
        }
    };
    document.addEventListener('keydown', handleKeyAlert);
}

function showPinModal(message, callback) {
    const modalHtml = `
        <div id="pin-overlay" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6); display:flex; justify-content:center; align-items:center; z-index:9999; backdrop-filter: blur(4px);">
            <div style="background:white; padding:2.5rem 2rem; border-radius:var(--radius-lg); text-align:center; max-width:90%; width:400px; box-shadow: 0 15px 50px rgba(0,0,0,0.3); border: 1px solid var(--color-mint-primary);">
                <div style="font-size: 3.5rem; margin-bottom: 0.5rem;">${UI_ICONS.LOCK}</div>
                <h2 style="margin-bottom:1rem; color:var(--color-sage-dark); font-size: 1.4rem; font-weight: bold;">Acceso Restringido</h2>
                <p style="margin-bottom:1.5rem; font-size:1.1rem; color:#666;">${message}</p>
                
                <div class="pass-wrapper">
                    <input type="password" id="pin-input" maxlength="4" placeholder="••••" 
                        style="width:100%; padding:1.2rem; font-size:2.5rem; text-align:center; letter-spacing:1rem; border:2px solid var(--color-border); border-radius:var(--radius-sm); margin-bottom:1.5rem; outline:none; color:var(--color-sage-dark);" 
                        autofocus inputmode="numeric">
                    <button type="button" class="pass-toggle" onmousedown="setPassVis('pin-input', true, event)" onmouseup="setPassVis('pin-input', false, event)" onmouseleave="setPassVis('pin-input', false, event)" ontouchstart="setPassVis('pin-input', true, event)" ontouchend="setPassVis('pin-input', false, event)">${UI_ICONS.EYE}</button>
                </div>

                <div style="display:flex; gap:1rem;">
                    <button id="btn-cancel-pin" class="btn btn-secondary" style="flex:1; padding: 1rem; min-height: auto; font-size: 1.1rem;">Cancelar</button>
                    <button id="btn-ok-pin" class="btn btn-primary" style="flex:1; padding: 1rem; min-height: auto; font-size: 1.1rem; background: var(--color-mint-primary); color: var(--color-sage-dark);">Desbloquear</button>
                </div>
            </div>
        </div>
    `;
    const overlayDiv = document.createElement('div');
    overlayDiv.innerHTML = modalHtml;
    document.body.appendChild(overlayDiv);

    const pinInput = document.getElementById('pin-input');
    pinInput.focus();

    const close = () => document.body.removeChild(overlayDiv);

    document.getElementById('btn-cancel-pin').onclick = close;

    const submit = () => {
        const val = pinInput.value;
        close();
        if (typeof callback === 'function') callback(val);
    };

    document.getElementById('btn-ok-pin').onclick = submit;
    pinInput.oninput = (e) => {
        if (e.target.value.length === 4) {
            setTimeout(submit, 300);
        }
    };
    pinInput.onkeyup = (e) => { if (e.key === 'Enter') submit(); };
}

function handleLogout() {
    showConfirmModal('¿Estás seguro que deseas cerrar tu sesión actual?', (ok) => {
        if (ok) {
            setCurrentUser(null);
            window.location.href = 'acceso.html';
        }
    }, 'Sí, cerrar sesión', 'No, volver');
}

// Verifica el dígito verificador y el formato del RUT
function validateRUT(rut) {
    if (!rut || typeof rut !== 'string') return false;
    const cleanRut = rut.replace(/\./g, '').replace(/-/g, '').toUpperCase();
    if (cleanRut.length < 8) return false;
    const cuerpo = cleanRut.slice(0, -1);
    const dv = cleanRut.slice(-1);
    if (!/^\d+$/.test(cuerpo)) return false;
    let suma = 0;
    let multiplo = 2;
    for (let i = cuerpo.length - 1; i >= 0; i--) {
        suma += parseInt(cuerpo[i]) * multiplo;
        if (multiplo < 7) multiplo++; else multiplo = 2;
    }
    const dvEsperado = 11 - (suma % 11);
    let dvFinal = '';
    if (dvEsperado === 11) dvFinal = '0';
    else if (dvEsperado === 10) dvFinal = 'K';
    else dvFinal = dvEsperado.toString();
    return dv === dvFinal;
}

// Permite que el usuario vea lo que escribe en el campo de contraseña.
function setPassVis(id, visible, event) {
    if (event) {
        if (event.type === 'touchstart' || event.type === 'touchend') {
            event.preventDefault();
        }
    }
    const input = document.getElementById(id);
    if (!input) return;
    input.type = visible ? 'text' : 'password';
}

// Verifica si el texto ingresado es un correo válido.
function validateEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}
