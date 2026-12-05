use('ecommerce_taller');

// ============================================================
// GRUPO 5 - PASO 3: lista de países (para mapa país->región) y piezas que faltaron
// Salida compacta (arrays de texto) para que no se corte.
// ============================================================

const lookupCliente = [
  { $lookup: { from: 'clientes', localField: 'id_cliente', foreignField: '_id', as: 'c' } },
  { $unwind: { path: '$c', preserveNullAndEmptyArrays: true } },
  { $addFields: {
      metodo: { $switch: { branches: [
        { case: { $eq: [{ $toLower: '$metodo_pago' }, 'pse'] }, then: 'PSE' },
        { case: { $in: ['$metodo_pago', ['TC', 'tarjeta_credito']] }, then: 'Tarjeta credito' },
        { case: { $eq: ['$metodo_pago', 'Tarjeta'] }, then: 'Tarjeta' },
        { case: { $eq: ['$metodo_pago', 'Efectivo'] }, then: 'Efectivo' }
      ], default: 'Otro' } }
  } }
];

const res = {};

// Lista de todos los países de clientes, en una sola línea de texto separada por " | "
res.paises = db.clientes.aggregate([
  { $group: { _id: '$direccion.pais' } },
  { $sort: { _id: 1 } },
  { $group: { _id: null, lista: { $push: '$_id' } } }
]).toArray()[0].lista.join(' | ');

// Métodos de pago normalizados: órdenes, canceladas y devueltas
res.por_metodo = db.ordenes.aggregate([
  ...lookupCliente,
  { $group: { _id: '$metodo', n: { $sum: 1 },
      canc: { $sum: { $cond: [{ $eq: ['$estado', 'Cancelada'] }, 1, 0] } },
      dev: { $sum: { $cond: [{ $eq: ['$estado', 'Devuelta'] }, 1, 0] } } } },
  { $sort: { n: -1 } }
]).toArray();

// Valores negativos y cuántas veces aparece cada uno
res.negativos = db.ordenes.aggregate([
  { $match: { tiempo_entrega_dias: { $lt: 0 } } },
  { $group: { _id: '$tiempo_entrega_dias', n: { $sum: 1 } } },
  { $sort: { _id: 1 } }
]).toArray();

// Deciles del tiempo en Entregada (sin negativos)
res.deciles_entregada = db.ordenes.aggregate([
  { $match: { estado: 'Entregada', tiempo_entrega_dias: { $gte: 0 } } },
  { $group: { _id: null, n: { $sum: 1 },
      p: { $percentile: { input: '$tiempo_entrega_dias', p: [0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,0.95,0.99], method: 'approximate' } } } }
]).toArray();

res;
