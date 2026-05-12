let _SQL = null;
let _db = null;

// Le pongo nombre a mi base de datos para que el navegador la guarde y no se borre al cerrar la pestaña.
const DB_NAME = 'CafeteriaSQL';
const STORE_NAME = 'db_store';

// Uso esta parte para abrir IndexedDB para guardar el archivo
// Como SQLite en la web se queda en la memoria RAM, si no uso IndexedDB, los datos se borrarían al actualizar
function getIDB() {
    return new Promise((resolve, reject) => {
        // Abre una conexión a la base de datos nativa del navegador llamada 'CafeteriaSQL'.
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Guarda los datos del archivo SQLite en el almacenamiento local.
async function saveToIDB(data) {
    const db = await getIDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(data, 'sqlite_file');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

// Recupera la base de datos cuando el usuario vuelve a entrar a la aplicación.
async function loadFromIDB() {
    const db = await getIDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const request = tx.objectStore(STORE_NAME).get('sqlite_file');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Carga la librería sql.js y prepara la base de datos.
async function initDb() {
    if (_db) return;

    // Configura la URL de donde saco el motor de SQL (sql.js).
    const config = {
        locateFile: filename => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.1/${filename}`
    };

    const SQL = await initSqlJs(config);
    _SQL = SQL;

    try {
        // Intenta cargar una base de datos que ya exista para no empezar de cero.
        const savedData = await loadFromIDB();
        if (savedData) {
            _db = new SQL.Database(new Uint8Array(savedData));
        } else {
            // Si no hay nada guardado, crea el esquema desde cero y le pone datos iniciales.
            _db = new SQL.Database();
            createSchema(_db);
            seedDb(_db);
            await persistDb();
        }
    } catch (e) {
        console.error("Error al cargar IDB:", e);
        _db = new SQL.Database();
        createSchema(_db);
        seedDb(_db);
    }

    // Migraciones manuales. Asegura que la estructura 3FN esté completa en DB existentes
    try { _db.run("ALTER TABLE T_Usuarios ADD COLUMN pts INTEGER DEFAULT 0;"); } catch (e) { }
    try { _db.run("ALTER TABLE T_Pedidos ADD COLUMN nombre_cliente TEXT;"); } catch (e) { }
    try { _db.run("ALTER TABLE T_Productos ADD COLUMN descripcion TEXT;"); } catch (e) { }

    // Migración de nombres de categorías a la propuesta final
    try {
        _db.run("UPDATE T_Categorias SET nombre_categoria = 'Experiencia Café' WHERE nombre_categoria IN ('Barista & Co.', 'caliente', 'calientes')");
        _db.run("UPDATE T_Categorias SET nombre_categoria = 'Bar Frío' WHERE nombre_categoria IN ('Ice & Brew', 'frio', 'frias')");
        _db.run("UPDATE T_Categorias SET nombre_categoria = 'Tentaciones Dulces' WHERE nombre_categoria IN ('Pastelería Meraki', 'dulce', 'postres')");
        _db.run("UPDATE T_Categorias SET nombre_categoria = 'Sándwiches & Salados' WHERE nombre_categoria IN ('Gourmet Salado', 'salado', 'salados')");
    } catch (e) { }
}

// Agarro los datos en memoria y los guardo en el disco duro virtual del navegador
async function persistDb() {
    if (!_db) return;
    try {
        const data = _db.export();
        await saveToIDB(data);
        console.log("Cambios persistidos en IndexedDB");
    } catch (e) {
        console.error("Error al persistir en IDB:", e);
    }
}

// TABLAS (ESQUEMA RELACIONAL)
// Organicé la base de datos en tercera forma normal para que todo esté separado. 
// Evito que los nombres de categorías o estados del pedido se repitan en cada fila
function createSchema(db) {
    // 1. Los Roles: Para saber si es vendedor o cliente.
    db.run("CREATE TABLE T_Roles (id_rol INTEGER PRIMARY KEY, nombre_rol TEXT UNIQUE);");
    // 2. Categorías: Así ordeno los cafés, los dulces, etc.
    db.run("CREATE TABLE T_Categorias (id_categoria INTEGER PRIMARY KEY, nombre_categoria TEXT UNIQUE);");
    // 3. Estados: Para saber si el pedido está listo o pendiente.
    db.run("CREATE TABLE T_Estado_Pedido (id_estado INTEGER PRIMARY KEY, nombre_estado TEXT UNIQUE);");
    // 4. Modo de entrega: Si es para comer aquí o llevar.
    db.run("CREATE TABLE T_Modo_Entrega (id_modo INTEGER PRIMARY KEY, nombre_modo TEXT UNIQUE);");
    // 5. Usuarios: La tabla principal de personal y clientes. Fíjate que uso llaves foráneas para los roles.
    db.run(`CREATE TABLE T_Usuarios (
        rut TEXT PRIMARY KEY, 
        nombre TEXT, 
        apellido TEXT, 
        pass TEXT, 
        email TEXT, 
        id_rol INTEGER,
        pts INTEGER DEFAULT 0,
        FOREIGN KEY(id_rol) REFERENCES T_Roles(id_rol)
    );`);
    // Aseguro columnas si la DB ya existe
    try { db.run("ALTER TABLE T_Usuarios ADD COLUMN pts INTEGER DEFAULT 0;"); } catch (e) { }
    // 6. Productos: Vinculados a su categoría. Esto es clave para la integridad de mis datos.
    db.run(`CREATE TABLE T_Productos (
        id_producto INTEGER PRIMARY KEY AUTOINCREMENT, 
        nombre TEXT, 
        precio INTEGER, 
        stock INTEGER, 
        id_categoria INTEGER,
        imagen TEXT,
        descripcion TEXT,
        FOREIGN KEY(id_categoria) REFERENCES T_Categorias(id_categoria)
    );`);
    // 7. Pedidos (3FN: Relacionado con Usuarios, Estados y Modos)
    db.run(`CREATE TABLE T_Pedidos (
        id_pedido INTEGER PRIMARY KEY AUTOINCREMENT, 
        fecha TEXT, 
        rut_cliente TEXT, 
        id_estado INTEGER, 
        id_modo INTEGER, 
        total INTEGER,
        nombre_cliente TEXT,
        FOREIGN KEY(rut_cliente) REFERENCES T_Usuarios(rut),
        FOREIGN KEY(id_estado) REFERENCES T_Estado_Pedido(id_estado),
        FOREIGN KEY(id_modo) REFERENCES T_Modo_Entrega(id_modo)
    );`);
    // 8. Detalle Pedido (3FN: Relacionado con Pedidos y Productos)
    db.run(`CREATE TABLE T_Detalle_Pedido (
        id_linea INTEGER PRIMARY KEY AUTOINCREMENT, 
        id_pedido INTEGER, 
        id_producto INTEGER, 
        cantidad INTEGER, 
        precio_unitario INTEGER,
        FOREIGN KEY(id_pedido) REFERENCES T_Pedidos(id_pedido),
        FOREIGN KEY(id_producto) REFERENCES T_Productos(id_producto)
    );`);


}

// ---------------- CARGA INICIAL (SEMILLAS) ---------------- //
// Aquí es donde pongo los datos base la primera vez que se abre la app para que no aparezca vacía.
function seedDb(db) {
    // Inserto los roles. Uso 'INSERT OR IGNORE' para no duplicarlos si ya existen.
    // Solo dos roles: Vendedor (2) y Cliente (3). No existe ADMIN independiente.
    db.run("INSERT OR IGNORE INTO T_Roles (id_rol, nombre_rol) VALUES (2, 'SELLER'), (3, 'CLIENT');");

    // Aquí agrego los estados del pedido para el flujo de trabajo.
    db.run("INSERT OR IGNORE INTO T_Estado_Pedido (id_estado, nombre_estado) VALUES (1, 'PENDIENTE'), (2, 'LISTO'), (3, 'ENTREGADO');");

    // Defino los tipos de entrega que ofrezco.
    db.run("INSERT OR IGNORE INTO T_Modo_Entrega (id_modo, nombre_modo) VALUES (1, 'LOCAL'), (2, 'LLEVAR');");

    // Inyecto las categorías con nombres definitivos y elegantes.
    db.run("INSERT OR IGNORE INTO T_Categorias (id_categoria, nombre_categoria) VALUES (1, 'Experiencia Café'), (2, 'Bar Frío'), (3, 'Sándwiches & Salados'), (4, 'Tentaciones Dulces'), (5, 'Otros');");

}

const DB = {
    // Lee forzadamente la versión más nueva de IndexedDB, por si otra pestaña generó boletas
    async syncFromDisk() {
        if (!_SQL) return;
        try {
            const savedData = await loadFromIDB();
            if (savedData) {
                // Si ya tengo una DB en memoria, cierro la anterior para liberar recursos
                if (_db) _db.close();
                _db = new _SQL.Database(new Uint8Array(savedData));
                console.log("Sincronización de base de datos exitosa.");
            }
        } catch (e) { console.error("Error sincronizando:", e); }
    },

    // Programé este Helper para ejecutar consultas y obtener resultados como objetos.
    // Esto ayuda para no tener que procesar arreglos manualmente.
    query(sql, params = []) {
        const stmt = _db.prepare(sql);
        stmt.bind(params);
        const results = [];
        while (stmt.step()) {
            results.push(stmt.getAsObject());
        }
        stmt.free();
        return results;
    },

    // LÓGICA DE NEGOCIO
    // Se encapsulan las consultas SQL para que sean fáciles de usar desde el resto de archivos .js.

    // Función para validar el acceso. Compruebo el RUT y la clave.
    login: function (rut, claveHasheada) {
        // Uso this.query porque ya me devuelve los resultados como objetos.
        // Hago un JOIN con T_Roles para tener el nombre del rol listo.
        const res = this.query("SELECT u.*, r.nombre_rol as role FROM T_Usuarios u JOIN T_Roles r ON u.id_rol = r.id_rol WHERE u.rut = ? AND u.pass = ?", [rut, claveHasheada]);
        if (res.length > 0) {
            return res[0];
        }
        return null;
    },

    // Registra a un cliente nuevo y lo anota en la base de datos
    async register(rut, name, last, email, pass) {
        const hashedPass = await hashPassword(pass);
        try {
            _db.run("INSERT INTO T_Usuarios (rut, nombre, apellido, email, pass, id_rol, pts) VALUES (?, ?, ?, ?, ?, ?, 0)",
                [rut, name, last, email, hashedPass, 3]); // 3 = CLIENT
            await persistDb();
            return true;
        } catch (e) {
            console.error("Error en registro:", e);
            return false;
        }
    },

    // Crear cajeros y administradores iniciales
    async createStaff(user, auditUser) {
        const hashedPass = await hashPassword(user.pass);
        // Solo existe el rol SELLER (id=2). No hay superadmin, será implementado en otraversión
        const roleId = 2;
        try {
            _db.run("INSERT INTO T_Usuarios (rut, nombre, apellido, email, pass, id_rol) VALUES (?, ?, ?, ?, ?, ?)",
                [user.rut, user.nombre, user.apellido, user.email || null, hashedPass, roleId]);
            await persistDb();
            return true;
        } catch (e) {
            return false;
        }
    },

    // Verifica la identidad si alguien pide restablecer su clave
    verifyUserIdentity(rut, nombre) {
        const res = this.query("SELECT * FROM T_Usuarios WHERE rut = ? AND LOWER(nombre) = LOWER(?)", [rut, nombre.trim()]);
        return res.length > 0 ? res[0] : null;
    },

    // Permite cambiar la clave si se comprobó el código en el correo
    async updateUserPassword(rut, newPass) {
        try {
            const hashed = await hashPassword(newPass);
            _db.run("UPDATE T_Usuarios SET pass = ? WHERE rut = ?", [hashed, rut]);
            await persistDb();
            return true;
        } catch (e) { return false; }
    },

    // Devuelve todos los productos con el nombre de su categoría gracias un JOIN.
    getProducts: function () {
        const res = this.query(`
            SELECT p.*, c.nombre_categoria as category 
            FROM T_Productos p 
            JOIN T_Categorias c ON p.id_categoria = c.id_categoria
        `);
        // Adapta los nombres de los campos para compatibilidad con el resto del código
        return res.map(p => ({
            id: p.id_producto,
            name: p.nombre,
            basePrice: p.precio,
            stock: p.stock,
            img: p.imagen,
            description: p.descripcion || 'Sin descripción disponible.',
            category: p.category
        }));
    },

    // Edita un producto para subirle el precio, reponer el stock o cambiarle el nombre
    async updateProduct(productId, newStock, newPrice, applyDelta = false, categoryName = null, newName = null, newDesc = null) {
        try {
            if (applyDelta) {
                _db.run("UPDATE T_Productos SET stock = stock + ? WHERE id_producto = ?", [newStock, productId]);
            } else {
                if (newStock !== null) _db.run("UPDATE T_Productos SET stock = ? WHERE id_producto = ?", [parseInt(newStock), productId]);
                if (newPrice !== null) _db.run("UPDATE T_Productos SET precio = ? WHERE id_producto = ?", [parseInt(newPrice), productId]);
                if (newName) _db.run("UPDATE T_Productos SET nombre = ? WHERE id_producto = ?", [newName, productId]);
                if (newDesc !== null) _db.run("UPDATE T_Productos SET descripcion = ? WHERE id_producto = ?", [newDesc, productId]);
                if (categoryName) {
                    const cat = this.query("SELECT id_categoria FROM T_Categorias WHERE nombre_categoria = ?", [categoryName]);
                    if (cat.length > 0) _db.run("UPDATE T_Productos SET id_categoria = ? WHERE id_producto = ?", [cat[0].id_categoria, productId]);
                }
            }
            await persistDb();
        } catch (e) { console.error(e); }
    },

    // Guarda la foto que le toma un usuario a su producto directamente en la fila de SQL
    async updateProductImage(productId, base64Str) {
        _db.run("UPDATE T_Productos SET imagen = ? WHERE id_producto = ?", [base64Str, productId]);
        await persistDb();
    },

    // Inserta un producto nuevo directo al fondo de la lista
    async addProduct(name, basePrice, stock, categoryName, desc = '') {
        const cat = this.query("SELECT id_categoria FROM T_Categorias WHERE nombre_categoria = ?", [categoryName || 'otros']);
        const catId = cat.length > 0 ? cat[0].id_categoria : 5;
        _db.run("INSERT INTO T_Productos (nombre, precio, stock, id_categoria, imagen, descripcion) VALUES (?, ?, ?, ?, null, ?)",
            [name, parseInt(basePrice), parseInt(stock), catId, desc]);
        await persistDb();
    },

    // Borra un producto del menú para que la gente ya no lo vea
    async deleteProduct(productId, adminUser = null) {
        try {
            const p = this.query("SELECT nombre FROM T_Productos WHERE id_producto = ?", [productId]);
            if (p.length > 0) {
                _db.run("DELETE FROM T_Productos WHERE id_producto = ?", [productId]);
                await persistDb();
                return true;
            }
        } catch (e) {
            console.error("Error al eliminar producto:", e);
            throw new Error("No se puede eliminar el producto porque tiene pedidos asociados en el historial.");
        }
    },

    // Refresca el saldo de puntos en pantalla
    getUser(rut) {
        if (!rut) return null;
        const res = this.query(`
            SELECT u.*, r.nombre_rol as role 
            FROM T_Usuarios u 
            JOIN T_Roles r ON u.id_rol = r.id_rol
            WHERE u.rut = ?
        `, [rut]);
        return res.length > 0 ? res[0] : null;
    },

    // --- PROCESAMIENTO DE PEDIDOS (NÚCLEO DE LA VENTA) ---
    // Diseño esta función como el corazón de la app: Registra la compra, descuenta stock del inventario
    // y suma puntos al cliente si no es un invitado. Todo en un solo proceso.
    async addOrder(order) {
        try {
            // 1. Cabecera del Pedido: Registro quién compra, cuándo y cuánto paga.
            const estadoId = 1; // 1 = PENDIENTE (Estado inicial por defecto)
            const modoId = order.mode === 'Para Llevar' ? 2 : 1;

            _db.run("INSERT INTO T_Pedidos (fecha, rut_cliente, nombre_cliente, id_estado, id_modo, total) VALUES (?, ?, ?, ?, ?, ?)",
                [new Date().toISOString(), order.clientRut || null, order.clientName || null, estadoId, modoId, order.total]);

            // Obtengo el ID autogenerado para este pedido específico
            const pedidoId = _db.exec("SELECT last_insert_rowid()")[0].values[0][0];

            // 2. Detalle del Pedido (Tercera Forma Normal): Guardo cada producto por separado.
            order.items.forEach(item => {
                const itemPrice = item.price || item.basePrice || 0;
                _db.run("INSERT INTO T_Detalle_Pedido (id_pedido, id_producto, cantidad, precio_unitario) VALUES (?, ?, ?, ?)",
                    [pedidoId, item.id, item.qty, itemPrice]);

                // 3. Inventario Automático: Rebajo las unidades vendidas del stock actual.
                _db.run("UPDATE T_Productos SET stock = stock - ? WHERE id_producto = ?", [item.qty, item.id]);
            });

            // 4. Sistema de Fidelización (Reglas de Negocio)
            if (order.clientRut) {
                const user = this.getUser(order.clientRut);
                // El cliente (y el vendedor) acumulan puntos por sus compras
                if (user && user.role === 'CLIENT') {
                    // Le doy al cliente 1 punto por cada $100 pesos de compra
                    const earnedPts = Math.floor(order.total / 100);
                    if (earnedPts > 0) {
                        _db.run("UPDATE T_Usuarios SET pts = COALESCE(pts, 0) + ? WHERE rut = ?", [earnedPts, order.clientRut]);
                    }
                }

                // Si el cliente usó sus puntos acumulados como forma de pago, los descuento.
                if (order.ptsUsed && order.ptsUsed > 0) {
                    _db.run("UPDATE T_Usuarios SET pts = COALESCE(pts, 0) - ? WHERE rut = ?", [order.ptsUsed, order.clientRut]);
                }
            }

            // Consolido todos los cambios en el almacenamiento persistente del navegador
            await persistDb();
        } catch (e) { console.error("Error al guardar pedido SQL:", e); }
    },

    // Extraigo todo el libro de ventas con sus ítems para que el cajero lo revise
    getOrdersSummary() {
        const res = this.query(`
            SELECT p.*, COALESCE(p.nombre_cliente, u.nombre, 'Invitado') as clientDisplayName, e.nombre_estado as status, m.nombre_modo as mode
            FROM T_Pedidos p
            LEFT JOIN T_Usuarios u ON p.rut_cliente = u.rut
            JOIN T_Estado_Pedido e ON p.id_estado = e.id_estado
            JOIN T_Modo_Entrega m ON p.id_modo = m.id_modo
            ORDER BY p.id_pedido DESC
        `);

        // Mapeo los detalles para cada pedido
        return res.map(p => {
            const items = this.query(`
                SELECT d.*, pr.nombre as name 
                FROM T_Detalle_Pedido d
                JOIN T_Productos pr ON d.id_producto = pr.id_producto
                WHERE d.id_pedido = ?
            `, [p.id_pedido]);

            return {
                id: p.id_pedido,
                date: p.fecha,
                clientName: p.clientDisplayName,
                total: p.total,
                status: p.status,
                mode: p.mode,
                items: items.map(i => ({ name: i.name, qty: i.cantidad, price: i.precio_unitario }))
            };
        });
    },

    // Actualizo el estado del pedido a Preparando, Listo o Entregado
    async updateOrderStatus(orderId, statusName) {
        const upperStatus = statusName.toUpperCase();
        _db.run("INSERT OR IGNORE INTO T_Estado_Pedido (nombre_estado) VALUES (?)", [upperStatus]);
        const est = this.query("SELECT id_estado FROM T_Estado_Pedido WHERE UPPER(nombre_estado) = ?", [upperStatus]);
        if (est.length > 0) {
            _db.run("UPDATE T_Pedidos SET id_estado = ? WHERE id_pedido = ?", [est[0].id_estado, orderId]);
            await persistDb();
        }
    },


    // La uso para saber si es la primera vez que se instala el software.
    // Si no pillo a ningún vendedor en la tabla, mando al usuario a crear la cuenta de Propietario.
    isDbEmpty() {
        // Verifico si existe al menos un Vendedor registrado (id_rol=2).
        // Si no hay ninguno, forzamos la pantalla de Setup para crear el primer vendedor.
        const res = this.query("SELECT COUNT(*) as count FROM T_Usuarios WHERE id_rol = 2");
        return res[0].count === 0;
    },

    // Descargo todo el listado de usuarios y cajeros juntos
    getUsers() {
        return this.query(`
            SELECT u.*, r.nombre_rol as role 
            FROM T_Usuarios u 
            JOIN T_Roles r ON u.id_rol = r.id_rol
        `);
    },

    // Exporto un archivo físico con toda la base de datos
    async exportDatabase() {
        if (!_db) return;
        const data = _db.export();
        const blob = new Blob([data], { type: 'application/x-sqlite3' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Cafeteria_Respaldo_${new Date().toISOString().split('T')[0]}.sqlite`;
        a.click();
        URL.revokeObjectURL(url);
    },

    // Importo un archivo físico y reemplazo toda la base de datos
    async importDatabase(file) {
        // Mantengo la lógica de importación para movilidad
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    const data = new Uint8Array(e.target.result);
                    if (data[0] !== 0x53 || data[1] !== 0x51 || data[2] !== 0x4C) {
                        throw new Error("Archivo no válido. Debe ser un respaldo .sqlite");
                    }
                    await saveToIDB(data);
                    resolve(true);
                } catch (err) {
                    reject(err);
                }
            };
            reader.onerror = () => reject(new Error("Error leyendo el archivo"));
            reader.readAsArrayBuffer(file);
        });
    },

    // GESTIÓN DE CATEGORÍAS (Para 3FN)
    // Rescatar todas las categorías disponibles
    getCategories() {
        return this.query("SELECT * FROM T_Categorias ORDER BY nombre_categoria ASC");
    },

    // Agregar un departamento o categoría nueva a la base de datos
    async addCategory(name) {
        try {
            _db.run("INSERT INTO T_Categorias (nombre_categoria) VALUES (?)", [name.toLowerCase()]);
            await persistDb();
            return true;
        } catch (e) { return false; }
    },

    // Borra la categoría, pero solo si no quedan productos
    async deleteCategory(id) {
        try {
            const count = this.query("SELECT COUNT(*) as c FROM T_Productos WHERE id_categoria = ?", [id])[0].c;
            if (count > 0) return { success: false, msg: "No se puede borrar: hay productos en esta categoría" };
            _db.run("DELETE FROM T_Categorias WHERE id_categoria = ?", [id]);
            await persistDb();
            return { success: true };
        } catch (e) { return { success: false, msg: "Error al eliminar" }; }
    }
};

window.DB = DB;
