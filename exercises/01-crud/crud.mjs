export async function createCatalog(products) {
  await products.createIndex({ sku: 1 }, { unique: true });

  const single = await products.insertOne({
    sku: 'LAP-001',
    name: 'Laptop Dev 14',
    category: 'laptops',
    price: 1200,
    stock: 8,
    tags: ['portable', 'dev'],
    specs: { ramGb: 16, storageGb: 512 },
    version: 1,
    createdAt: new Date(),
  });

  const batch = await products.insertMany([
    {
      sku: 'LAP-002',
      name: 'Workstation 16',
      category: 'laptops',
      price: 2100,
      stock: 3,
      tags: ['dev', 'gpu'],
      specs: { ramGb: 32, storageGb: 1024 },
      version: 1,
      createdAt: new Date(),
    },
    {
      sku: 'MON-001',
      name: 'Monitor 27 4K',
      category: 'monitors',
      price: 450,
      stock: 15,
      tags: ['4k', 'usb-c'],
      specs: { sizeInches: 27, refreshHz: 60 },
      version: 1,
      createdAt: new Date(),
    },
    {
      sku: 'KEY-001',
      name: 'Teclado Mecánico 75%',
      category: 'peripherals',
      price: 110,
      stock: 0,
      tags: ['mechanical', 'discontinued'],
      specs: { layout: 'es', wireless: true },
      version: 1,
      createdAt: new Date(),
    },
  ]);

  return {
    insertedOneId: single.insertedId,
    insertedManyCount: batch.insertedCount,
  };
}

export async function queryCatalog(products) {
  const highRamLaptops = await products
    .find(
      {
        category: 'laptops',
        'specs.ramGb': { $gte: 16 },
        stock: { $gt: 0 },
      },
      {
        projection: { _id: 0, sku: 1, name: 1, price: 1, 'specs.ramGb': 1 },
      },
    )
    .sort({ price: -1 })
    .limit(5)
    .toArray();

  const affordableCount = await products.countDocuments({
    price: { $lte: 500 },
    tags: { $in: ['4k', 'mechanical'] },
  });

  return { highRamLaptops, affordableCount };
}

export async function updatePriceWithVersion(
  products,
  { sku, expectedVersion, newPrice },
) {
  const result = await products.updateOne(
    { sku, version: expectedVersion },
    {
      $set: { price: newPrice, updatedAt: new Date() },
      $inc: { version: 1 },
    },
  );

  return {
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
    conflict: result.modifiedCount === 0,
  };
}

export async function updateCatalog(products) {
  // 1. Operadores atómicos sobre un documento ($inc + $addToSet idempotente)
  const stockUpdate = await products.updateOne(
    { sku: 'LAP-001' },
    {
      $inc: { stock: -1 },
      $addToSet: { tags: 'bestseller' },
    },
  );

  // 2. Control de concurrencia optimista (versión válida vs versión obsoleta)
  const versionOk = await updatePriceWithVersion(products, {
    sku: 'LAP-001',
    expectedVersion: 1,
    newPrice: 1150,
  });
  const versionConflict = await updatePriceWithVersion(products, {
    sku: 'LAP-001',
    expectedVersion: 1,
    newPrice: 999,
  });

  // 3. Upsert atómico con findOneAndUpdate devolviendo el documento actualizado
  const upsertedDoc = await products.findOneAndUpdate(
    { sku: 'MOU-001' },
    {
      $set: { price: 85, stock: 20, updatedAt: new Date() },
      $setOnInsert: {
        sku: 'MOU-001',
        name: 'Mouse Ergonómico',
        category: 'peripherals',
        tags: ['wireless'],
        specs: { dpi: 4000 },
        version: 1,
        createdAt: new Date(),
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  // 4. Actualización masiva sobre arreglos ($pull)
  const cleanedTag = await products.updateMany(
    { tags: 'discontinued' },
    { $pull: { tags: 'discontinued' }, $set: { archived: true } },
  );

  return {
    stockModified: stockUpdate.modifiedCount,
    versionOk,
    versionConflict,
    upsertedSku: upsertedDoc?.sku ?? null,
    archivedCount: cleanedTag.modifiedCount,
  };
}

export async function deleteAndBulk(products) {
  // 1. Eliminar y devolver el documento eliminado en un paso atómico
  const popped = await products.findOneAndDelete({ sku: 'KEY-001' });

  // 2. bulkWrite: múltiples operaciones en un solo round-trip
  const bulk = await products.bulkWrite([
    {
      insertOne: {
        document: {
          sku: 'HUB-001',
          name: 'Hub USB-C 7-en-1',
          category: 'peripherals',
          price: 49,
          stock: 12,
          tags: ['usb-c'],
          specs: { ports: 7 },
          version: 1,
          createdAt: new Date(),
        },
      },
    },
    {
      updateOne: {
        filter: { sku: 'MON-001' },
        update: { $inc: { stock: 5 } },
      },
    },
    {
      deleteOne: {
        filter: { sku: 'NO-EXISTE' },
      },
    },
  ]);

  // 3. Borrado condicional con deleteMany
  const deletedZeroStock = await products.deleteMany({ stock: { $lte: 0 } });

  return {
    poppedSku: popped?.sku ?? null,
    bulkSummary: {
      inserted: bulk.insertedCount,
      modified: bulk.modifiedCount,
      deleted: bulk.deletedCount,
    },
    deletedZeroStockCount: deletedZeroStock.deletedCount,
  };
}
