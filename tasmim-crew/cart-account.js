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
style.textContent += '.orderTimeline{min-width:200px}.orderTimeline strong{display:block;font-size:12px;margin-bottom:6px}.orderSteps{display:flex;gap:3px;flex-wrap:wrap}.orderStep{font-size:9px;color:#777;border-top:2px solid #454b3b;padding-top:4px}.orderStep.done{color:#b2d900;border-color:#c6f000}.orderStatusSpecial{color:#da9d58}.detail-wrap{display:grid;grid-template-columns:1.1fr 1fr;gap:18px;align-items:start}.detail-photo{max-height:66vh;object-fit:contain;border-radius:5px}.detail-option{margin:14px 0}.detail-option b{display:block;margin-bottom:8px}.detail-sizes{display:flex;flex-wrap:wrap;gap:7px}.detail-size{border:1px solid #41443c;background:#20221b;color:#fff;padding:9px 12px;border-radius:4px}.detail-size[aria-pressed=true]{background:#c6f000;color:#111;border-color:#c6f000}.detail-colors{display:flex;gap:9px;flex-wrap:wrap}.detail-color{width:30px;height:30px;border-radius:50%;border:2px solid #85897f}.detail-color[aria-pressed=true]{outline:2px solid #c6f000;outline-offset:3px}.detail-quantity{display:flex;align-items:center;justify-content:space-between;margin-top:12px}.detail-quantity input{width:90px;padding:9px;background:#0e0f0c;color:white;border:1px solid #40433a}@media(max-width:620px){.detail-wrap{grid-template-columns:1fr}.detail-photo{max-height:42vh}}';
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
  const media=product.product_media||[];
  const image=media.find(item=>item.is_primary)||media[0];
  if(image)return db.storage.from('tasmim-products').getPublicUrl(image.storage_path).data.publicUrl;
  const files={'essential-hoodie':'hoodie-light.jpg','hoodie-medium':'hoodie-medium.jpg','hoodie-oversized':'hoodie-oversized.jpg','hoodie-premium-zip':'hoodie-premium-zip.jpg','ring-tshirt':'tshirt-ring.jpg','tshirt-special-sizes':'tshirt-special-sizes.jpg','tshirt-half-oversized':'tshirt-half-oversized.jpg','light-zip-sweater':'sweater-light-zip.jpg'};
  return './assets/catalog/'+(files[product.slug]||'hoodie-light.jpg')+'?v=20261223-color-stock-studio-v4';
}function variantText(variant) {
  return [variant?.size, variant?.color].filter(Boolean).join(' / ') || 'قياس موحد';
}
function getVariant(product, id) {
  return (product.product_variants || []).find(variant => variant.id === id);
}
function findProduct(id) { return products.find(product => product.id === id); }
function addToCart(productId, variantId, quantity=1) {
  const product=findProduct(productId);
  if(!product)return toast('المنتج غير متاح حالياً');
  const variants=product.product_variants||[];
  if(variants.length&&!variantId)return toast('اختر المقاس واللون أولاً');
  const variant=variantId?getVariant(product,variantId):null;
  const count=Math.max(1,Math.floor(Number(quantity)||1));
  if(!variant||variant.stock_quantity<count)return toast('هذا الخيار غير متوفر بالكمية المطلوبة');
  if(Number(product.price_iqd)<1)return toast('سعر المنتج قيد التحديد');
  const existing=cart.find(item=>item.product_id===productId&&item.variant_id===(variantId||null));
  if(existing&&existing.quantity+count>variant.stock_quantity)return toast('وصلت إلى كامل الكمية المتوفرة');
  if(existing)existing.quantity+=count;
  else cart.push({product_id:productId,variant_id:variantId||null,quantity:count});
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
function colorHex(color){
 return ({black:'#11120e',white:'#f5f5ef',brown:'#755743',maroon:'#792c3a',blue:'#234a95',turquoise:'#27b5b7',indigo:'#34428f',olive:'#596a3c',pink:'#d785a4',beige:'#c8ad87',gray:'#858782','off-white':'#e9e7dc'})[String(color||'').toLowerCase()]||'#777';
}
function colorMatrix(color){
 const hex=colorHex(color)==='#f5f5ef'?'#d9d9d3':colorHex(color);
 const rgb=hex.match(/[a-f\d]{2}/gi)?.map(value=>parseInt(value,16)/255)||[.4,.4,.4];
 return `${(1-rgb[0]).toFixed(4)} 0 0 0 ${rgb[0].toFixed(4)} 0 ${(1-rgb[1]).toFixed(4)} 0 0 ${rgb[1].toFixed(4)} 0 0 ${(1-rgb[2]).toFixed(4)} 0 ${rgb[2].toFixed(4)} 0 0 0 1 0`;
}
function setProductPhotoColor(color){
 const matrix=modal.querySelector('#productColorMatrix');
 const photo=modal.querySelector('.detail-photo');
 if(!matrix||!photo)return;
 if(!color){photo.style.filter='';return}
 matrix.setAttribute('values',colorMatrix(color));
 photo.style.filter='url(#productGarmentColor)';
}
function colorName(color){
 const map={black:'أسود',white:'أبيض',brown:'جوزي',maroon:'ماروني',blue:'أزرق',turquoise:'تركواز',indigo:'نيلي',olive:'زيتوني',pink:'وردي',beige:'بيج',gray:'رصاصي','off-white':'أوف وايت'};
 return map[String(color||'').toLowerCase()]||color||'';
}
function openProduct(product) {
 const image=productPhoto(product);
 const variants=product.product_variants||[];
 const sizes=[...new Set(variants.map(v=>v.size).filter(Boolean))];
 const colors=[...new Set(variants.map(v=>v.color).filter(Boolean))];
 const initial=variants[0]||null;
 let selectedSize=initial?.size||null;
 let selectedColor=initial?.color||null;
 const sizeButtons=sizes.map(size=>'<button type="button" class="detail-size" data-detail-size="'+escapeHtml(size)+'" aria-pressed="'+(size===selectedSize)+'">'+escapeHtml(size)+'</button>').join('');
 const colorButtons=colors.map(color=>'<button type="button" class="detail-color" data-detail-color="'+escapeHtml(color)+'" aria-label="'+escapeHtml(colorName(color))+'" title="'+escapeHtml(colorName(color))+'" aria-pressed="'+(color===selectedColor)+'" style="background:'+colorHex(color)+'"></button>').join('');
 const noVariants=variants.length?'':'<p>المقاسات والألوان غير مضافة لهذا المنتج بعد.</p>';
 let html='<button class="close" data-close aria-label="إغلاق">×</button><svg class="color-filter-defs" aria-hidden="true"><filter id="productGarmentColor" color-interpolation-filters="sRGB"><feColorMatrix id="productColorMatrix" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/></filter></svg><div class="detail-wrap">'+
  (image?'<img class="detail-photo" src="'+escapeHtml(image)+'" alt="'+escapeHtml(product.name)+'">':'')+
  '<div class="detail-content"><div class="eyebrow">PRODUCT / '+escapeHtml(product.slug||'')+'</div><h2>'+escapeHtml(product.name)+'</h2><p>'+escapeHtml(product.description||'')+'</p>'+
  '<div class="cart-summary"><span>السعر</span><b>'+money(product.price_iqd)+'</b></div>'+
  (sizes.length?'<div class="detail-option"><b>المقاس</b><div class="detail-sizes">'+sizeButtons+'</div></div>':'')+
  (colors.length?'<div class="detail-option"><b>اللون</b><div class="detail-colors">'+colorButtons+'</div><small id="selectedColorName"></small></div>':'')+
  noVariants+'<p id="variantAvailability" class="stock-pill out">اختر المقاس واللون</p>'+
  '<label class="detail-quantity">الكمية<input id="detailQuantity" type="number" min="1" value="1" inputmode="numeric"></label>'+
  '<button type="button" class="btn lime" id="detailAdd" style="width:100%;margin-top:14px" disabled>أضف إلى السلة</button></div></div>';
 openModal(html);
 const update=()=>{
  const variant=variants.find(v=>(!selectedSize||v.size===selectedSize)&&(!selectedColor||v.color===selectedColor))||null;
  modal.querySelectorAll('[data-detail-size]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.detailSize===selectedSize)));
  modal.querySelectorAll('[data-detail-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.detailColor===selectedColor)));
  setProductPhotoColor(selectedColor);
  const status=modal.querySelector('#variantAvailability');
  const add=modal.querySelector('#detailAdd');
  if(variant){
   status.textContent=variant.stock_quantity>0?'المخزون المتوفر: '+variant.stock_quantity:'غير متوفر حالياً';
   status.classList.toggle('out',variant.stock_quantity<1);
   add.disabled=variant.stock_quantity<1||Number(product.price_iqd)<1;
   modal.querySelector('#detailQuantity').max=String(Math.max(1,variant.stock_quantity));
   const colorNode=modal.querySelector('#selectedColorName');if(colorNode)colorNode.textContent=selectedColor?colorName(selectedColor):'';
  }else{
   status.textContent='لا يوجد مخزون مسجل لهذا الخيار';
   status.classList.add('out');add.disabled=true;
  }
 };
 modal.querySelectorAll('[data-detail-size]').forEach(b=>b.onclick=()=>{selectedSize=b.dataset.detailSize;update()});
 modal.querySelectorAll('[data-detail-color]').forEach(b=>b.onclick=()=>{selectedColor=b.dataset.detailColor;update()});
 update();
 modal.querySelector('#detailAdd').onclick=()=>{
  const variant=variants.find(v=>(!selectedSize||v.size===selectedSize)&&(!selectedColor||v.color===selectedColor));
  if(!variant)return toast('اختر المقاس واللون');
  const quantity=Math.max(1,Math.min(Number(variant.stock_quantity),Number(modal.querySelector('#detailQuantity').value)||1));
  addToCart(product.id,variant.id,quantity);
 };
}
function openTwin(){
 const options=products.filter(p=>p.slug?.startsWith('hoodie')).flatMap(p=>(p.product_variants||[]).filter(v=>Number(v.stock_quantity)>0).map(v=>({product:p,variant:v})));
 if(!options.length){
  openModal('<button class="close" data-close aria-label="إغلاق">×</button><div class="eyebrow">TWIN / TWO PIECES</div><h2>اختيار Twin</h2><p>اختَر قياس كل قطعة بشكل مستقل. حالياً ماكو مخزون مسجل للهوديات، لذلك ما نقدر نضيف طلباً للسلة.</p>');
  return;
 }
 const choiceList=options.map(x=>'<option value="'+x.product.id+'|'+x.variant.id+'">'+escapeHtml(x.product.name)+' — '+escapeHtml(variantText(x.variant))+' — '+x.variant.stock_quantity+' متوفر</option>').join('');
 openModal('<button class="close" data-close aria-label="إغلاق">×</button><div class="eyebrow">TWIN / TWO PIECES</div><h2>اختيار القطعتين</h2><label>القطعة الأولى<select id="twinOne">'+choiceList+'</select></label><label>القطعة الثانية<select id="twinTwo">'+choiceList+'</select></label><button class="btn lime" id="twinAdd" type="button" style="width:100%">أضف القطعتين للسلة</button>');
 modal.querySelector('#twinAdd').onclick=()=>{
  const a=modal.querySelector('#twinOne').value.split('|'),b=modal.querySelector('#twinTwo').value.split('|');
  const va=getVariant(findProduct(a[0])||{},a[1]),vb=getVariant(findProduct(b[0])||{},b[1]);
  if(!va||!vb||va.stock_quantity<1||vb.stock_quantity<1){toast('المخزون غير كافٍ');return}
  if(a[0]===b[0]&&a[1]===b[1]&&va.stock_quantity<2){toast('المخزون لا يكفي لقطعتين من الخيار نفسه');return}
  addToCart(a[0],a[1],1);addToCart(b[0],b[1],1);closeModal();
 };
}
async function getSession() {
  const { data } = await db.auth.getSession();
  return data.session;
}
function statusTimeline(status){
 const steps=[['pending','قيد المراجعة'],['confirmed','تم قبول الطلب'],['processing','تم التجهيز'],['shipped','قيد التوصيل'],['delivered','تم التسليم']];
 const current=steps.findIndex(step=>step[0]===status);
 if(current<0)return '<strong class="orderStatusSpecial">'+escapeHtml(orderStatusLabel(status))+'</strong>';
 return '<div class="orderTimeline"><strong>'+escapeHtml(orderStatusLabel(status))+'</strong><div class="orderSteps">'+steps.map((step,index)=>'<span class="orderStep '+(index<=current?'done':'')+'">'+escapeHtml(step[1])+'</span>').join('')+'</div></div>';
}async function openAccount() {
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
  body.innerHTML = `<p>${escapeHtml(session.user.email || '')}</p>${orders?.length ? `<div style="overflow:auto"><table class="table"><tr><th>رقم الطلب</th><th>التاريخ</th><th>الحالة</th><th>الإجمالي</th></tr>${orders.map(order => `<tr><td>#${escapeHtml(order.order_number)}</td><td>${new Date(order.created_at).toLocaleDateString('ar-IQ')}</td><td>${statusTimeline(order.status)}</td><td>${money(order.total_iqd)}</td></tr>`).join('')}</table></div>` : '<p>لا توجد طلبات مرتبطة بهذا الحساب بعد.</p>'}`;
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
    const id = card?.querySelector('[data-product-detail]')?.dataset.productDetail || card?.querySelector('[data-buy]')?.dataset.buy;
    const product = id && findProduct(id);
    if (product) { event.preventDefault(); event.stopImmediatePropagation(); openProduct(product); }
    return;
  }
  const detailButton=event.target.closest('[data-product-detail]');
  if(detailButton){const p=findProduct(detailButton.dataset.productDetail);if(p){event.preventDefault();event.stopImmediatePropagation();openProduct(p)}return}
  if(event.target.closest('[data-twin-start]')){event.preventDefault();event.stopImmediatePropagation();openTwin();return}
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
  const { data, error } = await db.from('products').select('id,name,slug,description,price_iqd,product_media(storage_path,is_primary),product_variants(id,size,color,stock_quantity)').eq('status', 'active');
  if (error) console.warn('TASMIM product details unavailable', error.message);
  products = data || [];
  saveCart();
}
init();


