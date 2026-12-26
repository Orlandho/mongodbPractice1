import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';
import {
  createCatalog,
  deleteAndBulk,
  queryCatalog,
  updateCatalog,
  updatePriceWithVersion,
} from '../exercises/01-crud/crud.mjs';

const uri = process.env.MONGODB_URI;
const testDbName = 'mongodb_practice1_crud_suite_test';

describe('Ejercicio 01 - CRUD rápido', () => {
  /** @type {MongoClient} */
  let client;
  let products;

  before(async () => {
    assert.ok(uri, 'Falta MONGODB_URI en .env');
    assert.ok(testDbName.endsWith('_test'), 'La BD debe terminar en _test');
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    products = client.db(testDbName).collection('products');
  });

  beforeEach(async () => {
    assert.ok(testDbName.endsWith('_test'));
    await client.db(testDbName).dropDatabase();
  });

  after(async () => {
    if (client) {
      if (testDbName.endsWith('_test')) {
        await client.db(testDbName).dropDatabase();
      }
      await client.close();
    }
  });

  it('crea documentos y rechaza SKU duplicado con índice único (E11000)', async () => {
    const res = await createCatalog(products);
    assert.ok(res.insertedOneId);
    assert.equal(res.insertedManyCount, 3);

    await assert.rejects(
      () =>
        products.insertOne({
          sku: 'LAP-001',
          name: 'Duplicado',
          price: 100,
          stock: 1,
          version: 1,
        }),
      (err) => err && typeof err === 'object' && err.code === 11000,
    );
  });

  it('filtra campos embebidos, proyecta sin _id y ordena resultados', async () => {
    await createCatalog(products);
    const { highRamLaptops, affordableCount } = await queryCatalog(products);

    assert.equal(highRamLaptops.length, 2);
    assert.equal(highRamLaptops[0].sku, 'LAP-002');
    assert.equal(highRamLaptops[1].sku, 'LAP-001');
    assert.equal('_id' in highRamLaptops[0], false);
    assert.equal(affordableCount, 2);
  });

  it('aplica operadores atómicos, control optimista de versión y upsert', async () => {
    await createCatalog(products);
    const res = await updateCatalog(products);

    assert.equal(res.stockModified, 1);
    assert.equal(res.versionOk.conflict, false);
    assert.equal(res.versionOk.modifiedCount, 1);
    assert.equal(res.versionConflict.conflict, true);
    assert.equal(res.versionConflict.modifiedCount, 0);
    assert.equal(res.upsertedSku, 'MOU-001');
    assert.equal(res.archivedCount, 1);

    const laptop = await products.findOne({ sku: 'LAP-001' });
    assert.equal(laptop?.price, 1150);
    assert.equal(laptop?.version, 2);
    assert.equal(laptop?.stock, 7);
    assert.deepEqual(laptop?.tags, ['portable', 'dev', 'bestseller']);

    const secondUpdate = await updatePriceWithVersion(products, {
      sku: 'LAP-001',
      expectedVersion: 2,
      newPrice: 1120,
    });
    assert.equal(secondUpdate.conflict, false);
  });

  it('ejecuta findOneAndDelete, bulkWrite y deleteMany', async () => {
    await createCatalog(products);
    await updateCatalog(products);
    const res = await deleteAndBulk(products);

    assert.equal(res.poppedSku, 'KEY-001');
    assert.deepEqual(res.bulkSummary, {
      inserted: 1,
      modified: 1,
      deleted: 0,
    });
    assert.equal(res.deletedZeroStockCount, 0);

    const monitor = await products.findOne({ sku: 'MON-001' });
    assert.equal(monitor?.stock, 20);
  });
});
