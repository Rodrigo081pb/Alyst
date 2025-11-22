// Data Layer
const storage = {
    lists: [],
    currentListId: null,
    itemsHistory: [],

    init() {
        const saved = localStorage.getItem('shoppingLists');
        const history = localStorage.getItem('itemsHistory');
        if (saved) this.lists = JSON.parse(saved);
        if (history) this.itemsHistory = JSON.parse(history);
    },

    save() {
        localStorage.setItem('shoppingLists', JSON.stringify(this.lists));
        localStorage.setItem('itemsHistory', JSON.stringify(this.itemsHistory));
    },

    createList(name) {
        const list = { id: Date.now().toString(), name, items: [], createdAt: new Date().toISOString() };
        this.lists.unshift(list);
        this.save();
        return list;
    },

    getList(id) { return this.lists.find(l => l.id === id); },

    updateList(id, updates) {
        const list = this.getList(id);
        if (list) Object.assign(list, updates);
        this.save();
    },

    deleteList(id) { this.lists = this.lists.filter(l => l.id !== id); this.save(); },

    addItem(listId, item) {
        const list = this.getList(listId);
        if (list) {
            item.id = Date.now().toString();
            item.purchased = false;
            item.createdAt = new Date().toISOString();
            list.items.unshift(item);
            // add to history (unique, recent)
            const name = item.name.trim();
            if (name) {
                this.itemsHistory = [name, ...this.itemsHistory.filter(x => x !== name)].slice(0, 50);
            }
            this.save();
        }
    },

    toggleItem(listId, itemId) {
        const list = this.getList(listId);
        if (list) {
            const item = list.items.find(i => i.id === itemId);
            if (item) { item.purchased = !item.purchased; this.save(); }
        }
    },

    deleteItem(listId, itemId) {
        const list = this.getList(listId);
        if (list) { list.items = list.items.filter(i => i.id !== itemId); this.save(); }
    }
};

// UI Layer
const els = {};

function $(id) { return document.getElementById(id); }

function renderLists() {
    const grid = $('listsGrid');
    if (storage.lists.length === 0) {
        grid.innerHTML = `
                    <div class="empty-state" style="grid-column:1/-1;">
                        <div class="empty-icon" aria-hidden="true">
                            <svg width="48" height="48" viewBox="0 0 24 24" fill="none"><path d="M3 3h18v14H3z" stroke="#bfc0d1" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                        </div>
                        <div class="empty-text">Nenhuma lista criada ainda</div>
                        <p style="font-size:.9rem; margin-top:.4rem; color:var(--c-muted);">Clique em "Criar Lista" para começar</p>
                    </div>
                `; return;
    }

    grid.innerHTML = storage.lists.map(list => {
        const total = list.items.length;
        const purchased = list.items.filter(i => i.purchased).length;
        const progress = total > 0 ? Math.round((purchased / total) * 100) : 0;

        return `
                    <div class="list-card" data-id="${list.id}" tabindex="0" role="button" aria-pressed="false">
                        <div class="list-header">
                            <div>
                                <h3 class="list-title">${escapeHtml(list.name)}</h3>
                                <p class="list-meta">${total} ${total === 1 ? 'item' : 'itens'}</p>
                            </div>
                            <div class="list-actions" data-actions="${list.id}">
                                <button class="icon-btn" data-rename="${list.id}" aria-label="Renomear lista">
                                    <img src="./src/imgs/pencil.png" alt="Renomear" class="icon-img pencil-btn">
                                </button>
                                <button class="icon-btn" data-delete="${list.id}" aria-label="Excluir lista">
                                    <img src="./src/imgs/trash.png" alt="Excluir" class="icon-img trash-btn">
                                </button>
                            </div>
                        </div>
                        <div class="list-progress">
                            <div class="progress-bar"><div class="progress-fill" style="width:${progress}%"></div></div>
                            <div class="progress-text" style="display:flex; justify-content:space-between; font-size:.8rem; color:var(--c-muted); margin-top:.45rem;"><span>${purchased} comprados</span><span>${progress}%</span></div>
                        </div>
                    </div>
                `;
    }).join('');

    attachListEventHandlers();
    updateStats();
}

