import { MongoClient } from 'mongodb';
import {
  addReviewWithSubsetAndComputed,
  createOrderSnapshot,
  seedDomain,
  setupCollections,
} from './modeling.mjs';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Error: falta la variable MONGODB_URI en .env.');
  process.exit(1);
}

const dbName = 'practice_modeling_test';
if (!dbName.endsWith('_test')) {
  console.error('Error: la base de datos de demo debe terminar en _test.');
  process.exit(1);
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });

try {
  await client.connect();
  const db = client.db(dbName);
  await db.dropDatabase();

  await setupCollections(db);
  const { customerId, laptopId, ssdId } = await seedDomain(db);

  // 1. Crear orden con embebido + Extended Reference + snapshot histórico de precios
  const { orderId } = await createOrderSnapshot(db, {
    customerId,
    shippingAddress: {
      street: 'Av. Universitaria 1234',
      city: 'Lima',
      country: 'PE',
    },
    requestedItems: [
      { productId: laptopId, quantity: 1 },
      { productId: ssdId, quantity: 2 },
    ],
  });

  // 2. Cambiar el precio en catálogo y verificar que la orden histórica NO cambia
  await db.collection('products').updateOne({ _id: laptopId }, { $set: { price: 1750 } });
  const historicalOrder = await db.collection('orders').findOne(
    { _id: orderId },
    { projection: { _id: 0, customerSnapshot: 1, items: 1, totalAmount: 1, status: 1 } },
  );
  const currentCatalogLaptop = await db
    .collection('products')
    .findOne({ _id: laptopId }, { projection: { _id: 0, sku: 1, price: 1 } });

  // 3. Agregar 4 reseñas (colección referenciada sin cota + subset máx. 3 + computed avg)
  const sampleReviews = [
    { authorName: 'Ana', rating: 5, comment: 'Excelente rendimiento para Docker.' },
    { authorName: 'Luis', rating: 4, comment: 'Muy rápida, aunque un poco tibia.' },
    { authorName: 'Sofía', rating: 5, comment: 'Teclado cómodo y gran batería.' },
    { authorName: 'Diego', rating: 4, comment: 'Ideal para compilar proyectos grandes.' },
  ];
  for (const review of sampleReviews) {
    await addReviewWithSubsetAndComputed(db, {
      productId: laptopId,
      customerId,
      ...review,
    });
  }

  const totalReviewsStored = await db
    .collection('reviews')
    .countDocuments({ productId: laptopId });
  const productCard = await db.collection('products').findOne(
    { _id: laptopId },
    { projection: { _id: 0, sku: 1, name: 1, price: 1, ratingSummary: 1, recentReviews: 1 } },
  );

  // 4. Comprobar rechazo real del validador $jsonSchema (código 121)
  let validationRejectedCode = null;
  try {
    await db.collection('orders').insertOne({
      customerSnapshot: { customerId, fullName: 'Ana Torres', email: 'ana.torres@example.test' },
      shippingAddress: { street: 'Av. Test 1', city: 'Lima', country: 'PE' },
      items: [],
      totalAmount: -10,
      status: 'invented-status',
      createdAt: new Date(),
    });
  } catch (err) {
    validationRejectedCode = err && typeof err === 'object' && 'code' in err ? err.code : null;
  }

  console.log(
    JSON.stringify(
      {
        database: dbName,
        snapshotImmutability: {
          currentCatalogPrice: currentCatalogLaptop?.price,
          orderHistoricalLaptopPrice: historicalOrder?.items[0]?.unitPrice,
          orderTotalAmount: historicalOrder?.totalAmount,
        },
        subsetAndComputed: {
          totalReviewsInCollection: totalReviewsStored,
          recentReviewsEmbeddedCount: productCard?.recentReviews.length,
          ratingSummary: productCard?.ratingSummary,
        },
        schemaValidationRejectedCode: validationRejectedCode,
      },
      null,
      2,
    ),
  );
} catch (error) {
  const name = error instanceof Error ? error.name : 'UnknownError';
  console.error(`Error ejecutando ejercicio 02-data-modeling: ${name}`);
  process.exitCode = 1;
} finally {
  await client.close();
}
