(async function () {
    const tbody = document.getElementById('tabla-documentos-listado');
    const input = document.getElementById('buscar-doc');

    const tipoBadge = (mime) => {
        const t = (mime || '').toLowerCase();
        if (t.includes('pdf')) return '<span class="chip chip--pdf" title="Archivo PDF">PDF</span>';
        if (t.includes('word') || t.includes('msword') || t.includes('officedocument.wordprocessingml.document')) 
                               return '<span class="chip chip--word" title="Documentos de Word">Word</span>';
        if (t.includes('excel') || t.includes('spreadsheet')) 
                               return '<span class="chip chip--excel" title="Hoja de cálculo">Excel</span>';
        return '<span class="chip">Archivo</span>';
    };

    // Normaliza strings de fecha: sioporta "YYYY-MM-DD HH:MM:SS" o ISO
    const parseDate = (s) => {
        if (!s) return null;
        const str = typeof s === 'string' ? s.replace(' ', 'T') : s;
        const d = new Date(str);
        return isNaN(d) ? null : d;
    };

    const fmtFecha = (preferida, alternativa) => {
        const d = parseDate(preferida) || parseDate(alternativa);
        return d ? d.toLocaleDateString('es-MX') : '—';
    };

    // Mantiene los '/' de subcarpeta: codifica solo cada segmento
    const safeHref = (relativePath = '') =>
        '/uploads/' + String(relativePath).split('/').map(encodeURIComponent).join('/');

    // Obtiene el nombre visible evitando "undifined"
    const visibleName = (d) => {
        return (
            d.nombre_original ||
            d.nom_original ||
            d.nombre || 
            (d.nombre_archivo ? String(d.nombre_archivo).split('/').pop() : '(sin nombre)')
        );
    };

    async function cargar() {
        try {
            const res = await fetch('/api/documentos', { credentials: 'include' });
            let data;
            try { data = await res.json(); } catch { data = null; }

            if (!res.ok || !Array.isArray(data)) {
                console.error('API /api/documentos fallo:', res.status, data);
                tbody.innerHTML = '<tr><td colspan="5">No se pudieron cargar los documentos.</td></tr>';
                return;
            }

            const q = (input?.value || '').toLowerCase();
            const filtrados = data.filter((d) => {
                const nombre = visibleName(d).toLowerCase();
                const proyecto = (d.nom_proyecto || d.nom_proyectos || '').toLowerCase();
                return !q || nombre.includes(q) || proyecto.includes(q);
            });

            tbody.innerHTML = '';
            if (!filtrados.length) {
                tbody.innerHTML = '<tr><td colspan="5">No hay documentos.</td></tr>';
                return;
            }

            filtrados.forEach((d) => {
                const href = safeHref(d.nombre_archivo || '');
                const nombre = visibleName(d);
                const fechaStr = fmtFecha(d.fecha_carga_iso, d.fecha_carga);

                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><a href="${href}" class="link-doc" title="${nombre}" target="_blank" rel="noopener">${nombre}</a></td>
                    <td>${tipoBadge(d.mime)}</td>
                    <td>${d.nom_proyecto || d.nom_proyectos || '—'}</td>
                    <td>${fechaStr}</td>
                    <td>
                    <a href="${href}" class="btn btn--link" target="_blank" rel="noopener">Ver</a>
                    <button class="btn btn--danger" data-del="${d.id}">Eliminar</button>
                    </td>
                `;
                tbody.appendChild(tr);
            });

            // Eliminar
            tbody.querySelectorAll('button[data-del]').forEach((btn) => {
                btn.onclick = async () => {
                    if (!confirm('¿Eliminar documento?')) return;
                    const id = btn.getAttribute('data-del');
                    const r = await fetch(`/api/documentos/${id}`, {
                        method: 'DELETE',
                        credentials: 'include',
                    });
                    if (r.ok) cargar();
                };
            });
        } catch (error) {
            console.error('cargar()', error);
            tbody.innerHTML =
            '<tr><td colspan="5">Error de red al cargar documentos.</td></tr>';
        }
    }

    input?.addEventListener('input', cargar);
    cargar();
})();
