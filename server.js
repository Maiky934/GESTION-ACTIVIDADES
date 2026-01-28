require('dotenv').config();
const express    = require('express');
const mysql      = require('mysql2/promise');
const bodyParser = require('body-parser');
const bcrypt     = require('bcrypt');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { rmSync } = require('fs');
const { error } = require('console');
const { pathToFileURL } = require('url');
const { domain } = require('process');
const { ok } = require('assert');
const { toUSVString } = require('util');

const app = express();
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(express.static('public'));
app.use(express.json());


const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 20,
  queueLimit: 0,
});

// Fecha/hora de CDMX en formato MySQL
function getCDMXDateTime() {
  const date = new Date();
  // Obtener la hora de CDMX
  const cdmxDate = new Date(date.toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));
  // Formatear a 'YYYY-MM-DD HH:mm:ss'
  const pad = n => n.toString().padStart(2, '0');
  return `${cdmxDate.getFullYear()}-${pad(cdmxDate.getMonth() + 1)}-${pad(cdmxDate.getDate())} ${pad(cdmxDate.getHours())}:${pad(cdmxDate.getMinutes())}:${pad(cdmxDate.getSeconds())}`;
}

// Middleware para configurar la política de seguridad de contenido (CSP)
app.use((req, res, next) => {
  res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self'; font-src 'self'; img-src 'self';"
  );
  next();
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

// Ruta para iniciar sesión
app.post('/login', async (req, res) => {
    const { usuario, contraseña } = req.body;

    if (!usuario || !contraseña) {
        return res.status(400).json({ error: 'Nombre de usuario y contraseña son obligatorios' });
    }

    try {
        // Cambia la consulta para incluir solo usuarios activos
        const [results] = await pool.query(
            'SELECT * FROM usuarios WHERE usuario = ? AND estado = "activo"',
            [usuario]
        );

        if (results.length === 0) {
            return res.status(401).json({ error: 'Credenciales incorrectas' });
        }

        const user = results[0];
        const result = await bcrypt.compare(contraseña, user.contraseña);
        if (!result) {
            return res.status(401).json({ error: 'Credenciales incorrectas' });
        }

        try {
            // Generar token JWT simple (sin roles)
            const token = jwt.sign(
              { id: user.id, usuario: user.usuario, rol: user.rol, nombre: user.nombre },
              process.env.JWT_SECRET,
              { expiresIn: '4h' }
            );

            res.cookie('token', token, {
                httpOnly: true,
                secure: true, // Solo se envía a través de HTTPS
                sameSite: 'strict', // Previene solicitudes de terceros
                domain: 'ges.sistemas-hw.com', // Configurar el dominio de la cookie
                path: '/',
                maxAge: 8 * 60 * 60 * 1000 // <--- 4 horas en milisegundos
            });

            // Redirige al menú principal
            return res.json({ success: true, redirect: '/base/base.html' });

        } catch (error) {
            console.error('Error al generar el token JWT:', error);
            res.status(500).json({ error: 'Error interno del servidor al generar el token' });
        }
    } catch (err) {
        console.error('Error al consultar la base de datos:', err);
        return res.status(500).json({ error: 'Error interno del servidor al consultar la base de datos' });
    }
});


// Middleware para redirigir si no tiene acceso
function redirectIfUnauthorized(req, res, next) {
  const token = req.cookies.token;

  if (!token) {
      return res.redirect('index.html'); // Redirigir si no hay token
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
      if (err || !user) {
          return res.redirect('index.html'); // Redirigir si el token es inválido o expirado
      }

      req.user = user;
      next();
  });
}

