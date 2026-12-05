use('ecommerce_taller');

// ============================================================
// GRUPO 5 - PASO 2: granularidad del corredor
// Devuelve un solo objeto `res` (el Playground muestra solo la última expresión).
// ============================================================

const lookupCliente = [
  { $lookup: { from: 'clientes', localField: 'id_cliente', foreignField: '_id', as: 'c' } },
  { $unwind: { path: '$c', preserveNullAndEmptyArrays: true } },
  { $addFields: {
      pais: { $ifNull: ['$c.direccion.pais', 'Sin pais'] },
      ciudad: { $ifNull: ['$c.ciudad', 'Sin ciudad'] },
      depto: { $ifNull: ['$c.direccion.depto', 'Sin depto'] },
      // Normalización acordada de metodo_pago
      metodo: { $switch: { branches: [
        { case: { $in: [{ $toLower: '$metodo_pago' }, ['pse']] }, then: 'PSE' },
        { case: { $in: ['$metodo_pago', ['TC', 'tarjeta_credito']] }, then: 'Tarjeta credito' },
        { case: { $eq: ['$metodo_pago', 'Tarjeta'] }, then: 'Tarjeta' },
        { case: { $eq: ['$metodo_pago', 'Efectivo'] }, then: 'Efectivo' }
      ], default: 'Otro' } },
      cancelada: { $eq: ['$estado', 'Cancelada'] },
      devuelta: { $eq: ['$estado', 'Devuelta'] }
  } }
];

const res = {};

// Cuántos países, deptos y ciudades distintos hay
res.cuentas = db.clientes.aggregate([
  { $group: { _id: null,
      paises: { $addToSet: '$direccion.pais' },
      deptos: { $addToSet: '$direccion.depto' },
      ciudades: { $addToSet: '$ciudad' } } },
  { $project: { _id: 0, n_paises: { $size: '$paises' }, n_deptos: { $size: '$deptos' }, n_ciudades: { $size: '$ciudades' } } }
]).toArray();

// Órdenes por país (para ver cuáles tienen volumen)
res.por_pais = db.ordenes.aggregate([
  ...lookupCliente,
  { $group: { _id: '$pais', n: { $sum: 1 },
      canc: { $sum: { $cond: ['$cancelada', 1, 0] } },
      dev: { $sum: { $cond: ['$devuelta', 1, 0] } } } },
  { $sort: { n: -1 } }
]).toArray();

// Tamaño de cada país x canal (candidato a "corredor")
res.pais_canal = db.ordenes.aggregate([
  ...lookupCliente,
  { $group: { _id: { pais: '$pais', canal: '$canal_venta' }, n: { $sum: 1 } } },
  { $group: { _id: null, combinaciones: { $sum: 1 },
      menos_de_30: { $sum: { $cond: [{ $lt: ['$n', 30] }, 1, 0] } },
      n_min: { $min: '$n' }, n_max: { $max: '$n' }, n_prom: { $avg: '$n' } } }
]).toArray();

// Tamaño de cada método de pago normalizado
res.por_metodo = db.ordenes.aggregate([
  ...lookupCliente,
  { $group: { _id: '$metodo', n: { $sum: 1 },
      canc: { $sum: { $cond: ['$cancelada', 1, 0] } },
      dev: { $sum: { $cond: ['$devuelta', 1, 0] } } } },
  { $sort: { n: -1 } }
]).toArray();

// Valores de tiempo: ¿cuántas veces aparece cada valor negativo? ¿hay otro patrón?
res.negativos = db.ordenes.aggregate([
  { $match: { tiempo_entrega_dias: { $lt: 0 } } },
  { $group: { _id: '$tiempo_entrega_dias', n: { $sum: 1 } } },
  { $sort: { _id: 1 } }
]).toArray();

// Forma de la distribución (deciles) en órdenes Entregada, sin negativos
res.deciles_entregada = db.ordenes.aggregate([
  { $match: { estado: 'Entregada', tiempo_entrega_dias: { $gte: 0 } } },
  { $group: { _id: null, n: { $sum: 1 },
      p: { $percentile: { input: '$tiempo_entrega_dias', p: [0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,0.95,0.99], method: 'approximate' } } } }
]).toArray();

res;
