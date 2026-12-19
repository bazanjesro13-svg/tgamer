import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import swaggerUi from 'swagger-ui-express';
import path from 'path';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || ['http://127.0.0.1:5500','http://localhost:5500','http://127.0.0.1:5501','http://localhost:5501'] }));
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '../frontend')));

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'SISTEMAF',
  waitForConnections: true, connectionLimit: 10, queueLimit: 0
});
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('Configura JWT_SECRET en .env con al menos 32 caracteres.');
  process.exit(1);
}
const asyncRoute = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const auth = (req,res,next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i,'');
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error:'Sesión no válida. Inicia sesión nuevamente.' }); }
};
const allow = (...roles) => (req,res,next) => roles.includes(req.user.rol) ? next() : res.status(403).json({error:'No tienes permiso para esta operación.'});
const rows = async (sql, params=[]) => (await pool.execute(sql,params))[0];
const id = v => { const n=Number(v); if(!Number.isInteger(n)||n<1) throw Object.assign(new Error('Identificador inválido.'),{status:400}); return n; };

app.get('/health', asyncRoute(async (_req,res) => {
  await pool.query('SELECT 1');
  res.json({ status:'ok', api:'SISTEMAF API', database:'connected' });
}));

app.post('/auth/login', asyncRoute(async (req,res) => {
  const { nombreu, clave } = req.body || {};
  if (!nombreu || !clave) return res.status(400).json({error:'Ingresa usuario y contraseña.'});
  const found = await rows('SELECT codigou,nombreu,clave,rol FROM USUARIO WHERE nombreu=? LIMIT 1',[String(nombreu).trim()]);
  if (!found.length) return res.status(401).json({error:'Usuario o contraseña incorrectos.'});
  const user = found[0];
  let valid = false;
  if (String(user.clave).startsWith('$2')) valid = await bcrypt.compare(String(clave),user.clave);
  else valid = String(clave) === String(user.clave); // compatibilidad con el SQL de ejemplo
  if (!valid) return res.status(401).json({error:'Usuario o contraseña incorrectos.'});
  const token = jwt.sign({ id:user.codigou, nombreu:user.nombreu, rol:user.rol },JWT_SECRET,{expiresIn:'8h'});
  res.json({token,nombreu:user.nombreu,rol:user.rol});
}));

// Esquema compatible con la base SISTEMAF del archivo sistemaf.sql.
const resources = {
  productos: { table:'PRODUCTO', pk:'codigop', fields:['nombrep','precio','stock'], roles:['ADMIN'] },
  distritos: { table:'DISTRITO', pk:'codigod', fields:['nombred'], roles:['ADMIN'] },
  clientes: { table:'CLIENTE', pk:'codigoc', fields:['nombrec','apellidoc','direccion','telefono','distrito_codigod'], roles:['ADMIN','VENDEDOR'] },
  empleados: { table:'EMPLEADO', pk:'codigoe', fields:['nombree','apellidoe','direccione','fechan','telefono','distrito_codigod'], roles:['ADMIN'] }
};
function normalize(resource, body) {
  const b={...body};
  if (resource==='clientes' || resource==='empleados') {
    if (b.distrito?.codigod) b.distrito_codigod=b.distrito.codigod;
  }
  return b;
}
function registerResource(name, cfg) {
  app.get('/'+name, auth, asyncRoute(async (_req,res) => {
    let data;
    if(name==='clientes') data=await rows(`SELECT c.*, JSON_OBJECT('codigod',d.codigod,'nombred',d.nombred) distrito FROM CLIENTE c JOIN DISTRITO d ON d.codigod=c.distrito_codigod ORDER BY c.codigoc DESC`);
    else if(name==='empleados') data=await rows(`SELECT e.*, JSON_OBJECT('codigod',d.codigod,'nombred',d.nombred) distrito FROM EMPLEADO e JOIN DISTRITO d ON d.codigod=e.distrito_codigod ORDER BY e.codigoe DESC`);
    else data=await rows(`SELECT * FROM ${cfg.table} ORDER BY ${cfg.pk} DESC`);
    res.json(data);
  }));
  app.post('/'+name, auth, allow(...cfg.roles), asyncRoute(async (req,res) => {
    const b=normalize(name,req.body||{});
    const fields=cfg.fields.filter(f=>b[f]!==undefined);
    if(!fields.length) return res.status(400).json({error:'No se recibieron datos válidos.'});
    const result=await rows(`INSERT INTO ${cfg.table} (${fields.join(',')}) VALUES (${fields.map(()=>'?').join(',')})`,fields.map(f=>b[f]));
    res.status(201).json({[cfg.pk]:result.insertId,...b});
  }));
  app.put('/'+name+'/:id', auth, allow(...cfg.roles), asyncRoute(async (req,res) => {
    const key=id(req.params.id), b=normalize(name,req.body||{});
    const fields=cfg.fields.filter(f=>b[f]!==undefined);
    if(!fields.length) return res.status(400).json({error:'No hay campos para actualizar.'});
    const result=await rows(`UPDATE ${cfg.table} SET ${fields.map(f=>`${f}=?`).join(',')} WHERE ${cfg.pk}=?`,[...fields.map(f=>b[f]),key]);
    if(!result.affectedRows) return res.status(404).json({error:'Registro no encontrado.'});
    res.json({message:'Actualizado correctamente.'});
  }));
  app.delete('/'+name+'/:id', auth, allow(...cfg.roles), asyncRoute(async (req,res) => {
    const result=await rows(`DELETE FROM ${cfg.table} WHERE ${cfg.pk}=?`,[id(req.params.id)]);
    if(!result.affectedRows) return res.status(404).json({error:'Registro no encontrado.'});
    res.status(204).end();
  }));
}
Object.entries(resources).forEach(([name,cfg])=>registerResource(name,cfg));