function escapeHtml(str = '') { return String(str).replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": "&#39;" })[s]); }

function attachListEventHandlers() {
    document.querySelectorAll('.list-card').forEach(card => {
        const id = card.getAttribute('data-id');
        card.addEventListener('click', (e) => { openList(id); });
        card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openList(id); } });
    });

    document.querySelectorAll('[data-delete]').forEach(btn => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); const id = btn.getAttribute('data-delete'); deleteList(id); });
    });

    document.querySelectorAll('[data-rename]').forEach(btn => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); const id = btn.getAttribute('data-rename'); openRenameModalFor(id); });
    });
}

function updateStats() {
    const totalLists = storage.lists.length;
    const totalItems = storage.lists.reduce((s, l) => s + l.items.length, 0);
    const completedItems = storage.lists.reduce((s, l) => s + l.items.filter(i => i.purchased).length, 0);
    $('totalLists').textContent = totalLists;
    $('totalItems').textContent = totalItems;
    $('completedItems').textContent = completedItems;
}

function renderItems() {
    const list = storage.getList(storage.currentListId);
    if (!list) return;

    const itemsList = $('itemsList');
    const filterValue = $('filterStatus').value;
    const sortValue = $('sortBy').value;

    let items = [...list.items];

    if (filterValue === 'pending') items = items.filter(i => !i.purchased);
    else if (filterValue === 'purchased') items = items.filter(i => i.purchased);

    if (sortValue === 'name') items.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortValue === 'status') items.sort((a, b) => (a.purchased === b.purchased) ? 0 : (a.purchased ? 1 : -1));
    else if (sortValue === 'date') items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (items.length === 0) {
        itemsList.innerHTML = `<div class="empty-state"><div class="empty-icon" aria-hidden="true"><svg width="50" height="50" viewBox="0 0 24 24" fill="none"><path d="M3 3h18v14H3z" stroke="#bfc0d1" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div><div class="empty-text">Nenhum item na lista</div></div>`;
        return;
    }

    itemsList.innerHTML = items.map(item => `
                <div class="item-card ${item.purchased ? 'purchased' : ''}" data-itemid="${item.id}">
                    <input type="checkbox" class="item-checkbox" ${item.purchased ? 'checked' : ''} data-toggle="${item.id}" aria-label="Marcar ${escapeHtml(item.name)} como comprado">
                    <div>
                        <div class="item-name">${escapeHtml(item.name)}</div>
                        ${item.note ? `<div class="item-details">${escapeHtml(item.note)}</div>` : ''}
                    </div>
                    <div style="display:flex; gap:.5rem; align-items:center;">
                        ${item.quantity ? `<div class="item-quantity">${escapeHtml(item.quantity)}</div>` : ''}
                        <button class="icon-btn" data-deleteitem="${item.id}" aria-label="Remover item">
                            <img src="./src/imgs/trash.png" alt="Remover" class="icon-img trash-btn">
                        </button>
                    </div>
                </div>
            `).join('');

    // attach handlers
    document.querySelectorAll('[data-toggle]').forEach(cb => cb.addEventListener('change', () => { toggleItem(cb.getAttribute('data-toggle')); }));
    document.querySelectorAll('[data-deleteitem]').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); deleteItem(btn.getAttribute('data-deleteitem')); }));
}

function openList(listId) {
    storage.currentListId = listId;
    const list = storage.getList(listId);
    if (!list) return;
    $('homeView').style.display = 'none';
    $('detailView').classList.add('active');
    $('detailListTitle').textContent = list.name;
    populateHistoryDatalist();
    renderItems();
}

function goBackToHome() { storage.currentListId = null; $('detailView').classList.remove('active'); $('homeView').style.display = 'block'; renderLists(); }

function openCreateListModal() { $('listName').value = ''; openModal('createListModal'); }

function createListHandler(e) { e.preventDefault(); const name = $('listName').value.trim(); if (name) { storage.createList(name); closeModal('createListModal'); renderLists(); showToast('Lista criada com sucesso'); } }

