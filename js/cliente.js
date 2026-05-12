const appContainer = document.getElementById('app-container');

let currentUser = null;

// Uso esto para arrancar la interfaz que ven los clientes 
(async () => {
    // Primero, inicializo mi motor de base de datos SQL para poder leer el menú.
    await initDb();
    // Reviso si la persona usando la pantalla tiene permiso de 'CLIENT' o si es un 'Invitado'.
    currentUser = await checkAccess('CLIENT');
    if (currentUser) {
        // Hago una revisión extra en la base de datos para asegurarme de que sus puntos (pts) estén actualizados.
        const updated = DB.getUser(currentUser.rut);
        if (updated) {
            currentUser = updated;
            await setCurrentUser(updated);
        }

        // Si la seguridad pasa la prueba, muestro el menú principal.
        renderMenu();
    }
})();

// MENU (CLIENTE) VARIABLES
// Control de variables de sesión de compras
let cart = []; // Aquí voy apilando los productos que el cliente selecciona.
let mode = 'servir'; // Por defecto, asumo que el cliente tomará su café en mi local.
let currentMenuCategory = 'sugeridos'; // Al iniciar, muestro la pestaña por defecto del algoritmo de sugerencias. 
let usePoints = false; // Uso este interruptor para saber si el cliente marcó la casilla para canjear sus Meraki Points.

// MENU (CLIENTE)
// Uso esto para cambiar la categoría que el cliente quiere ver
function setCategory(cat) {
    currentMenuCategory = cat;
    // Guardo la posición del scroll del sidebar antes de redibujar
    const sidebar = document.querySelector('.menu-sidebar');
    const sidebarScroll = sidebar ? sidebar.scrollTop : 0;
    renderMenu();
    // Restauro la posición del scroll del sidebar después de redibujar
    const newSidebar = document.querySelector('.menu-sidebar');
    if (newSidebar) newSidebar.scrollTop = sidebarScroll;
}

// BIG DATA: SISTEMA DE SUGERENCIAS
// Reviso todo lo que otros clientes compraron
// en estas mismas horas del día (ej. si son las 9 AM, busco desayunos).
// Y con base en esa popularidad, le sugiero 6 productos top al cliente.
function getSuggestedProducts() {
    const orders = DB.getOrdersSummary();
    const allProds = DB.getProducts();
    const availableProds = allProds.filter(p => p.stock > 0);
    const h = new Date().getHours();

    if (availableProds.length === 0) return [];

    let relOrders = orders.filter(o => {
        const oh = new Date(o.date).getHours();
        return (oh >= h - 2 && oh <= h + 2);
    });

    if (relOrders.length === 0) relOrders = orders;

    let popularity = {};
    relOrders.forEach(o => o.items.forEach(i => {
        if (!popularity[i.id]) popularity[i.id] = 0;
        popularity[i.id] += i.qty;
    }));

    let suggested = Object.entries(popularity)
        .sort((a, b) => b[1] - a[1])
        .map(x => parseInt(x[0]))
        .map(id => availableProds.find(p => p.id === id))
        .filter(p => p !== undefined);

    if (suggested.length < 6) {
        const others = availableProds
            .filter(ap => !suggested.find(s => s.id === ap.id))
            .sort((a, b) => b.stock - a.stock);
        suggested = [...suggested, ...others].slice(0, 6);
    } else {
        suggested = suggested.slice(0, 6);
    }

    return suggested;
}

