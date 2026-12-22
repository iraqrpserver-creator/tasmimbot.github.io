import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.0';

const SUPABASE_URL = 'https://kwdadesdmclthvvgijmp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_SGP068DmJtpaLjimO4WIgQ_uE5xW06N';
const db = createClient(SUPABASE_URL, SUPABASE_KEY);
const money = n => `${Number(n || 0).toLocaleString('en-US')} د.ع`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const orderStatusLabel = status => ({ pending: 'قيد المراجعة', confirmed: 'تم قبول الطلب', processing: 'تم التجهيز', shipped: 'قيد التوصيل', delivered: 'تم التسليم', delayed: 'مؤجل', cancelled: 'ملغي', returned: 'راجع' }[status] || status);
const toast = message => {
  const node = document.querySelector('#toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('show'), 3000);
};
const announce = message => toast(message);
let products = [];
let cart = (() => {
  try { return JSON.parse(localStorage.getItem('tasmim_cart') || '[]'); }
  catch { return []; }
})();

const style = document.createElement('style');
style.textContent = `
  .cart-modal .modalbox { width:min(720px,100%); max-height:90vh; overflow:auto; }
  .cart-line { display:grid; grid-template-columns:1fr auto auto; gap:10px; align-items:center; padding:14px 0; border-bottom:1px solid #343741; }
  .cart-line small { display:block; color:#a8abb3; margin-top:4px; }
  .cart-actions { display:flex; align-items:center; gap:7px; }
  .cart-actions button { min-width:34px; padding:7px; border:1px solid #454b3b; background:#22251c; color:#fff; }
  .cart-summary { display:flex; justify-content:space-between; padding:16px 0; font-weight:700; }
  .checkout-fields { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
  .checkout-fields label { display:flex; flex-direction:column; gap:5px; font-size:12px; }
  .checkout-fields .wide { grid-column:1/-1; }
  .checkout-fields input,.checkout-fields textarea { width:100%; padding:11px; border:1px solid #454b3b; background:#10120d; color:#fff; }
  .detail-photo { width:100%; aspect-ratio:1/1; object-fit:cover; background:#ecefe4; }
  .productDetails { width:100%; border:0; background:transparent; color:inherit; text-align:right; font-weight:700; cursor:pointer; }
  @media(max-width:520px) { .checkout-fields { grid-template-columns:1fr; } .checkout-fields .wide { grid-column:auto; } .cart-line { grid-template-columns:1fr auto; } .cart-line > b { grid-column:1; } }
`;
document.head.append(style);

const modal = document.createElement('div');
modal.className = 'modal hidden cart-modal';
modal.id = 'storeModal';
modal.innerHTML = '<div class="modalbox" role="dialog" aria-modal="true"><button class="close" data-close aria-label="إغلاق">×</button><div id="storeModalBody"></div></div>';
document.body.append(modal);
const modalBody = modal.querySelector('#storeModalBody');

function openModal(content) {
  modalBody.innerHTML = content;
  modal.classList.remove('hidden');
}
function closeModal() { modal.classList.add('hidden'); }
function saveCart() {
  localStorage.setItem('tasmim_cart', JSON.stringify(cart));
  document.querySelector('#cartCount').textContent = String(cart.reduce((sum, item) => sum + item.quantity, 0));
}
function productPhoto(product) {
  const media = product.product_media || [];
  const image = media.find(item => item.is_primary) || media[0];
  return image ? db.storage.from('tasmim-products').getPublicUrl(image.storage_path).data.publicUrl : '';
}
function variantText(variant) {
  return [variant?.size, variant?.color].filter(Boolean).join(' / ') || 'قياس موحد';
}
function getVariant(product, id) {
  return (product.product_variants || []).find(variant => variant.id === id);
}
function findProduct(id) { return products.find(product => product.id === id); }
function addToCart(productId, variantId) {
  const product = findProduct(productId);
  if (!product) return toast('المنتج غير متاح حالياً');
  const variants = product.product_variants || [];
  if (variants.length && !variantId) return toast('اختر المقاس أو اللون أولاً');
  const variant = variantId ? getVariant(product, variantId) : null;
  if (variantId && (!variant || variant.stock_quantity < 1)) return toast('هذا المقاس غير متوفر');
  const existing = cart.find(item => item.product_id === productId && item.variant_id === (variantId || null));
  if (existing && variant && existing.quantity >= variant.stock_quantity) return toast('وصلت إلى كامل الكمية المتوفرة');
  if (existing) existing.quantity += 1;
  else cart.push({ product_id: productId, variant_id: variantId || null, quantity: 1 });
  saveCart();
  toast('أُضيف المنتج إلى السلة');
}
function cartTotal() {
  return cart.reduce((sum, item) => sum + Number(findProduct(item.product_id)?.price_iqd || 0) * item.quantity, 0);
}
function renderCart() {
  saveCart();
  const lines = cart.map((item, index) => {
    const product = findProduct(item.product_id);
    if (!product) return `<div class="cart-line"><span>منتج لم يعد متاحاً</span><span></span><button class="btn outline" data-remove="${index}">إزالة</button></div>`;
    const variant = item.variant_id ? getVariant(product, item.variant_id) : null;
    return `<div class="cart-line"><div><b>${escapeHtml(product.name)}</b><small>${escapeHtml(variantText(variant))} · ${money(product.price_iqd)} للقطعة</small></div><div class="cart-actions"><button type="button" data-minus="${index}" aria-label="تقليل الكمية">−</button><span>${item.quantity}</span><button type="button" data-plus="${index}" aria-label="زيادة الكمية">+</button></div><button type="button" class="btn outline" data-remove="${index}">إزالة</button></div>`;
  }).join('');
  modalBody.innerHTML = `<button class="close" data-close aria-label="إغلاق">×</button><h2>سلة المشتريات</h2>${lines || '<p>السلة فارغة حالياً.</p>'}${lines ? `<div class="cart-summary"><span>قيمة المنتجات</span><span>${money(cartTotal())}</span></div><div class="cart-summary"><span>التوصيل</span><span>${money(5000)}</span></div><div class="cart-summary"><b>الإجمالي</b><b>${money(cartTotal()+5000)}</b></div><p style="font-size:12px;color:#a8abb3">أجور التوصيل 5,000 د.ع لكل المحافظات. بغداد: يومان إلى 3 أيام؛ المحافظات الأخرى: 3 إلى 4 أيام. الدفع الإلكتروني غير مربوط حالياً.</p><form id="checkoutForm"><div class="checkout-fields"><label>الاسم الكامل<input name="customer_name" required minlength="2" autocomplete="name"></label><label>رقم الهاتف<input name="customer_phone" required minlength="8" autocomplete="tel"></label><label>المحافظة<input name="city" required minlength="2" autocomplete="address-level1"></label><label class="wide">أقرب نقطة أو معلم واضح<input name="notes" required minlength="2" autocomplete="off"></label><label class="wide">العنوان بالتفصيل<textarea name="address" required minlength="5" rows="3" autocomplete="street-address"></textarea></label></div><button class="btn lime" style="width:100%;margin-top:14px">إرسال الطلب</button></form>` : ''}`;
}
function openCart() {
  renderCart();
  modal.classList.remove('hidden');
}
function openProduct(product) {
  const image = productPhoto(product);
  const variants = product.product_variants || [];
  openModal(`<button class="close" data-close aria-label="إغلاق">×</button>${image ? `<img class="detail-photo" src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}">` : ''}<h2>${escapeHtml(product.name)}</h2><p>${escapeHtml(product.description || '')}</p><div class="cart-summary"><span>السعر</span><b>${money(product.price_iqd)}</b></div>${variants.length ? `<label>المقاس / اللون<select id="detailVariant" style="display:block;width:100%;padding:11px;margin-top:7px"><option value="">اختر المقاس أو اللون</option>${variants.map(variant => `<option value="${variant.id}" ${variant.stock_quantity < 1 ? 'disabled' : ''}>${escapeHtml(variantText(variant))} — المتوفر ${variant.stock_quantity}</option>`).join('')}</select></label>` : ''}<button type="button" class="btn lime" id="detailAdd" style="width:100%;margin-top:14px">أضف إلى السلة</button>`);
  modal.querySelector('#detailAdd').onclick = () => {
    addToCart(product.id, modal.querySelector('#detailVariant')?.value || null);
  };
}
async function getSession() {
  const { data } = await db.auth.getSession();
  return data.session;
}
async function openAccount() {
  document.querySelectorAll('main > section').forEach(section => section.classList.toggle('hidden', section.id !== 'account'));
  document.querySelector('#hero').classList.add('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  const body = document.querySelector('#accountBody');
  const session = await getSession();
  if (!session) {
    body.innerHTML = '<p>سجّل الدخول لعرض طلباتك.</p><button type="button" class="btn lime" id="accountLogin">تسجيل الدخول</button>';
    body.querySelector('#accountLogin').onclick = () => document.querySelector('#authOpen').click();
    return;
  }
  body.textContent = 'جارٍ تحميل الطلبات...';
  const { data: orders, error } = await db.from('orders').select('id,order_number,status,total_iqd,created_at').eq('customer_user_id', session.user.id).order('created_at', { ascending: false }).limit(100);
  if (error) { body.textContent = 'تعذر تحميل طلبات الحساب.'; return; }
  body.innerHTML = `<p>${escapeHtml(session.user.email || '')}</p>${orders?.length ? `<div style="overflow:auto"><table class="table"><tr><th>رقم الطلب</th><th>التاريخ</th><th>الحالة</th><th>الإجمالي</th></tr>${orders.map(order => `<tr><td>#${escapeHtml(order.order_number)}</td><td>${new Date(order.created_at).toLocaleDateString('ar-IQ')}</td><td>${escapeHtml(orderStatusLabel(order.status))}</td><td>${money(order.total_iqd)}</td></tr>`).join('')}</table></div>` : '<p>لا توجد طلبات مرتبطة بهذا الحساب بعد.</p>'}`;
}
async function submitOrder(event) {
  event.preventDefault();
  if (!cart.length) return toast('السلة فارغة');
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  const items = cart.map(item => ({ product_id: item.product_id, variant_id: item.variant_id, quantity: item.quantity }));
  try {
    const session = await getSession();
    const response = await fetch(`${SUPABASE_URL}/functions/v1/tasmim-api`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) },
      body: JSON.stringify({ action: 'create-order', ...values, delivery_fee_iqd: 5000, referral_code: new URLSearchParams(location.search).get('ref') || sessionStorage.getItem('tasmim_ref') || null, items })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'تعذر إرسال الطلب');
    cart = [];
    saveCart();
    sessionStorage.removeItem('tasmim_ref');
    closeModal();
    toast(`تم إرسال الطلب. الإجمالي ${money(result.order.total_iqd)}`);
    if (!document.querySelector('#account').classList.contains('hidden')) openAccount();
  } catch (error) { toast(error.message || 'تعذر إرسال الطلب'); }
}