// Middleware para verificar el token JWT
function authenticateToken(req, res, next) {
  const token = req.cookies.token;

  if (!token) {
      console.error('Token no encontrado en las cookies'); // Depuración
      return res.status(401).json({ error: 'No autorizado. Por favor, inicia sesión.' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
      if (err) {
          console.error('Error al verificar el token:', err); // Depuración
          return res.status(403).json({ error: 'Token inválido o expirado.' });
      }
      req.user = user;
      next();
  });
}

// Funciones para los roles 'admin' 'colab'
const ROLES = { ADMIN: 'admin', COLAB: 'colab' };

function isAdmin(req) {
  return req.user?.rol === ROLES.ADMIN;
}

async function isProjectOwner(userId, projectId){
  const [[r]] = await pool.query(
    `SELECT 1 ok FROM proyectos WHERE id=? AND creado_por=? LIMIT 1`,
    [projectId, userId]
  );
  return !!r;
}

async function isProjectMember(userId, projectId){
  const [[r]] = await pool.query(
    'SELECT 1 ok FROM proyecto_miembro WHERE proyecto_id=? AND usuario_id=? LIMIT 1',
    [projectId, userId]
  );
  return !!r;
}

function requireAdmin(req, res, next) {
  if (req.user?.rol === 'admin') return next();
  return res.status(403).json({ error: 'Solo administradores.' });
}

function nomrStatus(s = '') {
  const m = String(s).trim().toLowerCase();
  const map = {
    'en proceso': 'en_proceso',
    'en_proceso': 'en_proceso',
    'en revision': 'en_revision',
    'en_revisión': 'en_revision',
    'en_revision': 'en_revision',
    'pendiente': 'pendiente',
    'inicio': 'inicio',
    'finalizado': 'completada',
    'finalizada': 'completada',
    'completada': 'completada',
  };
  return map[m] || m;
}

// Reglas
async function canEditProject(req, projectId) {
  if (isAdmin(req)) return true;
  return isProjectOwner(req.user.id, projectId);
} 

async function canCreateTask(req, projectId){
  if (isAdmin(req)) return true;
  return isProjectMember(req.user.id, projectId) || await isProjectOwner(req.user.id, projectId);
}

async function canEditTask(req, taskId){
  if (isAdmin(req)) return true;
  const [[t]] = await pool.query('SELECT id_relacion AS proyecto_id FROM tareas WHERE id=?', [taskId]);
  if (!t) return false;
  // Cualquier miembro del proyecto puede editar tareas del proyecto
  return isProjectMember(req.user.id, t.proyecto_id) || await isProjectOwner(req.user.id, t.proyecto_id);
}

async function syncProjectMembers(projectId, nomEquipoRaw) {
  if (!nomEquipoRaw) return;
  const usernames = [...new Set(
    String(nomEquipoRaw).split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
  )];
  if (!usernames.length) return;

  // Obtén ids de usuarios que existan con esos usernames
  const [users] = await pool.query(
    `SELECT id, usuario FROM usuarios WHERE LOWER(usuario) IN (${usernames.map(_=>'?').join(',')})`,
    usernames
  );
  if (!users.length) return;

  // Inserta como miembros (evita duplicados con IGNORE)
  const values = users.map(u => [projectId, u.id, 'miembro']);
  await pool.query(
    `INSERT IGNORE INTO proyecto_miembro (proyecto_id, usuario_id, rol_en_proyecto)
    VALUES ?`,
    [values]
  );
}

// Ruta para verificar el token JWT
app.get('/verify-token', authenticateToken, (req, res) => {
  res.status(200).json({ success: true, user: req.user });
});

// Ruta para cerrar sesión
app.post('/logout', (req, res) => {
  const cookieOpts = {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    domain: 'ges.sistemas-hw.com',
    path: '/'
  };

  res.setHeader('Clear-Site-Data', '"cookies"');

  res.clearCookie('token', cookieOpts);

  res.cookie('token', '', { ...cookieOpts, expires: new Date(0), maxAge: 0 });

  return res.status(200).json( {ok: true });
});



// --------------------------------------- ACCESO A LA BASE DE JURIDICO ---------------------------------------
// Ruta protegida para la base de Juridico"
app.get('/base.html', redirectIfUnauthorized, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'base/base.html'));
});


const port = process.env.PORT || 4005;
app.listen(port, () => {
  console.log(`Servidor escuchando en puerto ${port}`);
});


// Logica de Mau 
/* ================================================================ */