// RENDERIZADOR PRINCIPAL DEL MENÚ
// Muestro el menú, el carrito a la derecha, 
// y la barra lateral de categorías. Borra y redibuja la pantalla completa ante cada toque para mantener el estado real.
function renderMenu() {
    const root = document.getElementById('app-container');

    // Aplico filtros según si son Categorías normales o Sugeridos
    let filtered;
    if (currentMenuCategory === 'sugeridos') {
        filtered = getSuggestedProducts();
    } else {
        filtered = DB.getProducts().filter(p => p.category === currentMenuCategory && p.stock > 0);
    }

    // Mapeo cada producto para crear su tarjeta en el HTML
    const cardsHTML = filtered.map(p => {
        const cartItem = cart.find(c => c.id === p.id);
        const qty = cartItem ? cartItem.qty : 0;
        return `
            <div class="card ${qty > 0 ? 'in-cart' : ''}" 
                 onclick="showProductDetails(${p.id})"
                 oncontextmenu="event.preventDefault(); return false;">
                
                <div class="card-image-container" style="width:100%; height:130px; background:#fcfcfc; display:flex; align-items:center; justify-content:center; border-radius:10px; overflow:hidden;">
                    ${p.img ? `<img src="${p.img}" style="width:100%; height:100%; object-fit:contain; padding: 5px;">` : `<div style="color:#ccc; font-weight:bold; font-size:2rem;">${UI_ICONS.COFFEE}</div>`}
                </div>
                
                <div class="card-title" style="margin-top:8px; font-size:1.15rem; line-height:1.2; height:2.4em; overflow:hidden;">${p.name}</div>
                <div style="font-size: 1.3rem; color:var(--color-sage-dark); font-weight:900; margin-top: auto;">${formatCLP(p.basePrice)}</div>
                
                <div class="qty-ctrl" onclick="event.stopPropagation()" onmousedown="event.stopPropagation()" ontouchstart="event.stopPropagation()" style="transform:scale(0.9); margin-top:5px; margin-bottom:-5px; width: 100%; justify-content: center;">
                    <button class="qty-btn" ${qty === 0 ? 'disabled' : ''} onclick="event.stopPropagation(); modCart(${p.id}, -1)">-</button>
                    <div class="qty-num">${qty}</div>
                    <button class="qty-btn" ${qty >= p.stock ? 'disabled' : ''} onclick="event.stopPropagation(); modCart(${p.id}, 1)">+</button>
                </div>

            </div>
            `;
    }).join('');

    let finalCardsHTML = cardsHTML;
    if (finalCardsHTML === '') finalCardsHTML = `<h3 style="grid-column: 1/-1; text-align:center; padding: 3rem; color: #999;">No hay producto registrado en esta categoría aún.</h3>`;

    const username = currentUser ? (currentUser.nombre || currentUser.rut) : 'Visitante';
    const categories = DB.getCategories();

    // Preparo la barra lateral donde están todas las categorías
    const sidebarHTML = `
            <div class="menu-sidebar">
                <h3 style="margin-bottom:1rem; color:var(--color-mint-primary); text-align:center;">Nuestra Carta</h3>
                <button class="cat-btn ${currentMenuCategory === 'sugeridos' ? 'active' : ''}" onclick="setCategory('sugeridos')">${UI_ICONS.STAR} Favoritos Meraki</button>
                ${categories.map(c => `
                    <button class="cat-btn ${currentMenuCategory === c.nombre_categoria ? 'active' : ''}" 
                            onclick="setCategory('${c.nombre_categoria}')">
                        ${c.nombre_categoria}
                    </button>
                `).join('')}
            </div>
        `;

    // Incluyo todo el HTML final al navegador
    root.innerHTML = `
        <header class="kiosk-header">
            <div class="header-left">
                <span class="user-welcome">¡Hola, <strong>${username}</strong>!</span>
                ${currentUser && currentUser.rut !== 'invitado' ? `
                <div class="pts-pill" style="display:inline-flex; align-items:center; background:var(--color-mint-light); padding:5px 12px; border-radius:20px; margin-left:15px; border:1px solid var(--color-mint-primary); font-weight:bold; color:var(--color-sage-dark);">
                    ${UI_ICONS.CROWN} <span style="margin-left:5px;">${currentUser.pts || 0} pts</span>
                </div>` : ''}
            </div>
            <h1 class="header-title">ESPACIO MERAKI</h1>
            <div class="header-right">
                <button class="btn btn-logout" onclick="handleLogout()">Cerrar Sesión</button>
            </div>
        </header>
        
        <div class="layout-container">
            ${sidebarHTML}
            
            <div class="menu-content" style="flex: 1;">
                <div id="menu-grid" class="grid-container">
                    ${finalCardsHTML}
                </div>
            </div>

            <div class="shopping-cart-bar">
                <div class="mode-selector" style="margin-top:0">
                    <button class="mode-btn ${mode === 'servir' ? 'active' : ''}" onclick="setMode('servir')">Para servir</button>
                    <button class="mode-btn ${mode === 'llevar' ? 'active' : ''}" onclick="setMode('llevar')">Para llevar</button>
                </div>

                <div class="checkout-section">
                    ${(() => {
            const rawTotal = calcCartRawTotal();
            const earned = Math.floor(rawTotal / 100);
            return `
                            <div class="total-display">
                                <div class="total-label" style="text-align:center;">Total de tu Pedido</div>
                                <div class="total-amount" style="text-align:center;">${formatCLP(rawTotal)}</div>
                                <div style="background:var(--color-sage-dark); color:white; padding: 0.4rem; border-radius: 5px; font-weight:bold; font-size:0.85rem; margin-top:10px; text-align:center; border: 1px solid black;">
                                    ${currentUser && currentUser.rut !== 'invitado'
                    ? `Tu compra acumula ${earned} pts`
                    : `¡Regístrate y gana ${earned} pts!`
                }
                                </div>
                            </div>

                            <button class="btn btn-primary" style="width:100%; padding:1rem; font-size:1.15rem; white-space:nowrap;" onclick="showCheckoutModal()" ${cart.length === 0 ? 'disabled' : ''}>
                                REVISAR PEDIDO
                            </button>
                        `;
        })()}
                </div>
            </div>
        </div>
    `;
}

