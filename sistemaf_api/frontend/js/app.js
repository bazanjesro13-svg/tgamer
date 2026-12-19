// Estado Global de la Aplicación
const appState = {
    productos: [],
    clientes: [],
    empleados: [],
    facturas: [],
    distritos: [],
    usuarios: [],
    detalles: []
};

// Items de la factura actualmente en edición/creación
let currentFacturaItems = [];

// API Configuration
const API_BASE_URL = '';

// API Helper Function
async function apiCall(endpoint, options = {}) {
    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(Auth.getToken() ? { 'Authorization': `Bearer ${Auth.getToken()}` } : {}),
                ...options.headers
            }
        });

        if (response.status === 401) {
            Auth.logout();
            const e = new Error('No autenticado');
            e.handled = true;
            throw e;
        }
        if (response.status === 403) {
            showToast('error', 'Sin permiso', 'Tu rol no permite realizar esta acción');
            const e = new Error('Forbidden');
            e.handled = true;
            throw e;
        }
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        // Manejar respuestas sin cuerpo (por ejemplo, DELETE 204 No Content)
        const text = await response.text();
        if (!text) {
            return null;
        }

        try {
            return JSON.parse(text);
        } catch (parseError) {
            console.warn('No se pudo parsear JSON de la respuesta:', parseError);
            return null;
        }
    } catch (error) {
        console.error('API Error:', error);
        if (!error.handled) {
            showToast('error', 'Error de Conexión', 'No se pudo conectar con el servidor');
        }
        throw error;
    }
}


// Inicializar La Aplicación
document.addEventListener('DOMContentLoaded', () => {
    initializeNavigation();
    initializeModals();
    initializeButtons();
    updateStats();
    // Login: solo carga datos cuando hay sesión válida
    Auth.init(() => {
        switchSection('dashboard');
        document.querySelectorAll('.nav-item').forEach(n =>
            n.classList.toggle('active', n.dataset.section === 'dashboard'));
        loadData();
    });
});

