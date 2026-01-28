(() => {
    const api = (typeof fetchJSON === 'function')
    ? fetchJSON
    : async (url, opts = {}) => {
        const res = await fetch(url, {
            headers: { 'Content-Type' : 'application/json', ...(opts.headers || {}) },
            ...opts
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
        return data;
    };

const state = { usuarios: [] };
let tbody, modal, form, btnNuevo, btnCancel;

function escapeHtml(s){
    return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

function render () {
    if (!state.usuarios.length) {
        tbody.innerHTML = `<tr><td colspan="4" class="muted">Sin usuarios.</td></tr>`;
        return;
    }

    tbody.innerHTML = state.usuarios.map(u => {
        const activo = (u.estado || '').toLowerCase() === 'activo';
    return `
      <tr data-id="${u.id}">
        <td>${escapeHtml(u.nombre || '—')}</td>
        <td>${escapeHtml(u.usuario || '—')}</td>
        <td>
          <span class="pill ${activo ? 'ok' : 'muted'}">${activo ? 'Activo' : 'Inactivo'}</span>
        </td>
        <td>
          <div class="actions">
            <button class="btn-sm btn-plain" data-action="toggle" data-id="${u.id}" data-estado="${activo ? 'activo':'inactivo'}">
              ${activo ? 'Desactivar' : 'Activar'}
            </button>
            <button class="btn-sm btn-danger" data-action="delete" data-id="${u.id}">Eliminar</button>
          </div>
        </td>
      </tr>`;
    }).join('');
}


async function cargarUsuarios() {
    try {
        state.usuarios = await api('/api/usuarios');
        render();
    } catch (e) {
        console.error('Error cargando usuarios:', e);
        tbody.innerHTML = `<tr><td colspan="4" class="muted">No se pudieron cargar los usuarios.</td></tr>`;
    }
}

async function toggleEstado(id, estadoActual) {
    const nuevo = estadoActual === 'activo' ? 'inactivo' : 'activo';
    const nombre = state.usuarios.find(x => x.id === id)?.nombre || 'el usuario';
    if (!confirm(`¿Seguro que deseas marcar ${nombre} como "${cap(nuevo)}"?`)) return;

    try {
        await api(`/api/usuarios/${id}/estado`, {
            method: 'PATCH',
            body: JSON.stringify({ estado: nuevo })
        });
        // actualizar en memoria y re-renderizada
        const u = state.usuarios.find(x => x.id === id);
        if (u) u.estado = nuevo;
        render();
    } catch (e) {
        alert('No se pudo cambiar el estado');
        console.error(e);
    }
}

async function eliminarUsuarios(id) {
    const u = state.usuarios.find(x => x.id === id);
    const nombre = u?.nombre || 'el usuario';
    if (!confirm(`Vas a eliminar a "${nombre}". Esta acción no se puede deshacer.\n\n¿Deseas continuar?`)) return;

    try {
        await api(`/api/usuarios/${id}`, { method: 'DELETE' });
        state.usuarios = state.usuarios.filter(x => x.id !== id);
        render();
    } catch (e) {
        alert('No se pudo eliminar el usuario');
        console.error(e);        
    }
}

/* =================== Crear Usuario ================= */
function openModal(){ modal.classList.add('show'); form.reset(); document.getElementById('u-estado').value='activo'; }
function closeModal(){ modal.classList.remove('show'); }

async function crearUsuario(ev) {
    ev.preventDefault();
    const payload = {
        nombre:         document.getElementById('u-nombre').value.trim(),
        usuario:        document.getElementById('u-usuario').value.trim(),
        contrasena :    document.getElementById('u-pass').value, 
        estado:         document.getElementById('u-estado').value
    };
    if (!payload.nombre || !payload.usuario || !payload.contrasena) {
        return alert('Completa nombre, usuario y contraseña.');
    }

    try {
        const nuevo = await api('/api/usuarios', { method: 'POST', body: JSON.stringify(payload) });
        state.usuarios.unshift(nuevo);
        render();
        closeModal();
    } catch (e) {
        alert(e.message || 'No se pudo crear el usuario');
        console.error(e);
    }
}

/* =============== init para el cargado SPA ============== */
    window.initUsuarios = function initUsuarios(){
        tbody = document.getElementById('usuarios-tbody');
        modal = document.getElementById('modal-user');
        form = document.getElementById('form-user');
        btnNuevo = document.getElementById('btn-nuevo');
        btnCancel = document.getElementById('btn-cancel');

        btnNuevo?.addEventListener('click', openModal);
        btnCancel?.addEventListener('click', closeModal);
        form?.addEventListener('submit', crearUsuario);

        document.addEventListener('click', (ev) => {
            const btn = ev.target.closest('[data-action]');
            if (!btn) return;
            const id = Number(btn.dataset.id);
            if (!Number.isInteger(id)) return;
            const action = btn.dataset.action;
            if (action === 'toggle') toggleEstado(id, btn.dataset.estado);
            if (action === 'delete') eliminarUsuarios(id);
        }, { passive:true });

        cargarUsuarios();
    };
})();
