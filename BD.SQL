-- Tabla de usuarios para el sistema de gestion de HW
CREATE TABLE usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY, -- ID único para cada usuario
    usuario VARCHAR(255) NOT NULL UNIQUE, -- Nombre de acceso
    contraseña VARCHAR(255) NOT NULL UNIQUE, -- Contraseña cifrada
    nombre VARCHAR(255) NOT NULL UNIQUE, -- Nombre completo del usuario
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP, -- Fecha de creación
    actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP -- Fecha de última actualización
);

-- sudo systemctl restart nginx
-- pm2 restart sistema-rh 


https://ges.sistemas-hw.com     -- URL de la pagina del sistema de Gestion de Actividades HW
pm2 restart server              -- Reinicia el server.js para el sistema Ges_HW (Gestion de Actividades)

sudo nginx -t && sudo systemctl reload nginx    --Reinicia MySQL

-- Contraseña Hasheada --
INSERT INTO usuarios (usuario, contraseña, nombre, rol, estado)
VALUES ('Admin', '$2b$10$NUytb44el7mwTar8h8EwsOTxVgjzJK1BVbPwN8z3JxMqkf2HnOcg2', 'Super Usuario Admin', 'admin', 'activo');

-- Contraseña para la Doctora 100111099 --
INSERT INTO usuarios (usuario, contraseña, nombre, rol, estado)
VALUES ('Doctora', '$2b$10$v2jP2su1.Rzz.Y.FfN9P..EsKQKGAkP8.bjlEYvaoYPFvgV1DfSXa', 'Doctora', 'admin', 'activo');

-- Roles posibles colab, admin (colab = puede crear proyectos y crear tareas, los que sean agregados )

-- Agrega un campo nuevo a usuarios (estado) --
ALTER TABLE usuarios
ADD COLUMN estado ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo' AFTER nombre;


-- MODIFICACION EN LA TABLA DE USUARIOS -- 
UPDATE usuarios
SET usuario = 'Rodolfo',                                                          -- UserName De Acceso
    contraseña = '$2b$10$Ns6V2fJOIRh/NLXTuRS/0edwrSnR6CjJdzDTSyAkbVDba4hwEEqba',    -- Tu contraseña hasheada
    nombre = 'Rodolfo Armando',                                                  -- Nombre completo del Usuario
    estado = 'activo'                                                               -- Estado de Accceso ('activo','inactivo')
WHERE id = 1;               -- ID A MODIFICAR --

UPDATE usuarios SET usuario = ''


try {
    const response = await fetch('/verify-token', { credentials: 'include' });
    if (!response.ok) throw new Error('No auorizado');
    const data = await response.json();
    if (data.user.rol !== '' && data.user.rol !== 'admin') throw new Error('No tienes permiso ');
    } catch (error) {
    alert('No autorizado. Por favor, inicia sesión');
    window.location.href = '/index.html'
    return;
}

-- CAMBIO DE ROL PARA USUARIOS --
UPDATE usuarios
SET rol = 'admin'
WHERE id = 1;

-- 
UPDATE proyectos
SET nom_equipo = 'antonio,josue,rodolfo,alexis,victor,gerardo,nallely'
WHERE id = 56;

UPDATE proyectos
SET nom_proyectos = 'Gestión de Marcas, Patentes y Diseños Industriales'
WHERE id = 22;

/* id cambios 39, 40, 41, 42, 43, 44, 45*/ 
 
UPDATE proyectos
SET creado_por = '6'
WHERE id = 22;

/**/

INSERT INTO proyecto_miembro (proyecto_id, usuario_id, rol_en_proyecto)
VALUES ('42', '8', 'miembro');

id de la tarea 23

id del proyecto 29

UPDATE proyecto_miembro
SET usuario_id = ''

UPDATE proyectos 
SET estado = 'finalizado' 
WHERE id = 1;