// Toast Notification System
function showToast(type, title, message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icon = type === 'success'
        ? '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18 6L6 18M6 6L18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    toast.innerHTML = `
        <div class="toast-icon">${icon}</div>
        <div class="toast-content">
            <div class="toast-title">${title}</div>
            <div class="toast-message">${message}</div>
        </div>
    `;

    container.appendChild(toast);

    // Auto remove
    setTimeout(() => {
        toast.style.animation = 'slideInRight 0.3s reverse forwards';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// Navegación entre secciones
function initializeNavigation() {
    const navItems = document.querySelectorAll('.nav-item');

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const section = item.dataset.section;
            switchSection(section);

            // Update active nav item
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');
        });
    });
}

function switchSection(section) {
    // Hide all sections
    document.querySelectorAll('.content-section').forEach(sec => {
        sec.classList.remove('active');
    });

    // Show selected section
    const activeSection = document.getElementById(`${section}-section`);
    if (activeSection) {
        activeSection.classList.add('active');
    }

    // Update page title
    const titles = {
        'dashboard': 'Dashboard',
        'productos': 'Gestión de Productos',
        'clientes': 'Gestión de Clientes',
        'empleados': 'Gestión de Empleados',
        'facturas': 'Gestión de Facturas',
        'distritos': 'Gestión de Distritos',
        'usuarios': 'Gestión de Usuarios'
    };

    const subtitles = {
        'dashboard': 'Gestión integral del sistema de facturación',
        'productos': 'Administra el inventario de productos',
        'clientes': 'Gestiona la base de datos de clientes',
        'empleados': 'Administra los empleados del sistema',
        'facturas': 'Registro y gestión de facturas',
        'distritos': 'Gestiona las zonas y distritos',
        'usuarios': 'Administra los usuarios del sistema'
    };

    document.getElementById('page-title').textContent = titles[section] || section;
    document.getElementById('page-subtitle').textContent = subtitles[section] || '';
}

// Modal Management
function initializeModals() {
    const modalOverlay = document.getElementById('modal-overlay');
    const modalClose = document.getElementById('modal-close');

    modalClose.addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) {
            closeModal();
        }
    });
}

function openModal(title, content) {
    const modalOverlay = document.getElementById('modal-overlay');
    const modalTitle = document.getElementById('modal-title');
    const modalBody = document.getElementById('modal-body');

    modalTitle.textContent = title;
    modalBody.innerHTML = content;
    modalOverlay.classList.add('active');
}

function closeModal() {
    const modalOverlay = document.getElementById('modal-overlay');
    modalOverlay.classList.remove('active');
}

function enhanceFormUI(form) {
    if (!form) return;

    const groups = form.querySelectorAll('.form-group');
    groups.forEach(group => {
        const field = group.querySelector('.form-input, .form-select, .form-textarea');
        const label = group.querySelector('.form-label');
        if (!field || !label) return;

        if (field.value) {
            group.classList.add('filled');
        }

        field.addEventListener('focus', () => {
            group.classList.add('focused', 'filled');
        });

        field.addEventListener('blur', () => {
            group.classList.remove('focused');
            if (!field.value) {
                group.classList.remove('filled');
            }
        });
    });
}

// Confirm Modal Logic
let confirmCallback = null;

function openConfirmModal(message, callback) {
    const modal = document.getElementById('confirm-modal');
    const msg = document.getElementById('confirm-message');
    const btnYes = document.getElementById('confirm-btn-yes');

    msg.textContent = message;
    confirmCallback = callback;

    // Remove old listeners to avoid duplicates if any
    const newBtn = btnYes.cloneNode(true);
    btnYes.parentNode.replaceChild(newBtn, btnYes);

    newBtn.addEventListener('click', () => {
        if (confirmCallback) confirmCallback();
        closeConfirmModal();
    });

    modal.classList.add('active');
}

function closeConfirmModal() {
    const modal = document.getElementById('confirm-modal');
    modal.classList.remove('active');
    confirmCallback = null;
}

// Initialize Add Buttons
function initializeButtons() {
    document.getElementById('btn-add-producto').addEventListener('click', () => showProductoForm());
    document.getElementById('btn-add-cliente').addEventListener('click', () => showClienteForm());
    document.getElementById('btn-add-empleado').addEventListener('click', () => showEmpleadoForm());
    document.getElementById('btn-add-factura').addEventListener('click', () => showFacturaForm());
    document.getElementById('btn-add-distrito').addEventListener('click', () => showDistritoForm());
    document.getElementById('btn-add-usuario').addEventListener('click', () => showUsuarioForm());

    // Search Listeners
    setupSearch('search-productos', 'productos', (item, term) =>
        item.nombrep.toLowerCase().includes(term) || item.codigop.toString().includes(term));

    setupSearch('search-clientes', 'clientes', (item, term) =>
        item.nombrec.toLowerCase().includes(term) || item.apellidoc.toLowerCase().includes(term));

    setupSearch('search-empleados', 'empleados', (item, term) =>
        item.nombree.toLowerCase().includes(term) || item.apellidoe.toLowerCase().includes(term));

    setupSearch('search-facturas', 'facturas', (item, term) => {
        const codigof = item.codigof != null ? item.codigof.toString() : '';
        const clienteNombre = item.cliente ? `${item.cliente.nombrec || ''} ${item.cliente.apellidoc || ''}`.toLowerCase() : '';
        return codigof.includes(term) || clienteNombre.includes(term);
    });
}

function setupSearch(inputId, stateKey, filterFn) {
    const input = document.getElementById(inputId);
    if (!input) return;

    input.addEventListener('input', (e) => {
        const term = e.target.value.toLowerCase();
        const allData = appState[stateKey]; // This assumes appState keeps full list
        // Note: appState is modified by filtering? No, we should keep original data.
        // Better strategy: Store original data in appState and filter on render?
        // OR: Just filter the currently displayed list. 
        // Let's modify appState to store 'all' and 'filtered' or just filter in render.
        // Simplest: pass filter term to render functions.
        renderWithFilter(stateKey, term, filterFn);
    });
}

function renderWithFilter(stateKey, term, filterFn) {
    const data = appState[stateKey];
    const filtered = term ? data.filter(item => filterFn(item, term)) : data;

    switch (stateKey) {
        case 'productos': renderProductos(filtered); break;
        case 'clientes': renderClientes(filtered); break;
        case 'empleados': renderEmpleados(filtered); break;
        case 'facturas': renderFacturas(filtered); break;
    }
}

// FORMULARIO DE PRODUCTO
function showProductoForm(producto = null) {
    const isEdit = producto !== null;
    const codigoField = isEdit ? `
                <div class="form-group">
                    <label class="form-label">Código</label>
                    <div class="input-shell">
                        <input type="text" class="form-input" value="${producto?.codigop || ''}" readonly disabled>
                    </div>
                </div>
    ` : '';

    const formHTML = `
        <form class="form" id="form-producto">
            <div class="form-row">
                ${codigoField}
                <div class="form-group">
                    <label class="form-label">Nombre del Producto <span class="required">*</span></label>
                    <div class="input-shell">
                        <input type="text" class="form-input" id="nombrep" name="nombrep" 
                               value="${producto?.nombrep || ''}" maxlength="45" required>
                    </div>
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Precio <span class="required">*</span></label>
                    <div class="input-shell">
                        <input type="number" class="form-input" id="precio" name="precio" 
                               value="${producto?.precio || ''}" step="0.01" min="0" required>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Stock <span class="required">*</span></label>
                    <div class="input-shell">
                        <input type="number" class="form-input" id="stock" name="stock" 
                               value="${producto?.stock || ''}" min="0" required>
                    </div>
                </div>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
                <button type="submit" class="btn btn-success">
                    ${isEdit ? 'Actualizar' : 'Guardar'} Producto
                </button>
            </div>
        </form>
    `;

    openModal(isEdit ? 'Editar Producto' : 'Nuevo Producto', formHTML);

    const form = document.getElementById('form-producto');
    enhanceFormUI(form);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        if (isEdit) {
            updateProducto({ ...data, codigop: producto.codigop });
        } else {
            createProducto(data);
        }
    });
}

// FORMULARIO DE CLIENTE
function showClienteForm(cliente = null) {
    const isEdit = cliente !== null;
    const distritosOptions = appState.distritos.map(d =>
        `<option value="${d.codigod}" ${cliente?.distrito?.codigod == d.codigod ? 'selected' : ''}>
            ${d.nombred}
        </option>`
    ).join('');

    const formHTML = `
        <form class="form" id="form-cliente">
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Nombre <span class="required">*</span></label>
                    <div class="input-shell">
                        <input type="text" class="form-input" id="nombrec" name="nombrec" 
                               value="${cliente?.nombrec || ''}" maxlength="45" required>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Apellido <span class="required">*</span></label>
                    <div class="input-shell">
                        <input type="text" class="form-input" id="apellidoc" name="apellidoc" 
                               value="${cliente?.apellidoc || ''}" maxlength="45" required>
                    </div>
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Dirección</label>
                    <div class="input-shell">
                        <input type="text" class="form-input" id="direccion" name="direccion" 
                               value="${cliente?.direccion || ''}" maxlength="45">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Teléfono</label>
                    <div class="input-shell">
                        <input type="tel" class="form-input" id="telefono" name="telefono" 
                               value="${cliente?.telefono || ''}" maxlength="11">
                    </div>
                </div>
            </div>
            <div class="form-group">
                <label class="form-label">Distrito <span class="required">*</span></label>
                <div class="input-shell select-shell">
                    <select class="form-select" id="distrito_codigod" name="distrito_codigod" required>
                        <option value="">Seleccione un distrito</option>
                        ${distritosOptions}
                    </select>
                </div>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
                <button type="submit" class="btn btn-success">
                    ${isEdit ? 'Actualizar' : 'Guardar'} Cliente
                </button>
            </div>
        </form>
    `;

    openModal(isEdit ? 'Editar Cliente' : 'Nuevo Cliente', formHTML);

    const form = document.getElementById('form-cliente');
    enhanceFormUI(form);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        if (isEdit) {
            data.codigoc = cliente.codigoc;
            updateCliente(data);
        } else {
            createCliente(data);
        }
    });
}

// FORMULARIO DE EMPLEADO
function showEmpleadoForm(empleado = null) {
    const isEdit = empleado !== null;
    const distritosOptions = appState.distritos.map(d =>
        `<option value="${d.codigod}" ${empleado?.distrito?.codigod == d.codigod ? 'selected' : ''}>
            ${d.nombred}
        </option>`
    ).join('');

    const formHTML = `
        <form class="form" id="form-empleado">
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Nombre <span class="required">*</span></label>
                    <div class="input-shell">
                        <input type="text" class="form-input" id="nombree" name="nombree" 
                               value="${empleado?.nombree || ''}" maxlength="45" required>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Apellido <span class="required">*</span></label>
                    <div class="input-shell">
                        <input type="text" class="form-input" id="apellidoe" name="apellidoe" 
                               value="${empleado?.apellidoe || ''}" maxlength="45" required>
                    </div>
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Dirección</label>
                    <div class="input-shell">
                        <input type="text" class="form-input" id="direccione" name="direccione" 
                               value="${empleado?.direccione || ''}" maxlength="45">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Teléfono</label>
                    <div class="input-shell">
                        <input type="tel" class="form-input" id="telefono" name="telefono" 
                               value="${empleado?.telefono || ''}" maxlength="11">
                    </div>
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Fecha de Nacimiento</label>
                    <div class="input-shell">
                        <input type="date" class="form-input" id="fechan" name="fechan" 
                               value="${empleado?.fechan || ''}">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Distrito <span class="required">*</span></label>
                    <div class="input-shell select-shell">
                        <select class="form-select" id="distrito_codigod" name="distrito_codigod" required>
                            <option value="">Seleccione un distrito</option>
                            ${distritosOptions}
                        </select>
                    </div>
                </div>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
                <button type="submit" class="btn btn-success">
                    ${isEdit ? 'Actualizar' : 'Guardar'} Empleado
                </button>
            </div>
        </form>
    `;

    openModal(isEdit ? 'Editar Empleado' : 'Nuevo Empleado', formHTML);

    const form = document.getElementById('form-empleado');
    enhanceFormUI(form);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        if (isEdit) {
            data.codigoe = empleado.codigoe;
            updateEmpleado(data);
        } else {
            createEmpleado(data);
        }
    });
}

// FORMULARIO DE FACTURA
function showFacturaForm(factura = null) {
    const isEdit = factura !== null;
    currentFacturaItems = [];

    const clientesOptions = appState.clientes.map(c =>
        `<option value="${c.codigoc}" ${factura?.cliente?.codigoc == c.codigoc ? 'selected' : ''}>
            ${c.nombrec} ${c.apellidoc}
        </option>`
    ).join('');

    const empleadosOptions = appState.empleados.map(e =>
        `<option value="${e.codigoe}" ${factura?.empleado?.codigoe == e.codigoe ? 'selected' : ''}>
            ${e.nombree} ${e.apellidoe}
        </option>`
    ).join('');

    const productosOptions = appState.productos.map(p =>
        `<option value="${p.codigop}">
            ${p.nombrep} (Stock: ${p.stock}, S/ ${parseFloat(p.precio || 0).toFixed(2)})
        </option>`
    ).join('');

    const formHTML = `
        <form class="form" id="form-factura">
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Cliente <span class="required">*</span></label>
                    <div class="input-shell select-shell">
                        <select class="form-select" id="cliente_codigoc" name="cliente_codigoc" required>
                            <option value="">Seleccione un cliente</option>
                            ${clientesOptions}
                        </select>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Empleado <span class="required">*</span></label>
                    <div class="input-shell select-shell">
                        <select class="form-select" id="empleado_codigoe" name="empleado_codigoe" required>
                            <option value="">Seleccione un empleado</option>
                            ${empleadosOptions}
                        </select>
                    </div>
                </div>
            </div>

            <div class="form-group">
                <label class="form-label">Productos</label>
                <div class="factura-items">
                    <div class="factura-item-form">
                        <div class="input-shell select-shell">
                            <select class="form-select" id="factura-producto-id">
                                <option value="">Seleccione un producto</option>
                                ${productosOptions}
                            </select>
                        </div>
                        <div class="input-shell">
                            <input type="number" class="form-input" id="factura-cantidad" min="1" value="1">
                        </div>
                        <button type="button" class="btn btn-secondary btn-factura-add" id="btn-add-item">
                            Agregar Producto
                        </button>
                    </div>
                    <div id="factura-items-list" class="factura-items-list"></div>
                </div>
            </div>

            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Subtotal</label>
                    <div class="input-shell">
                        <input type="number" class="form-input" id="subtotal" name="subtotal" readonly>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">IGV (18%)</label>
                    <div class="input-shell">
                        <input type="number" class="form-input" id="igv" name="igv" readonly>
                    </div>
                </div>
            </div>
            <div class="form-group">
                <label class="form-label">Total</label>
                <div class="input-shell">
                    <input type="number" class="form-input" id="total" name="total" readonly>
                </div>
            </div>

            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
                <button type="submit" class="btn btn-success">
                    ${isEdit ? 'Actualizar' : 'Guardar'} Factura
                </button>
            </div>
        </form>
    `;

    openModal(isEdit ? 'Editar Factura' : 'Nueva Factura', formHTML);

    const form = document.getElementById('form-factura');
    enhanceFormUI(form);

    const btnAddItem = document.getElementById('btn-add-item');
    const selectProducto = document.getElementById('factura-producto-id');
    const inputCantidad = document.getElementById('factura-cantidad');

    btnAddItem.addEventListener('click', () => {
        const productoId = parseInt(selectProducto.value, 10);
        const cantidad = parseInt(inputCantidad.value, 10) || 0;

        if (!productoId) {
            showToast('error', 'Validación', 'Seleccione un producto');
            return;
        }
        if (cantidad <= 0) {
            showToast('error', 'Validación', 'La cantidad debe ser mayor a 0');
            return;
        }

        const producto = appState.productos.find(p => p.codigop == productoId);
        if (!producto) {
            showToast('error', 'Error', 'Producto no encontrado');
            return;
        }

        if (producto.stock < cantidad) {
            showToast('error', 'Stock insuficiente', `Stock disponible: ${producto.stock}`);
            return;
        }

        const existing = currentFacturaItems.find(i => i.productoId === productoId);
        if (existing) {
            if (existing.cantidad + cantidad > producto.stock) {
                showToast('error', 'Stock insuficiente', `Stock disponible: ${producto.stock}`);
                return;
            }
            existing.cantidad += cantidad;
        } else {
            currentFacturaItems.push({
                productoId: producto.codigop,
                nombre: producto.nombrep,
                precio: parseFloat(producto.precio || 0),
                cantidad
            });
        }

        renderFacturaItems();
        recalculateFacturaTotals();
    });

    document.getElementById('form-factura').addEventListener('submit', (e) => {
        e.preventDefault();

        const clienteId = parseInt(document.getElementById('cliente_codigoc').value, 10);
        const empleadoId = parseInt(document.getElementById('empleado_codigoe').value, 10);

        if (!clienteId || !empleadoId) {
            showToast('error', 'Validación', 'Seleccione cliente y empleado');
            return;
        }

        if (currentFacturaItems.length === 0) {
            showToast('error', 'Validación', 'Agregue al menos un producto a la factura');
            return;
        }

        const payload = {
            clienteId,
            empleadoId,
            detalles: currentFacturaItems.map(i => ({
                productoId: i.productoId,
                cantidad: i.cantidad
            }))
        };

        if (isEdit) {
            payload.codigof = factura.codigof;
            updateFactura(payload);
        } else {
            createFactura(payload);
        }
    });
}

function renderFacturaItems() {
    const container = document.getElementById('factura-items-list');
    if (!container) return;

    if (currentFacturaItems.length === 0) {
        container.innerHTML = `<p class="text-muted">No hay productos agregados.</p>`;
        return;
    }

    container.innerHTML = currentFacturaItems.map((item, index) => `
        <div class="factura-item-row">
            <div>${item.nombre}</div>
            <div>Cant: ${item.cantidad}</div>
            <div>S/ ${(item.precio * item.cantidad).toFixed(2)}</div>
            <button type="button" class="btn btn-icon" onclick="removeFacturaItem(${index})">
                ×
            </button>
        </div>
    `).join('');
}

function recalculateFacturaTotals() {
    const subtotalInput = document.getElementById('subtotal');
    const igvInput = document.getElementById('igv');
    const totalInput = document.getElementById('total');

    const subtotal = currentFacturaItems.reduce(
        (acc, item) => acc + item.precio * item.cantidad,
        0
    );
    const igv = subtotal * 0.18;
    const total = subtotal + igv;

    subtotalInput.value = subtotal.toFixed(2);
    igvInput.value = igv.toFixed(2);
    totalInput.value = total.toFixed(2);
}

function removeFacturaItem(index) {
    currentFacturaItems.splice(index, 1);
    renderFacturaItems();
    recalculateFacturaTotals();
}

// FORMULARIO DE DISTRITO
function showDistritoForm(distrito = null) {
    const isEdit = distrito !== null;
    const formHTML = `
        <form class="form" id="form-distrito">
            <div class="form-group">
                <label class="form-label">Nombre del Distrito <span class="required">*</span></label>
                <div class="input-shell">
                    <input type="text" class="form-input" id="nombred" name="nombred" 
                           value="${distrito?.nombred || ''}" maxlength="45" required>
                </div>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
                <button type="submit" class="btn btn-success">
                    ${isEdit ? 'Actualizar' : 'Guardar'} Distrito
                </button>
            </div>
        </form>
    `;

    openModal(isEdit ? 'Editar Distrito' : 'Nuevo Distrito', formHTML);

    const form = document.getElementById('form-distrito');
    enhanceFormUI(form);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        if (isEdit) {
            data.codigod = distrito.codigod;
            updateDistrito(data);
        } else {
            createDistrito(data);
        }
    });
}

// FORMULARIO DE USUARIO
function showUsuarioForm(usuario = null) {
    const isEdit = usuario !== null;
    const formHTML = `
        <form class="form" id="form-usuario">
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Nombre de Usuario <span class="required">*</span></label>
                    <div class="input-shell">
                        <input type="text" class="form-input" id="nombreu" name="nombreu" 
                               value="${usuario?.nombreu || ''}" maxlength="45" required>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Contraseña <span class="required">*</span></label>
                    <div class="input-shell">
                        <input type="password" class="form-input" id="clave" name="clave" 
                               maxlength="45" ${isEdit ? 'placeholder="Dejar vacío para no cambiar"' : 'required'}>
                    </div>
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label class="form-label">Rol <span class="required">*</span></label>
                    <div class="input-shell">
                        <select class="form-select" id="rol" name="rol" required>
                            ${['ADMIN', 'VENDEDOR', 'SOPORTE'].map(r =>
                                `<option value="${r}" ${(usuario?.rol || 'SOPORTE') === r ? 'selected' : ''}>${r}</option>`).join('')}
                        </select>
                    </div>
                </div>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
                <button type="submit" class="btn btn-success">
                    ${isEdit ? 'Actualizar' : 'Guardar'} Usuario
                </button>
            </div>
        </form>
    `;

    openModal(isEdit ? 'Editar Usuario' : 'Nuevo Usuario', formHTML);

    const form = document.getElementById('form-usuario');
    enhanceFormUI(form);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        if (isEdit) {
            data.codigou = usuario.codigou;
            updateUsuario(data);
        } else {
            createUsuario(data);
        }
    });
}

// CRUD Functions (estas se conectarán con el backend)
async function createProducto(data) {
    try {
        const result = await apiCall('/productos', {
            method: 'POST',
            body: JSON.stringify(data)
        });
        await loadData();
        closeModal();
        updateStats();
        showToast('success', 'Éxito', 'Producto creado correctamente');
    } catch (error) {
        console.error('Error creating producto:', error);
    }
}

async function updateProducto(data) {
    try {
        await apiCall(`/productos/${data.codigop}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        await loadData();
        closeModal();
        showToast('success', 'Éxito', 'Producto actualizado correctamente');
    } catch (error) {
        console.error('Error updating producto:', error);
    }
}