/* ================================= USUARIOS ================================= */
app.get('/api/usuarios', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, usuario, nombre, estado,
              DATE_FORMAT(creado_en, '%Y-%m-%d %H:%i:%s') AS creado_en
         FROM usuarios
        ORDER BY id DESC`
    );
    res.json(rows)
  } catch (e) {
    console.error('GET /api/usuarios ->', e);
    res.status(500).json({ error: 'Error al obtener usuarios' });
  }
});

// Crear Usuario
app.post('/api/usuarios', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const usuario   = (req.body?.usuario || '').trim();
    const nombre    = (req.body?.nombre || '').trim();
    const estado    = (req.body?.estado || '').trim();
    const plainPass = (req.body?.contrasena || '').trim();

    if (!usuario || !nombre || !plainPass) {
      return res.status(400).json({ error: 'Usuario, nombre y contraseña son obligatorios.' }); 
    }

    const hash = await  bcrypt.hash(plainPass, 10);

    const [r] = await pool.query(
      `INSERT INTO usuarios (usuario, contraseña, nombre, estado)
      VALUES (?, ?, ?, ?)`,
      [usuario, hash, nombre, estado]
    );

    const [row] = await pool.query(
      `SELECT id, usuario, nombre, estado
          FROM usuarios
        WHERE id = ? LIMIT 1`,
        [r.insertId]
    );

    res.status(201).json(row[0]);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un usuario con ese nombre de usuario.' });
    }
    console.error('POST /api/usuarios ->', e);
    res.status(500).json({ error: 'No se pudo crear el usuario' });
  }
});

// Cambiar el estado (activo/inactivo)
app.patch('/api/usuarios/:id/estado', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID invalido' });

    const estado = (req.body?.estado || '').toLowerCase() === 'activo' ? 'activo' : 'inactivo';
    const [r] = await pool.query(
      `UPDATE usuarios
          SET estado = ?, actualizado_en = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [estado, id]
    );
    if (r.affectedRows === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json({ ok: true });
  } catch (e) {
    console.error('PATCH /api/usuarios/:id/estado ->', e);
    res.status(500).json({ error: 'No se pudo cambiar el estado' });
  }
});

// Eliminar usuario
app.delete('/api/usuarios/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });

    const [r] = await pool.query('DELETE FROM usuarios WHERE id = ?', [id]);
    if (r.affectedRows === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json({ ok: true });
  } catch (e) {
    console.error('DELETE /api/usuarios/:id ->', e);
    res.status(500).json({ error: 'No se pudo eliminar el usuario' });
  }
});

