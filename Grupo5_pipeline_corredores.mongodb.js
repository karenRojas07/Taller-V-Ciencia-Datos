use('ecommerce_taller');

// ============================================================
// GRUPO 5 - PASO 4: métricas por corredor (región x canal)
// Decisiones acordadas:
//  - Corredor geográfico = REGIÓN (tabla país->región, supuesto documentado).
//  - metodo_pago normalizado: PSE/pse -> PSE ; TC/tarjeta_credito -> Tarjeta credito ; Tarjeta ; Efectivo.
//  - Cancelación y devolución se cuentan sobre TODAS las órdenes; "fallo" = Cancelada + Devuelta.
//  - Tiempo de entrega: se calcula con DOS bases para compararlas:
//      A = solo Entregada ;  B = Entregada + Devuelta.   Se excluyen negativos (error de captura).
//  - ciudad nula -> 'Sin ciudad' (se cuenta aparte, no se descarta).
// Devuelve un solo objeto `res` (el Playground solo muestra la última expresión).
// ============================================================

const REGIONES = {
  "America N/C y Caribe": [
    "Mexico",
    "Costa Rica",
    "Cuba",
    "Dominica",
    "Dominican Republic",
    "El Salvador",
    "Guatemala",
    "Haiti",
    "Honduras",
    "Jamaica",
    "Nicaragua",
    "Panama",
    "Barbados",
    "Belize",
    "Anguilla",
    "Aruba",
    "Cayman Islands",
    "British Virgin Islands",
    "Martinique",
    "Montserrat",
    "Saint Barthelemy",
    "Saint Kitts and Nevis",
    "Saint Lucia",
    "Saint Martin",
    "Saint Pierre and Miquelon",
    "Saint Vincent and the Grenadines",
    "Trinidad and Tobago"
  ],
  "Sudamerica": [
    "Argentina",
    "Brazil",
    "Chile",
    "Colombia",
    "Guyana",
    "Paraguay",
    "Peru",
    "Suriname",
    "Uruguay",
    "Venezuela"
  ],
  "Europa Occidental y Sur": [
    "Andorra",
    "Belgium",
    "Cyprus",
    "Denmark",
    "Estonia",
    "France",
    "Germany",
    "Gibraltar",
    "Greece",
    "Guernsey",
    "Holy See (Vatican City State)",
    "Ireland",
    "Isle of Man",
    "Italy",
    "Jersey",
    "Liechtenstein",
    "Lithuania",
    "Luxembourg",
    "Malta",
    "Monaco",
    "Norway",
    "Portugal",
    "San Marino",
    "Spain",
    "Sweden",
    "Switzerland",
    "United Kingdom"
  ],
  "Europa Oriental": [
    "Albania",
    "Belarus",
    "Bosnia and Herzegovina",
    "Bulgaria",
    "Czech Republic",
    "Hungary",
    "Montenegro",
    "North Macedonia",
    "Romania",
    "Russian Federation",
    "Serbia",
    "Slovakia (Slovak Republic)",
    "Slovenia",
    "Ukraine"
  ],
  "Medio Oriente y Asia Central": [
    "Armenia",
    "Azerbaijan",
    "Bahrain",
    "Iran",
    "Iraq",
    "Israel",
    "Jordan",
    "Kuwait",
    "Kyrgyz Republic",
    "Lebanon",
    "Oman",
    "Turkmenistan",
    "United Arab Emirates",
    "Uzbekistan",
    "Yemen"
  ],
  "Asia Sur y Oriental": [
    "Bangladesh",
    "Bhutan",
    "Brunei Darussalam",
    "Cambodia",
    "China",
    "Hong Kong",
    "Indonesia",
    "Japan",
    "Korea",
    "Malaysia",
    "Maldives",
    "Mongolia",
    "Nepal",
    "Philippines",
    "Singapore",
    "Sri Lanka",
    "Taiwan",
    "Timor-Leste",
    "Vietnam"
  ],
  "Africa": [
    "Algeria",
    "Benin",
    "Burkina Faso",
    "Burundi",
    "Cape Verde",
    "Central African Republic",
    "Chad",
    "Comoros",
    "Congo",
    "Cote d'Ivoire",
    "Egypt",
    "Eritrea",
    "Gabon",
    "Gambia",
    "Ghana",
    "Guinea",
    "Lesotho",
    "Liberia",
    "Libyan Arab Jamahiriya",
    "Malawi",
    "Mali",
    "Mauritania",
    "Mauritius",
    "Morocco",
    "Mozambique",
    "Namibia",
    "Reunion",
    "Rwanda",
    "Saint Helena",
    "Sao Tome and Principe",
    "Senegal",
    "South Africa",
    "Sudan",
    "Swaziland",
    "Tanzania",
    "Uganda",
    "Western Sahara",
    "Zambia"
  ],
  "Oceania": [
    "American Samoa",
    "Cook Islands",
    "Fiji",
    "French Polynesia",
    "Guam",
    "Kiribati",
    "Marshall Islands",
    "Micronesia",
    "New Caledonia",
    "New Zealand",
    "Norfolk Island",
    "Northern Mariana Islands",
    "Palau",
    "Papua New Guinea",
    "Samoa",
    "Solomon Islands",
    "Tokelau",
    "Tonga",
    "Tuvalu",
    "Vanuatu",
    "Wallis and Futuna"
  ],
  "Antartida y territorios remotos": [
    "Antarctica (the territory South of 60 deg S)",
    "Bouvet Island (Bouvetoya)",
    "British Indian Ocean Territory (Chagos Archipelago)",
    "French Southern Territories",
    "Heard Island and McDonald Islands",
    "South Georgia and the South Sandwich Islands"
  ]
};