function deleteProducto(codigop) {
    openConfirmModal('¿Está seguro de eliminar este producto?', async () => {
        try {
            await apiCall(`/productos/${codigop}`, { method: 'DELETE' });
            await loadData();
            updateStats();
            showToast('success', 'Éxito', 'Producto eliminado correctamente');
        } catch (error) {
            console.error('Error deleting producto:', error);
        }
    });
}

async function createCliente(data) {
    try {
        const payload = {
            nombrec: data.nombrec,
            apellidoc: data.apellidoc,
            direccion: data.direccion,
            telefono: data.telefono,
            distrito: {
                codigod: parseInt(data.distrito_codigod, 10)
            }
        };

        await apiCall('/clientes', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        await loadData();
        closeModal();
        updateStats();
        showToast('success', 'Éxito', 'Cliente creado correctamente');
    } catch (error) {
        console.error('Error creating cliente:', error);
    }
}

async function updateCliente(data) {
    try {
        const payload = {
            nombrec: data.nombrec,
            apellidoc: data.apellidoc,
            direccion: data.direccion,
            telefono: data.telefono,
            distrito: {
                codigod: parseInt(data.distrito_codigod, 10)
            }
        };

        await apiCall(`/clientes/${data.codigoc}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
        });
        await loadData();
        closeModal();
        showToast('success', 'Éxito', 'Cliente actualizado correctamente');
    } catch (error) {
        console.error('Error updating cliente:', error);
    }
}

function deleteCliente(codigoc) {
    openConfirmModal('¿Está seguro de eliminar este cliente?', async () => {
        try {
            await apiCall(`/clientes/${codigoc}`, { method: 'DELETE' });
            await loadData();
            updateStats();
            showToast('success', 'Éxito', 'Cliente eliminado correctamente');
        } catch (error) {
            console.error('Error deleting cliente:', error);
        }
    });
}

async function createEmpleado(data) {
    try {
        const payload = {
            nombree: data.nombree,
            apellidoe: data.apellidoe,
            direccione: data.direccione,
            telefono: data.telefono,
            fechan: data.fechan || null,
            distrito: {
                codigod: parseInt(data.distrito_codigod, 10)
            }
        };

        await apiCall('/empleados', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        await loadData();
        closeModal();
        updateStats();
        showToast('success', 'Éxito', 'Empleado registrado correctamente');
    } catch (error) {
        console.error('Error creating empleado:', error);
    }
}

async function updateEmpleado(data) {
    try {
        const payload = {
            nombree: data.nombree,
            apellidoe: data.apellidoe,
            direccione: data.direccione,
            telefono: data.telefono,
            fechan: data.fechan || null,
            distrito: {
                codigod: parseInt(data.distrito_codigod, 10)
            }
        };

        await apiCall(`/empleados/${data.codigoe}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
        });
        await loadData();
        closeModal();
        showToast('success', 'Éxito', 'Empleado actualizado correctamente');
    } catch (error) {
        console.error('Error updating empleado:', error);
    }
}