/* ================================= Logica para guardar Proyectos Nuevos ================= */ 
app.post('/api/proyectos', authenticateToken, async (req, res) => {
  try {
    
    const nom_proyectos = (req.body?.nom_proyectos || '').trim();
    const desc_proyecto = (req.body?.desc_proyecto || '').trim();
    const fecha_inicio  = (req.body?.fecha_inicio || '').trim();
    const fecha_termino = (req.body?.fecha_termino || '').trim();
    const area_legal    = (req.body?.area_legal || '').trim();
    let   nom_equipo    = req.body?.nom_equipo ?? '';
    const prioridad     = (req.body?.prioridad || '').trim();
    const estado        = (req.body?.estado || '').trim();

    if (!nom_proyectos) {
      return res.status(400).json({ error: 'El nombre del proyecto es obligatorio.' });
    }

    // Si llega como array
    if (Array.isArray(nom_equipo)) {
      nom_equipo = nom_equipo.map(x => String(x).trim().toLowerCase()).join(',');
    } else {
      nom_equipo = String(nom_equipo || '').trim().toLowerCase();
    }

    /*  */
    const [r] = await pool.query(
      `INSERT INTO proyectos
       (nom_proyectos, desc_proyecto, fecha_inicio, fecha_termino, area_legal, 
       nom_equipo, prioridad, estado, creado_por)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nom_proyectos, desc_proyecto, fecha_inicio, fecha_termino, area_legal, 
        nom_equipo, prioridad, estado, req.user.id]
    );
    // el creador queda como propietario/miembro del proyecto
    await pool.query(
      `INSERT IGNORE INTO proyecto_miembro (proyecto_id, usuario_id, rol_en_proyecto)
      VALUES (?, ?, 'propietario')`,
      [r.insertId, req.user.id]
    );

    await syncProjectMembers(r.insertId, nom_equipo);
    res.status(201).json({ ok: true });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un proyecto con ese nombre.' });
    }
    console.error('POST /api/proyectos ->', error);
    res.status(500).json({ error: 'No se pudo crear el proyecto' });
  }
});


// ========== LISTAR PROYECTOS ==========
app.get('/api/proyectos', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT 
         id,
         nom_proyectos   AS nom_proyecto,
         area_legal,
         estado,
         prioridad,
         0               AS progreso   
       FROM proyectos
       ORDER BY 
          FIELD(LOWER(prioridad), 'alta','media','baja'),
          id DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error('GET /api/proyectos ->', err); // <-- deja esto para ver el error real en consola
    res.status(500).json({ error: 'Error al obtener los proyectos' });
  }
});

// ========== DETALLE DE PROYECTO ==========
app.get('/api/proyectos/:id', authenticateToken, async (req, res) => {
  try {
    const id = req.params.id;

    // Apartados de Proyectos
    const [proyRows] = await pool.query(
      `SELECT 
         p.id,
         p.nom_proyectos   AS nom_proyecto,
         p.desc_proyecto,
         DATE_FORMAT(p.fecha_inicio,  '%Y-%m-%d') AS fecha_inicio,
         DATE_FORMAT(p.fecha_termino, '%Y-%m-%d') AS fecha_termino,
         p.area_legal AS area_legal,
         p.nom_equipo,
         p.prioridad,
         p.estado
       FROM proyectos p
       WHERE id = ?`,
      [id]
    );
    if (!proyRows.length) return res.status(404).json({ error: 'Proyecto no encontrado' });

    // Apartado de Tareas
    const [taskRows] = await pool.query(
      `SELECT
        t.id,
        t.nom_tarea             AS titulo,
        t.estatus_tarea         AS estado,
        DATE_FORMAT(t.fe_termino_tareas, '%Y-%m-%d') AS fecha_termino,
        t.horas_invertidas      AS horas,
        t.colaborador_asignado  AS asignado
      FROM tareas t
      WHERE t.id_relacion = ?
      ORDER BY t.fe_termino_tareas ASC, t.id DESC`,
      [id]
    );

    // Apartado de Documentos (máx. 5)
    const [docRows] = await pool.query(
      `SELECT 
          id,
          nombre_original,
          nombre_archivo,
          mime,
          DATE_FORMAT(fecha_carga, '%Y-%m-%d') AS fecha
        FROM documentos
      WHERE proyecto_id = ?
      ORDER BY fecha_carga DESC, id DESC
      LIMIT 5`, 
      [id]
    );

    // Apartado de Comentarios
    const [comRows] = await pool.query(
      `SELECT cp.id,
              COALESCE(cp.usuario, 'Usuario') AS usuario,
              cp.texto,
              DATE_FORMAT(cp.fecha_creado, '%Y-%m-%d %H:%i:%s') AS fecha
         FROM comentarios_proyecto cp
        WHERE cp.proyecto_id = ?
     ORDER BY cp.fecha_creado ASC, cp.id ASC`,
      [id]
    );

    const permisos = {
      puede_editar_proyecto: await canEditProject(req, id),
      puede_crear_tareas: await canCreateTask(req, id) 
    };

    const proyecto = { ...proyRows[0], tareas: taskRows, comentarios: comRows, documentos: docRows, permisos };
    res.json(proyecto);

  } catch (err) {
    console.error('GET /api/proyectos/:id ->', err);
    res.status(500).json({ error: 'Error al obtener el proyecto' });
  }
});

// Comentarios PORYECTOS
app.post('/api/proyectos/:id/comentarios', authenticateToken,async (req, res) => {
  try {
    const proyectoId = Number(req.params.id);
    const userId = req.user.id;
    const texto = String(req.body.texto || '').trim();
    if (!texto) return res.status(400).json({ error: 'Texto vacío' });

    const [[u]] = await pool.query('SELECT nombre FROM usuarios WHERE id=? LIMIT 1', [userId]);
    const nombre = u?.nombre || req.user.usuario || 'Usuario';

    const [r] = await pool.query(
      `INSERT INTO comentarios_proyecto (proyecto_id, usuario, texto, fecha_creado)
       VALUES (?, ?, ?, ?)`,
      [proyectoId, nombre, texto, getCDMXDateTime()]
    );

    const [[nuevo]] = await pool.query(
      `SELECT id, usuario, texto, DATE_FORMAT(fecha_creado,'%Y-%m-%d') AS fecha
         FROM comentarios_proyecto
        WHERE id = ?`,
      [r.insertId]
    );
    res.json(nuevo);
  } catch (e) {
    console.error('POST /api/proyectos/:id/comentarios ->', e);
    res.status(500).json({ error: 'No se pudo guardar el comentario' });
  }
});

// Actualizar Proyectos
app.put('/api/proyectos/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const nom_proyectos = (req.body?.nom_proyectos || '').trim();

    await pool.query(
      `UPDATE proyectos SET nom_proyectos=? 
      WHERE id=?`,
      [nom_proyectos, id]
    );

    if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });

    // admitimos actualizar uno o ambos campos
    const { estado, prioridad } = req.body || {};
    if (estado == null && prioridad == null) {
      return res.status(400).json({ error: 'Nada por actualizar' });
    }

    const sets = [];
    const params = [];
    if (estado != null)    { sets.push('estado = ?');    params.push(String(estado).trim()); }
    if (prioridad != null) { sets.push('prioridad = ?'); params.push(String(prioridad).trim()); }
    params.push(id);

    const [r] = await pool.query(`UPDATE proyectos SET ${sets.join(', ')} WHERE id = ?`, params);
    if (r.affectedRows === 0) return res.status(404).json({ error: 'Proyecto no encontrado' });

    if (typeof req.body.nom_equipo !== 'undefined') {
      await syncProjectMembers(id, req.body.nom_equipo);
    }

    res.json({ ok: true, id });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un proyecto con ese nombre.' });
    }
    console.error('PUT /api/proyectos/:id ->', err);
    res.status(500).json({ error: 'No se pudo actualizar el proyecto' });
  }
});

// Eliminar Proyectos 
app.delete('/api/proyectos/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // (1) Desvincula documentos del proyecto
    await conn.query('UPDATE documentos SET proyecto_id = NULL WHERE proyecto_id = ?', [id]);

    // (2) Elimina tareas del proyecto
    await conn.query('DELETE FROM tareas WHERE id_relacion = ?', [id]);

    // (3) Elimina el proyecto
    const [r] = await conn.query('DELETE FROM proyectos WHERE id = ?', [id]);

    await conn.commit();

    if (r.affectedRows === 0) return res.status(404).json({ error: 'Proyecto no encontrado' });
    return res.json({ success: true });
  } catch (e) {
    await conn.rollback();
    console.error('DELETE /api/proyectos ->', e);
    // Devuelve el código MySQL si existe (útil para depurar FK)
    return res.status(500).json({ error: e.code || e.message || 'No se pudo eliminar el proyecto' });
  } finally {
    conn.release();
  }
});

/* =========================================================================================== */
// Logica para guardar nuevas Tareas
app.post('/api/tareas', authenticateToken,async (req, res) => {
  try {
    // Acepta id_relacion o proyecto_id (compatibilidad)
    const id_relacion = Number(
      req.body?.id_relacion ?? req.body?.proyecto_id
    );

    const nom_tarea = (req.body?.nom_tarea || '').trim();

    if (!Number.isInteger(id_relacion) || !nom_tarea) {
      return res.status(400).json({ error: 'Proyecto y nombre de la tarea son obligatorios.' });
    }
    if (!(await canCreateTask(req, id_relacion))) {
      return res.status(403).json({ error: 'Sin permiso para crear tareas en este proyecto' });
    }

    const fe_inicio_tareas   = req.body?.fe_inicio_tareas || null;
    const fe_termino_tareas  = req.body?.fe_termino_tareas || null;
    const colaborador        = req.body?.colaborador_asignado || null;
    const estatus_tarea      = nomrStatus(req.body?.estatus_tarea || 'inicio');
    const horas_invertidas   = Number(req.body?.horas_invertidas || 0);
    const avanceTarea        = Number(req.body?.avanceTarea || 0);
    const comen_tareas       = req.body?.comen_tareas || null;

    const [r] = await pool.query(
      `INSERT INTO tareas
       (id_relacion, nom_tarea, fe_inicio_tareas, fe_termino_tareas,
        colaborador_asignado, estatus_tarea, horas_invertidas, avanceTarea, comen_tareas,
        creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
       [id_relacion, nom_tarea, fe_inicio_tareas, fe_termino_tareas,
        colaborador, estatus_tarea, horas_invertidas, avanceTarea, comen_tareas,
        req.user.id]
    );
  
    const comentarioInicial = (req.body?.comen_tareas || '').trim();
    if (comentarioInicial) {
      const autor = (req.user?.nombre || req.user?.usuario || 'Usuario').trim();
      await pool.query(
        `INSERT INTO comentarios_tarea (tarea_id, usuario, texto)
        VALUES (?, ?, ?)`,
        [r.insertId, autor, comentarioInicial]
      );
    }

    res.status(201).json({ ok: true });
  } catch (e) {
    // <<— AQUÍ CAPTURAMOS EL DUPLICADO
    if (e.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        error: 'Ya existe una tarea con ese nombre en este proyecto.'
      });
    }
    console.error('POST /api/tareas ->', e);
    res.status(500).json({ error: 'No se pudo crear la tarea' });
  }
});

