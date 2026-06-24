CREATE DATABASE IF NOT EXISTS biblioteca_xyz
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE biblioteca_xyz;

CREATE TABLE roles (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre      ENUM('administrador', 'bibliotecario', 'estudiante') NOT NULL UNIQUE,
  descripcion VARCHAR(255),
  createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE usuarios (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre          VARCHAR(150) NOT NULL,
  apellido        VARCHAR(150) NOT NULL,
  correo          VARCHAR(255) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  matricula       VARCHAR(50) UNIQUE,
  rol_id          INT UNSIGNED NOT NULL,
  token           VARCHAR(512) UNIQUE,
  max_prestamos   TINYINT UNSIGNED NOT NULL DEFAULT 3,
  createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_usuarios_rol 
    FOREIGN KEY (rol_id) REFERENCES roles(id)
) ENGINE=InnoDB;

CREATE TABLE categorias (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre      VARCHAR(100) NOT NULL UNIQUE,
  descripcion VARCHAR(255),
  createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE libros (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  titulo        VARCHAR(300) NOT NULL,
  autor         VARCHAR(200) NOT NULL,
  editorial     VARCHAR(150),
  isbn          VARCHAR(20) UNIQUE,
  anio          SMALLINT UNSIGNED,
  categoria_id  INT UNSIGNED,
  descripcion   TEXT,
  imagen_url    VARCHAR(500),
  ejemplares    INT UNSIGNED NOT NULL DEFAULT 1,
  createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_libros_categoria 
    FOREIGN KEY (categoria_id) REFERENCES categorias(id)
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE ejemplares (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  libro_id  INT UNSIGNED NOT NULL,
  codigo    VARCHAR(50) NOT NULL UNIQUE,
  estado    ENUM('disponible','prestado','reservado','mantenimiento') NOT NULL DEFAULT 'disponible',
  notas     VARCHAR(255),
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_ejemplares_libro 
    FOREIGN KEY (libro_id) REFERENCES libros(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE prestamos (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ejemplar_id          INT UNSIGNED NOT NULL,
  usuario_id           INT UNSIGNED NOT NULL,
  bibliotecario_id     INT UNSIGNED,
  fecha_inicio         DATE NOT NULL,
  fecha_vencimiento    DATE NOT NULL,
  fecha_devolucion     DATE,
  estado               ENUM('activo','renovado','devuelto','vencido') NOT NULL DEFAULT 'activo',
  renovaciones         TINYINT UNSIGNED NOT NULL DEFAULT 0,
  observaciones        TEXT,
  createdAt            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_prestamos_ejemplar 
    FOREIGN KEY (ejemplar_id) REFERENCES ejemplares(id),

  CONSTRAINT fk_prestamos_usuario 
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id),

  CONSTRAINT fk_prestamos_bibliotecario 
    FOREIGN KEY (bibliotecario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE reservas (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  libro_id          INT UNSIGNED NOT NULL,
  usuario_id        INT UNSIGNED NOT NULL,
  ejemplar_id       INT UNSIGNED,
  fecha_reserva     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_expiracion  DATETIME,
  estado            ENUM('pendiente','disponible','cancelada','completada') NOT NULL DEFAULT 'pendiente',
  notificado        TINYINT(1) NOT NULL DEFAULT 0,
  createdAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_reservas_libro 
    FOREIGN KEY (libro_id) REFERENCES libros(id),

  CONSTRAINT fk_reservas_usuario 
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id),

  CONSTRAINT fk_reservas_ejemplar 
    FOREIGN KEY (ejemplar_id) REFERENCES ejemplares(id)
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE multas (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  prestamo_id     INT UNSIGNED NOT NULL UNIQUE,
  usuario_id      INT UNSIGNED NOT NULL,
  dias_retraso    INT UNSIGNED NOT NULL DEFAULT 0,
  monto           DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  estado          ENUM('pendiente','pagada','condonada') NOT NULL DEFAULT 'pendiente',
  fecha_pago      DATE,
  createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_multas_prestamo 
    FOREIGN KEY (prestamo_id) REFERENCES prestamos(id),

  CONSTRAINT fk_multas_usuario 
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE notificaciones (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id       INT UNSIGNED NOT NULL,
  tipo             ENUM('reserva_disponible','vencimiento_proximo','multa_pendiente','devolucion_confirmada') NOT NULL,
  mensaje          TEXT NOT NULL,
  leida            TINYINT(1) NOT NULL DEFAULT 0,
  referencia_id    INT UNSIGNED,
  referencia_tipo  VARCHAR(20),
  createdAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_notificaciones_usuario 
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE auditoria (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT UNSIGNED,
  accion      VARCHAR(100) NOT NULL,
  entidad     VARCHAR(50) NOT NULL,
  entidad_id  INT UNSIGNED,
  detalle     JSON,
  createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_auditoria_usuario 
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT IGNORE INTO roles (nombre, descripcion) VALUES
  ('administrador', 'Control total del sistema, reportes y configuración'),
  ('bibliotecario', 'Gestión de préstamos, devoluciones y reservas'),
  ('estudiante', 'Consulta de catálogo, reservas y préstamos');

INSERT IGNORE INTO categorias (nombre) VALUES
  ('Ciencias exactas'),
  ('Literatura'),
  ('Historia'),
  ('Tecnología'),
  ('Ciencias sociales'),
  ('Derecho'),
  ('Medicina'),
  ('Arte y diseño');


INSERT IGNORE INTO categorias (nombre, descripcion, createdAt, updatedAt)
VALUES
('Frontend', 'Libros relacionados con desarrollo de interfaces web, HTML, CSS, JavaScript y frameworks frontend.', NOW(), NOW()),
('Backend', 'Libros relacionados con servidores, APIs, Node.js, Express y lógica del lado del servidor.', NOW(), NOW()),
('Base de Datos', 'Libros relacionados con modelado, SQL, MySQL, Sequelize y administración de datos.', NOW(), NOW()),
('Desarrollo Full Stack', 'Libros relacionados con integración entre frontend, backend y bases de datos.', NOW(), NOW());

INSERT INTO libros 
(titulo, autor, editorial, isbn, anio, categoria_id, descripcion, imagen_url, ejemplares, createdAt, updatedAt)
VALUES
(
  'Fundamentos de HTML, CSS y JavaScript',
  'Laura Méndez Rojas',
  'Editorial Código Abierto',
  '9789910000001',
  2024,
  (SELECT id FROM categorias WHERE nombre = 'Frontend' LIMIT 1),
  'Libro introductorio para comprender la estructura HTML, estilos CSS y comportamiento dinámico con JavaScript en aplicaciones web.',
  'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=600',
  3,
  NOW(),
  NOW()
),
(
  'Astro Framework para Interfaces Modernas',
  'Diego Salazar Medina',
  'Web Academy Press',
  '9789910000002',
  2025,
  (SELECT id FROM categorias WHERE nombre = 'Frontend' LIMIT 1),
  'Guía práctica para crear sitios rápidos, componentes reutilizables y páginas organizadas utilizando Astro.',
  'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=600',
  2,
  NOW(),
  NOW()
),
(
  'Diseño UX/UI para Sistemas Académicos',
  'Mariana Cortez Ibáñez',
  'Design Systems Lab',
  '9789910000003',
  2023,
  (SELECT id FROM categorias WHERE nombre = 'Frontend' LIMIT 1),
  'Texto enfocado en experiencia de usuario, diseño visual, navegación y formularios para plataformas académicas.',
  'https://images.unsplash.com/photo-1559028012-481c04fa702d?w=600',
  2,
  NOW(),
  NOW()
),
(
  'Backend con Node.js y Express',
  'Rodrigo Quiroga Arce',
  'Tech Backend Books',
  '9789910000004',
  2024,
  (SELECT id FROM categorias WHERE nombre = 'Backend' LIMIT 1),
  'Manual práctico para construir servidores, rutas, controladores, middlewares y servicios REST usando Node.js y Express.',
  'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600',
  3,
  NOW(),
  NOW()
),
(
  'APIs REST para Aplicaciones Web',
  'Patricia Suárez Antelo',
  'API Solutions',
  '9789910000005',
  2024,
  (SELECT id FROM categorias WHERE nombre = 'Backend' LIMIT 1),
  'Libro orientado a la creación, documentación y consumo de APIs REST entre frontend y backend.',
  'https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=600',
  2,
  NOW(),
  NOW()
),
(
  'MySQL y Sequelize para Proyectos Reales',
  'Fernanda Molina Paz',
  'Data Engineering Press',
  '9789910000006',
  2025,
  (SELECT id FROM categorias WHERE nombre = 'Base de Datos' LIMIT 1),
  'Guía para modelar bases de datos relacionales, crear tablas, relaciones y consumir MySQL desde Sequelize.',
  'https://images.unsplash.com/photo-1544383835-bda2bc66a55d?w=600',
  3,
  NOW(),
  NOW()
),
(
  'Arquitectura Full Stack con JavaScript',
  'Luis Fernando Ríos Camacho',
  'Full Stack Academy',
  '9789910000007',
  2025,
  (SELECT id FROM categorias WHERE nombre = 'Desarrollo Full Stack' LIMIT 1),
  'Texto integral sobre la conexión entre frontend, backend, base de datos, autenticación y despliegue de aplicaciones web.',
  'https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=600',
  2,
  NOW(),
  NOW()
),
(
  'Seguridad Web para Sistemas Universitarios',
  'Andrea Justiniano Flores',
  'Security Web Press',
  '9789910000008',
  2024,
  (SELECT id FROM categorias WHERE nombre = 'Desarrollo Full Stack' LIMIT 1),
  'Libro enfocado en autenticación, autorización, protección de rutas, contraseñas seguras y buenas prácticas de seguridad web.',
  'https://images.unsplash.com/photo-1563206767-5b18f218e8de?w=600',
  2,
  NOW(),
  NOW()
);

INSERT IGNORE INTO ejemplares
(libro_id, codigo, estado, notas, createdAt, updatedAt)
VALUES
((SELECT id FROM libros WHERE isbn = '9789910000001' LIMIT 1), 'FE-HTMLCSSJS-001', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000001' LIMIT 1), 'FE-HTMLCSSJS-002', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000001' LIMIT 1), 'FE-HTMLCSSJS-003', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),

((SELECT id FROM libros WHERE isbn = '9789910000002' LIMIT 1), 'FE-ASTRO-001', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000002' LIMIT 1), 'FE-ASTRO-002', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),

((SELECT id FROM libros WHERE isbn = '9789910000003' LIMIT 1), 'FE-UXUI-001', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000003' LIMIT 1), 'FE-UXUI-002', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),

((SELECT id FROM libros WHERE isbn = '9789910000004' LIMIT 1), 'BE-NODEEXPRESS-001', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000004' LIMIT 1), 'BE-NODEEXPRESS-002', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000004' LIMIT 1), 'BE-NODEEXPRESS-003', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),

((SELECT id FROM libros WHERE isbn = '9789910000005' LIMIT 1), 'BE-APIREST-001', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000005' LIMIT 1), 'BE-APIREST-002', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),

((SELECT id FROM libros WHERE isbn = '9789910000006' LIMIT 1), 'DB-MYSQLSEQ-001', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000006' LIMIT 1), 'DB-MYSQLSEQ-002', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000006' LIMIT 1), 'DB-MYSQLSEQ-003', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),

((SELECT id FROM libros WHERE isbn = '9789910000007' LIMIT 1), 'FS-JS-001', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000007' LIMIT 1), 'FS-JS-002', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),

((SELECT id FROM libros WHERE isbn = '9789910000008' LIMIT 1), 'FS-SECWEB-001', 'disponible', 'Ejemplar físico disponible', NOW(), NOW()),
((SELECT id FROM libros WHERE isbn = '9789910000008' LIMIT 1), 'FS-SECWEB-002', 'disponible', 'Ejemplar físico disponible', NOW(), NOW());