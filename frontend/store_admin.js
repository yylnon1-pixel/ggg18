// Красивый выбор валюты
let currentCurrency = 'RUB';
function setCurrency(val) {
    currentCurrency = val;
    document.getElementById('itemCurrency').value = val;
    document.getElementById('btn-currency-rub').classList.toggle('active', val === 'RUB');
    document.getElementById('btn-currency-usdt').classList.toggle('active', val === 'USDT');
}
document.addEventListener('DOMContentLoaded', function() {
    setCurrency('RUB');
});
const tg = window.Telegram.WebApp;
const BACKEND_URL = "https://petrificant-phung-elliptically.ngrok-free.dev";
const API_URL = `${BACKEND_URL}/api`;


const urlParams = new URLSearchParams(window.location.search);
let currentStoreId = urlParams.get('id');

// Переменные состояния
let storeCategory = 'goods';
let selectedStars = 0;

// Обязательные заголовки для работы через ngrok
const requestHeaders = {
    "ngrok-skip-browser-warning": "true",
    "Content-Type": "application/json"
};

// Безопасный вызов showPopup с fallback на showAlert для старых версий WebApp
function safeShowPopup(opts) {
    try {
        if (tg && typeof tg.showPopup === 'function') {
            tg.showPopup(opts);
            return;
        }
    } catch (e) {
        // fallthrough to alert
    }
    try {
        const message = (opts && (opts.message || opts.title)) || 'Оповещение';
        if (tg && typeof tg.showAlert === 'function') tg.showAlert(message);
        else alert(message);
    } catch (e) {
        // last resort
        try { alert(opts && (opts.message || opts.title) || 'Оповещение'); } catch(_){}
    }
}
// Безопасный вызов showAlert с fallback
function safeShowAlert(msgOrOpts) {
    try {
        if (typeof msgOrOpts === 'string') {
            if (tg && typeof tg.showAlert === 'function') {
                tg.showAlert(msgOrOpts);
                return;
            }
            alert(msgOrOpts);
            return;
        }
        // если передан объект, попробуем показать popup или alert
        const message = (msgOrOpts && (msgOrOpts.message || msgOrOpts.title)) || 'Оповещение';
        try {
            if (tg && typeof tg.showAlert === 'function') {
                tg.showAlert(message);
                return;
            }
        } catch (e) {
            // fallthrough
        }
        try { alert(message); } catch(_){}
    } catch (e) {
        try { alert(typeof msgOrOpts === 'string' ? msgOrOpts : (msgOrOpts && (msgOrOpts.message || msgOrOpts.title)) || 'Оповещение'); } catch(_){}
    }
}

