window.initDashboard = initDashboard;

async function initDashboard() {
    try {
        const [proyectos, tareas, usuarios]  = await Promise.all([
            fetchJSON('/api/proyectos'),
            fetchJSON('/api/tareas'),
            fetchJSON('/api/usuarios').catch(() => [])
        ]);

        // --- Cabecera ---
        const activos = proyectos.filter(p => (p.estado || '').toLowerCase() !== 'finalizado');
        const finalizado = proyectos.filter(p => (p.estado || '').toLowerCase() === 'finalizado');

        const areas = new Set(
            activos
                .map(p => p.area_legal || p.area || p.areaLegal)
                .filter(Boolean)
        );

        const hoy = startOfDay(new Date());
        const en7 = addDays(hoy, 7);

        // const tareasActivas = tareas.filter(t => (t.estatus_tareas || '').toLowerCase() !== 'finalizado');
        const tareasActivas = tareas.filter(t => (t.estatus_tarea || '').toLowerCase() !== 'finalizado');
        const porVencer = tareasActivas.filter(t => {
            const d = parseYMD(t.fe_termino_tareas || t.fecha_termino || t.deadline);
            return d && d >= hoy && d <= en7;
        });

            // ---- Colaboradores (desde /api/usuarios) ---
            const hace30 = addDays(hoy, -30);
            const usuariosActivos = usuarios.filter(u => (u.estado || '').toLowerCase() === 'activo');
            const usuariosNuevos30d = usuariosActivos.filter(u => {
                const d = parseYMD(u.creado_en);
                return d && d >= hace30;
            });

            setText('areas-activas', areas.size);
            setText('proyectos-activos', activos.length);
            setText('proyectos-finalizados', `${finalizado.length} finalizados`);
            setText('tareas-vencer', porVencer.length);
            setText('colaboradores', usuariosActivos.length);
            setText('colaboradores-nuevos', `${usuariosNuevos30d.length} nuevos (30d)`);

            const byId = (id) => document.getElementById(id);
            
            // --- Resumen Proyectos (solo el Top 10 se muestra primero en orden de prioridad, luego en orden de actividad)
            const horasPorProyecto = groupSum(tareas, t => t.id_relacion, t => +t.horas_invertidas || 0);

            const tbodyProy = byId('tabla-proyectos');
            tbodyProy.innerHTML = '';

            const priorityRank = { alta: 1, media: 2, baja: 3};

            // ordenar por prioridad y desempatar por nombre
            const activosOrdenados = activos.slice().sort((a, b) => {
                const ra = priorityRank[(a.prioridad || '').toLowerCase()] ?? 99;
                const rb = priorityRank[(b.prioridad || '').toLowerCase()] ?? 99;
                if (ra !== rb) return ra - rb;
                return (a.nom_proyectos || a.nom_proyecto || '')
                        .localeCompare(b.nom_proyectos || b.nom_proyecto || '');
            });

            activosOrdenados
                .slice(0,10)
                .forEach(p => {
                    const id    = p.id;
                    const horas = horasPorProyecto.get(id) || 0;
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                    <td>${esc(window.areaLabel ? window.areaLabel(p.area_legal || p.area) : (p.area_legal || p.area || '─'))}</td>
                    <td><a href="#" class="link-proyecto" data-id="${id}">
                        ${esc(p.nom_proyectos || p.nom_proyecto || `Proyecto ${id}`)}
                    </a></td>
                    <td>${badgePrioridad(p.prioridad)}</td>
                    `;
                    tbodyProy.appendChild(tr);
                });

            // enlaces a detalle de proyecto
            tbodyProy.querySelectorAll('.link-proyecto').forEach(a => {
            a.addEventListener('click', e => {
                e.preventDefault();
                const id = a.dataset.id;
                if (typeof loadContent === 'function') loadContent(`detalle_Proyecto.html?id=${id}`);
            });
            });

              // --- Resumen de Tareas (solo el top 10 activas) ---
              const tbodyT = byId('tabla-tareas');
              tbodyT.innerHTML = '';
              tareasActivas
                .slice()
                .sort((a, b) => {
                    const da = parseYMD(a.fe_termino_tareas || a.fecha_termino) || hoy;
                    const db = parseYMD(b.fe_termino_tareas || b.fecha_termino) || hoy;
                    return +da - +db;
                })
                .slice(0, 10)
                .forEach(t => {
                    const id = t.id;
                    const estado = (t.estatus_tarea || 'en_proceso').toLowerCase();

                    const pr = proyectos.find(p => String(p.id) === String(t.id_relacion));
                    const nombreProyecto = t.nom_proyecto || pr?.nom_proyectos || pr?.nom_proyecto || '─';

                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td><a href="#" class="link-tarea" data-id="${id}">
                                ${esc(t.nom_tarea || t.titulo || `Tarea ${id}`)}
                            </a>
                        </td>
                        <td>${esc(nombreProyecto)}</td>  <!--  nueva columna Proyecto -->
                        <td><span class="chip chip--${estado}">${prettyEstado(estado)}</span></td>
                        `;
                        tbodyT.appendChild(tr);
                    });

            tbodyT.querySelectorAll('.link-tarea').forEach(a => {
                a.addEventListener('click', e => {
                    e.preventDefault();
                    const id = a.dataset.id;
                    if (typeof loadContent === 'function') loadContent(`detalle_Tarea.html?id=${id}`);
                });
            });

            // --- Vencimientos próximos (7 dias) ---
            const tbodyV = byId('tabla-vencimientos');
            tbodyV.innerHTML = '';
            porVencer
                .slice()
                .sort((a, b) => {
                    const da = parseYMD(a.fe_termino_tareas || a.fecha_termino);
                    const db = parseYMD(b.fe_termino_tareas || b.fecha_termino);
                    return +da - +db;
                })
                .forEach(t => {
                    const pr = proyectos.find(p => String(p.id) === String(t.id_relacion));
                    const fecha = parseYMD(t.fe_termino_tareas || t.fecha_termino);
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td><a href="#" class="link-tarea" data-id="${t.id}">${esc(t.nom_tarea || t.titulo || `Tarea ${t.id}`)}</a></td>
                        <td>${esc(pr?.nom_proyectos || pr?.nom_proyecto || '─')}</td>
                        <td>${fmtDate(fecha)}</td>
                        <td>${esc(getColaborador(t) || '─')}</td>
                    `;
                    tbodyV.appendChild(tr);
                });

            tbodyV.querySelectorAll('.link-tarea').forEach(a => {
                a.addEventListener('click', e => {
                    e.preventDefault();
                    const id = a.dataset.id;
                    if (typeof loadContent === 'function') loadContent(`detalle_Tarea.html?id=${id}`);
                });
            });

    } catch (error) {
        console.error('Dashboard error:', error);
    }
}

/* ------ Funciones ------ */
async function fetchJSON(url) {
    const r = await fetch(url, { credentials: 'include' });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
}

function setText(id, v) {
    const  el = document.getElementById(id);
    if (el) el.textContent = v;
}
function esc(s) {
    return (s ?? '').toString().replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;', '"':'&#39;'}[m]));
}

function startOfDay(d){
    const x = new Date(d);
    x.setHours(0,0,0,0);
    return x;
}
function addDays(d,n) {
    const x =new Date(d);
    x.setDate(x.getDate()+n);
    return x;
}
function parseYMD(s){
    if(!s) return null;
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if(m) return new Date(+m[1], +m[2]-1, +m[3]);
    const d = new Date(s);
    return isNaN(d)? null : startOfDay(d);
}
function fmtDate(d) {
    if(!d) return '─';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth()+1).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()}`;
}

function groupSum(arr, keyFn, valFn) {
    const m = new Map();
    for(const it of arr){
        const k = keyFn(it);
        if(k == null) continue;
        m.set(k, (m.get(k)||0) + (valFn(it)||0));
    }
    return m;
}
function groupAvg(arr, keyFn, valFn){
    const sum = new Map(), cnt = new Map();
    for(const it of arr){
        const k = keyFn(it);
        if(k == null) continue;
        sum.set(k, (sum.get(k)||0) + (valFn(it)||0));
        cnt.set(k, (cnt.get(k)||0) + 1);
    }
    const out = new Map();
    for(const [k, s] of sum) out.set(k, s / cnt.get(k));
    return out;
}
function prettyEstado(s){
    const map = {
        'en_proceso':'En proceso', 'en_revision':'En revision', 'finalizado':'Finalizado', 'pendiente':'Pendiente'
    };
    return map[s] || (s?.charAt(0).toUpperCase()+s?.slice(1) || '─');
}
function badgePrioridad(p){
    const raw = (p ?? '').toString().trim();
    const txt = raw.toLowerCase();
    let nivel = 'neutral';
    if (txt === 'alta') nivel = 'alta';
    else if (txt === 'media') nivel = 'media';
    else if (txt === 'baja') nivel = 'baja';

    const label = raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : '─';

    return `<span class="chip chip--prioridad chip--p-${nivel}">${esc(label)}</span>`;
}

function getColaborador(t) {
    return (t.colaborador_asignado ?? t.colaborador ?? t.responsable ?? t.asignado ?? '')
      .toString()
      .trim();
}

// Boton de salida 
async function doLogout() {
    try {
      await fetch('/logout', { method: 'POST', credentials: 'include' });
    } catch (_) {}
  
    // limpia almacenamiento
    try { sessionStorage.clear(); localStorage.clear(); } catch (_) {}
  
    // redirige al index en la raíz del sitio
    window.location.replace('/index.html'); // o simplemente: window.location.replace('/');
  }
  
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('#btn-salir');
    if (btn) doLogout();
});