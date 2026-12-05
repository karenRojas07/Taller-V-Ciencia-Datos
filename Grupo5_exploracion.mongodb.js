use('ecommerce_taller');

// ============================================================
// GRUPO 5 - Red logística y SLA  |  PASO 1: exploración
// El Playground solo muestra la ÚLTIMA expresión del archivo,
// por eso todo se junta en `res` y se devuelve al final.
// pais y ciudad viven en `clientes`; ordenes se une por id_cliente.
// Copia el resultado completo y pégalo en el chat.
// ============================================================

const lookupCliente = [
  { $lookup: { from: 'clientes', localField: 'id_cliente', foreignField: '_id', as: 'c' } },
  { $unwind: { path: '$c', preserveNullAndEmptyArrays: true } }
];

const res = {};

// Valores reales de estado, canal y método de pago
res.estados = db.ordenes.aggregate([{ $group: { _id: '$estado', n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray();
res.canales = db.ordenes.aggregate([{ $group: { _id: '$canal_venta', n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray();
res.metodos = db.ordenes.aggregate([{ $group: { _id: '$metodo_pago', n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray();

// tiempo_entrega_dias por estado: nulos, negativos, mínimo, máximo
res.tiempo_por_estado = db.ordenes.aggregate([
  { $group: {
      _id: '$estado',
      n: { $sum: 1 },
      nulos: { $sum: { $cond: [{ $eq: [{ $type: '$tiempo_entrega_dias' }, 'null'] }, 1, 0] } },
      negativos: { $sum: { $cond: [{ $lt: ['$tiempo_entrega_dias', 0] }, 1, 0] } },
      min: { $min: '$tiempo_entrega_dias' },
      max: { $max: '$tiempo_entrega_dias' },
      media: { $avg: '$tiempo_entrega_dias' }
  } }
]).toArray();

// Calidad del join y de ciudad/pais
res.huerfanas = db.ordenes.aggregate([
  { $lookup: { from: 'clientes', localField: 'id_cliente', foreignField: '_id', as: 'c' } },
  { $group: { _id: null, total: { $sum: 1 }, sin_cliente: { $sum: { $cond: [{ $eq: [{ $size: '$c' }, 0] }, 1, 0] } } } }
]).toArray();
res.clientes_nulos = db.clientes.aggregate([
  { $group: {
      _id: null,
      total: { $sum: 1 },
      ciudad_null: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$ciudad', null] }, null] }, 1, 0] } },
      pais_null: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$direccion.pais', null] }, null] }, 1, 0] } }
  } }
]).toArray();

// Cardinalidad de combinaciones pais x ciudad x canal x metodo
res.cardinalidad = db.ordenes.aggregate([
  ...lookupCliente,
  { $group: { _id: {
      pais: { $ifNull: ['$c.direccion.pais', 'Sin pais'] },
      ciudad: { $ifNull: ['$c.ciudad', 'Sin ciudad'] },
      canal: '$canal_venta', metodo: '$metodo_pago' }, n: { $sum: 1 } } },
  { $group: { _id: null, combinaciones: { $sum: 1 }, con_menos_de_30: { $sum: { $cond: [{ $lt: ['$n', 30] }, 1, 0] } } } }
]).toArray();

// Versión del servidor ($percentile requiere 7.0+)
res.version = db.version();

res;
