import { ordersValidator, reviewsValidator } from './schemas.mjs';

export const RECENT_REVIEWS_LIMIT = 3;

export async function setupCollections(db) {
  await db.createCollection('customers');
  await db.createCollection('products');
  await db.createCollection('orders', {
    validator: ordersValidator,
    validationLevel: 'strict',
    validationAction: 'error',
  });
  await db.createCollection('reviews', {
    validator: reviewsValidator,
    validationLevel: 'strict',
    validationAction: 'error',
  });

  await db.collection('customers').createIndex({ email: 1 }, { unique: true });
  await db.collection('products').createIndex({ sku: 1 }, { unique: true });
  await db
    .collection('orders')
    .createIndex({ 'customerSnapshot.customerId': 1, createdAt: -1 });
  await db
    .collection('reviews')
    .createIndex({ productId: 1, createdAt: -1 });
}

export async function seedDomain(db) {
  const customerRes = await db.collection('customers').insertOne({
    fullName: 'Ana Torres',
    email: 'ana.torres@example.test',
    tier: 'pro',
    createdAt: new Date(),
  });

  const productsRes = await db.collection('products').insertMany([
    {
      sku: 'LAP-PRO-14',
      name: 'Laptop Pro 14',
      price: 1500,
      ratingSummary: { count: 0, sum: 0, avg: 0 },
      recentReviews: [],
      createdAt: new Date(),
    },
    {
      sku: 'SSD-NVME-2T',
      name: 'SSD NVMe 2TB',
      price: 180,
      ratingSummary: { count: 0, sum: 0, avg: 0 },
      recentReviews: [],
      createdAt: new Date(),
    },
  ]);

  return {
    customerId: customerRes.insertedId,
    laptopId: productsRes.insertedIds[0],
    ssdId: productsRes.insertedIds[1],
  };
}

/**
 * Embebido (1:1 dirección + 1:pocos items con snapshot de precio)
 * + Extended Reference (resumen de cliente para evitar $lookup en listados).
 */
export async function createOrderSnapshot(
  db,
  { customerId, shippingAddress, requestedItems },
) {
  const customer = await db.collection('customers').findOne({ _id: customerId });
  if (!customer) {
    throw new Error('Cliente no encontrado.');
  }

  const productIds = requestedItems.map((item) => item.productId);
  const catalogDocs = await db
    .collection('products')
    .find({ _id: { $in: productIds } })
    .toArray();
  const byId = new Map(catalogDocs.map((doc) => [doc._id.toHexString(), doc]));

  const items = requestedItems.map(({ productId, quantity }) => {
    const product = byId.get(productId.toHexString());
    if (!product) {
      throw new Error('Producto no encontrado en el catálogo.');
    }
    return {
      productId: product._id,
      sku: product.sku,
      name: product.name,
      unitPrice: product.price,
      quantity,
    };
  });

  const totalAmount = items.reduce(
    (acc, item) => acc + item.unitPrice * item.quantity,
    0,
  );

  const orderDoc = {
    customerSnapshot: {
      customerId: customer._id,
      fullName: customer.fullName,
      email: customer.email,
    },
    shippingAddress,
    items,
    totalAmount,
    status: 'pending',
    createdAt: new Date(),
  };

  const result = await db.collection('orders').insertOne(orderDoc);
  return { orderId: result.insertedId, totalAmount };
}

/**
 * Referenciado (colección reviews sin cota) + Subset Pattern (máx. 3 reseñas
 * recientes en products) + Computed Pattern (conteo, suma y promedio en 1 update atómico).
 */
export async function addReviewWithSubsetAndComputed(
  db,
  { productId, customerId, authorName, rating, comment },
) {
  const createdAt = new Date();
  const reviewInsert = await db.collection('reviews').insertOne({
    productId,
    customerId,
    authorName,
    rating,
    comment,
    createdAt,
  });

  const subsetEntry = {
    reviewId: reviewInsert.insertedId,
    authorName,
    rating,
    comment,
    createdAt,
  };

  const updatedProduct = await db.collection('products').findOneAndUpdate(
    { _id: productId },
    [
      {
        $set: {
          'ratingSummary.count': { $add: ['$ratingSummary.count', 1] },
          'ratingSummary.sum': { $add: ['$ratingSummary.sum', rating] },
          'ratingSummary.avg': {
            $round: [
              {
                $divide: [
                  { $add: ['$ratingSummary.sum', rating] },
                  { $add: ['$ratingSummary.count', 1] },
                ],
              },
              2,
            ],
          },
          recentReviews: {
            $slice: [
              { $concatArrays: [[subsetEntry], '$recentReviews'] },
              RECENT_REVIEWS_LIMIT,
            ],
          },
        },
      },
    ],
    { returnDocument: 'after' },
  );

  return {
    reviewId: reviewInsert.insertedId,
    ratingSummary: updatedProduct?.ratingSummary ?? null,
    recentReviewsCount: updatedProduct?.recentReviews.length ?? 0,
  };
}
