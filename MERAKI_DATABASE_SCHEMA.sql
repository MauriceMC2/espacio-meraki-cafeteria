-- #############################################################
-- # SCRIPT DE RESPALDO DE BASE DE DATOS - ESPACIO MERAKI     #
-- # MODELO RELACIONAL EN TERCERA FORMA NORMAL (3FN)          #
-- #############################################################

-- 1. Tabla de Roles (Seguridad y Privilegios)
CREATE TABLE T_Roles (
    id_rol INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_rol TEXT UNIQUE
);

INSERT INTO T_Roles (nombre_rol) VALUES ('SELLER'), ('CLIENT');

-- 2. Tabla de Categorías (Organización de Menú)
CREATE TABLE T_Categorias (
    id_categoria INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_categoria TEXT UNIQUE
);

INSERT INTO T_Categorias (nombre_categoria) VALUES ('calientes'), ('frias'), ('salados'), ('postres'), ('otros');

-- 3. Tabla de Estados (Control de Flujo de Pedidos)
CREATE TABLE T_Estado_Pedido (
    id_estado INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_estado TEXT UNIQUE
);

-- Estados de pedidos
INSERT INTO T_Estado_Pedido (nombre_estado) VALUES ('PENDIENTE'), ('PREPARANDO'), ('LISTO'), ('ENTREGADO');

-- 4. Tabla de Modos de Entrega
CREATE TABLE T_Modo_Entrega (
    id_modo INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_modo TEXT UNIQUE
);

INSERT INTO T_Modo_Entrega (nombre_modo) VALUES ('LOCAL'), ('LLEVAR');

-- 5. Tabla Maestra de Usuarios (Ciberseguridad: Contraseñas Hasheadas SHA-256)
CREATE TABLE T_Usuarios (
    rut TEXT PRIMARY KEY, 
    nombre TEXT, 
    apellido TEXT, 
    pass TEXT, 
    email TEXT, 
    id_rol INTEGER,
    pts INTEGER DEFAULT 0,
    FOREIGN KEY(id_rol) REFERENCES T_Roles(id_rol)
);

-- 6. Tabla de Inventario de Productos
CREATE TABLE T_Productos (
    id_producto INTEGER PRIMARY KEY AUTOINCREMENT, 
    nombre TEXT, 
    precio INTEGER, 
    stock INTEGER, 
    id_categoria INTEGER,
    imagen TEXT, -- Almacena el Base64 de la fotografía real
    FOREIGN KEY(id_categoria) REFERENCES T_Categorias(id_categoria)
);

-- 7. Tabla de Pedidos (Cabecera)
CREATE TABLE T_Pedidos (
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
);

-- 8. Tabla de Detalle Pedido (Relación Muchos a Muchos 3FN)
CREATE TABLE T_Detalle_Pedido (
    id_linea INTEGER PRIMARY KEY AUTOINCREMENT, 
    id_pedido INTEGER, 
    id_producto INTEGER, 
    cantidad INTEGER, 
    precio_unitario INTEGER,
    FOREIGN KEY(id_pedido) REFERENCES T_Pedidos(id_pedido),
    FOREIGN KEY(id_producto) REFERENCES T_Productos(id_producto)
);


-- 10. Tabla de Seguridad: Logs de Auditoría (Trazabilidad)
CREATE TABLE T_Auditoria (
    id_log INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha TEXT,
    rut TEXT,
    nombre TEXT,
    accion TEXT
);

-- 11. Tabla de Seguridad: Registro de Sesiones
CREATE TABLE T_Sesiones (
    id_sesion INTEGER PRIMARY KEY AUTOINCREMENT,
    rut TEXT,
    fecha_inicio TEXT,
    os TEXT,
    browser TEXT,
    FOREIGN KEY(rut) REFERENCES T_Usuarios(rut)
);
