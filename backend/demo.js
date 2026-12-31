const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
let token;
async function api(method, path, body, expected = 200) {
  const response = await fetch('http://localhost:5001/api' + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body)
  });
  const data = await response.json();
  assert.equal(response.status, expected, data.message || path);
  console.log(response.status, method, path, data.request?.status || data.message || 'OK');
  return data;
}

async function demo() {
  const credentials = { email: randomUUID() + '@example.org', password: randomUUID() };
  await api('POST', '/auth/register', { ...credentials, name: 'Demo', phone: '0000000000', bloodGroup: 'O+' }, 201);
  token = (await api('POST', '/auth/login', credentials)).token;
  const request = { patientName: 'Demo', hospital: { name: 'Demo Hospital', address: 'Demo Road' },
    contactNumber: '0000000000', bloodGroup: 'O+', units: 2, requiredBy: new Date(Date.now() + 86400000) };
  await api('POST', '/requests', { ...request, units: 1.5 }, 400);
  const { request: row } = await api('POST', '/requests', request, 201);
  async function check(status) {
    const rows = await api('GET', '/requests/my-requests');
    assert.equal(rows.find(item => item._id === row._id)?.status, status);
    console.log('Confirmed stored status:', status);
  }
  await check('pending');
  await api('PATCH', '/requests/' + row._id + '/status', { status: 'cancelled' });
  await api('PATCH', '/requests/' + row._id + '/status', { status: 'cancelled' }, 404);
  await check('cancelled');
}
demo().catch(error => { console.error(error.message, error.cause?.message || ''); process.exitCode = 1; });
