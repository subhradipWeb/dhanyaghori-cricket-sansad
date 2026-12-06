// GET  /api/photos            -> সব ছবির তালিকা (নতুনটি আগে)
// POST /api/photos            -> নতুন ছবি যোগ (শুধু অ্যাডমিন; header: x-admin-token)
// DELETE /api/photos?id=<id>  -> ছবি মুছুন (শুধু অ্যাডমিন)
const { MongoClient, ObjectId } = require('mongodb');

const MAX_BYTES = 5 * 1024 * 1024; // Netlify ফাংশনের রিকোয়েস্ট সীমার মধ্যে থাকতে
let cached = null;

async function getCollection() {
  if (!cached) {
    const client = new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5 });
    cached = client.connect().then(() => client.db(process.env.MONGODB_DB || 'dhanyaghori').collection('photos'));
    cached.catch(() => { cached = null; });
  }
  return cached;
}

function json(status, body) {
  return {
    statusCode: status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

function isAdmin(headers) {
  const token = process.env.ADMIN_TOKEN;
  return !!token && (headers['x-admin-token'] || headers['X-Admin-Token']) === token;
}

exports.handler = async (event) => {
  try {
    const col = await getCollection();

    if (event.httpMethod === 'GET') {
      const docs = await col.find({}, { projection: { img: 1, createdAt: 1 } })
        .sort({ createdAt: -1 }).limit(300).toArray();
      return json(200, {
        photos: docs
          .filter((d) => typeof d.img === 'string' && d.img.startsWith('data:image/jpeg;base64,'))
          .map((d) => ({ id: String(d._id), src: d.img })),
      });
    }

    if (!isAdmin(event.headers || {})) return json(401, { error: 'unauthorized' });

    if (event.httpMethod === 'POST') {
      const body = JSON.parse(event.body || '{}');
      const img = body.img;
      if (typeof img !== 'string' || !img.startsWith('data:image/jpeg;base64,')) {
        return json(400, { error: 'invalid image' });
      }
      if (img.length > MAX_BYTES) return json(413, { error: 'image too large' });
      const r = await col.insertOne({ img, createdAt: new Date() });
      return json(201, { id: String(r.insertedId) });
    }

    if (event.httpMethod === 'DELETE') {
      const id = (event.queryStringParameters || {}).id;
      if (!id || !ObjectId.isValid(id)) return json(400, { error: 'invalid id' });
      await col.deleteOne({ _id: new ObjectId(id) });
      return json(200, { ok: true });
    }

    return json(405, { error: 'method not allowed' });
  } catch (e) {
    return json(500, { error: 'server error' });
  }
};