app.get('/usuarios', auth, allow('ADMIN'), asyncRoute(async (_req,res)=>{
  res.json(await rows('SELECT codigou,nombreu,rol FROM USUARIO ORDER BY codigou DESC'));
}));
app.post('/usuarios', auth, allow('ADMIN'), asyncRoute(async(req,res)=>{
  const {nombreu,clave,rol='SOPORTE'}=req.body||{};
  if(!nombreu||!clave||!['ADMIN','VENDEDOR','SOPORTE'].includes(rol)) return res.status(400).json({error:'Datos de usuario inválidos.'});
  const hash=await bcrypt.hash(String(clave),12);
  const result=await rows('INSERT INTO USUARIO(nombreu,clave,rol) VALUES(?,?,?)',[String(nombreu).trim(),hash,rol]);
  res.status(201).json({codigou:result.insertId,nombreu,rol});
}));
app.put('/usuarios/:id', auth, allow('ADMIN'), asyncRoute(async(req,res)=>{
  const {nombreu,clave,rol}=req.body||{}, fields=[], vals=[];
  if(nombreu){fields.push('nombreu=?');vals.push(nombreu.trim());}
  if(clave){fields.push('clave=?');vals.push(await bcrypt.hash(String(clave),12));}
  if(rol){if(!['ADMIN','VENDEDOR','SOPORTE'].includes(rol)) return res.status(400).json({error:'Rol inválido.'});fields.push('rol=?');vals.push(rol);}
  if(!fields.length) return res.status(400).json({error:'No hay datos para actualizar.'});
  const r=await rows(`UPDATE USUARIO SET ${fields.join(',')} WHERE codigou=?`,[...vals,id(req.params.id)]);
  if(!r.affectedRows) return res.status(404).json({error:'Usuario no encontrado.'});
  res.json({message:'Usuario actualizado.'});
}));
app.delete('/usuarios/:id', auth, allow('ADMIN'), asyncRoute(async(req,res)=>{
  if(id(req.params.id)===req.user.id) return res.status(400).json({error:'No puedes eliminar tu propio usuario.'});
  const r=await rows('DELETE FROM USUARIO WHERE codigou=?',[id(req.params.id)]);
  if(!r.affectedRows) return res.status(404).json({error:'Usuario no encontrado.'});
  res.status(204).end();
}));