// Безопасный showConfirm с fallback на window.confirm
function safeShowConfirm(message, callback) {
    try {
        if (tg && typeof tg.showConfirm === 'function') {
            tg.showConfirm(message, callback);
            return;
        }
    } catch (e) {
        // fallthrough to window.confirm
    }
    try {
        const ok = window.confirm(typeof message === 'string' ? message : (message && (message.message || message.title)) || 'Подтвердите действие');
        // emulate async callback used by tg.showConfirm
        callback(ok);
    } catch (e) {
        // last resort: assume not confirmed
        callback(false);
    }
}
async function initStorePage() {
    tg.expand();
    tg.BackButton.show();
    tg.BackButton.onClick(() => { window.location.href = 'index.html'; });

    const currentUserId = String(tg.initDataUnsafe?.user?.id || 0);
    console.log('DBG currentUserId:', currentUserId);

    try {
        let storeData;
        if (!currentStoreId) {
            // Добавили заголовки ngrok
            const resp = await fetch(`${API_URL}/stores/`, { headers: requestHeaders });
            const allStores = await resp.json();
            storeData = allStores.find(s => String(s.owner_id) === currentUserId);
            if (storeData) currentStoreId = storeData.id;
        } else {
            // Добавили заголовки ngrok и поправили путь к API
            const resp = await fetch(`${API_URL}/stores/${currentStoreId}`, { headers: requestHeaders });
            storeData = await resp.json();
        }

        if (!storeData) {
            safeShowAlert("Магазин не найден!");
            window.location.href = 'index.html';
            return;
        }

        // restore favorite state
        const favKey = `fav_store_${storeData.id}`;
        const favBtn = document.getElementById('favBtn');
        if (favBtn) {
            const isFav = localStorage.getItem(favKey) === '1';
            favBtn.innerText = isFav ? '♥' : '♡';
            if (isFav) favBtn.classList.add('fav-active');
        }

        storeCategory = storeData.category || 'goods';
        const fileSection = document.getElementById('fileUploadSection');
        if (fileSection) {
            fileSection.style.display = storeCategory === 'goods' ? 'block' : 'none';
        }

        document.getElementById('storeName').innerText = storeData.name;
        document.getElementById('storeDescription').innerText = storeData.description || "Без описания";
        
        // --- ИСПРАВЛЕНО: Путь к аватарке ---
        let rawAvatar = storeData.avatar_url || "";
        const cleanAvatar = rawAvatar.replace(/^\//, '');
        const avatarUrl = rawAvatar.startsWith('http') 
            ? rawAvatar 
            : `${API_URL}/${cleanAvatar || 'static/placeholder.png'}`;
        const avatarEl = document.getElementById('storeAvatar');
        avatarEl.src = avatarUrl;
        avatarEl.loading = 'lazy';

        const rating = storeData.rating || 5.0;
        const reviews = storeData.reviews_count || 0;
        document.getElementById('ratingValue').innerText = reviews > 0 ? rating.toFixed(1) : "Новый";
        document.getElementById('ratingCount').innerText = reviews > 0 ? `(${reviews} отзывов)` : "";

        const isOwner = String(storeData.owner_id) === currentUserId;
        console.log('DBG store owner_id:', storeData.owner_id, 'isOwner:', isOwner, 'items_count:', (storeData.items || []).length);
        const adminControls = document.getElementById('adminControls');
        if (adminControls) {
            if (isOwner) {
                adminControls.style.display = 'flex';
                document.getElementById('itemsTitle').innerText = "Мои товары";
            } else {
                adminControls.style.display = 'none';
                document.getElementById('itemsTitle').innerText = "Товары магазина";
            }
        }

        renderProducts(storeData.items || [], isOwner);

        // hide skeletons if any
        const skeletons = document.querySelectorAll('.skeleton');
        skeletons.forEach(s => s.remove());

    } catch (e) {
        console.error("Store Init Error:", e);
        safeShowAlert("Ошибка связи с сервером");
    }
}

// Покупка
async function buyItem(itemId) {
    try {
        tg.MainButton.setText("Создаем счет...").show().showProgress();

        const response = await fetch(`${API_URL}/orders/create`, {
            method: 'POST',
            headers: requestHeaders, // Используем общие заголовки
            body: JSON.stringify({
                item_id: itemId,
                customer_id: tg.initDataUnsafe?.user?.id
            })
        });

        const data = await response.json();
        tg.MainButton.hide();

        if (response.ok && data.pay_url) {
            tg.openLink(data.pay_url);
            safeShowPopup({
                title: "Счет сформирован",
                message: "Оплатите заказ во всплывающем окне.",
                buttons: [{type: 'ok'}]
            });
        } else {
            safeShowAlert("Ошибка: " + (data.detail || "Не удалось создать счет"));
        }
    } catch (e) {
        tg.MainButton.hide();
        safeShowAlert("Ошибка при создании заказа");
    }
}

// Favorites
function toggleFavorite() {
    const urlParams = new URLSearchParams(window.location.search);
    const id = urlParams.get('id');
    if (!id) return;
    const key = `fav_store_${id}`;
    const cur = localStorage.getItem(key) === '1';
    localStorage.setItem(key, cur ? '0' : '1');
    const btn = document.getElementById('favBtn');
    if (btn) {
        btn.innerText = cur ? '♡' : '♥';
        btn.classList.toggle('fav-active', !cur);
    }
}

// Share store link
function shareStore() {
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) return;
    const url = `${location.origin}${location.pathname}?id=${id}`;
    if (navigator.share) {
        navigator.share({ title: document.getElementById('storeName').innerText, url }).catch(()=>{});
    } else {
        navigator.clipboard.writeText(url).then(()=>{
            safeShowAlert('Ссылка скопирована в буфер обмена');
        }).catch(()=>{
            safeShowAlert('Не удалось скопировать ссылку');
        });
    }
}

// Отзыв
async function submitReview() {
    if (selectedStars === 0) return safeShowAlert("Выберите количество звезд");

    const data = {
        store_id: parseInt(currentStoreId),
        rating: selectedStars,
        comment: document.getElementById('reviewComment').value
    };

    try {
        const resp = await fetch(`${API_URL}/reviews/create`, {
            method: 'POST',
            headers: requestHeaders,
            body: JSON.stringify(data)
        });

        if (resp.ok) {
            safeShowAlert("Спасибо за отзыв!");
            closeRatingSheet();
            initStorePage(); 
        }
    } catch (e) {
        safeShowAlert("Ошибка при отправке отзыва");
    }
}