// CONTROL DEL CARRITO
// Funciones para reaccionar cuando el cliente aprieta los botones de + o - en un producto.
// Busca el producto en mi base de datos, modifica su cantidad en la variable 'cart', y redibuja todo.
// Si la cantidad llega a 0, saco el producto de la lista definitivamente.
function modCart(id, delta) {
    const p = DB.getProducts().find(x => x.id === id);
    let item = cart.find(x => x.id === id);
    if (!item) {
        item = { ...p, qty: 0 };
        cart.push(item);
    }
    item.qty += delta;
    if (item.qty <= 0) cart = cart.filter(x => x.id !== id);
    renderMenu();
}

// Defino si el pedido es para llevar o servir y redibujo
function setMode(m) { mode = m; renderMenu(); }

// Calculo el total de todos los productos elegidos
function calcCartRawTotal() { return cart.reduce((acc, c) => acc + (c.basePrice * c.qty), 0); }

// Función para hacer los cálculos para la boleta.
// Calcula cuánto debe pagar en efectivo, cuánto cubren los puntos y arma el desglose final.
function getCheckoutBreakdown() {
    const rawTotal = calcCartRawTotal();
    let discounts = [];
    let finalTotal = rawTotal;

    let ptsUsed = 0;
    if (usePoints && currentUser && currentUser.pts > 0) {
        ptsUsed = Math.min(currentUser.pts, Math.max(0, finalTotal));
        discounts.push({ label: `${UI_ICONS.CROWN} Canje Puntos`, val: ptsUsed });
        finalTotal -= ptsUsed;
    }

    finalTotal = Math.max(0, finalTotal);
    return { rawTotal, discounts, finalTotal, ptsUsed };
}

