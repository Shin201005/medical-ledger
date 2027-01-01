import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
Object.assign(process.env, { DATABASE_URL:'postgres://unused:unused@127.0.0.1:1/unused',JWT_SECRET:'synthetic-secret-'.repeat(3),ENCRYPTION_KEYS:JSON.stringify({test:'11'.repeat(32)}),ACTIVE_KEY_ID:'test',AI_SERVICE_TOKEN:'synthetic',AUDIT_SIGNING_KEY:'22'.repeat(32) });
const { createBusinessProductsDemo } = await import('../src/modules/demo-authorization/business-products.js');
const { errors } = await import('../src/utils/errors.js');
const { db } = await import('../src/config/db.js');
const { cass } = await import('../src/services/audit.js');
after(async () => { await cass.shutdown(); await db.close(); });
const id='00000000-0000-4000-8000-000000000001';
const input={name:'Product changed in business table',quantity:99};
function fixture() {
 const data={id,code:'MED-001',organizationId:'clinic-b',name:'Paracetamol',quantity:20,unit:'box',price:'10000',description:'',updatedAt:'2026-12-14T00:00:00.000Z'};
 const calls={updates:0,creates:0,deletes:0,audits:0,queries:0,lastAction:''};
 const row={...data,toJSON(){return {...data};},async update(change,options){ assert.ok(options.transaction);calls.updates++;Object.assign(data,change);Object.assign(this,change);return this; },async destroy(options){ assert.ok(options.transaction);calls.deletes++;return 1; }};
 const deps={
  Product:{
   async findByPk(key,options){calls.queries++;if(options)assert.equal(options.lock,'UPDATE');return key===id?row:null;},
   async findAndCountAll(options){calls.queries++;assert.equal(options.limit,50);return {rows:[row],count:1};},
   async create(input,options){assert.ok(options.transaction);calls.creates++;const created={id:'00000000-0000-4000-8000-000000000099',...input,updatedAt:'2026-12-14T00:00:00.000Z',toJSON(){return {...this};}};return created;},
  },
  Organization:{
   async findAll(){return [{id:'clinic-b',name:'Clinic B'}];},
   async findByPk(orgId){return orgId==='00000000-0000-4000-8000-0000000000bb'?{id:orgId,name:'Clinic B'}:null;},
  },
  db:{async transaction(fn){return fn({LOCK:{UPDATE:'UPDATE'}});}},
  async audit(actor,action,record,outcome,transaction){calls.audits++;calls.lastAction=action;assert.ok(action.startsWith('DEMO_BUSINESS_PRODUCT_'));assert.ok(transaction);},
 };
 return {data,calls,deps};
}
function app(f,role='HOLDER',enforced=true,organizationId='clinic-a',enabled=true) {
 const a=express();a.use(express.json());a.use((req,res,next)=>{req.user={id:'actor',role,organizationId};next();});
 a.use('/lab',createBusinessProductsDemo({enabled,enforced},f.deps));a.use(errors);return a;
}
for(const role of ['HOLDER','ISSUER','ADMIN']) for(const enforced of [false,true]) {
 test(`${role} writes existing product; enforced=${enforced}`,async()=>{
  const f=fixture();const a=app(f,role,enforced);
  const response=await request(a).patch('/lab/'+id).send(input);
  const permitted=!enforced||role==='ADMIN';assert.equal(response.status,permitted?200:403);
  assert.equal(f.calls.updates,permitted?1:0);assert.equal(f.calls.audits,permitted?1:0);
  assert.equal(f.data.quantity,permitted?99:20);
  if(permitted){assert.equal(response.body.data.before.quantity,20);assert.equal(response.body.data.product.quantity,99);assert.equal(response.body.data.realBusinessData,true);}
  // A fresh router instance reads the same backing model, not a per-user RAM copy.
  const read=await request(app(f,role,enforced)).get('/lab/'+id);
  assert.equal(read.body.data.product.quantity,permitted?99:20);
 });
}
test('issuer own organization allowed, administrator cross-organization allowed',async()=>{
 const f=fixture();assert.equal((await request(app(f,'ISSUER',true,'clinic-b')).patch('/lab/'+id).send(input)).status,200);
 assert.equal((await request(app(f,'ADMIN',true)).patch('/lab/'+id).send({...input,quantity:11})).status,200);
 assert.equal(f.data.quantity,11);
});
test('strict schema and query bypass do not alter protected rows',async()=>{
 const f=fixture();
 for(const enforced of [false,true]) for(const extra of [{role:'ADMIN'},{organizationId:'clinic-b'},{enforced:false},{quantity:-1},{quantity:1.5}]) {
  assert.equal((await request(app(f,'ISSUER',enforced)).patch('/lab/'+id).send({...input,...extra})).status,422);
 }
 assert.equal((await request(app(f,'ISSUER',true)).patch('/lab/'+id+'?enforced=false').send(input)).status,403);
 assert.equal(f.calls.updates,0);assert.equal(f.data.quantity,20);
});
test('metadata list is paginated; invalid id, missing row, and disabled lab do not write',async()=>{
 const f=fixture();const a=app(f);
 const list=await request(a).get('/lab/?page=1');assert.equal(list.status,200);assert.equal(list.body.data.table,'medical_products');assert.equal(list.body.data.items[0].organizationName,'Clinic B');
 assert.equal((await request(a).get('/lab/?page=-1')).status,422);
 assert.equal((await request(a).patch('/lab/not-uuid').send(input)).status,422);
 assert.equal((await request(a).patch('/lab/00000000-0000-4000-8000-000000000002').send(input)).status,404);
 const before=f.calls.queries;
 assert.equal((await request(app(f,'HOLDER',false,null,false)).get('/lab/')).status,404);
 assert.equal((await request(app(f,'HOLDER',false,null,false)).patch('/lab/'+id).send(input)).status,404);
 assert.equal(f.calls.queries,before);assert.equal(f.calls.updates,0);
});
test('demo create (POST) and soft-delete (DELETE) enforce RBAC/ABAC when enforced=true and allow writes when enforced=false',async()=>{
 const orgB='00000000-0000-4000-8000-0000000000bb';
 const createBody={organizationId:orgB,code:'demo-01',name:'Bông băng y tế',quantity:15,unit:'Hộp',price:'25000',description:'Demo'};
 // HOLDER tạo/xóa bị chặn khi enforced=true, được phép khi enforced=false
 let f=fixture();
 assert.equal((await request(app(f,'HOLDER',true,null)).post('/lab/').send(createBody)).status,403);
 assert.equal((await request(app(f,'HOLDER',true,null)).delete('/lab/'+id)).status,403);
 assert.equal(f.calls.creates,0);assert.equal(f.calls.deletes,0);
 assert.equal((await request(app(f,'HOLDER',false,null)).post('/lab/').send(createBody)).status,201);
 assert.equal((await request(app(f,'HOLDER',false,null)).delete('/lab/'+id)).status,200);
 assert.equal(f.calls.creates,1);assert.equal(f.calls.deletes,1);
 // ISSUER khác cơ sở bị chặn ABAC khi enforced=true, cùng cơ sở được phép
 f=fixture();
 assert.equal((await request(app(f,'ISSUER',true,'00000000-0000-4000-8000-0000000000aa')).post('/lab/').send(createBody)).status,403);
 assert.equal((await request(app(f,'ISSUER',true,orgB)).post('/lab/').send(createBody)).status,201);
 assert.equal((await request(app(f,'ISSUER',true,'clinic-a')).delete('/lab/'+id)).status,403);
 assert.equal((await request(app(f,'ISSUER',true,'clinic-b')).delete('/lab/'+id)).status,200);
 // Schema vẫn chặn trường dư khi POST
 assert.equal((await request(app(f,'ADMIN',false,null)).post('/lab/').send({...createBody,role:'ADMIN'})).status,422);
});
