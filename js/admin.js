const appContainer = document.getElementById('app-container');

let currentUser = null;

// Uso este bloque para verificar quién entra y preparar todo el panel de administración
// Si es un administrador/vendedor, le doy acceso total a la herramienta
(async () => {
    // Primero, me aseguro de que la base de datos esté inicializada
    await initDb();
    // Luego, verifico que quien intenta entrar tenga el rol de 'SELLER'
    currentUser = await checkAccess(['SELLER']);
    if (currentUser) {
        // Le doy permisos para modificar el inventario y le muestro los pedidos
        isInventoryUnlocked = true;
        renderAdmin();
    }
})();

let isInventoryUnlocked = false;

// COMPRESOR DE FOTOGRAFÍAS
// Proceso las imágenes que sube el administrador/vendedor para los productos
// las achico para evitar que la app se ponga lenta
function processImageUpload(productId, inputElem) {
    if (!inputElem.files || !inputElem.files[0]) return;
    const file = inputElem.files[0];

    // Verifico que de verdad el archivo seleccionado sea una imagen
    if (!file.type.startsWith('image/')) return showAlertModal("Por favor selecciona una imagen válida.");

    const reader = new FileReader();
    reader.onload = function (e) {
        const img = new Image();
        img.onload = function () {
            // Defino que el ancho máximo de las miniaturas será de 250 píxeles
            const MAX_WIDTH = 250;
            let finalWidth = img.width;
            let finalHeight = img.height;

            // Si la imagen es más ancha, calculo cómo achicarla sin deformarla
            if (img.width > MAX_WIDTH) {
                const ratio = MAX_WIDTH / img.width;
                finalWidth = MAX_WIDTH;
                finalHeight = img.height * ratio;
            }

            // Creo un lienzo virtual para dibujar la imagen más pequeña
            const canvas = document.createElement('canvas');
            canvas.width = finalWidth;
            canvas.height = finalHeight;
            const ctx = canvas.getContext('2d');

            // Pongo la imagen con sus nuevas medidas
            ctx.drawImage(img, 0, 0, finalWidth, finalHeight);

            // Convierto el lienzo a texto comprimido para guardarlo en la base de datos
            const dataUrl = canvas.toDataURL('image/jpeg', 0.8);

            // Guardo el resultado y refresco la vista del inventario
            DB.updateProductImage(productId, dataUrl);
            showAlertModal("¡Fotografía comprimida y montada exitosamente!");
            renderInventory();
        }
        img.src = e.target.result;
    }
    // Leo el archivo como una URL de datos
    reader.readAsDataURL(file);
}

//  ADMIN PANEL
// genero el menú superior del panel para navegar
let adminAutorefreshInterval = null;

function getAdminTabs(activeTab) {
    return `
        <div class="admin-tabs" style="margin-top:20px;">
            <button class="tab-btn ${activeTab === 'pedidos' ? 'active' : ''}" onclick="renderAdmin()">${UI_ICONS.CLIPBOARD} Ver Pedidos</button>
            <button class="tab-btn ${activeTab === 'inventario' ? 'active' : ''}" onclick="renderInventory()">${UI_ICONS.BOX} Inventario</button>
            <button class="tab-btn ${activeTab === 'estadisticas' ? 'active' : ''}" onclick="renderStats()">${UI_ICONS.TREND} Datos y Métricas</button>
        </div>
    `;
}