// Отрисовка товаров
function renderProducts(items, isOwner) {
    const grid = document.getElementById('myItemsGrid');
    if (!grid) return;
    console.log('DBG renderProducts called. items.length=', items?.length, 'isOwner=', isOwner);
    
    if (items.length === 0) {
        grid.innerHTML = '<p style="color:var(--hint-color); padding:20px; grid-column:1/3; text-align:center;">Товаров пока нет.</p>';
        return;
    }

    // Build DOM nodes instead of using complex nested template literals
    grid.innerHTML = '';
    items.forEach(item => {
        let rawImg = item.image_url || "";
        let itemImg = 'static/item-placeholder.png';
        if (rawImg.startsWith('/static')) {
            itemImg = rawImg;
        } else if (rawImg.startsWith('http')) {
            itemImg = rawImg;
        } else if (rawImg) {
            itemImg = `${API_URL}/${rawImg.replace(/^\/+/, '')}`;
        }

        const card = document.createElement('div');
        card.className = 'store-card';
        card.style.cssText = 'display: flex; flex-direction: column; height: auto; padding: 10px; background: var(--sec-bg-color); border-radius: 12px; cursor: pointer;';
        card.onclick = () => openProductModal(item, isOwner);

        const img = document.createElement('img');
        img.src = itemImg;
        img.style.cssText = 'width:120px; height:120px; object-fit:cover; border-radius:15px; margin-bottom:8px; display:block; margin-left:auto; margin-right:auto; background:var(--sec-bg-color);';
        img.onerror = function(){ this.onerror=null; this.src = BACKEND_URL + '/static/avatars/shop_8455066951.jfif'; };

        const info = document.createElement('div');
        info.style.cssText = 'flex:1; text-align:left;';
        const title = document.createElement('h4');
        title.style.cssText = 'margin:0; font-size:14px;';
        title.innerText = item.name || 'Без названия';
        const price = document.createElement('p');
        price.style.cssText = 'margin:5px 0; font-size:15px; color:var(--btn-color); font-weight:bold;';
        let currencySymbol = '₽';
        if (item.currency && item.currency.toUpperCase() === 'USDT') currencySymbol = '$';
        price.innerText = (item.price || 0) + ' ' + currencySymbol;
        info.appendChild(title);
        info.appendChild(price);

        card.appendChild(img);
        card.appendChild(info);

        if (isOwner) {
            const delBtn = document.createElement('button');
            delBtn.style.cssText = 'background:none; border:none; padding:5px; margin-top:5px; color:red; font-size:12px;';
            delBtn.innerText = '🗑 Удалить';
            delBtn.onclick = (e) => { e.stopPropagation(); safeShowConfirm('Вы уверены?', (ok) => { (async function(){ if (ok) { await deleteItem(item.id); closeProductModal(); } })(); }); };
            card.appendChild(delBtn);
        } else {
            const buyBtn = document.createElement('button');
            buyBtn.style.cssText = 'background:var(--btn-color); color:white; border:none; border-radius:8px; padding:8px; width:100%; font-weight:600; font-size:12px;';
            buyBtn.innerText = 'Купить';
            buyBtn.onclick = (e) => { e.stopPropagation(); buyItem(item.id); };
            card.appendChild(buyBtn);
        }

        grid.appendChild(card);
    });
}

// Product modal handlers
function openProductModal(item, isOwner) {
    try {
        // build image URL similar to renderProducts
        let rawImg = item.image_url || '';
        let imgUrl = 'static/item-placeholder.png';
        if (rawImg.startsWith('/static')) {
            imgUrl = rawImg;
        } else if (rawImg.startsWith('http')) {
            imgUrl = rawImg;
        } else if (rawImg) {
            imgUrl = `${API_URL}/${rawImg.replace(/^\/+/, '')}`;
        }
        document.getElementById('pmImage').src = imgUrl;
        document.getElementById('pmTitle').innerText = item.name || 'Без названия';
        let currencySymbol = '₽';
        if (item.currency && item.currency.toUpperCase() === 'USDT') currencySymbol = '$';
        document.getElementById('pmPrice').innerText = (item.price || 0) + ' ' + currencySymbol;
        document.getElementById('pmDesc').innerText = item.description || item.short_desc || 'Описание отсутствует.';

        const actions = document.getElementById('pmActions');
        actions.innerHTML = '';
        if (isOwner) {
            const del = document.createElement('button');
            del.className = 'add-item-btn';
            del.style.background = 'transparent';
            del.style.color = 'red';
            del.style.border = '1px solid rgba(0,0,0,0.06)';
            del.innerText = 'Удалить';
            del.onclick = function(e) {
                e.stopPropagation();
                safeShowConfirm('Вы уверены?', function(ok) {
                    (async function() {
                        if (ok) {
                            await deleteItem(item.id);
                            closeProductModal();
                        }
                    })();
                });
            };
            actions.appendChild(del);
        } else {
            const buy = document.createElement('button');
            buy.className = 'buy-btn';
            buy.innerText = 'Купить';
            buy.onclick = function(e) {
                e.stopPropagation();
                buyItem(item.id);
            };
            actions.appendChild(buy);
        }

        const overlay = document.getElementById('productOverlay');
        const modal = document.getElementById('productModal');

        // ensure initial state for animation
        modal.classList.remove('show');
        overlay.classList.remove('show');
        // show overlay first (makes modal visible in layout)
        overlay.classList.add('show');

        // Force a reflow then add show class to trigger transition
        requestAnimationFrame(function() {
            requestAnimationFrame(function() {
                modal.classList.add('show');
            });
        });
    } catch (e) {
        console.error('openProductModal error', e);
    }
}