app.get('/api/tareas', async (req, res) => {
  try {
    const proyectoId = req.query.proyecto_id ? Number(req.query.proyecto_id) : null;

    if (proyectoId) {
      // Modo A: tareas de un proyecto (para el form)
      const [rows] = await pool.query(
        `SELECT t.id, t.nom_tarea
        FROM tareas t
        WHERE t.id_relacion = ?
        ORDER BY t.id DESC`,
        [proyectoId]
      );
      return res.json(rows);
    }

    // Modo B: listado general para la pagina de tareas
    const [rows] = await pool.query(
      `SELECT 
        t.id,
        t.id_relacion,
        t.nom_tarea,
        t.estatus_tarea,
        t.horas_invertidas,
        t.fe_termino_tareas,
        t.colaborador_asignado,
        p.nom_proyectos AS nom_proyecto
      FROM tareas t
      LEFT JOIN proyectos p ON p.id = t.id_relacion
      ORDER BY t.id DESC`
    );
    res.json(rows);
  } catch (error) {
    console.error('Get /api/tareas ->', error);
    res.status(500).json({ error: 'Error al obtener tareas' });
  }
});

// Detalle de la tareas
app.get('/api/tareas/:id', async (req, res) => {
  const id = Number(req.params.id);
  const tareaId = Number(req.params.id);
  
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });

  try {
    // Tarea + nombre de proyecto
    const [rows] = await pool.query(`
      SELECT t.*, p.nom_proyectos
      FROM tareas t
      LEFT JOIN proyectos p ON p.id = t.id_relacion
      WHERE t.id = ?
      LIMIT 1
    `, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Tarea no encontrada' });
    }

    const tarea = rows[0];

    // Comentarios de la TAREA
    const [comentarios] = await pool.query(`
      SELECT id,
             COALESCE(usuario,'Usuario') AS usuario,
             texto,
             DATE_FORMAT(fecha_creado, '%Y-%m-%d') AS fecha
      FROM comentarios_tarea
      WHERE tarea_id = ?
      ORDER BY fecha_creado ASC, id ASC
      `, [id]);

    return res.json({ ...tarea, comentarios });
  } catch (e) {
    console.error('GET /api/tareas/:id ->', e);
    return res.status(500).json({ error: 'No se pudo cargar la tarea' });
  }
});

