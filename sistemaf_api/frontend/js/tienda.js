const API='';
const $=s=>document.querySelector(s);
let products=[],cart=[],category='todos';
const money=n=>'S/ '+Number(n).toFixed(2);
const kind=name=>{const n=name.toLowerCase();if(/laptop|notebook/.test(n))return'laptop';if(/aud[ií]fono|head|parlante/.test(n))return'audio';if(/monitor|pantalla/.test(n))return'monitor';return'accesorio'};
const emoji=name=>{const k=kind(name);return k==='laptop'?'💻':k==='audio'?'🎧':k==='monitor'?'🖥️':/mouse/.test(name.toLowerCase())?'🖱️':/teclado/.test(name.toLowerCase())?'⌨️':'⚡'};
async function load(){
 try{
  const r=await fetch(API+'/tienda/catalogo');if(!r.ok)throw Error('No se pudo cargar el catálogo');
  products=await r.json();renderProducts();loadDistricts();
 }catch(e){$('#products').innerHTML='<div class="empty-products">No se pudo conectar con la tienda. Verifica que MySQL y la API estén encendidos.</div>';}
}
function renderProducts(){
 const q=$('#search').value.toLowerCase();
 const list=products.filter(p=>(category==='todos'||kind(p.nombrep)===category)&&p.nombrep.toLowerCase().includes(q));
 $('#products').innerHTML=list.length?list.map(p=>`<article class="product-card"><div class="product-visual"><span class="product-tag">${kind(p.nombrep)}</span><span class="emoji">${emoji(p.nombrep)}</span></div><div class="product-info"><small>TECNOLOGÍA · DISPONIBLE</small><h3>${escapeHtml(p.nombrep)}</h3><div class="product-bottom"><div><div class="price">${money(p.precio)}</div><div class="stock">${p.stock} unidades disponibles</div></div><button class="add" data-add="${p.codigop}" aria-label="Agregar ${escapeHtml(p.nombrep)}">+</button></div></div></article>`).join(''):'<div class="empty-products">No encontramos productos con esa búsqueda.</div>';
 document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>add(Number(b.dataset.add)));
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function add(id){const p=products.find(x=>x.codigop===id);if(!p)return;const row=cart.find(x=>x.id===id);if(row){if(row.qty>=p.stock){toast('No hay más unidades disponibles');return}row.qty++}else cart.push({id,qty:1});renderCart();toast('Producto agregado al carrito');}
function renderCart(){
 const count=cart.reduce((a,x)=>a+x.qty,0),subtotal=cart.reduce((a,x)=>a+x.qty*Number(products.find(p=>p.codigop===x.id)?.precio||0),0);
 $('#cart-count').textContent=count;$('#drawer-count').textContent=`(${count})`;$('#subtotal').textContent=money(subtotal);
 $('#cart-items').innerHTML=cart.length?cart.map(x=>{const p=products.find(p=>p.codigop===x.id);return `<div class="cart-row"><div class="cart-emoji">${emoji(p.nombrep)}</div><div><strong>${escapeHtml(p.nombrep)}</strong><small>${money(p.precio)} c/u</small><div class="qty"><button data-dec="${x.id}">−</button>${x.qty}<button data-inc="${x.id}">+</button></div></div><b>${money(p.precio*x.qty)}</b></div>`}).join(''):'<p class="empty">Tu carrito está vacío.</p>';
 document.querySelectorAll('[data-dec]').forEach(b=>b.onclick=()=>change(+b.dataset.dec,-1));document.querySelectorAll('[data-inc]').forEach(b=>b.onclick=()=>change(+b.dataset.inc,1));
}
function change(id,n){const row=cart.find(x=>x.id===id),p=products.find(x=>x.codigop===id);if(!row)return;if(n>0&&row.qty>=p.stock){toast('Stock máximo alcanzado');return}row.qty+=n;if(row.qty<=0)cart=cart.filter(x=>x.id!==id);renderCart();}
function openCart(){ $('#drawer').classList.add('open');$('#backdrop').classList.add('show');}
function closeCart(){ $('#drawer').classList.remove('open');$('#backdrop').classList.remove('show');}
async function loadDistricts(){try{const r=await fetch(API+'/tienda/distritos');if(!r.ok)throw 0;const ds=await r.json();$('#district').innerHTML='<option value="">Selecciona tu distrito</option>'+ds.map(d=>`<option value="${d.codigod}">${escapeHtml(d.nombred)}</option>`).join('')}catch{$('#district').innerHTML='<option value="">No se pudieron cargar</option>';}}
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2600);}
$('#search').addEventListener('input',renderProducts);
$('#filters').addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;category=b.dataset.filter;document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===b));renderProducts();});
$('#open-cart').onclick=openCart;$('#close-cart').onclick=closeCart;$('#backdrop').onclick=closeCart;
$('#checkout-open').onclick=()=>{if(!cart.length){toast('Agrega al menos un producto');return}closeCart();$('#checkout-modal').classList.add('show');};
$('#checkout-close').onclick=()=>$('#checkout-modal').classList.remove('show');
$('#checkout-modal').addEventListener('click',e=>{if(e.target.id==='checkout-modal')$('#checkout-modal').classList.remove('show')});
$('#checkout-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=e.submitter,err=$('#checkout-error');err.style.display='none';btn.disabled=true;btn.textContent='Registrando pedido...';
 const f=new FormData(e.currentTarget),payload={nombre:f.get('nombre'),apellido:f.get('apellido'),telefono:f.get('telefono'),direccion:f.get('direccion'),distritoId:Number(f.get('distritoId')),items:cart.map(x=>({productoId:x.id,cantidad:x.qty}))};
 try{const r=await fetch(API+'/tienda/pedidos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await r.json();if(!r.ok)throw Error(data.error||'No se pudo registrar el pedido');$('#checkout-modal').classList.remove('show');e.currentTarget.reset();cart=[];await load();renderCart();toast(`¡Pedido #${data.pedido} registrado! Total: ${money(data.total)}`);}
 catch(ex){err.textContent=ex.message;err.style.display='block';}
 finally{btn.disabled=false;btn.textContent='Confirmar pedido';}
});
load();renderCart();

