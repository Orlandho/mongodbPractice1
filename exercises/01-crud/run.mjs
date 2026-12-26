import { MongoClient } from 'mongodb';
import {
  createCatalog,
  deleteAndBulk,
  queryCatalog,
  updateCatalog,
} from './crud.mjs';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Error: falta la variable MONGODB_URI en .env.');
  process.exit(1);
}

const dbName = 'practice_crud_test';
if (!dbName.endsWith('_test')) {
  console.error('Error: la base de datos de demo debe terminar en _test.');
  process.exit(1);
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });

try {
  await client.connect();
  const db = client.db(dbName);
  await db.dropDatabase();

  const products = db.collection('products');

  const created = await createCatalog(products);
  const queried = await queryCatalog(products);
  const updated = await updateCatalog(products);
  const deleted = await deleteAndBulk(products);
  const remaining = await products
    .find({}, { projection: { _id: 0, sku: 1, name: 1, price: 1, stock: 1, version: 1 } })
    .sort({ sku: 1 })
    .toArray();

  console.log(
    JSON.stringify(
      {
        database: dbName,
        collection: 'products',
        create: created,
        read: queried,
        update: updated,
        deleteAndBulk: deleted,
        finalSnapshot: remaining,
      },
      null,
      2,
    ),
  );
} catch (error) {
  const name = error instanceof Error ? error.name : 'UnknownError';
  console.error(`Error ejecutando ejercicio 01-crud: ${name}`);
  process.exitCode = 1;
} finally {
  await client.close();
}