// Convierte REGIONES en ramas de $switch (el cómputo queda en el servidor)
const ramasRegion = Object.entries(REGIONES).map(([region, lista]) => ({
  case: { $in: ['$c.direccion.pais', lista] }, then: region
}));

const preparar = [
  { $lookup: { from: 'clientes', localField: 'id_cliente', foreignField: '_id', as: 'c' } },
  { $unwind: { path: '$c', preserveNullAndEmptyArrays: true } },
  { $addFields: {
      region: { $switch: { branches: ramasRegion, default: 'Sin region' } },
      ciudad_nula: { $cond: [{ $eq: [{ $ifNull: ['$c.ciudad', null] }, null] }, 1, 0] },
      metodo: { $switch: { branches: [
        { case: { $eq: [{ $toLower: '$metodo_pago' }, 'pse'] }, then: 'PSE' },
        { case: { $in: ['$metodo_pago', ['TC', 'tarjeta_credito']] }, then: 'Tarjeta credito' },
        { case: { $eq: ['$metodo_pago', 'Tarjeta'] }, then: 'Tarjeta' },
        { case: { $eq: ['$metodo_pago', 'Efectivo'] }, then: 'Efectivo' }
      ], default: 'Otro' } },
      cancelada: { $cond: [{ $eq: ['$estado', 'Cancelada'] }, 1, 0] },
      devuelta: { $cond: [{ $eq: ['$estado', 'Devuelta'] }, 1, 0] },
      t_neg: { $cond: [{ $lt: ['$tiempo_entrega_dias', 0] }, 1, 0] },
      // Base A: solo Entregada, tiempo >= 0
      tA: { $cond: [{ $and: [{ $eq: ['$estado', 'Entregada'] }, { $gte: ['$tiempo_entrega_dias', 0] }] }, '$tiempo_entrega_dias', null] },
      // Base B: Entregada + Devuelta, tiempo >= 0
      tB: { $cond: [{ $and: [{ $in: ['$estado', ['Entregada', 'Devuelta']] }, { $gte: ['$tiempo_entrega_dias', 0] }] }, '$tiempo_entrega_dias', null] }
  } }
];

const P = [0.25, 0.5, 0.75, 0.9, 0.95];
const grupo = (clave) => [
  { $group: {
      _id: clave,
      n: { $sum: 1 },
      canc: { $sum: '$cancelada' },
      dev: { $sum: '$devuelta' },
      neg: { $sum: '$t_neg' },
      ciudad_nula: { $sum: '$ciudad_nula' },
      nA: { $sum: { $cond: [{ $isNumber: '$tA' }, 1, 0] } },
      nB: { $sum: { $cond: [{ $isNumber: '$tB' }, 1, 0] } },
      pA: { $percentile: { input: '$tA', p: P, method: 'approximate' } },
      pB: { $percentile: { input: '$tB', p: P, method: 'approximate' } }
  } },
  { $project: {
      _id: 0, clave: '$_id', n: 1, canc: 1, dev: 1, neg: 1, ciudad_nula: 1,
      tasa_canc: { $round: [{ $divide: ['$canc', '$n'] }, 3] },
      tasa_fallo: { $round: [{ $divide: [{ $add: ['$canc', '$dev'] }, '$n'] }, 3] },
      nA: 1, A_q1: { $arrayElemAt: ['$pA', 0] }, A_med: { $arrayElemAt: ['$pA', 1] }, A_q3: { $arrayElemAt: ['$pA', 2] },
      A_p90: { $arrayElemAt: ['$pA', 3] }, A_p95: { $arrayElemAt: ['$pA', 4] },
      nB: 1, B_q1: { $arrayElemAt: ['$pB', 0] }, B_med: { $arrayElemAt: ['$pB', 1] }, B_q3: { $arrayElemAt: ['$pB', 2] },
      B_p90: { $arrayElemAt: ['$pB', 3] }, B_p95: { $arrayElemAt: ['$pB', 4] }
  } },
  { $sort: { 'clave.region': 1, 'clave.canal': 1, 'clave.metodo': 1 } }
];

const res = {};

// Control: ningún país debe quedar sin región
res.sin_region = db.ordenes.aggregate([...preparar, { $match: { region: 'Sin region' } }, { $count: 'n' }]).toArray();

// Corredor = región x canal
res.region_canal = db.ordenes.aggregate([...preparar, ...grupo({ region: '$region', canal: '$canal_venta' })]).toArray();

// Región sola (referencia)
res.region = db.ordenes.aggregate([...preparar, ...grupo({ region: '$region' })]).toArray();

// Canal solo y global (referencia para encogimiento / comparación)
res.canal = db.ordenes.aggregate([...preparar, ...grupo({ canal: '$canal_venta' })]).toArray();
res.global = db.ordenes.aggregate([...preparar, ...grupo({ todo: 'global' })]).toArray();

// Región x canal x método (insumo candidato para clustering)
res.region_canal_metodo = db.ordenes.aggregate([...preparar, ...grupo({ region: '$region', canal: '$canal_venta', metodo: '$metodo' })]).toArray();

res;