// Dibujo toda la estructura general de la pantalla del administrador
function renderAdminLayout(activeTab, title, contentHTML) {
    // Limpio cualquier temporizador anterior para evitar problemas al cambiar de pestaña
    if (adminAutorefreshInterval) {
        clearInterval(adminAutorefreshInterval);
        adminAutorefreshInterval = null;
    }

    // Configuro que si estoy viendo pedidos, la pantalla se refresque sola cada 10 segundos
    if (activeTab === 'pedidos') {
        adminAutorefreshInterval = setInterval(async () => {
            const hasModal = document.getElementById('alert-overlay') ||
                document.getElementById('confirm-overlay') ||
                document.getElementById('pin-overlay');

            // Solo refresco si no hay alertas flotantes estorbando
            if (!hasModal) {
                // Sincronizo mi base de datos por si hubo compras en otras pestañas
                await DB.syncFromDisk();
                renderAdmin();
            }
        }, 10000);
    }

    // Pongo todo el código visual en el contenedor principal
    appContainer.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
           <h1>${title}</h1>
           <div style="display:flex; gap:10px; align-items:center;">
               <span class="stock-badge">Modo Vendedor Activo</span>
               <button class="btn btn-secondary" style="padding:0.5rem 1rem; min-height:40px; font-size:1rem;" onclick="handleLogout()">Cerrar Sesión</button>
           </div>
        </div>
        <div style="background:#fefefe; border: 1px solid var(--color-border); padding: 1rem; border-radius: var(--radius-sm); margin-bottom: 2rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap;">
            <div>
                <h3 style="margin:0; color:var(--color-sage-dark);">${UI_ICONS.TOOLS} Mantenimiento y Migración</h3>
            </div>
            <div style="display:flex; gap:10px;">
                <button class="btn btn-secondary" style="padding:0.6rem; font-size:0.9rem;" onclick="DB.exportDatabase()">${UI_ICONS.DOWNLOAD} Exportar Respaldo (.sqlite)</button>
                <div style="position:relative;">
                    <button class="btn btn-primary" style="padding:0.6rem; font-size:0.9rem;" onclick="document.getElementById('import-db').click()">${UI_ICONS.UPLOAD} Importar Respaldo</button>
                    <input type="file" id="import-db" accept=".sqlite" style="display:none" onchange="handleImportDB(this)">
                </div>
            </div>
        </div>

        ${getAdminTabs(activeTab)}

        <div style="margin-top:20px;">
            ${contentHTML}
        </div>
    `;
}

// Se encarga de procesar cuando se sube un respaldo de la base de datos
async function handleImportDB(input) {
    if (!input.files || !input.files[0]) return;

    // Pregunto antes de borrar todos los datos actuales
    showConfirmModal("¿Estás seguro de que deseas importar esta base de datos? Se reemplazarán todos los datos actuales.", async (confirmed) => {
        if (confirmed) {
            try {
                await DB.importDatabase(input.files[0]);
                showAlertModal("Base de datos importada con éxito. La página se recargará.", () => {
                    window.location.reload();
                });
            } catch (e) {
                showAlertModal(`${UI_ICONS.CROSS} Error al importar: ` + e.message);
            }
        }
        input.value = '';
    }, "Sí, importar", "Cancelar");
}

// MANEJAR LOS PEDIDOS 
// Uso esta función para actualizar el estado del pedido (de Pendiente a Preparando)
async function updateOrder(id, status) {
    // Guardo el nuevo estado en mi base de datos
    await DB.updateOrderStatus(id, status);
    // Vuelvo a dibujar la pantalla de pedidos
    renderAdmin();
}

//  PANEL OPERATIVO (PEDIDOS) 
// Construyo la vista donde el vendedor ve llegar los pedidos en tiempo real
function renderAdmin() {
    isInventoryUnlocked = true; // Mantengo el inventario desbloqueado
    const orders = DB.getOrdersSummary();
    const todayStr = new Date().toISOString().split('T')[0];

    // Separo los pedidos activos (no pagados) de los ya completados el día de hoy
    const activeOrders = orders.filter(o => (o.status || '').toUpperCase() !== 'PAGADO');
    const recentOrders = orders.filter(o => (o.status || '').toUpperCase() === 'PAGADO' && o.date.startsWith(todayStr));

    // Preparo cada fila de los pedidos activos
    let rows = activeOrders.map(o => {
        const details = o.items.map(i => `<b>${i.qty}x</b> ${i.name}`).join('<br>');
        const orderDate = new Date(o.id ? o.date : Date.now());
        const timeStr = orderDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const uStatus = (o.status || '').toUpperCase();
        return `
        <tr>
            <td>#${o.id}</td>
            <td style="text-align:center;">
                <span style="font-size:0.95rem; font-weight:900;">${timeStr}</span>
            </td>
            <td><strong>${o.clientName}</strong><br><small>${o.mode}</small></td>
            <td style="white-space:nowrap;">${details}</td>
            <td style="white-space:nowrap; font-weight:bold;">${formatCLP(o.total)}</td>
            <td class="status-${uStatus.toLowerCase()}" style="min-width: 120px; text-align: center;"><strong>${uStatus}</strong></td>
            <td style="white-space: nowrap;">
                <div style="display:flex; flex-wrap:nowrap; gap:5px; justify-content:center;">
                    <button class="btn ${['PREPARANDO', 'LISTO', 'ENTREGADO'].includes(uStatus) ? 'btn-primary' : 'btn-secondary'}" 
                        style="min-height:30px; padding: 0.5rem; font-size: 0.8rem;" 
                        onclick="DB.updateOrderStatus(${o.id}, 'Preparando'); renderAdmin()">
                        Prep.
                    </button>
                    
                    <button class="btn ${['LISTO', 'ENTREGADO'].includes(uStatus) ? 'btn-primary' : 'btn-secondary'}" 
                        style="min-height:30px; padding: 0.5rem; font-size: 0.8rem; opacity: ${['PREPARANDO', 'LISTO', 'ENTREGADO'].includes(uStatus) ? '1' : '0.4'}; cursor: ${['PREPARANDO', 'LISTO', 'ENTREGADO'].includes(uStatus) ? 'pointer' : 'not-allowed'};" 
                        ${['PREPARANDO', 'LISTO', 'ENTREGADO'].includes(uStatus) ? '' : 'disabled'} 
                        onclick="DB.updateOrderStatus(${o.id}, 'Listo'); renderAdmin()">
                        Listo
                    </button>
                    
                    <button class="btn ${uStatus === 'ENTREGADO' ? 'btn-primary' : 'btn-secondary'}" 
                        style="min-height:30px; padding: 0.5rem; font-size: 0.8rem; opacity: ${['LISTO', 'ENTREGADO'].includes(uStatus) ? '1' : '0.4'}; cursor: ${['LISTO', 'ENTREGADO'].includes(uStatus) ? 'pointer' : 'not-allowed'};" 
                        ${['LISTO', 'ENTREGADO'].includes(uStatus) ? '' : 'disabled'} 
                        onclick="DB.updateOrderStatus(${o.id}, 'Entregado'); renderAdmin()">
                        Entreg.
                    </button>

                    <button class="btn btn-secondary" 
                        style="min-height:30px; padding: 0.5rem; font-size: 0.8rem; opacity: ${uStatus === 'ENTREGADO' ? '1' : '0.4'}; cursor: ${uStatus === 'ENTREGADO' ? 'pointer' : 'not-allowed'}; background:var(--color-sage-dark); color:white;" 
                        ${uStatus === 'ENTREGADO' ? '' : 'disabled'} 
                        onclick="DB.updateOrderStatus(${o.id}, 'Pagado'); renderAdmin()">
                        PAGO RECIBIDO ${UI_ICONS.CHECK}
                    </button>
                </div>
            </td>
        </tr>
    `}).join('');

    // Armo la tabla completa y la muestro en el panel
    const contentHTML = `
        <div style="background:white; padding: 2rem; border-radius: var(--radius-lg); overflow-x:auto;">
            <h2>Pedidos Activos (Cocina / Vendedor: ${currentUser.nombre})</h2>
            <table style="width:100%; margin-top:1rem; min-width: 700px;">
                <tr><th>ID</th><th>Entrada</th><th>Cliente</th><th>Detalle pedido</th><th>Total</th><th>Estado</th><th>Acciones</th></tr>
                ${rows.length > 0 ? rows : `<tr><td colspan="7" style="text-align:center">No hay pedidos pendientes</td></tr>`}
            </table>
        </div>

        <div style="background:var(--color-bg); padding: 2rem; border-radius: var(--radius-lg); overflow-x:auto; margin-top: 2rem; opacity: 0.8;">
            <h3 style="color:var(--color-sage-soft);">${UI_ICONS.CHECK} Historial Completo del Día (Pedidos Pagados)</h3>
            <table style="width:100%; margin-top:1rem;">
                <tr style="color:var(--color-sage-soft);"><th>ID</th><th>Cliente</th><th>Cesta</th><th>Total</th><th>Estado</th></tr>
                ${recentOrders.length > 0 ? recentOrders.map(o => `
                    <tr>
                        <td>#${o.id}</td>
                        <td>${o.clientName}</td>
                        <td style="font-size:0.9rem; white-space:nowrap;">${o.items.map(i => `<b>${i.qty}x</b> ${i.name}`).join('<br>')}</td>
                        <td style="white-space:nowrap; font-weight:bold;">${formatCLP(o.total)}</td>
                        <td><span class="stock-badge" style="background:white; color:var(--color-sage-dark); border:1px solid black;">PAGADO</span></td>
                    </tr>
                `).join('') : '<tr><td colspan="5" style="text-align:center">No hay ventas cerradas el día de hoy.</td></tr>'}
            </table>
        </div>
    `;

    renderAdminLayout('pedidos', 'Panel Operativo', contentHTML);
}

// GESTIÓN DE INVENTARIO
// Creo la pantalla donde el administrador/vendedor puede cambiar precios, agregar categorías o ajustar el stock
function renderInventory(selectedCat = 'todas') {
    const prods = DB.getProducts();
    const categories = DB.getCategories();
    // Decido si mostrar todos los productos o solo los de una categoría
    const filteredProds = selectedCat === 'todas' ? prods : prods.filter(p => p.category === selectedCat);

    const categoryOptions = categories.map(c => `<option value="${c.nombre_categoria}">${c.nombre_categoria.charAt(0).toUpperCase() + c.nombre_categoria.slice(1)}</option>`).join('');

    // Muestro siempre una primera fila vacía para que el vendedor pueda agregar productos rápidamente
    const topRow = `
        <tr style="background:#e6e6e6; border-bottom: 2px solid black;">
            <td style="text-align:center; vertical-align:top; padding:1rem;">
                <div style="font-size:2rem; margin-bottom:10px;">${UI_ICONS.STAR}</div>
                <strong style="display:block;">NUEVO</strong>
            </td>
            <td style="vertical-align:top; padding:1rem;">
                <input type="text" id="new-p-name" placeholder="Escribe el nombre del producto..." style="font-size:1.1rem; width:100%; padding:0.5rem; border:1px solid black; margin-bottom:8px; box-sizing: border-box;" autocomplete="off">
                <select id="new-p-cat" style="font-size:0.9rem; width:100%; padding:0.4rem; border:1px solid black; margin-bottom:8px; box-sizing: border-box;">
                    ${categoryOptions}
                </select>
                <textarea id="new-p-desc" placeholder="Escribe una descripción breve..." style="width:100%; height:80px; font-size:0.9rem; padding:0.5rem; border:1px solid black; resize:none; box-sizing: border-box;"></textarea>
            </td>
            <td style="vertical-align:top; text-align:center; padding:1rem;">
                <div style="display:flex; align-items:center; justify-content:center; gap:5px;">
                    <span style="font-size:1.2rem; font-weight:bold;">$</span>
                    <input type="number" id="new-p-price" placeholder="Valor" style="font-size:1.1rem; width:80px; padding:0.5rem; border:1px solid black; text-align:right;">
                </div>
            </td>
            <td style="vertical-align:top; text-align:center; padding:1rem;">
                <input type="number" id="new-p-stock" value="10" placeholder="Unidades" style="font-size:1.1rem; width:70px; padding:0.5rem; border:1px solid black; text-align:center;">
            </td>
            <td style="vertical-align:top; text-align:center; padding:1rem;">
                <button class="btn btn-primary" style="width:100%; font-size:1rem; padding:1rem; border: 2px solid black; font-weight:bold;" onclick="invokeAddProduct('${selectedCat}')">${UI_ICONS.ADD} AGREGAR</button>
            </td>
        </tr>
    `;

    // Armo las filas de los productos que ya están en la base de datos
    let rows = topRow + filteredProds.map(p => {
        const invIcon = p.img && p.img.startsWith('data:image')
            ? `<img src="${p.img}" style="width:80px;height:80px;object-fit:cover;border:1px solid black; background: white;">`
            : UI_ICONS.CAMERA;

        const currentCatOptions = categories.map(c => `
            <option value="${c.nombre_categoria}" ${p.category === c.nombre_categoria ? 'selected' : ''}>
                ${c.nombre_categoria.charAt(0).toUpperCase() + c.nombre_categoria.slice(1)}
            </option>`).join('');

        return `
        <tr style="border-bottom: 1px solid black;">
            <td style="vertical-align: top; text-align:center; padding:1rem;">
                <div style="font-size:2rem; margin-bottom:10px;">${invIcon}</div>
                <label for="pic-${p.id}" style="display:inline-block; font-size:0.85rem; padding:0.5rem; cursor:pointer; border:1px solid black; background:#e6e6e6; font-weight:bold; color:black; text-align:center; width:100px;" title="Subir foto">${UI_ICONS.CAMERA} FOTO</label>
                <input type="file" id="pic-${p.id}" accept="image/*" style="display:none" onchange="processImageUpload(${p.id}, this)">
            </td>
            <td style="vertical-align: top; padding:1rem;">
                <input type="text" id="name-${p.id}" value="${p.name}" style="font-size:1.1rem; width:100%; padding:0.5rem; border:1px solid black; font-weight:bold; margin-bottom:8px; box-sizing: border-box;" autocomplete="off">
                <select id="cat-${p.id}" style="font-size:0.9rem; width:100%; padding:0.4rem; border:1px solid black; margin-bottom:8px; box-sizing: border-box;">${currentCatOptions}</select>
                <textarea id="desc-${p.id}" style="width:100%; height:80px; font-size:0.9rem; padding:0.5rem; border:1px solid black; resize:none; box-sizing: border-box;" placeholder="Descripción del producto...">${p.description !== 'Sin descripción disponible.' ? p.description : ''}</textarea>
            </td>
            <td style="vertical-align: top; text-align:center; padding:1rem;">
                <div style="display:flex; align-items:center; justify-content:center; gap:5px;">
                    <span style="font-size:1.2rem; font-weight:bold;">$</span>
                    <input type="number" id="prc-${p.id}" value="${p.basePrice}" style="font-size:1.1rem; width:80px; padding:0.5rem; border:1px solid black; text-align:right;">
                </div>
            </td>
            <td style="vertical-align: top; text-align:center; padding:1rem;">
                <input type="number" id="stk-${p.id}" value="${p.stock}" style="font-size:1.1rem; width:70px; padding:0.5rem; border:1px solid black; text-align:center;">
            </td>
            <td style="vertical-align: top; text-align:center; padding:1rem;">
                <div style="display:flex; flex-direction:column; gap:8px;">
                    <button class="btn btn-secondary" style="width:100%; padding:0.7rem; border:1px solid black; font-weight:bold;" onclick="invokeUpdateProduct(${p.id}, '${selectedCat}')">${UI_ICONS.SAVE} GUARDAR</button>
                    <button class="btn btn-danger" style="width:100%; padding:0.7rem; border:1px solid black; font-weight:bold;" onclick="doDeleteProduct(${p.id}, '${p.name.replace(/'/g, "\\'")}', '${selectedCat}')">${UI_ICONS.TRASH} ELIMINAR</button>
                </div>
            </td>
        </tr>
        `;
    }).join('');

    // Configuro los botones de categorías que van en la barra del lado izquierdo
    const catButtons = categories.map(c => `
        <button class="cat-btn ${selectedCat === c.nombre_categoria ? 'active' : ''}" style="padding:0.8rem; font-size:1rem; text-transform:capitalize;" onclick="renderInventory('${c.nombre_categoria}')">
            ${c.nombre_categoria}
        </button>
    `).join('');

    const sidebarHTML = `
        <div class="menu-sidebar" style="position:static; margin-top:0;">
            <h3 style="margin-bottom:1rem; color:var(--color-sage-dark); font-size:1.1rem;">Filtrar</h3>
            <button class="cat-btn ${selectedCat === 'todas' ? 'active' : ''}" style="padding:0.8rem; font-size:1rem;" onclick="renderInventory('todas')">${UI_ICONS.CLIPBOARD} Todas</button>
            ${catButtons}
        </div>
    `;

    // Creo el panel donde se muestran todas las categorías existentes para poder borrarlas si se necesita
    const catTags = categories.map(c => `
        <div style="display:inline-flex; align-items:center; background:#e6e6e6; padding:0.5rem; border:1px solid black; margin:0.2rem; font-size:0.9rem;">
            <span style="margin-right:10px; text-transform:uppercase; font-weight:bold;">${c.nombre_categoria}</span>
            <button style="background:none; border:none; color:black; cursor:pointer; font-weight:bold; font-size:1rem; padding:0 0.3rem;" onclick="doDeleteCategory(${c.id_categoria}, '${selectedCat}')" title="Eliminar categoría">${UI_ICONS.TRASH}</button>
        </div>
    `).join('');

    const categoryManagerHTML = `
        <div style="background:#fff; padding: 1.5rem; border: 2px solid black; margin-bottom: 2rem; box-sizing:border-box;">
            <div style="display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:1rem;">
                <div style="flex:2;">
                    <h3 style="margin:0 0 1rem 0; text-transform:uppercase; font-size:1.1rem; font-weight:bold; color:black;">GESTOR DE CATEGORÍAS EN INVENTARIO</h3>
                    <div style="display:flex; flex-wrap:wrap;">
                        ${catTags}
                    </div>
                </div>
                <div style="display:flex; gap:0.5rem; min-width: 280px; flex:1; align-items:flex-end;">
                    <input type="text" id="new-cat-name" placeholder="Categoría (Ej: Bebidas)..." style="padding:0.8rem; font-size:1rem; border:1px solid black; flex:1; box-sizing:border-box; height:45px;" autocomplete="off">
                    <button class="btn btn-secondary" style="padding:0 1.5rem; font-size:1rem; border:2px solid black; height:45px; font-weight:bold; box-sizing:border-box;" onclick="doAddCategory('${selectedCat}')">${UI_ICONS.ADD} AGREGAR</button>
                </div>
            </div>
        </div>
    `;

    // Uno todo el código y lo coloco en pantalla
    const contentHTML = `
        ${categoryManagerHTML}
        <div class="layout-container" style="align-items:stretch;">
            ${sidebarHTML}
            <div style="background:white; padding: 2rem; border-radius: var(--radius-lg); overflow-x:auto; flex:1;">
                <h2>Editor de Stock y Precios</h2>
                 <table style="width:100%; margin-top:1rem; min-width:600px">
                    <tr>
                        <th>Img</th>
                        <th>Producto</th>
                        <th>Precio Venta ($)</th>
                        <th>Stock Físico</th>
                        <th>Acción</th>
                    </tr>
                    ${rows.length > 0 ? rows : `<tr><td colspan="5" style="text-align:center; padding:2rem; color:#999;">No hay productos en esta categoría</td></tr>`}
                </table>
            </div>
        </div>
    `;

    renderAdminLayout('inventario', 'Gestión de Inventario', contentHTML);
}

// Rescato todos los valores nuevos que el vendedor puso y los guardo
async function invokeUpdateProduct(id, currentCat) {
    const newStock = document.getElementById(`stk-${id}`).value;
    const newPrice = document.getElementById(`prc-${id}`) ? document.getElementById(`prc-${id}`).value : null;
    const newCat = document.getElementById(`cat-${id}`) ? document.getElementById(`cat-${id}`).value : null;
    const newName = document.getElementById(`name-${id}`) ? document.getElementById(`name-${id}`).value : null;
    const newDesc = document.getElementById(`desc-${id}`) ? document.getElementById(`desc-${id}`).value : null;

    // Actualizo la base de datos
    await DB.updateProduct(id, newStock, newPrice, false, newCat, newName, newDesc);
    showAlertModal('Producto actualizado correctamente.');
    renderInventory(currentCat);
}

// Pregunto para estar seguro antes de eliminar un producto
async function doDeleteProduct(id, name, currentCat) {
    showConfirmModal(`¿Estás seguro de que deseas eliminar permanentemente el producto "${name}"? Esta acción no se puede deshacer.`, async (confirmed) => {
        if (confirmed) {
            try {
                // Borro el producto definitivamente
                await DB.deleteProduct(id);
                renderInventory(currentCat);
            } catch (e) {
                showAlertModal(`${UI_ICONS.CROSS} Error: ` + e.message);
            }
        }
    }, "Sí, eliminar", "No, cancelar");
}

// Leo lo que escribió el vendedor en la fila superior y creo un producto nuevo
function invokeAddProduct(currentCat) {
    const n = document.getElementById('new-p-name').value;
    const p = document.getElementById('new-p-price').value;
    const s = document.getElementById('new-p-stock').value;
    const c = document.getElementById('new-p-cat').value;
    const d = document.getElementById('new-p-desc').value;

    // Exijo que no queden datos vacíos
    if (!n || !p || !s) return showAlertModal("Completa todos los campos numéricos y de texto");

    DB.addProduct(n, p, s, c, d);
    showAlertModal("¡Producto guardado con éxito!");
    renderInventory(currentCat);
}

// Recibo el nombre de la nueva categoría y le pido a la BD que la cree
async function doAddCategory(currentCat) {
    const name = document.getElementById('new-cat-name').value.trim();
    if (!name) return showAlertModal("Ingresa un nombre");
    if (await DB.addCategory(name, currentUser)) {
        showAlertModal("Categoría añadida exitosamente.");
        renderInventory(currentCat);
    } else {
        showAlertModal("Error: La categoría ya existe o es inválida.");
    }
}

// Intento borrar la categoría si el vendedor lo confirma
async function doDeleteCategory(id, currentCat) {
    showConfirmModal("¿Estás seguro de eliminar esta categoría? Solo se podrá si no tiene productos asociados.", async (ok) => {
        if (ok) {
            const res = await DB.deleteCategory(id, currentUser);
            if (res.success) {
                showAlertModal("Categoría eliminada exitosamente.");
                const newCat = currentCat === 'todas' ? 'todas' : 'todas';
                renderInventory(newCat);
            } else {
                showAlertModal(res.msg);
            }
        }
    });
}

// MÓDULO INTELIGENCIA DE NEGOCIO (BIG DATA)
// Analizo muchase filas de la base de datos para encontrar patrones
// Saco cuentas de los productos top del día, del mes, y los mejores clientes
function renderStats() {
    const orders = DB.getOrdersSummary();
    const activeUsers = DB.getUsers();

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const monthStr = todayStr.substring(0, 7);

    const productCountToday = {};
    const productCountMonth = {};
    const hoursCount = {};

    // Mapeo cada pedido buscando información de fechas y cantidades
    orders.forEach(o => {
        const orderDateStr = o.date.split('T')[0];
        const orderMonthStr = orderDateStr.substring(0, 7);
        const hour = new Date(o.date).getHours() + ":00";

        const isToday = orderDateStr === todayStr;
        const isMonth = orderMonthStr === monthStr;

        hoursCount[hour] = (hoursCount[hour] || 0) + 1;

        o.items.forEach(i => {
            if (isToday) productCountToday[i.name] = (productCountToday[i.name] || 0) + i.qty;
            if (isMonth) productCountMonth[i.name] = (productCountMonth[i.name] || 0) + i.qty;
        });
    });

    // Calculo el Ranking TOP 5 usando el tráfico recopilado
    const topToday = Object.entries(productCountToday).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topMonth = Object.entries(productCountMonth).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const peakHours = Object.entries(hoursCount).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topClients = activeUsers.filter(u => u.role === 'CLIENT' && u.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, 5);

    const makeTopRow = (name, val) => `<tr><td style="border:1px solid var(--color-sage-dark); padding:0.5rem; text-transform:uppercase;">${name}</td><td style="border:1px solid var(--color-sage-dark); padding:0.5rem; text-align:center; font-weight:bold;">${val}</td></tr>`;

    // Dibujo todo este reporte en pantalla
    const contentHTML = `
        <div style="background:white; padding:2rem; border:2px solid var(--color-sage-dark); box-sizing:border-box;">
            <p style="margin-top:0; font-size:1.1rem; border-bottom:2px solid var(--color-sage-dark); padding-bottom:1rem; color:var(--color-sage-dark);"><strong>${UI_ICONS.PIN} MÓDULO BIG DATA: INTELIGENCIA OPERACIONAL</strong></p>

            <div style="display:flex; flex-wrap:wrap; gap:2rem; margin-top:2rem;">
                
                <!-- TOP HOY -->
                <div style="flex:1; min-width:300px; border:2px solid var(--color-sage-dark); padding:1.5rem; box-sizing:border-box; background:var(--color-mint-light);">
                    <h3 style="margin-top:0; border-bottom:2px solid var(--color-sage-dark); padding-bottom:0.5rem; color:var(--color-sage-dark);">${UI_ICONS.MEDAL} TOP VENTAS Y TENDENCIAS (HOY)</h3>
                    <table style="width:100%; border-collapse:collapse; background:white;">
                        <thead style="background:var(--color-sage-dark); color:white;"><tr><th style="padding:0.5rem; text-align:left;">Producto</th><th style="padding:0.5rem; width:80px;">Consumo</th></tr></thead>
                        <tbody>
                            ${topToday.length > 0 ? topToday.map(x => makeTopRow(x[0], x[1])).join('') : '<tr><td colspan="2" style="border:1px solid var(--color-sage-dark); text-align:center; padding:1rem; text-transform:uppercase;">Insuficientes Operaciones</td></tr>'}
                        </tbody>
                    </table>
                </div>

                <!-- TOP MES -->
                <div style="flex:1; min-width:300px; border:2px solid var(--color-sage-dark); padding:1.5rem; box-sizing:border-box; background:var(--color-mint-light);">
                    <h3 style="margin-top:0; border-bottom:2px solid var(--color-sage-dark); padding-bottom:0.5rem; color:var(--color-sage-dark);">${UI_ICONS.CALENDAR} TOP VENTAS MENSUALES (HISTÓRICO)</h3>
                    <table style="width:100%; border-collapse:collapse; background:white;">
                        <thead style="background:var(--color-sage-dark); color:white;"><tr><th style="padding:0.5rem; text-align:left;">Producto</th><th style="padding:0.5rem; width:80px;">Consumo</th></tr></thead>
                        <tbody>
                            ${topMonth.length > 0 ? topMonth.map(x => makeTopRow(x[0], x[1])).join('') : '<tr><td colspan="2" style="border:1px solid var(--color-sage-dark); text-align:center; padding:1rem; text-transform:uppercase;">Insuficientes Operaciones</td></tr>'}
                        </tbody>
                    </table>
                </div>

            </div>

            <div style="display:flex; flex-wrap:wrap; gap:2rem; margin-top:2rem;">
                
                <!-- HORARIO -->
                <div style="flex:1; min-width:300px; border:2px solid var(--color-sage-dark); padding:1.5rem; box-sizing:border-box; background:var(--color-mint-light);">
                    <h3 style="margin-top:0; border-bottom:2px solid var(--color-sage-dark); padding-bottom:0.5rem; color:var(--color-sage-dark);">${UI_ICONS.CLOCK} CURVA DE CONCURRENCIA (PICO)</h3>
                    <table style="width:100%; border-collapse:collapse; background:white;">
                        <thead style="background:var(--color-sage-dark); color:white;"><tr><th style="padding:0.5rem; text-align:left;">Franja Horaria</th><th style="padding:0.5rem; width:80px;">Tráfico</th></tr></thead>
                        <tbody>
                            ${peakHours.length > 0 ? peakHours.map(x => makeTopRow(`${x[0]} hrs`, x[1])).join('') : '<tr><td colspan="2" style="border:1px solid var(--color-sage-dark); text-align:center; padding:1rem; text-transform:uppercase;">Data Insuficiente</td></tr>'}
                        </tbody>
                    </table>
                </div>

                 <!-- FIDELIDAD -->
                 <div style="flex:1; min-width:300px; border:2px solid var(--color-sage-dark); padding:1.5rem; box-sizing:border-box; background:var(--color-mint-light);">
                    <h3 style="margin-top:0; border-bottom:2px solid var(--color-sage-dark); padding-bottom:0.5rem; color:var(--color-sage-dark);">${UI_ICONS.DIAMOND} ANÁLISIS DE FIDELIDAD (TOP CLIENTES)</h3>
                    <table style="width:100%; border-collapse:collapse; background:white;">
                        <thead style="background:var(--color-sage-dark); color:white;"><tr><th style="padding:0.5rem; text-align:left;">Perfil Usuario</th><th style="padding:0.5rem; width:80px;">Puntaje</th></tr></thead>
                        <tbody>
                            ${topClients.length > 0 ? topClients.map(c => makeTopRow(`${c.nombre} ${c.apellido} (${c.rut})`, `${c.pts} pt`)).join('') : '<tr><td colspan="2" style="border:1px solid var(--color-sage-dark); text-align:center; padding:1rem; text-transform:uppercase;">Data Insuficiente</td></tr>'}
                        </tbody>
                    </table>
                </div>

            </div>
        </div>
    `;

    renderAdminLayout('estadisticas', 'Reportes de Negocio y Métricas', contentHTML);
}