/* Para actualizar la informacion de las tareas */
app.put('/api/tareas/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!(await canEditTask(req, id))) {
      return res.status(403).json({ error: 'Sin permiso para editar esta tarea' });
    }

    // 1) Lee estado actual
    const [[t]] = await pool.query(
      'SELECT estatus_tarea FROM tareas WHERE id=?',
      [id]
    );
    if (!t) return res.status(404).json({ error: 'Tarea no encontrada' });

    const wasCompleted = String(t.estatus_tarea || '').toLowerCase() === 'completada';
    const nextStatus   = (typeof req.body.estatus_tarea !== 'undefined')
      ? String(req.body.estatus_tarea).toLowerCase()
      : null;

    // 2) Si YA está completada y no eres admin, solo permite cambiar estado si vas a 'completada' (no abrir)
    if (wasCompleted && !isAdmin(req)) {
      // No permitir cambios a ninguna otra columna
      if (nextStatus && nextStatus !== 'completada') {
        return res.status(409).json({ error: 'La tarea ya está finalizada' });
      }
      // También bloquear cuando no cambia estado (quieren editar otros campos)
      if (!nextStatus) {
        return res.status(409).json({ error: 'La tarea ya está finalizada' });
      }
    }

    // Construye UPDATE dinámico 
    const campos = [
      'nom_tarea','fe_inicio_tareas','fe_termino_tareas',
      'colaborador_asignado','estatus_tarea','horas_invertidas','avanceTarea','comen_tareas'
    ];
    const sets = [], vals = [];
    for (const c of campos) if (c in req.body) { 
      const v = (c === 'estatus_tarea') ? nomrStatus(req.body[c]) : req.body[c];
      sets.push(`${c} = ?`); 
      vals.push(v); 
    }
    if (!sets.length) return res.json({ ok: true });

    vals.push(id);
    const [r] = await pool.query(`UPDATE tareas SET ${sets.join(', ')} WHERE id=?`, vals);
    if (r.affectedRows === 0) return res.status(404).json({ error: 'Tarea no encontrada' });
    res.json({ ok: true });
  } catch (e) {
    console.error('PUT /api/tareas/:id ->', e.code, e.sqlMessage || e.message);
    res.status(500).json({ error: 'No se pudo actualizar la tarea' });
  }
});