document.querySelector('#cartOpen').addEventListener('click', openCart);
document.addEventListener('click', event => {
  const addButton = event.target.closest('[data-buy]');
  if (addButton) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const card = addButton.closest('.card');
    addToCart(addButton.dataset.buy, card?.querySelector(`[id="v-${addButton.dataset.buy}"]`)?.value || null);
    return;
  }
  if (event.target.closest('[data-tab="account"]')) {
    event.preventDefault();
    event.stopImmediatePropagation();
    openAccount();
    return;
  }
  const detailTarget = event.target.closest('.photo, .card h3');
  if (detailTarget) {
    const card = detailTarget.closest('.card');
    const id = card?.querySelector('[data-buy]')?.dataset.buy;
    const product = id && findProduct(id);
    if (product) { event.preventDefault(); event.stopImmediatePropagation(); openProduct(product); }
    return;
  }
  const closeButton = event.target.closest('[data-close]');
  if (closeButton || event.target === modal) { closeModal(); return; }
  const plus = event.target.closest('[data-plus]');
  const minus = event.target.closest('[data-minus]');
  const remove = event.target.closest('[data-remove]');
  const index = Number(plus?.dataset.plus ?? minus?.dataset.minus ?? remove?.dataset.remove);
  if (Number.isInteger(index) && cart[index]) {
    if (remove) cart.splice(index, 1);
    else if (plus) {
      const item = cart[index];
      const variant = item.variant_id ? getVariant(findProduct(item.product_id) || {}, item.variant_id) : null;
      if (variant && item.quantity >= variant.stock_quantity) return toast('وصلت إلى كامل الكمية المتوفرة');
      item.quantity += 1;
    } else if (minus) {
      cart[index].quantity -= 1;
      if (cart[index].quantity < 1) cart.splice(index, 1);
    }
    renderCart();
  }
}, true);
modal.addEventListener('submit', event => {
  if (event.target.id === 'checkoutForm') submitOrder(event);
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });

async function init() {
  const { data, error } = await db.from('products').select('id,name,description,price_iqd,product_media(storage_path,is_primary),product_variants(id,size,color,stock_quantity)').eq('status', 'active');
  if (error) console.warn('TASMIM product details unavailable', error.message);
  products = data || [];
  saveCart();
}
init();

