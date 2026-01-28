Tabla 1 de Proyecto Nuevo
/* ============================== TABLA DE PROYECTOS CREACIÓN AQUI ================================*/
DROP TABLE IF EXISTS proyectos; // Borrar la tabla de proyecto
CREATE TABLE proyectos (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  nom_proyectos  VARCHAR(150) NOT NULL,
  desc_proyecto  	
  fecha_inicio   DATE,
  fecha_termino  DATE,
  area_legal     VARCHAR(80),          
  nom_equipo     VARCHAR(250),         
  prioridad      ENUM('alta','media','baja') DEFAULT 'media',
  estado         ENUM('en_proceso','en_espera','finalizado') DEFAULT 'en_proceso',
  creado_por     INT NULL,
  KEY idx_area (area_legal),
  KEY idx_estado (estado),
  KEY idx_prioridad (prioridad),
  CONSTRAINT fk_proy_creador FOREIGN KEY (creado_por) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

Tabla 2 de Tarea Nueva (despues de crear una tarea puedes subir un archivo)
/* ============================== TABLA DE TAREAS CREACIÓN AQUI ================================*/
DROP TABLE IF EXISTS tareas; // Borrar la tabla de tareas 
CREATE TABLE tareas (
  id                    INT AUTO_INCREMENT PRIMARY KEY,
  id_relacion           INT NOT NULL,                 
  nom_tarea             VARCHAR(200) NOT NULL,
  fe_inicio_tareas      DATE,
  fe_termino_tareas     DATE,
  colaborador_asignado  VARCHAR(150),
  estatus_tarea         ENUM('en_proceso','en_revision','pendiente','inicio','completada') DEFAULT 'en_proceso',
  horas_invertidas      INT NOT NULL DEFAULT 0,
  avanceTarea           INT NOT NULL DEFAULT 0,      
  comen_tareas          TEXT NULL,                   
  creado_por            INT NULL,
  KEY idx_tarea_proj (id_relacion),
  KEY idx_tarea_estado (estatus_tarea),
  CONSTRAINT fk_tarea_proy FOREIGN KEY (id_relacion) REFERENCES proyectos(id) ON DELETE CASCADE,
  CONSTRAINT fk_tarea_creador FOREIGN KEY (creado_por) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

Tabla 3 de Subida de documento (Puede subir documntos dependiendo del proyecto)
/* ============================== TABLA DE DOCUMENTOS CREACION AQUI ================================*/
DROP TABLE IF EXISTS documentos;
CREATE TABLE documentos (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  proyecto_id     INT          NULL,
  tarea_id        INT          NULL,
  area_slug       VARCHAR(80)  NULL,
  nombre_archivo  VARCHAR(255) NOT NULL,
  nombre_original VARCHAR(255) NOT NULL,
  mime            VARCHAR(120) NOT NULL,
  peso_bytes      INT          NOT NULL,
  fecha_carga     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_documentos_proyecto
    FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE,

  CONSTRAINT fk_documentos_tarea
    FOREIGN KEY (tarea_id) REFERENCES tareas(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE,

  KEY idx_documentos_proyecto (proyecto_id),
  KEY idx_documentos_tarea    (tarea_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

Tabla 4 comentarios de PROYECTOS
/* ============================== TABLA DE COMENTARIOS CREACION AQUI ================================*/
DROP TABLE IF EXISTS comentarios_proyecto;
CREATE TABLE comentarios_proyecto (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  proyecto_id   INT         NOT NULL,
  usuario       VARCHAR(80) NULL,
  texto         TEXT        NOT NULL,
  fecha_creado  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_com_proy
    FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

Tabla 5 comentarios de TAREAS
/* ============================== TABLA DE TAREAS CREACION AQUI ================================*/
DROP TABLE IF EXISTS comentarios_tarea;
CREATE TABLE comentarios_tarea (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  tarea_id      INT         NOT NULL,
  usuario       VARCHAR(80) NULL,
  texto         TEXT        NOT NULL,
  fecha_creado  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_com_tarea
    FOREIGN KEY (tarea_id) REFERENCES tareas(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


Tabla 6 Miembros por Proyecto
/* ================================================================================================= */
DROP TABLE IF EXISTS proyecto_miembro;
CREATE TABLE proyecto_miembro (
  proyecto_id      INT NOT NULL,
  usuario_id       INT NOT NULL,
  rol_en_proyecto  ENUM('propietario','miembro') DEFAULT 'miembro',
  PRIMARY KEY (proyecto_id, usuario_id),
  KEY idx_pm_user (usuario_id),
  CONSTRAINT fk_pm_proy FOREIGN KEY (proyecto_id) REFERENCES proyectos(id) ON DELETE CASCADE,
  CONSTRAINT fk_pm_user FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)  ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

Tabla 7 Relación usuario-area
/* ================================================================================================= */
-- Relación usuario <-> área
DROP TABLE IF EXISTS usuario_area;
CREATE TABLE usuario_area (
  usuario_id INT NOT NULL,
  area_id    INT NOT NULL,
  PRIMARY KEY (usuario_id, area_id),
  CONSTRAINT fk_ua_user FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_ua_area FOREIGN KEY (area_id)   REFERENCES areas(id)    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/* ================================================================================================== */

Comprobaciones rapidas para validar que todo quedo correcto despues de borrar y crear de nuevo las tablas
-- Índices únicos
SHOW INDEX FROM proyectos WHERE Key_name = 'uq_proyectos_nombre';
SHOW INDEX FROM tareas     WHERE Key_name = 'uq_tareas_nombre_por_proy';

-- Llaves foráneas
SELECT TABLE_NAME, CONSTRAINT_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY TABLE_NAME;

-- Prueba de unicidad (debería devolver 0 filas)
SELECT nom_proyectos, COUNT(*) c
FROM proyectos GROUP BY nom_proyectos HAVING c > 1;

SELECT id_relacion, nom_tarea, COUNT(*) c
FROM tareas GROUP BY id_relacion, nom_tarea HAVING c > 1;


-- Para hacerlos superusuarios "admin"
UPDATE usuarios SET rol='admin' WHERE usuario IN ('Nombre(s) de el/los usuario(s)');

-- Para asignar una persona a un proyecto
UPDATE proyectos 
  SET creado_por = (SELECT id FROM usuarios WHERE usuario='Victor')
  WHERE id = 9;