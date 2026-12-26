import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Error: falta la variable MONGODB_URI en .env.');
  process.exit(1);
}

const verifyDbName = 'mongodb_practice1_verify_test';
if (!verifyDbName.endsWith('_test')) {
  console.error('Error: la base de datos de verificación debe terminar en _test.');
  process.exit(1);
}

const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 5000,
});

try {
  await client.connect();
  const admin = client.db('admin');
  const ping = await admin.command({ ping: 1 });
  const buildInfo = await admin.command({ buildInfo: 1 });

  const testDb = client.db(verifyDbName);
  const collection = testDb.collection('checks');
  const insertResult = await collection.insertOne({
    kind: 'connectivity-check',
    createdAt: new Date(),
  });
  const doc = await collection.findOne({ _id: insertResult.insertedId });
  if (!doc) {
    throw new Error('No se pudo leer el documento recién insertado.');
  }

  console.log(
    JSON.stringify(
      {
        ok: ping.ok === 1,
        serverVersion: buildInfo.version,
        verifiedReadWrite: true,
        host: '127.0.0.1:27017',
      },
      null,
      2,
    ),
  );
} catch (error) {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const code =
    error && typeof error === 'object' && 'code' in error ? ` (code: ${error.code})` : '';
  console.error(`Error al verificar conexión con MongoDB local: ${name}${code}`);
  process.exitCode = 1;
} finally {
  try {
    if (verifyDbName.endsWith('_test')) {
      await client.db(verifyDbName).dropDatabase();
    }
  } catch {
    // Si la conexión inicial falló, no hay BD temporal que limpiar.
  }
  await client.close();
}