// Comentarios Tareas
app.post('/api/tareas/:id/comentarios', authenticateToken,async (req, res) => {
  try {
    const tareaId = Number(req.params.id);
    const texto = (req.body?.texto || '').trim();
    if (!Number.isInteger(tareaId) || !texto) {
      return res.status(400).json({ error: 'Datos inválidos' });
    }

    const [[u]] = await pool.query('SELECT nombre FROM usuarios WHERE id=? LIMIT 1', [req.user.id]);
    const nombre = u?.nombre || req.user.usuario || 'Usuario';

    const [r] = await pool.query(
      `INSERT INTO comentarios_tarea (tarea_id, usuario, texto, fecha_creado)
       VALUES (?,?,?,?)`,
      [tareaId, nombre, texto, getCDMXDateTime()]
    );

    const [row] = await pool.query(
      `SELECT id, usuario, texto,
              DATE_FORMAT(fecha_creado, '%Y-%m-%d') AS fecha
         FROM comentarios_tarea
        WHERE id = ? LIMIT 1`,
      [r.insertId]
    );
    res.status(201).json(row[0]);
  } catch (e) {
    console.error('POST /api/tareas/:id/comentarios ->', e);
    res.status(500).json({ error: 'No se pudo guardar el comentario' });
  }
});

// Eliminar tarea por id
app.delete('/api/tareas/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('DELETE FROM tareas WHERE id = ?', [id]);
    res.json({ ok:true });
  } catch (e) {
    console.error('DELETE /api/tareas error:', e);
    res.status(500).json({ ok: false, error: 'Error al eliminar la tarea' });
  }
});

/* =========================================================================================== */
// Logica para guardar Documentos
// Carpeta de subidas
const UPLOAD_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function slugifyArea(v) {
  return String(v || '')
    .normalize('NFKD').replace(/[^\w\s-]/g, '')
    .trim().toLowerCase().replace(/\s+/g, '_');
}