// Facturas: recibe empleadoId/clienteId o las relaciones anidadas usadas por el frontend.
app.get('/facturas', auth, asyncRoute(async(_req,res)=>{
  const data=await rows(`SELECT f.*, JSON_OBJECT('codigoc',c.codigoc,'nombrec',c.nombrec,'apellidoc',c.apellidoc) cliente,
    JSON_OBJECT('codigoe',e.codigoe,'nombree',e.nombree,'apellidoe',e.apellidoe) empleado,
    (SELECT COALESCE(JSON_ARRAYAGG(JSON_OBJECT('producto',p.nombrep,'cantidad',dv.cantidad,'precio',dv.precio,'totalp',dv.totalp)),JSON_ARRAY())
     FROM DETALLEV dv JOIN PRODUCTO p ON p.codigop=dv.producto_codigop WHERE dv.factura_codigof=f.codigof) detalles
    FROM FACTURA f JOIN CLIENTE c ON c.codigoc=f.cliente_codigoc JOIN EMPLEADO e ON e.codigoe=f.empleado_codigoe ORDER BY f.codigof DESC`);
  res.json(data);
}));
app.post('/facturas',auth,allow('ADMIN','VENDEDOR'),asyncRoute(async(req,res)=>{
  const b=req.body||{}, empleadoId=b.empleadoId||b.empleado?.codigoe, clienteId=b.clienteId||b.cliente?.codigoc;
  if(!empleadoId||!clienteId||!Array.isArray(b.detalles)||!b.detalles.length)
    return res.status(400).json({error:'Selecciona cliente, empleado y agrega al menos un producto.'});
  const conn=await pool.getConnection();
  try {
    await conn.beginTransaction();
    let subtotal=0, detailRows=[];
    for(const item of b.detalles){
      const pid=id(item.productoId), qty=Number(item.cantidad);
      if(!Number.isInteger(qty)||qty<1) throw Object.assign(new Error('Cantidad de producto inválida.'),{status:400});
      const [products]=await conn.execute('SELECT codigop,nombrep,precio,stock FROM PRODUCTO WHERE codigop=? FOR UPDATE',[pid]);
      if(!products.length) throw Object.assign(new Error('Producto no encontrado.'),{status:400});
      const p=products[0];
      if(Number(p.stock)<qty) throw Object.assign(new Error(`Stock insuficiente para ${p.nombrep}.`),{status:400});
      const line=Number(p.precio)*qty; subtotal+=line;
      detailRows.push({pid,qty,price:Number(p.precio),line});
    }
    const igv=Number((subtotal*0.18).toFixed(2)), total=Number((subtotal+igv).toFixed(2));
    const [insert]=await conn.execute(`INSERT INTO FACTURA(empleado_codigoe,cliente_codigoc,fecha,hora,subtotal,igv,total) VALUES(?,?,COALESCE(?,CURRENT_DATE),COALESCE(?,CURRENT_TIME),?,?,?)`,
      [id(empleadoId),id(clienteId),b.fecha||null,b.hora||null,subtotal,igv,total]);
    for(const d of detailRows){
      await conn.execute('INSERT INTO DETALLEV(factura_codigof,producto_codigop,cantidad,precio,totalp) VALUES(?,?,?,?,?)',[insert.insertId,d.pid,d.qty,d.price,d.line]);
      await conn.execute('UPDATE PRODUCTO SET stock=stock-? WHERE codigop=?',[d.qty,d.pid]);
    }
    await conn.commit();
    res.status(201).json({codigof:insert.insertId,subtotal,igv,total});
  } catch(error){ await conn.rollback(); throw error; }
  finally { conn.release(); }
}));
app.put('/facturas/:id',auth,allow('ADMIN','VENDEDOR'),asyncRoute(async(req,res)=>{
  const b=req.body||{}, fields=[], vals=[];
  const emp=b.empleadoId||b.empleado?.codigoe, cli=b.clienteId||b.cliente?.codigoc;
  if(emp){fields.push('empleado_codigoe=?');vals.push(id(emp));}
  if(cli){fields.push('cliente_codigoc=?');vals.push(id(cli));}
  if(!fields.length) return res.status(400).json({error:'No hay datos para actualizar.'});
  const r=await rows(`UPDATE FACTURA SET ${fields.join(',')} WHERE codigof=?`,[...vals,id(req.params.id)]);
  if(!r.affectedRows) return res.status(404).json({error:'Factura no encontrada.'});
  res.json({message:'Factura actualizada.'});
}));
app.delete('/facturas/:id',auth,allow('ADMIN'),asyncRoute(async(req,res)=>{
  const key=id(req.params.id);
  await rows('DELETE FROM DETALLEV WHERE factura_codigof=?',[key]);
  const r=await rows('DELETE FROM FACTURA WHERE codigof=?',[key]);
  if(!r.affectedRows) return res.status(404).json({error:'Factura no encontrada.'});
  res.status(204).end();
}));


// ===== TIENDA ONLINE: catálogo público y checkout =====
app.get('/tienda/distritos', asyncRoute(async (_req,res) => {
  res.json(await rows('SELECT codigod,nombred FROM DISTRITO ORDER BY nombred'));
}));

app.get('/tienda/catalogo', asyncRoute(async (_req,res) => {
  const data = await rows(`SELECT codigop, nombrep, precio, stock FROM PRODUCTO WHERE stock > 0 ORDER BY codigop DESC`);
  res.json(data);
}));