function openRenameModalFor(listId) { storage.currentListId = listId; const l = storage.getList(listId); $('newListName').value = l ? l.name : ''; openModal('renameModal'); }

function renameListHandler(e) { e.preventDefault(); const newName = $('newListName').value.trim(); if (newName && storage.currentListId) { storage.updateList(storage.currentListId, { name: newName }); closeModal('renameModal'); if (document.getElementById('detailView').classList.contains('active')) $('detailListTitle').textContent = newName; renderLists(); showToast('Lista renomeada'); } }

function deleteList(listId) { if (confirm('Tem certeza que deseja excluir esta lista?')) { storage.deleteList(listId); renderLists(); showToast('Lista excluída'); } }

function deleteCurrentList() { if (confirm('Tem certeza que deseja excluir esta lista?')) { storage.deleteList(storage.currentListId); goBackToHome(); showToast('Lista excluída'); } }

function addItemHandler(e) {
    e.preventDefault();
    const name = $('itemName').value.trim();
    const quantity = $('itemQuantity').value.trim();
    if (!name || !storage.currentListId) return;
    const item = { name, quantity: quantity || '1x', note: '' };
    storage.addItem(storage.currentListId, item);
    $('itemName').value = '';
    $('itemQuantity').value = '';
    $('itemName').focus();
    populateHistoryDatalist();
    renderItems();
    renderLists();
    showToast('Item adicionado');
}

function toggleItem(itemId) { storage.toggleItem(storage.currentListId, itemId); renderItems(); renderLists(); }

function deleteItem(itemId) { if (confirm('Remover este item da lista?')) { storage.deleteItem(storage.currentListId, itemId); renderItems(); renderLists(); showToast('Item removido'); } }

function filterItems() { renderItems(); }
function sortItems() { renderItems(); }

function openModal(id) { const m = $(id); m.classList.add('active'); m.setAttribute('aria-hidden', 'false'); }
function closeModal(id) { const m = $(id); m.classList.remove('active'); m.setAttribute('aria-hidden', 'true'); }

function showToast(message) {
    const existing = document.querySelector('.toast'); if (existing) existing.remove();
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = message; document.body.appendChild(t);
    setTimeout(() => { t.remove(); }, 3000);
}

// History datalist
function populateHistoryDatalist() {
    const dl = $('itemsHistory');
    dl.innerHTML = storage.itemsHistory.map(s => `<option value="${escapeHtml(s)}"></option>`).join('');
}

// Setup event bindings
function setup() {
    storage.init();
    renderLists();

    // references
    els.btnNewList = $('btnNewList'); els.btnBack = $('btnBack'); els.btnRename = $('btnRename'); els.btnDelete = $('btnDelete');

    // handlers
    els.btnNewList.addEventListener('click', () => openModal('createListModal'));
    $('closeCreateModal').addEventListener('click', () => closeModal('createListModal'));
    $('createListForm').addEventListener('submit', createListHandler);

    els.btnBack.addEventListener('click', goBackToHome);
    els.btnRename.addEventListener('click', openRenameModal);
    els.btnDelete.addEventListener('click', deleteCurrentList);

    $('renameForm').addEventListener('submit', renameListHandler);
    $('closeRenameModal').addEventListener('click', () => closeModal('renameModal'));

    $('addItemForm').addEventListener('submit', addItemHandler);

    $('filterStatus').addEventListener('change', filterItems);
    $('sortBy').addEventListener('change', sortItems);

    // keyboard accessibility for modal close on Esc
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { document.querySelectorAll('.modal.active').forEach(m => m.classList.remove('active')); } });

    // click outside modal to close
    document.querySelectorAll('.modal').forEach(modal => modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('active'); }));

    populateHistoryDatalist();
}

// expose some helper functions (kept for compatibility)
function openCreateListModal() { openModal('createListModal'); }
function openRenameModal() { const id = storage.currentListId; if (!id) return; const l = storage.getList(id); $('newListName').value = l ? l.name : ''; openModal('renameModal'); }

// Init
setup();