// VENTANA MODAL DE PAGO (SALIDA)
// Cuando el cliente presiona el botón REVISAR PEDIDO, se levanta una capa negra.
// Aquí se genera el HTML que muestra el ticket a pagar
// y muestra el botón verde para Confirmar la compra.
function showCheckoutModal() {
    const { rawTotal, discounts, finalTotal, ptsUsed } = getCheckoutBreakdown();
    const earned = Math.floor(finalTotal / 100);

    const modalHtml = `
        <div id="checkout-overlay" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.7); display:flex; justify-content:center; align-items:center; z-index:9999; backdrop-filter:blur(4px);">
            <div style="background:white; padding:2rem; border-radius:var(--radius-lg); width:500px; max-width:95%; box-shadow:0 15px 40px rgba(0,0,0,0.4); max-height:90vh; overflow-y:auto;">
                <h2 style="text-align:center; color:var(--color-sage-dark); margin-bottom:1.5rem;">${UI_ICONS.BOX} Resumen de tu Pedido</h2>
                

                <div class="cart-item-list" style="background:#f8fcf9; padding:1rem; border-radius:10px; border:1px solid #e0eee4; margin-bottom:1.5rem;">
                    ${cart.map(i => `
                        <div class="cart-item-row" style="border-bottom:1px dashed #abc; margin-bottom:5px; padding-bottom:5px;">
                            <div class="row-qty" style="font-weight:bold;">${i.qty}x</div>
                            <div class="row-name">${i.name}</div>
                            <div class="row-total" style="text-align:right;">${formatCLP(i.basePrice * i.qty)}</div>
                        </div>
                    `).join('')}
                </div>

                <div style="margin-bottom:1.5rem; display:flex; flex-direction:column; gap:10px;">
                    ${currentUser && currentUser.rut !== 'invitado' && currentUser.pts > 0 ? `
                        <label style="display:flex; align-items:center; gap:10px; background:var(--color-mint-light); padding:10px; border-radius:8px; cursor:pointer; border: 1px solid black;">
                            <input type="checkbox" id="modal-use-pts-toggle" ${usePoints ? 'checked' : ''} onchange="togglePointsModal(this.checked)"> 
                            <span>Usar mis <strong>${currentUser.pts}</strong> Meraki Points para descontar</span>
                        </label>
                    ` : ''}
                </div>

                <div style="border-top:2px solid var(--color-border); padding-top:1rem; margin-bottom:1.5rem;">
                    <div style="display:flex; justify-content:space-between; color:#666; margin-bottom:5px;">
                        <span>Subtotal:</span>
                        <span>${formatCLP(rawTotal)}</span>
                    </div>
                    ${discounts.map(d => `
                        <div style="display:flex; justify-content:space-between; color:var(--color-danger); font-weight:bold;">
                            <span>${d.label}:</span>
                            <span>-${formatCLP(d.val)}</span>
                        </div>
                    `).join('')}
                    <div style="display:flex; justify-content:space-between; font-size:1.8rem; font-weight:800; color:var(--color-sage-dark); margin-top:10px;">
                        <span>Total:</span>
                        <span>${formatCLP(finalTotal)}</span>
                    </div>
                    <div style="background:var(--color-sage-dark); color:white; padding: 0.4rem; border-radius: 5px; text-align:center; font-weight:bold; font-size:0.9rem; margin-top:10px; border: 1px solid black;">
                        ${currentUser && currentUser.rut !== 'invitado'
            ? `Tu compra acumula ${earned} pts`
            : `Gana ${earned} pts registrándote`
        }
                    </div>
                </div>

                <div style="display:flex; gap:1rem;">
                    <button class="btn btn-secondary" style="flex:1; padding: 0.8rem; font-size: 1.1rem;" onclick="closeCheckoutModal()">Volver</button>
                    <button class="btn btn-primary" style="flex:2; background:var(--color-mint-primary); padding: 0.8rem; font-size: 1.1rem; font-weight: 800; white-space:nowrap;" onclick="finalizeOrder()">
                        CONFIRMAR PEDIDO
                    </button>
                </div>
            </div>
        </div>
    `;
    const div = document.createElement('div');
    div.id = 'checkout-modal-root';
    div.innerHTML = modalHtml;
    document.body.appendChild(div);
}

// Elimina la ventana si el cliente aprieta 'Volver'
function closeCheckoutModal() {
    const el = document.getElementById('checkout-modal-root');
    if (el) document.body.removeChild(el);
}