app.post('/tienda/pedidos', asyncRoute(async (req,res) => {
  const b=req.body||{};
  const nombre=String(b.nombre||'').trim();
  const apellido=String(b.apellido||'').trim();
  const telefono=String(b.telefono||'').trim();
  const direccion=String(b.direccion||'').trim();
  const distrito=id(b.distritoId);
  if(!nombre||!apellido||!telefono||!direccion||!Array.isArray(b.items)||!b.items.length)
    return res.status(400).json({error:'Completa tus datos y agrega al menos un producto.'});
  if(!/^[0-9]{7,11}$/.test(telefono))
    return res.status(400).json({error:'El teléfono debe tener entre 7 y 11 dígitos.'});
  const conn=await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [district]=await conn.execute('SELECT codigod FROM DISTRITO WHERE codigod=?',[distrito]);
    if(!district.length) throw Object.assign(new Error('Selecciona un distrito válido.'),{status:400});
    const [employees]=await conn.execute('SELECT codigoe FROM EMPLEADO ORDER BY codigoe LIMIT 1');
    if(!employees.length) throw Object.assign(new Error('No hay un empleado registrado para procesar pedidos.'),{status:400});
    const [client]=await conn.execute(
      'INSERT INTO CLIENTE(distrito_codigod,nombrec,apellidoc,direccion,telefono) VALUES(?,?,?,?,?)',
      [distrito,nombre,apellido,direccion,telefono]);
    let subtotal=0, details=[];
    for(const item of b.items){
      const pid=id(item.productoId), qty=Number(item.cantidad);
      if(!Number.isInteger(qty)||qty<1||qty>20) throw Object.assign(new Error('Cantidad inválida (máximo 20 por producto).'),{status:400});
      const [found]=await conn.execute('SELECT codigop,nombrep,precio,stock FROM PRODUCTO WHERE codigop=? FOR UPDATE',[pid]);
      if(!found.length) throw Object.assign(new Error('Uno de los productos ya no está disponible.'),{status:400});
      const p=found[0];
      if(Number(p.stock)<qty) throw Object.assign(new Error(`Stock insuficiente para ${p.nombrep}.`),{status:409});
      const line=Number((Number(p.precio)*qty).toFixed(2));
      subtotal+=line; details.push({pid,qty,price:Number(p.precio),line});
    }
    subtotal=Number(subtotal.toFixed(2));
    const igv=Number((subtotal*0.18).toFixed(2)), total=Number((subtotal+igv).toFixed(2));
    const [invoice]=await conn.execute(
      'INSERT INTO FACTURA(empleado_codigoe,cliente_codigoc,fecha,hora,subtotal,igv,total) VALUES(?,?,CURRENT_DATE,CURRENT_TIME,?,?,?)',
      [employees[0].codigoe,client.insertId,subtotal,igv,total]);
    for(const d of details){
      await conn.execute('INSERT INTO DETALLEV(factura_codigof,producto_codigop,cantidad,precio,totalp) VALUES(?,?,?,?,?)',
        [invoice.insertId,d.pid,d.qty,d.price,d.line]);
      await conn.execute('UPDATE PRODUCTO SET stock=stock-? WHERE codigop=?',[d.qty,d.pid]);
    }
    await conn.commit();
    res.status(201).json({pedido:invoice.insertId,subtotal,igv,total,mensaje:'Pedido registrado correctamente.'});
  } catch(error){ await conn.rollback(); throw error; }
  finally { conn.release(); }
}));

const docs={openapi:'3.0.0',info:{title:'SISTEMAF API',version:'1.0.0',description:'API REST para el sistema de facturación.'},servers:[{url:'http://localhost:8081'}],paths:{
 '/health':{get:{summary:'Verificar API y base de datos',responses:{200:{description:'Conectado'}}}},
 '/auth/login':{post:{summary:'Iniciar sesión',responses:{200:{description:'Token JWT'},401:{description:'Credenciales inválidas'}}}},
 '/productos':{get:{summary:'Listar productos',responses:{200:{description:'Lista'}}},post:{summary:'Crear producto',responses:{201:{description:'Creado'}}}},
 '/clientes':{get:{summary:'Listar clientes',responses:{200:{description:'Lista'}}},post:{summary:'Crear cliente',responses:{201:{description:'Creado'}}}},
 '/empleados':{get:{summary:'Listar empleados',responses:{200:{description:'Lista'}}}},
 '/distritos':{get:{summary:'Listar distritos',responses:{200:{description:'Lista'}}}},
 '/facturas':{get:{summary:'Listar facturas',responses:{200:{description:'Lista'}}},post:{summary:'Crear factura',responses:{201:{description:'Creada'}}}}
}};
app.use('/api-docs',swaggerUi.serve,swaggerUi.setup(docs));
app.use((err,_req,res,_next)=>{
  console.error(err);
  if(err.code==='ER_DUP_ENTRY') return res.status(409).json({error:'Ya existe un registro con ese dato.'});
  if(err.code==='ER_NO_REFERENCED_ROW_2') return res.status(400).json({error:'La referencia seleccionada no existe.'});
  if(err.code==='ER_ROW_IS_REFERENCED_2') return res.status(409).json({error:'No se puede eliminar: existen registros relacionados.'});
  res.status(err.status||500).json({error:err.status?err.message:'Error interno del servidor.'});
});
const port=Number(process.env.PORT||8081);
app.listen(port,()=>console.log(`SISTEMAF API lista en http://localhost:${port} | Swagger: /api-docs`));
