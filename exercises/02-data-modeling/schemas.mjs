export const ordersValidator = {
  $jsonSchema: {
    bsonType: 'object',
    required: [
      'customerSnapshot',
      'shippingAddress',
      'items',
      'totalAmount',
      'status',
      'createdAt',
    ],
    properties: {
      customerSnapshot: {
        bsonType: 'object',
        required: ['customerId', 'fullName', 'email'],
        additionalProperties: false,
        properties: {
          customerId: { bsonType: 'objectId' },
          fullName: { bsonType: 'string', minLength: 1 },
          email: { bsonType: 'string', minLength: 3 },
        },
      },
      shippingAddress: {
        bsonType: 'object',
        required: ['street', 'city', 'country'],
        additionalProperties: false,
        properties: {
          street: { bsonType: 'string', minLength: 1 },
          city: { bsonType: 'string', minLength: 1 },
          country: { bsonType: 'string', minLength: 2 },
        },
      },
      items: {
        bsonType: 'array',
        minItems: 1,
        maxItems: 100,
        items: {
          bsonType: 'object',
          required: ['productId', 'sku', 'name', 'unitPrice', 'quantity'],
          additionalProperties: false,
          properties: {
            productId: { bsonType: 'objectId' },
            sku: { bsonType: 'string', minLength: 1 },
            name: { bsonType: 'string', minLength: 1 },
            unitPrice: { bsonType: 'number', minimum: 0 },
            quantity: { bsonType: 'int', minimum: 1 },
          },
        },
      },
      totalAmount: { bsonType: 'number', minimum: 0 },
      status: { enum: ['pending', 'paid', 'shipped', 'cancelled'] },
      createdAt: { bsonType: 'date' },
    },
  },
};

export const reviewsValidator = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['productId', 'customerId', 'authorName', 'rating', 'comment', 'createdAt'],
    properties: {
      productId: { bsonType: 'objectId' },
      customerId: { bsonType: 'objectId' },
      authorName: { bsonType: 'string', minLength: 1 },
      rating: { bsonType: 'int', minimum: 1, maximum: 5 },
      comment: { bsonType: 'string', minLength: 1, maxLength: 500 },
      createdAt: { bsonType: 'date' },
    },
  },
};