// storage dinámico: carpta por área

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      const areaSlug = await getAreaSlugFromReq(req);
      const dir = path.join(UPLOAD_DIR, areaSlug || 'otros');
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    } catch (e) {
      console.error('destination upload error ->', e);
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      cb(null, UPLOAD_DIR); // fallback seguro
    }
  },
  filename: (req, file, cb) => {
    const ext  = path.extname(file.originalname);
    const base = path.basename(file.originalname, ext).replace(/\s+/g, '_');
    cb(null, `${Date.now()}_${Math.random().toString(36).slice(2)}_${base}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10 MB, cambia el primer numero para ajustarlo 
});

//Obtener area del req consultando la tarea o el proyecto
async function getAreaSlugFromReq(req) {
  try {
    // si viene del formulario y NO está disabled
    if (req.body?.area_slug) return slugifyArea(req.body.area_slug);

    const tareaId    = Number(req.body?.tarea_id);
    const proyectoId = Number(req.body?.proyecto_id);

    if (Number.isInteger(tareaId)) {
      const [rows] = await pool.query(`
        SELECT COALESCE(p.area_legal, p.area) AS area
          FROM tareas t LEFT JOIN proyectos p ON p.id = t.id_relacion
         WHERE t.id = ? LIMIT 1
      `, [tareaId]);
      return slugifyArea(rows?.[0]?.area || 'otros');
    }

    if (Number.isInteger(proyectoId)) {
      const [rows] = await pool.query(`
        SELECT COALESCE(area_legal, area) AS area
          FROM proyectos WHERE id = ? LIMIT 1
      `, [proyectoId]);
      return slugifyArea(rows?.[0]?.area || 'otros');
    }

    return 'otros';
  } catch (e) {
    console.warn('getAreaSlugFromReq fallback:', e.code || e.message);
    return 'otros'; // ¡nunca propagamos error!
  }
}

app.post('/api/documentos', (req, res) => {
  upload.single('archivo')(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'El archivo excede el límite permitido (10  MB).' });
      }
      console.error('Multer error /api/documentos ->', err);
      return res.status(400).json({ error: 'Error procesando archivo: ' + (err.code || err.message) });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Archivo requerido (name="archivo")' });
      }

      const proyecto_id = req.body.proyecto_id ? Number(req.body.proyecto_id) : null;
      const tarea_id    = req.body.tarea_id ? Number(req.body.tarea_id) : null;
      if (!proyecto_id) {
        return res.status(400).json({ error: 'proyecto_id es requerido' });
      }

      // si el campo del form venía disabled, no se envía; resolvemos por servidor
      let areaSlug = req.body.area_slug ? slugifyArea(req.body.area_slug) : null;
      if (!areaSlug) areaSlug = await getAreaSlugFromReq(req);

      const { filename, originalname, mimetype, size } = req.file;
      const relPath = path.join(areaSlug, filename).replace(/\\/g, '/');

      // si estás usando la función nowCDMXMySQL(), añade la columna fecha_carga aquí
      const [result] = await pool.query(
        `INSERT INTO documentos
           (proyecto_id, tarea_id, area_slug, nombre_archivo, nombre_original, mime, peso_bytes, fecha_carga)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [proyecto_id, tarea_id, areaSlug, relPath, originalname, mimetype, size, getCDMXDateTime()]
      );

      return res.json({ ok: true, id: result.insertId });
    } catch (e) {
      console.error('POST /api/documentos ->', e);
      return res.status(500).json({ error: 'Error al guardar documento' });
    }
  });
});

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/api/documentos', async (req, res) => {
  try {
    const tareaId = req.query.tarea_id ? Number(req.query.tarea_id) : null;
    const area = req.query.area_slug ? req.query.area_slug.toString().trim() : '';

    const params = [];
    let where = '';

    // Prioridad: si llega tarea_id, filtramos por tarea
    if (Number.isInteger(tareaId)) {
      where = 'WHERE d.tarea_id = ?';
      params.push(tareaId);
    } else if (area) {
      where = 'WHERE d.area_slug = ?';
      params.push(slugifyArea(area));
    }

    const [rows] = await pool.query(`
      SELECT d.id, d.proyecto_id, d.tarea_id, d.area_slug,
          d.nombre_archivo, d.nombre_original, d.mime, d.peso_bytes,
          d.fecha_carga AS fecha_carga,
          DATE_FORMAT(d.fecha_carga, '%Y-%m-%d %H:%i:%s') AS fecha_carga_local,
          p.nom_proyectos                                      AS nom_proyecto,
          t.nom_tarea                                          AS nom_tarea
      FROM documentos d
      LEFT JOIN proyectos p ON p.id = d.proyecto_id
      LEFT JOIN tareas    t ON t.id = d.tarea_id
      
      ${where}
    ORDER BY d.fecha_carga DESC, d.id DESC
    `, params);

    res.json(rows);
  } catch (error) {
    console.error('GET /api/documentos ->', error);
    res.status(500).json({ error: 'Error al obtener documentos' });
  }
});

app.delete('/api/documentos/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT nombre_archivo FROM documentos WHERE id = ?`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' });

    const filePath = path.join(UPLOAD_DIR, rows[0].nombre_archivo);
    await pool.query(`DELETE FROM documentos WHERE id = ?`, [req.params.id]);
    fs.promises.unlink(filePath).catch(()=>{});
    res.json({ ok:true });
  } catch (error) {
    console.error('DELETE /api/documentos/:id', error);
    res.status(500).json({ error:'Error al borrar' });
  }
});

/* ======================================================================== */
// Apartado de REPORTES por áreas (proyectos y sus tareas)
app.get('/api/reportes/tareas', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        p.area_legal AS area,
        p.id AS proyecto_id,
        p.nom_proyectos AS proyecto,
        p.estado AS estado,
        p.prioridad AS prioridad,
        t.id AS tarea_id,
        t.nom_tarea AS tarea,
        t.estatus_tarea AS estatus,
        t.fe_termino_tareas AS vencimiento,
        t.colaborador_asignado AS responsable,
        t.horas_invertidas AS horas
      FROM proyectos p
      LEFT JOIN tareas t ON t.id_relacion = p.id
      ORDER BY p.area_legal, p.id, t.fe_termino_tareas, t.id
      `);
      res.json(rows);
  } catch (error) {
    console.error('GET /api/reportes/tareas ->', error);
    res.status(500).json({ error: error.code || error.message || 'No se pudo generar el reporte' });
  }
});