function closeProductModal() {
    const overlay = document.getElementById('productOverlay');
    const modal = document.getElementById('productModal');
    if (modal) modal.classList.remove('show');
    // wait for modal transition then hide overlay
    setTimeout(()=> overlay.classList.remove('show'), 220);
}

// Создание товара
async function createNewItem() {

    const name = document.getElementById('itemName').value.trim();
    const price = document.getElementById('itemPrice').value;
    const desc = document.getElementById('itemDesc').value.trim();
    const fileInput = document.getElementById('itemFileInput');
    const digitalFile = document.getElementById('digitalFile');
    const currency = document.getElementById('itemCurrency').value;

    if (!name || !price) return safeShowAlert("Заполните название и цену!");

    const formData = new FormData();
    formData.append('name', name);
    formData.append('price', price);
    formData.append('currency', currency);
    formData.append('description', desc);
    formData.append('store_id', currentStoreId);

    if (fileInput.files[0]) formData.append('file', fileInput.files[0]);

    if (storeCategory === 'goods' && digitalFile && digitalFile.files[0]) {
        formData.append('digital_content', digitalFile.files[0]);
    }

    tg.MainButton.setText("Публикуем...").show().showProgress();

    try {
        const response = await fetch(`${API_URL}/products/create`, {
            method: 'POST',
            headers: { "ngrok-skip-browser-warning": "true" }, // Важно: для FormData Content-Type не ставим!
            body: formData
        });

        const respJson = await response.json().catch(() => null);
        console.log('create product response', response.status, respJson);

        if (response.ok) {
            safeShowAlert("Успешно добавлено!");
            closeItemSheet();
            initStorePage();
        } else {
            safeShowAlert("Ошибка при создании товара: " + (respJson && respJson.detail ? respJson.detail : response.status));
        }
    } catch (e) {
        safeShowAlert("Нет связи с сервером");
    } finally {
        tg.MainButton.hide();
        tg.MainButton.hideProgress();
    }
}

// Удаление товара
async function deleteItem(id) {
    safeShowConfirm("Вы уверены?", (ok) => {
        (async function(){
            if (ok) {
                try {
                    const resp = await fetch(`${API_URL}/products/${id}`, { 
                        method: 'DELETE',
                        headers: requestHeaders
                    });
                    const j = await resp.json().catch(()=>null);
                    console.log('delete product response', resp.status, j);
                    if (resp.ok) initStorePage();
                } catch (e) {
                    safeShowAlert("Ошибка удаления");
                }
            }
        })();
    });
}

// Остальные функции (rating, sheets) без изменений
function setRating(n) {
    selectedStars = n;
    const stars = document.querySelectorAll('.stars-selector span');
    stars.forEach((s, i) => {
        if (i < n) {
            s.innerText = '★';
            s.classList.add('star-active');
        } else {
            s.innerText = '☆';
            s.classList.remove('star-active');
        }
    });
}

function openRatingSheet() {
    document.getElementById('ratingSheet').classList.add('show');
    document.getElementById('ratingOverlay').style.display = 'block';
}

function closeRatingSheet() {
    document.getElementById('ratingSheet').classList.remove('show');
    document.getElementById('ratingOverlay').style.display = 'none';
}

function openItemSheet() {
    document.getElementById('itemSheet').classList.add('show');
    document.getElementById('itemOverlay').style.display = 'block';
}

function closeItemSheet() {
    document.getElementById('itemSheet').classList.remove('show');
    document.getElementById('itemOverlay').style.display = 'none';
}

function previewItemImage(input) {
    const file = input.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const preview = document.getElementById('itemPreview');
            preview.src = e.target.result;
            preview.style.display = 'block';
            document.getElementById('itemPlusIcon').style.display = 'none';
        }
        reader.readAsDataURL(file);
    }
}

initStorePage();