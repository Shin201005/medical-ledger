import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
const target = process.env.AUTHZ_TEST_DATABASE_URL;
// Chỉ chạy trên database kiểm thử chuyên dụng, không dùng DATABASE_URL của project.
test('PostgreSQL thật: lab writes business products, survives router restart, protected requests/failed audit do not write', {skip:!target}, async()=>{
 const url=new URL(target);
 assert.equal(url.pathname,'/medical_authz_demo_test','Only disposable medical_authz_demo_test is allowed');
 Object.assign(process.env,{DATABASE_URL:target,JWT_SECRET:'test-secret-'.repeat(4),ENCRYPTION_KEYS:JSON.stringify({test:'11'.repeat(32)}),ACTIVE_KEY_ID:'test',AI_SERVICE_TOKEN:'test',AUDIT_SIGNING_KEY:'22'.repeat(32)});
 const {db,MedicalProduct:Product,Organization,Audit}=await import('../src/config/db.js');
 const {cass,audit}=await import('../src/services/audit.js');
 const {createBusinessProductsDemo}=await import('../src/modules/demo-authorization/business-products.js');
 const {errors}=await import('../src/utils/errors.js');
 const {get}=await import('../src/modules/products/service.js');
 const actor={id:'00000000-0000-4000-8000-000000000001',role:'HOLDER',organizationId:null};
 const orgA='00000000-0000-4000-8000-000000000011',orgB='00000000-0000-4000-8000-000000000012';
 const app=(enforced,who=actor,deps)=>{const a=express();a.use(express.json());a.use((req,res,next)=>{req.user=who;next();});a.use('/lab',createBusinessProductsDemo({enabled:true,enforced},deps));a.use(errors);return a;};
 try {
  for(let i=0;;i++){try{await db.authenticate();break;}catch(e){if(i>=40)throw e;await new Promise(r=>setTimeout(r,250));}}
  await Organization.sync();await Product.sync();await Audit.sync();
  await Organization.bulkCreate([{id:orgA,name:'Clinic A',code:'A'},{id:orgB,name:'Clinic B',code:'B'}]);
  const p=await Product.create({organizationId:orgB,code:'REAL-TEST-001',name:'Paracetamol',quantity:20,unit:'box',price:'1000.00',description:'Keep this description'});
  const path='/lab/'+p.id;
  const vulnerable=app(false);
  assert.equal((await request(vulnerable).patch(path).send({name:'HOLDER wrote existing SQL row',quantity:99})).status,200);
  const [rows]=await db.query('SELECT name, quantity, price, description FROM medical_products WHERE id = :id',{replacements:{id:p.id}});
  assert.equal(rows[0].quantity,99);assert.equal(rows[0].name,'HOLDER wrote existing SQL row');
  assert.equal(Number(rows[0].price),1000);assert.equal(rows[0].description,'Keep this description');
  const reloaded=await request(app(false)).get(path);assert.equal(reloaded.body.data.product.quantity,99);
  // Same row returned by the normal business service for ADMIN.
  assert.equal((await get({...actor,role:'ADMIN'},p.id)).quantity,99);
  assert.equal((await request(app(true)).patch(path).send({name:'Must not persist',quantity:44})).status,403);
  assert.equal((await Product.findByPk(p.id)).quantity,99);
  const issuer={...actor,role:'ISSUER',organizationId:orgA};
  assert.equal((await request(app(true,issuer)).patch(path+'?enforced=false').send({name:'Foreign rejected',quantity:55})).status,403);
  assert.equal((await request(app(true,{...issuer,organizationId:orgB})).patch(path).send({name:'Own authorized update',quantity:11})).status,200);
  assert.equal((await Product.findByPk(p.id)).quantity,11);
  assert.equal((await request(app(false)).patch(path).send({name:'Invalid',quantity:88,role:'ADMIN'})).status,422);
  assert.equal((await Product.findByPk(p.id)).quantity,11);
  assert.equal(await Audit.count({where:{action:'DEMO_BUSINESS_PRODUCT_UPDATED'}}),2);
  const failureDeps={Product,Organization,db,audit:async()=>{throw new Error('Simulated audit write failure');}};
  assert.equal((await request(app(false,actor,failureDeps)).patch(path).send({name:'Rollback expected',quantity:777})).status,503);
  assert.equal((await Product.findByPk(p.id)).quantity,11);
  console.log('SQL verification: HOLDER false=200 quantity99; HOLDER true=403 unchanged; cross-org true=403; own-org true=200 quantity11; audit failure=rollback.');
 } finally {await cass.shutdown();await db.close();}
});
