import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';
import {
  RECENT_REVIEWS_LIMIT,
  addReviewWithSubsetAndComputed,
  createOrderSnapshot,
  seedDomain,
  setupCollections,
} from '../exercises/02-data-modeling/modeling.mjs';

const uri = process.env.MONGODB_URI;
const testDbName = 'mongodb_practice1_modeling_suite_test';

describe('Ejercicio 02 - Modelado de documentos', () => {
  /** @type {MongoClient} */
  let client;
  let db;

  before(async () => {
    assert.ok(uri, 'Falta MONGODB_URI en .env');
    assert.ok(testDbName.endsWith('_test'), 'La BD debe terminar en _test');
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    db = client.db(testDbName);
  });

  beforeEach(async () => {
    assert.ok(testDbName.endsWith('_test'));
    await db.dropDatabase();
    await setupCollections(db);
  });

  after(async () => {
    if (client) {
      if (testDbName.endsWith('_test')) {
        await db.dropDatabase();
      }
      await client.close();
    }
  });

  it('conserva snapshot histórico de precios y Extended Reference sin $lookup', async () => {
    const { customerId, laptopId, ssdId } = await seedDomain(db);

    const { orderId, totalAmount } = await createOrderSnapshot(db, {
      customerId,
      shippingAddress: { street: 'Av. Arequipa 500', city: 'Lima', country: 'PE' },
      requestedItems: [
        { productId: laptopId, quantity: 1 },
        { productId: ssdId, quantity: 2 },
      ],
    });
    assert.equal(totalAmount, 1860);

    await db.collection('products').updateOne({ _id: laptopId }, { $set: { price: 1999 } });

    const order = await db.collection('orders').findOne({ _id: orderId });
    assert.equal(order?.customerSnapshot.fullName, 'Ana Torres');
    assert.equal(order?.items[0].unitPrice, 1500);
    assert.equal(order?.totalAmount, 1860);
    assert.equal(order?.status, 'pending');
  });

  it('aplica Subset Pattern (tope 3) y Computed Pattern mientras referencia todas las reseñas', async () => {
    const { customerId, laptopId } = await seedDomain(db);

    const ratings = [5, 4, 3, 5, 5];
    for (let i = 0; i < ratings.length; i += 1) {
      await addReviewWithSubsetAndComputed(db, {
        productId: laptopId,
        customerId,
        authorName: `Usuario ${i + 1}`,
        rating: ratings[i],
        comment: `Comentario ${i + 1}`,
      });
    }

    const totalInReviews = await db
      .collection('reviews')
      .countDocuments({ productId: laptopId });
    assert.equal(totalInReviews, 5);

    const product = await db.collection('products').findOne({ _id: laptopId });
    assert.equal(product?.recentReviews.length, RECENT_REVIEWS_LIMIT);
    assert.equal(product?.recentReviews[0].authorName, 'Usuario 5');
    assert.deepEqual(product?.ratingSummary, {
      count: 5,
      sum: 22,
      avg: 4.4,
    });
  });

  it('rechaza documentos inválidos a nivel motor con $jsonSchema (código 121)', async () => {
    const { customerId, laptopId } = await seedDomain(db);

    await assert.rejects(
      () =>
        db.collection('orders').insertOne({
          customerSnapshot: {
            customerId,
            fullName: 'Ana Torres',
            email: 'ana.torres@example.test',
          },
          shippingAddress: { street: 'Av. Test 1', city: 'Lima', country: 'PE' },
          items: [],
          totalAmount: 100,
          status: 'pending',
          createdAt: new Date(),
        }),
      (err) => err && typeof err === 'object' && err.code === 121,
    );

    await assert.rejects(
      () =>
        db.collection('orders').insertOne({
          customerSnapshot: {
            customerId,
            fullName: 'Ana Torres',
            email: 'ana.torres@example.test',
          },
          shippingAddress: { street: 'Av. Test 1', city: 'Lima', country: 'PE' },
          items: [
            {
              productId: laptopId,
              sku: 'LAP-PRO-14',
              name: 'Laptop Pro 14',
              unitPrice: 1500,
              quantity: 1.5,
            },
          ],
          totalAmount: 2250,
          status: 'pending',
          createdAt: new Date(),
        }),
      (err) => err && typeof err === 'object' && err.code === 121,
    );

    await assert.rejects(
      () =>
        db.collection('reviews').insertOne({
          productId: laptopId,
          customerId,
          authorName: 'Ana',
          rating: 6,
          comment: 'Fuera de rango',
          createdAt: new Date(),
        }),
      (err) => err && typeof err === 'object' && err.code === 121,
    );
  });
});