// CONFIRMACIÓN Y ENVÍO DEL PEDIDO
// Aquí agarra el carrito, calcula el total final y arma el paquete de datos del pedido.
// Luego llama a 'DB.addOrder()' para guardarlo permanentemente en la base de datos y despacharlo a cocina.
async function finalizeOrder() {
    const { finalTotal, ptsUsed } = getCheckoutBreakdown();
    const finalName = currentUser ? `${currentUser.nombre} ${currentUser.apellido || ''}`.trim() : 'Invitado';

    const order = {
        clientRut: currentUser && currentUser.rut !== 'invitado' ? currentUser.rut : null,
        clientName: finalName,
        items: cart,
        total: finalTotal,
        mode: mode === 'llevar' ? 'Para Llevar' : 'Para Servir',
        ptsUsed: ptsUsed
    };

    closeCheckoutModal();
    await DB.addOrder(order);

    // Refresco al usuario para descontarle o agregarle los puntos ganados/gastados
    if (currentUser && currentUser.rut !== 'invitado') {
        const updated = DB.getUser(currentUser.rut);
        if (updated) {
            currentUser = updated;
            await setCurrentUser(updated);
        }
    }
    renderSuccess();
}

function confirmOrder() {
    showCheckoutModal();
}

// Actualizo la ventana de pago cuando el cliente cambia el switch de puntos
function togglePointsModal(checked) {
    usePoints = checked;
    closeCheckoutModal();
    showCheckoutModal();
}

// PANTALLA DE ÉXITO Y DESCONEXIÓN AUTOMÁTICA
// Después de pagar, el cliente ve un check verde gigante y su nombre.
// Se activa un timer de 5 segundos. Cuando se acaba, 
// se cierra sesión inmediatamente para que el siguiente cliente en la fila haga su pedido.
let successTimer;
function renderSuccess() {
    cart = [];
    const clientName = currentUser ? currentUser.nombre : 'Cliente';

    appContainer.innerHTML = `
        <div style="text-align:center; padding-top: 10vh;">
            <div style="font-size:6rem; margin-bottom:1rem;">${UI_ICONS.CHECK}</div>
            <h1 style="font-size:3rem; margin-bottom:2rem;">¡Tu pedido ya fue registrado!</h1>
            <p style="font-size:1.8rem; color:var(--color-sage-dark);">Atento cuando te llamemos por tu nombre:</p>
            <h2 style="font-size:3.5rem; color:var(--color-mint-primary); background:white; padding:1rem; border-radius:10px; display:inline-block; margin-bottom: 3rem;">${clientName}</h2>
            <br>
            <p style="margin-top:2rem; font-size:1.2rem; color:var(--color-sage-soft);">Esta pantalla se cerrará automáticamente en <strong id="logout-countdown" style="font-size: 1.5rem; color: var(--color-mint-dark);">5</strong> segundos...</p>
        </div>
    `;

    let secs = 5;
    const countdownInterval = setInterval(() => {
        secs--;
        const el = document.getElementById('logout-countdown');
        if (el) el.innerText = secs;
    }, 1000);

    successTimer = setTimeout(async () => {
        clearInterval(countdownInterval);
        await setCurrentUser(null);
        window.location.href = 'acceso.html';
    }, 5000);
}

