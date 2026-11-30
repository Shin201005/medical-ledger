// Open http://localhost:5173, log in, then run in DevTools Console.
window.demoAuthz = async function (path = '', method = 'GET', body) {
  const csrfResponse = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin' });
  const csrf = await csrfResponse.json();
  if (!csrfResponse.ok) throw new Error('Cannot obtain CSRF token');
  const response = await fetch('/api/v1/demo/authorization' + path, {
    method, credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.data.csrfToken },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json();
  console.log('HTTP', response.status, result);
  return { status: response.status, body: result };
};
// Run these one by one:
// await demoAuthz();
// await demoAuthz('/admin-settings', 'PATCH', {banner:'HOLDER changed admin setting'});
// await demoAuthz('/products/product-a', 'PATCH', {name:'Own synthetic product',quantity:11});
// await demoAuthz('/products/product-b', 'PATCH', {name:'Foreign synthetic product',quantity:99});
// await demoAuthz('/reset', 'POST', {});
