const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const router = require('../routes/requests');
const auth = require('../routes/auth');
const Model = require('../models/BloodRequest');
const User = require('../models/User');
process.env.JWT_SECRET = randomUUID();
const owner = '123456789012345678901234';
const id = '111111111111111111111111';
const valid = {
  patientName: 'Demo', bloodGroup: 'O+', units: '2', contactNumber: '0000000000',
  hospital: { name: 'Demo', address: 'Demo street' }, requiredBy: '2099-01-01'
};

function call(method, url, body, userId = owner, handler = router) {
  const token = userId && jwt.sign({ userId }, process.env.JWT_SECRET);
  return new Promise((resolve, reject) => {
    const req = { method, url, body, query: {}, headers: {}, header: () => token && 'Bearer ' + token };
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(data) { resolve({ code: this.statusCode, data }); }
    };
    handler.handle(req, res, err => reject(err || Error('Route missing')));
  });
}
test('anonymous access is rejected', async () => {
  assert.equal((await call('GET', '/', {}, null)).code, 401);
});
for (const units of [0, -1, 1.2, '2x', true]) {
  test('reject units ' + units, async () => {
    assert.equal((await call('POST', '/', { ...valid, units })).code, 400);
  });
}
test('reject expired deadline and unknown group', async () => {
  for (const change of [{ requiredBy: '2000-01-01' }, { bloodGroup: 'X' }]) {
    assert.equal((await call('POST', '/', { ...valid, ...change })).code, 400);
  }
});
test('use authenticated owner and validate the actual Mongoose document', async t => {
  t.mock.method(Model, 'create', async fields => {
    const doc = new Model(fields);
    await doc.validate();
    return doc;
  });
  const { code, data } = await call('POST', '/', { ...valid, requestedBy: id });
  assert.equal(code, 201);
  assert.equal(String(data.request.requestedBy), owner);
  assert.equal(data.request.units, 2);
  assert.equal(data.request.status, 'pending');
});
test('both endpoints prevent user approval', async () => {
  for (const [method, path] of [['PUT', '/' + id], ['PATCH', '/' + id + '/status']]) {
    assert.equal((await call(method, path, { status: 'approved' })).code, 400);
  }
});
test('only owner can cancel once', async t => {
  const row = { _id: id, requestedBy: owner, status: 'pending' };
  t.mock.method(Model, 'findOneAndUpdate', async (filter, update) => {
    assert.deepEqual(Object.keys(filter).sort(), ['_id', 'requestedBy', 'status']);
    if (Object.keys(filter).some(key => filter[key] !== row[key])) return null;
    return Object.assign(row, update.$set);
  });
  const cancel = uid => call('PATCH', '/' + id + '/status', { status: 'cancelled' }, uid);
  assert.equal((await cancel(id)).code, 404);
  assert.equal((await cancel(owner)).code, 200);
  assert.equal(row.status, 'cancelled');
  assert.equal((await cancel(owner)).code, 404);
});
test('registration hashes password, duplicate fails, login signs correct user', async t => {
  let saved;
  t.mock.method(User, 'findOne', async () => saved);
  t.mock.method(User.prototype, 'save', async function () { await this.validate(); saved = this; });
  const body = { name: 'Demo', email: 'demo@example.org', phone: '0000000000', bloodGroup: 'B+', password: randomUUID() };
  const post = (url, input) => call('POST', url, input, null, auth);
  assert.equal((await post('/register', body)).code, 201);
  assert.notEqual(saved.password, body.password);
  assert.equal((await post('/register', body)).code, 400);
  assert.equal((await post('/login', { ...body, password: 'wrong' })).code, 400);
  const result = await post('/login', body);
  assert.equal(jwt.verify(result.data.token, process.env.JWT_SECRET).userId, String(saved._id));
});

test('deadline must be strictly later than the server clock', async t => {
  const now = Date.parse('2030-01-01T10:00:00Z');
  t.mock.method(Date, 'now', () => now);
  const create = t.mock.method(Model, 'create', async fields => new Model(fields));
  for (const [requiredBy, expected] of [
    ['not-a-date', 400],
    ['2030-01-01T15:30:00+05:30', 400],
    ['2030-01-01T10:00:01.000Z', 201]
  ]) {
    assert.equal((await call('POST', '/', { ...valid, requiredBy })).code, expected);
  }
  assert.equal(create.mock.callCount(), 1);
});

test('invalid contact or hospital details never reach storage', async t => {
  const create = t.mock.method(Model, 'create', async () => null);
  for (const change of [
    { contactNumber: '123abc4567' }, { contactNumber: '123456' },
    { hospital: { name: '   ', address: 'Road' } }, { hospital: { name: 'Demo' } }
  ]) {
    assert.equal((await call('POST', '/', { ...valid, ...change })).code, 400);
  }
  assert.equal(create.mock.callCount(), 0);
});

test('legacy PUT also scopes cancellation to the pending owner record', async t => {
  const update = t.mock.method(Model, 'findOneAndUpdate', async () => null);
  const result = await call('PUT', '/' + id, { status: 'cancelled' }, id);
  assert.equal(result.code, 404);
  assert.deepEqual(update.mock.calls[0].arguments[0], { _id: id, requestedBy: id, status: 'pending' });
});