// PANTALLA DE DETALLES DEL PRODUCTO (MODAL FLOTANTE)
// Muestra una tarjeta emergente con un fondo difuminado
// Se abre cuando el cliente toca la foto de cualquier producto para ver descripción, stock y añadir.
function showProductDetails(id) {
    const p = DB.getProducts().find(x => x.id === id);
    if (!p) return;
    const cartItem = cart.find(c => c.id === p.id);
    const qty = cartItem ? cartItem.qty : 0;

    const modalHtml = `
        <div id="product-modal-overlay" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); display:flex; justify-content:center; align-items:center; z-index:9999; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); transition: opacity 0.3s ease;">
            <div style="background:rgba(255,255,255,0.95); padding:2rem; border-radius:var(--radius-lg); border: 2px solid black; width:700px; max-width:90%; box-shadow: 0 25px 50px rgba(0,0,0,0.25); display: flex; flex-direction: row; gap: 2.5rem; align-items: stretch; animation: modalPop 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);">
                
                <div style="flex: 1; display:flex; justify-content:center; align-items:center; background:#f5f9f6; border-radius:15px; overflow:hidden; border: 1px solid var(--color-border); min-height: 300px;">
                    ${p.img ? `<img src="${p.img}" style="width:100%; height:100%; object-fit:contain; padding:15px;">` : `<div style="font-size: 6rem;">${UI_ICONS.COFFEE}</div>`}
                </div>

                <div style="flex: 1.2; display:flex; flex-direction:column; justify-content: space-between;">
                    <div>
                        <div style="display:flex; justify-content: space-between; align-items:flex-start;">
                            <h2 style="font-size: 2rem; color:var(--color-sage-dark); margin-bottom:0.5rem; line-height:1.1; font-weight: 800;">${p.name}</h2>
                            <button onclick="closeProductModal()" style="background:none; border:none; font-size:2rem; cursor:pointer; color:#999; line-height:1;">&times;</button>
                        </div>
                        <div style="background: var(--color-mint-light); display:inline-block; padding: 0.3rem 0.8rem; border-radius: 20px; font-weight: bold; color: var(--color-sage-dark); font-size: 0.95rem; margin-bottom: 1.5rem;">Stock Real: ${p.stock} unidades</div>
                        <p style="text-align:left; font-size: 1.05rem; color: #444; line-height: 1.6; max-height: 120px; overflow-y:auto; padding-right:10px;">${p.description}</p>
                    </div>

                    <div style="margin-top: 1.5rem;">
                        <h3 style="font-size: 2.5rem; color: var(--color-sage-dark); font-weight: 900; margin-bottom: 1rem;">${formatCLP(p.basePrice)}</h3>
                        
                        <div class="qty-ctrl" style="justify-content:space-between; background:white; border:2px solid var(--color-border); border-radius:12px; padding: 0.6rem; margin-bottom:0;">
                            <button class="qty-btn" style="width:50px; height:50px; font-size: 1.8rem; background: var(--color-bg);" ${qty === 0 ? 'disabled' : ''} onclick="modCartFromModal(${p.id}, -1)">-</button>
                            <div class="qty-num" id="modal-qty-${p.id}" style="font-size:2rem; font-weight:bold; color: var(--color-sage-dark);">${qty}</div>
                            <button class="qty-btn" style="width:50px; height:50px; font-size: 1.8rem; background: var(--color-mint-primary); color:var(--color-sage-dark);" ${qty >= p.stock ? 'disabled' : ''} onclick="modCartFromModal(${p.id}, 1)">+</button>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    `;

    const div = document.createElement('div');
    div.id = 'product-modal-root';
    div.innerHTML = modalHtml;
    document.body.appendChild(div);

    document.getElementById('product-modal-overlay').addEventListener('mousedown', function (e) {
        if (e.target === this) closeProductModal();
    });
}

function closeProductModal() {
    const el = document.getElementById('product-modal-root');
    if (el) document.body.removeChild(el);
}

// Actualizo la cantidad tanto en el modal como en la lista de abajo
function modCartFromModal(id, delta) {
    modCart(id, delta);
    const p = DB.getProducts().find(x => x.id === id);
    const cartItem = cart.find(c => c.id === id);
    const qty = cartItem ? cartItem.qty : 0;

    // Al realizar compras desde el modal, lo actualizo en tiempo real
    const qs = document.getElementById(`modal-qty-${id}`);
    if (qs) {
        qs.innerText = qty;
        const btns = qs.parentElement.querySelectorAll('.qty-btn');
        btns[0].disabled = (qty === 0);
        btns[1].disabled = (qty >= p.stock);
    }
}
