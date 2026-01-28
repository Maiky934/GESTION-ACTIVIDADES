document.addEventListener('DOMContentLoaded', async () => {
    // Verificar autenticación y rol
    try {
        const response = await fetch('/verify-token', { credentials: 'include' }); 
        if (!response.ok) throw new Error('No autorizado');
        const data = await response.json();

        // Guardar usuario en memoria global 
        window.currentUser = data.user; // { id, usuario, rol, nombre }

        const linkCfg = document.getElementById('link-config');
        if (linkCfg && window.currentUser?.rol !== 'admin') {
            linkCfg.style.display = 'none';
            linkCfg.removeAttribute('onclick');
        }

    } catch (error) {
        alert('No autorizado. Por favor, inicia sesión.');
        window.location.href = '/index.html';
        return;
    }
});


// === Etiquetas legibles para las diferentes áreas
window.AREA_LABELS = {
    conta_diversa: "Contabilidad diversa",
    contratos: "Contratos",
    ges_tramites: "Gestión y Trámites",
    IMPI: "IMPI",
    INVEA: "INVEA",
    mon_normativo: "Monitoreo Normativo",
    REPUVE: "REPUVE",
    PROFECO: "PROFECO",
    pro_civil: "Protección Civil",
    SEMOVI: "SEMOVI",
    TIC: "TIC",
    vinc_pro_especiales: "Vinculación y Proyectos especiales",
};

window.areaLabel = function areaLabel(code) {
    if (!code) return "—";
    if (AREA_LABELS[code]) return AREA_LABELS[code];
    return String(code)
        .replace(/_/g, " ")
        .toLocaleLowerCase()
        .replace(/\b\w/g, c => c.toUpperCase());
};

function loadContent(file, element = null) {

    if (file === 'usuarios.html' && window.currentUser?.rol !== 'admin') {
        const main = document.getElementById("main-content");
        main.innerHTML = `<p style="color:#b91c1c;font-weight:600;">Acceso denegado. Solo administradores.</p>`;
        return;
    }

    const main = document.getElementById("main-content");
    
    fetch(file)
        .then(res => {
            if (!res.ok) throw new Error(`No se pudo cargar ${file}`);
            return res.text();
    })
    .then(html => {
        main.innerHTML = html;

        if (element) {
            document.querySelectorAll(".menu a").forEach(a => a.classList.remove("active"));
            element.classList.add("active");
        }

        // Carga de los scripts relacionado dinámicamente
        const scriptName = file.replace('.html', '.js');
        const existing = document.querySelector(`script[src="${scriptName}"]`);
        if (existing) existing.remove();

        const script = document.createElement('script');
        script.src = scriptName;
        script.defer = true;
        script.onload = () => {
            const baseFile = file.split('?')[0];
            const query = file.includes('?') ? file.split('?')[1] : '';
            const qs = new URLSearchParams(query);
            const routeId = qs.get('id') || null;
            

            window.__pageParams = { id: routeId };

            if (baseFile === 'dashboard.html' && typeof initDashboard === 'function') {
                initDashboard();
            }
            if (baseFile === 'proyectos.html' && typeof initProyectos === 'function') {
                initProyectos();
            }
            if (baseFile === 'tareas.html' && typeof initTareas === 'function') {
                initTareas();
            }
            if (baseFile === 'form_TareaNueva.html' && typeof initFormNuevaTarea === 'function') {
                initFormNuevaTarea();
            }
            if (baseFile === 'detalle_Proyecto.html' && typeof initDetalleProyecto === 'function') {
                initDetalleProyecto();
            }
            if (baseFile === 'detalle_Tarea.html' && typeof initDetalleTarea === 'function' ) {
                initDetalleTarea();
            }
            if (baseFile === 'reportes.html' ) {
                initReportes(); 
            }
            if (baseFile === 'usuarios.html' && typeof initUsuarios === 'function') {
                initUsuarios();
            }
        };
        document.body.appendChild(script);
        console.log('Script cargado:', scriptName);

        // Lógica para mostrar el valor del porcentaje
        const slider = main.querySelector("#avanceTarea");
        const label = main.querySelector("#avanceLabel");

        if (slider && label) {
            slider.addEventListener("input", () => {
                label.textContent = `Porcentaje de Avance (${slider.value}%)`;
            });
        }
    })
    .catch(err => {
        main.innerHTML = `<p style="color:red;">Error: ${err.message}</p>`;
    });
}

window.addEventListener("DOMContentLoaded", () => {
    loadContent("dashboard.html");
});