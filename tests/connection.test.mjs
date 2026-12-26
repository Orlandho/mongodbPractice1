import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
const testDbName = 'mongodb_practice1_suite_test';

describe('MongoDB local', () => {
  /** @type {MongoClient} */
  let client;

  before(async () => {
    assert.ok(uri, 'Falta MONGODB_URI en .env');
    assert.ok(
      testDbName.endsWith('_test'),
      'La BD de pruebas debe terminar en _test',
    );
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
  });

  after(async () => {
    if (client) {
      if (testDbName.endsWith('_test')) {
        await client.db(testDbName).dropDatabase();
      }
      await client.close();
    }
  });

  it('responde ping y reporta versión 8.0.x', async () => {
    const admin = client.db('admin');
    const ping = await admin.command({ ping: 1 });
    const buildInfo = await admin.command({ buildInfo: 1 });

    assert.equal(ping.ok, 1);
    assert.match(buildInfo.version, /^8\.0\./);
  });

  it('permite operaciones CRUD básicas en una colección local', async () => {
    const items = client.db(testDbName).collection('items');

    const inserted = await items.insertOne({
      name: 'documento-prueba',
      count: 1,
    });
    assert.ok(inserted.insertedId);

    const found = await items.findOne({ _id: inserted.insertedId });
    assert.equal(found?.name, 'documento-prueba');
    assert.equal(found?.count, 1);

    const updated = await items.updateOne(
      { _id: inserted.insertedId },
      { $inc: { count: 2 } },
    );
    assert.equal(updated.modifiedCount, 1);

    const afterUpdate = await items.findOne({ _id: inserted.insertedId });
    assert.equal(afterUpdate?.count, 3);

    const deleted = await items.deleteOne({ _id: inserted.insertedId });
    assert.equal(deleted.deletedCount, 1);
  });

  it('falla de forma controlada ante un servidor inalcanzable', async () => {
    const badClient = new MongoClient('mongodb://127.0.0.1:27099', {
      serverSelectionTimeoutMS: 500,
    });
    try {
      await assert.rejects(
        () => badClient.connect(),
        (err) => err instanceof Error && err.name === 'MongoServerSelectionError',
      );
    } finally {
      await badClient.close();
    }
  });
});