function deleteEmpleado(codigoe) {
    openConfirmModal('¿Está seguro de eliminar este empleado?', async () => {
        try {
            await apiCall(`/empleados/${codigoe}`, { method: 'DELETE' });
            await loadData();
            updateStats();
            showToast('success', 'Éxito', 'Empleado eliminado correctamente');
        } catch (error) {
            console.error('Error deleting empleado:', error);
        }
    });
}

async function createFactura(payload) {
    try {
        await apiCall('/facturas', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        await loadData();
        closeModal();
        updateStats();
        showToast('success', 'Éxito', 'Factura generada correctamente');
    } catch (error) {
        console.error('Error creating factura:', error);
    }
}

async function updateFactura(payload) {
    try {
        await apiCall(`/facturas/${payload.codigof}`, {
            method: 'PUT',
            body: JSON.stringify({
                empleado: { codigoe: payload.empleadoId },
                cliente: { codigoc: payload.clienteId }
            })
        });
        await loadData();
        closeModal();
        showToast('success', 'Éxito', 'Factura actualizada correctamente');
    } catch (error) {
        console.error('Error updating factura:', error);
    }
}

function deleteFactura(codigof) {
    openConfirmModal('¿Está seguro de eliminar esta factura?', async () => {
        try {
            await apiCall(`/facturas/${codigof}`, { method: 'DELETE' });
            await loadData();
            updateStats();
            showToast('success', 'Éxito', 'Factura eliminada correctamente');
        } catch (error) {
            console.error('Error deleting factura:', error);
        }
    });
}

async function createDistrito(data) {
    try {
        const payload = { nombred: data.nombred };
        await apiCall('/distritos', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        await loadData();
        closeModal();
        showToast('success', 'Éxito', 'Distrito creado correctamente');
    } catch (error) {
        console.error('Error creating distrito:', error);
    }
}

async function updateDistrito(data) {
    try {
        const payload = { nombred: data.nombred };
        await apiCall(`/distritos/${data.codigod}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
        });
        await loadData();
        closeModal();
        showToast('success', 'Éxito', 'Distrito actualizado correctamente');
    } catch (error) {
        console.error('Error updating distrito:', error);
    }
}

function deleteDistrito(codigod) {
    openConfirmModal('¿Está seguro de eliminar este distrito?', async () => {
        try {
            await apiCall(`/distritos/${codigod}`, { method: 'DELETE' });
            await loadData();
            showToast('success', 'Éxito', 'Distrito eliminado correctamente');
        } catch (error) {
            console.error('Error deleting distrito:', error);
        }
    });
}

async function createUsuario(data) {
    try {
        const payload = {
            nombreu: data.nombreu,
            clave: data.clave,
            rol: data.rol
        };
        await apiCall('/usuarios', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        await loadData();
        closeModal();
        showToast('success', 'Éxito', 'Usuario creado correctamente');
    } catch (error) {
        console.error('Error creating usuario:', error);
    }
}

async function updateUsuario(data) {
    try {
        const payload = {
            nombreu: data.nombreu,
            clave: data.clave,
            rol: data.rol
        };
        await apiCall(`/usuarios/${data.codigou}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
        });
        await loadData();
        closeModal();
        showToast('success', 'Éxito', 'Usuario actualizado correctamente');
    } catch (error) {
        console.error('Error updating usuario:', error);
    }
}

function deleteUsuario(codigou) {
    openConfirmModal('¿Está seguro de eliminar este usuario?', async () => {
        try {
            await apiCall(`/usuarios/${codigou}`, { method: 'DELETE' });
            await loadData();
            showToast('success', 'Éxito', 'Usuario eliminado correctamente');
        } catch (error) {
            console.error('Error deleting usuario:', error);
        }
    });
}

// Render Functions
function renderProductos(data = appState.productos) {
    const grid = document.getElementById('productos-grid');
    if (data.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M21 16V8C20.9996 7.64927 20.9071 7.30481 20.7315 7.00116C20.556 6.69751 20.3037 6.44536 20 6.27L13 2.27C12.696 2.09446 12.3511 2.00205 12 2.00205C11.6489 2.00205 11.304 2.09446 11 2.27L4 6.27C3.69626 6.44536 3.44398 6.69751 3.26846 7.00116C3.09294 7.30481 3.00036 7.64927 3 8V16C3.00036 16.3507 3.09294 16.6952 3.26846 16.9988C3.44398 17.3025 3.69626 17.5546 4 17.73L11 21.73C11.304 21.9055 11.6489 21.9979 12 21.9979C12.3511 21.9979 12.696 21.9055 13 21.73L20 17.73C20.3037 17.5546 20.556 17.3025 20.7315 16.9988C20.9071 16.6952 20.9996 16.3507 21 16Z" stroke="currentColor" stroke-width="2"/>
                </svg>
                <h3>No se encontraron productos</h3>
                <p>Intenta con otro término de búsqueda o crea uno nuevo</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = data.map(p => `
        <div class="data-card">
            <div class="data-card-header">
                <div class="data-card-title">${p.nombrep}</div>
                <div class="data-card-actions">
                    <button class="btn-icon" onclick='showProductoForm(${JSON.stringify(p).replace(/'/g, "&#39;")})'>
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" stroke-width="2"/>
                            <path d="M18.5 2.5C18.8978 2.1022 19.4374 1.87868 20 1.87868C20.5626 1.87868 21.1022 2.1022 21.5 2.5C21.8978 2.8978 22.1213 3.4374 22.1213 4C22.1213 4.56261 21.8978 5.1022 21.5 5.5L12 15L8 16L9 12L18.5 2.5Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                    <button class="btn-icon" onclick="deleteProducto('${p.codigop}')">
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3 6H5H21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                            <path d="M8 6V4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4V6M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                </div>
            </div>
            <div class="data-card-body">
                <div class="data-field">
                    <div class="data-field-label">Precio</div>
                    <div class="data-field-value">S/ ${parseFloat(p.precio || 0).toFixed(2)}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Stock</div>
                    <div class="data-field-value">${p.stock || 0} unidades</div>
                </div>
            </div>
        </div>
    `).join('');
}

function renderClientes(data = appState.clientes) {
    const grid = document.getElementById('clientes-grid');
    if (data.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M17 21V19C17 17.9391 16.5786 16.9217 15.8284 16.1716C15.0783 15.4214 14.0609 15 13 15H5C3.93913 15 2.92172 15.4214 2.17157 16.1716C1.42143 16.9217 1 17.9391 1 19V21" stroke="currentColor" stroke-width="2"/>
                    <path d="M9 11C11.2091 11 13 9.20914 13 7C13 4.79086 11.2091 3 9 3C6.79086 3 5 4.79086 5 7C5 9.20914 6.79086 11 9 11Z" stroke="currentColor" stroke-width="2"/>
                </svg>
                <h3>No se encontraron clientes</h3>
                <p>Intenta con otro término de búsqueda</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = data.map(c => {
        const distrito = c.distrito;
        return `
        <div class="data-card">
            <div class="data-card-header">
                <div class="data-card-title">${c.nombrec} ${c.apellidoc}</div>
                <div class="data-card-actions">
                    <button class="btn-icon" onclick='showClienteForm(${JSON.stringify(c).replace(/'/g, "&#39;")})'>
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" stroke-width="2"/>
                            <path d="M18.5 2.5C18.8978 2.1022 19.4374 1.87868 20 1.87868C20.5626 1.87868 21.1022 2.1022 21.5 2.5C21.8978 2.8978 22.1213 3.4374 22.1213 4C22.1213 4.56261 21.8978 5.1022 21.5 5.5L12 15L8 16L9 12L18.5 2.5Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                    <button class="btn-icon" onclick="deleteCliente(${c.codigoc})">
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3 6H5H21" stroke="currentColor" stroke-width="2"/>
                            <path d="M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                </div>
            </div>
            <div class="data-card-body">
                <div class="data-field">
                    <div class="data-field-label">Teléfono</div>
                    <div class="data-field-value">${c.telefono || 'N/A'}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Dirección</div>
                    <div class="data-field-value">${c.direccion || 'N/A'}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Distrito</div>
                    <div class="data-field-value">${distrito?.nombred || 'N/A'}</div>
                </div>
            </div>
        </div>
    `}).join('');
}

function renderEmpleados(data = appState.empleados) {
    const grid = document.getElementById('empleados-grid');
    if (data.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M20 21V19C20 17.9391 19.5786 16.9217 18.8284 16.1716C18.0783 15.4214 17.0609 15 16 15H8C6.93913 15 5.92172 15.4214 5.17157 16.1716C4.42143 16.9217 4 17.9391 4 19V21" stroke="currentColor" stroke-width="2"/>
                    <path d="M12 11C14.2091 11 16 9.20914 16 7C16 4.79086 14.2091 3 12 3C9.79086 3 8 4.79086 8 7C8 9.20914 9.79086 11 12 11Z" stroke="currentColor" stroke-width="2"/>
                </svg>
                <h3>No se encontraron empleados</h3>
                <p>Intenta con otro término de búsqueda</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = data.map(e => {
        const distrito = e.distrito;
        return `
        <div class="data-card">
            <div class="data-card-header">
                <div class="data-card-title">${e.nombree} ${e.apellidoe}</div>
                <div class="data-card-actions">
                    <button class="btn-icon" onclick='showEmpleadoForm(${JSON.stringify(e).replace(/'/g, "&#39;")})'>
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" stroke-width="2"/>
                            <path d="M18.5 2.5C18.8978 2.1022 19.4374 1.87868 20 1.87868C20.5626 1.87868 21.1022 2.1022 21.5 2.5C21.8978 2.8978 22.1213 3.4374 22.1213 4C22.1213 4.56261 21.8978 5.1022 21.5 5.5L12 15L8 16L9 12L18.5 2.5Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                    <button class="btn-icon" onclick="deleteEmpleado(${e.codigoe})">
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3 6H5H21" stroke="currentColor" stroke-width="2"/>
                            <path d="M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                </div>
            </div>
            <div class="data-card-body">
                <div class="data-field">
                    <div class="data-field-label">Teléfono</div>
                    <div class="data-field-value">${e.telefono || 'N/A'}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Dirección</div>
                    <div class="data-field-value">${e.direccione || 'N/A'}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Distrito</div>
                    <div class="data-field-value">${distrito?.nombred || 'N/A'}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Fecha de Nacimiento</div>
                    <div class="data-field-value">${e.fechan || 'N/A'}</div>
                </div>
            </div>
        </div>
    `}).join('');
}

function renderFacturas(data = appState.facturas) {
    const grid = document.getElementById('facturas-grid');
    if (data.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="currentColor" stroke-width="2"/>
                </svg>
                <h3>No se encontraron facturas</h3>
                <p>Intenta con otro término de búsqueda</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = data.map(f => {
        const cliente = f.cliente;
        const empleado = f.empleado;
        const detalles = Array.isArray(f.detalles) ? f.detalles : [];

        let productosItems = '';
        if (detalles.length) {
            productosItems = detalles.map(d => {
                const productoNombre =
                    (d.producto && (d.producto.nombrep || d.producto.nombre)) ||
                    d.nombreProducto ||
                    d.descripcion ||
                    `Producto ${d.productoId || ''}`;
                const cantidad = d.cantidad != null ? d.cantidad : (d.cant || 0);
                return `<li>${productoNombre} (Cant: ${cantidad})</li>`;
            }).join('');
        }

        const productosHtml = detalles.length
            ? `
                <div class="factura-products">
                    <div class="data-field">
                        <div class="data-field-label">Productos</div>
                        <div class="data-field-value">
                            <ul class="factura-products-list">
                                ${productosItems}
                            </ul>
                        </div>
                    </div>
                </div>
            `
            : '';

        return `
        <div class="data-card">
            <div class="data-card-header">
                <div class="data-card-title">Factura #${f.codigof}</div>
                <div class="data-card-actions">
                    <button class="btn-icon" onclick='showFacturaForm(${JSON.stringify(f).replace(/'/g, "&#39;")})'>
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" stroke-width="2"/>
                            <path d="M18.5 2.5C18.8978 2.1022 19.4374 1.87868 20 1.87868C20.5626 1.87868 21.1022 2.1022 21.5 2.5C21.8978 2.8978 22.1213 3.4374 22.1213 4C22.1213 4.56261 21.8978 5.1022 21.5 5.5L12 15L8 16L9 12L18.5 2.5Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                    <button class="btn-icon" onclick="deleteFactura(${f.codigof})">
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3 6H5H21" stroke="currentColor" stroke-width="2"/>
                            <path d="M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                </div>
            </div>
            <div class="data-card-body">
                <div class="data-field">
                    <div class="data-field-label">Cliente</div>
                    <div class="data-field-value">${cliente ? `${cliente.nombrec} ${cliente.apellidoc}` : 'N/A'}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Empleado</div>
                    <div class="data-field-value">${empleado ? `${empleado.nombree} ${empleado.apellidoe}` : 'N/A'}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Fecha</div>
                    <div class="data-field-value">${f.fecha || 'N/A'}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Hora</div>
                    <div class="data-field-value">${f.hora || 'N/A'}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Subtotal</div>
                    <div class="data-field-value">S/ ${parseFloat(f.subtotal || 0).toFixed(2)}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">IGV</div>
                    <div class="data-field-value">S/ ${parseFloat(f.igv || 0).toFixed(2)}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Total</div>
                    <div class="data-field-value">S/ ${parseFloat(f.total || 0).toFixed(2)}</div>
                </div>
                ${productosHtml}
            </div>
        </div>
    `;
    }).join('');
}

function renderDistritos() {
    const grid = document.getElementById('distritos-grid');
    if (appState.distritos.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M21 10C21 17 12 23 12 23C12 23 3 17 3 10C3 7.61305 3.94821 5.32387 5.63604 3.63604C7.32387 1.94821 9.61305 1 12 1C14.3869 1 16.6761 1.94821 18.364 3.63604C20.0518 5.32387 21 7.61305 21 10Z" stroke="currentColor" stroke-width="2"/>
                </svg>
                <h3>No hay distritos registrados</h3>
                <p>Haz clic en "Nuevo Distrito" para comenzar</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = appState.distritos.map(d => `
        <div class="data-card">
            <div class="data-card-header">
                <div class="data-card-title">${d.nombred}</div>
                <div class="data-card-actions">
                    <button class="btn-icon" onclick='showDistritoForm(${JSON.stringify(d).replace(/'/g, "&#39;")})'>
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" stroke-width="2"/>
                            <path d="M18.5 2.5C18.8978 2.1022 19.4374 1.87868 20 1.87868C20.5626 1.87868 21.1022 2.1022 21.5 2.5C21.8978 2.8978 22.1213 3.4374 22.1213 4C22.1213 4.56261 21.8978 5.1022 21.5 5.5L12 15L8 16L9 12L18.5 2.5Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                    <button class="btn-icon" onclick="deleteDistrito(${d.codigod})">
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3 6H5H21" stroke="currentColor" stroke-width="2"/>
                            <path d="M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                </div>
            </div>
            <div class="data-card-body">
                <div class="data-field">
                    <div class="data-field-label">Código</div>
                    <div class="data-field-value">#${d.codigod}</div>
                </div>
            </div>
        </div>
    `).join('');
}

function renderUsuarios() {
    const grid = document.getElementById('usuarios-grid');
    if (appState.usuarios.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 15C15.3137 15 18 12.3137 18 9C18 5.68629 15.3137 3 12 3C8.68629 3 6 5.68629 6 9C6 12.3137 8.68629 15 12 15Z" stroke="currentColor" stroke-width="2"/>
                </svg>
                <h3>No hay usuarios registrados</h3>
                <p>Haz clic en "Nuevo Usuario" para comenzar</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = appState.usuarios.map(u => `
        <div class="data-card">
            <div class="data-card-header">
                <div class="data-card-title">${u.nombreu}</div>
                <div class="data-card-actions">
                    <button class="btn-icon" onclick='showUsuarioForm(${JSON.stringify(u).replace(/'/g, "&#39;")})'>
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M11 4H4C3.46957 4 2.96086 4.21071 2.58579 4.58579C2.21071 4.96086 2 5.46957 2 6V20C2 20.5304 2.21071 21.0391 2.58579 21.4142C2.96086 21.7893 3.46957 22 4 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V13" stroke="currentColor" stroke-width="2"/>
                            <path d="M18.5 2.5C18.8978 2.1022 19.4374 1.87868 20 1.87868C20.5626 1.87868 21.1022 2.1022 21.5 2.5C21.8978 2.8978 22.1213 3.4374 22.1213 4C22.1213 4.56261 21.8978 5.1022 21.5 5.5L12 15L8 16L9 12L18.5 2.5Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                    <button class="btn-icon" onclick="deleteUsuario(${u.codigou})">
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3 6H5H21" stroke="currentColor" stroke-width="2"/>
                            <path d="M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="currentColor" stroke-width="2"/>
                        </svg>
                    </button>
                </div>
            </div>
            <div class="data-card-body">
                <div class="data-field">
                    <div class="data-field-label">Código</div>
                    <div class="data-field-value">#${u.codigou}</div>
                </div>
                <div class="data-field">
                    <div class="data-field-label">Rol</div>
                    <div class="data-field-value">${u.rol || '-'}</div>
                </div>
            </div>
        </div>
    `).join('');
}

// Load Data from Backend
async function loadData() {
    try {
        // Cargar todo en paralelo desde el backend Spring Boot
        const [productos, clientes, empleados, facturas, distritos, usuarios] = await Promise.all([
            apiCall('/productos'),
            apiCall('/clientes'),
            apiCall('/empleados'),
            apiCall('/facturas'),
            apiCall('/distritos'),
            // /usuarios solo lo puede consultar el ADMIN
            Auth.getRol() === 'ADMIN' ? apiCall('/usuarios') : Promise.resolve([])
        ]);

        appState.productos = productos || [];
        appState.clientes = clientes || [];
        appState.empleados = empleados || [];
        appState.facturas = facturas || [];
        appState.distritos = distritos || [];
        appState.usuarios = usuarios || [];

        // Render de todas las secciones
        renderProductos();
        renderClientes();
        renderEmpleados();
        renderFacturas();
        renderDistritos();
        renderUsuarios();

        updateStats();
        showToast('success', 'Datos Cargados', 'Información cargada desde el servidor');
    } catch (error) {
        console.error('Error loading data:', error);

        // Fallback: deja vacías las secciones pero mantiene la app usable
        appState.productos = [];
        appState.clientes = [];
        appState.empleados = [];
        appState.facturas = [];
        appState.distritos = [];
        appState.usuarios = [];

        renderProductos();
        renderClientes();
        renderEmpleados();
        renderFacturas();
        renderDistritos();
        renderUsuarios();
    }
}

// Update Statistics
function updateStats() {
    document.getElementById('stat-productos').textContent = appState.productos.length;
    document.getElementById('stat-clientes').textContent = appState.clientes.length;
    document.getElementById('stat-empleados').textContent = appState.empleados.length;
    document.getElementById('stat-facturas').textContent = appState.facturas.length;

    // Render Mini Charts (Random bars for visual effect)
    document.querySelectorAll('.stat-content').forEach(stat => {
        if (!stat.querySelector('.mini-chart')) {
            const chart = document.createElement('div');
            chart.className = 'mini-chart';
            for (let i = 0; i < 7; i++) {
                const bar = document.createElement('div');
                bar.className = 'chart-bar';
                bar.style.height = `${Math.random() * 80 + 20}%`;
                chart.appendChild(bar);
            }
            stat.appendChild(chart);
        } else {
            // Update bars (optional, maybe too distracting if updates every time)
        }
    });
}
