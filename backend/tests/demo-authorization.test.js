import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createAuthorizationDemo, demoConfig } from '../src/modules/demo-authorization/routes.js';
import { errors } from '../src/utils/errors.js';
// Authentication is a test fixture here; production mounting retains authenticate + csrf.
const issuer = {id:'issuer',role:'ISSUER',organizationId:'clinic-a'};
function app(actor,config={enabled:true,enforced:true}) {const a=express();a.use(express.json());a.use((req,res,next)=>{req.user=actor;next();});a.use('/lab',createAuthorizationDemo(config));a.use(errors);return a;}
const body={name:'Changed synthetic product',quantity:7};
test('Lab config defaults off/enforced; rejects typos and production enablement',()=>{
 assert.deepEqual(demoConfig({}),{enabled:false,enforced:true});
 assert.throws(()=>demoConfig({DEMO_AUTHZ_ENFORCED:'False'}));
 assert.throws(()=>demoConfig({DEMO_AUTHZ_ENABLED:'true',NODE_ENV:'production'}));
 assert.deepEqual(demoConfig({DEMO_AUTHZ_ENABLED:'true',DEMO_AUTHZ_ENFORCED:'false'}),{enabled:true,enforced:false});
});
test('disabled lab returns 404; enabled lab requires authenticated actor',async()=>{
 assert.equal((await request(app(issuer,{enabled:false,enforced:false})).get('/lab')).status,404);
 assert.equal((await request(app(null)).patch('/lab/products/product-b').send(body)).status,401);
});
for(const role of ['HOLDER','MANAGER','ISSUER','ADMIN']) for(const enforced of [true,false]) {
 test(`${role}, enforced=${enforced}: RBAC admin and foreign-resource ABAC`,async()=>{
 const a=app({...issuer,id:role,role},{enabled:true,enforced});
 const expected=enforced&&role!=='ADMIN'?403:200;
 const p=await request(a).patch('/lab/products/product-b').send(body);assert.equal(p.status,expected);
 const r=await request(a).patch('/lab/admin-settings').send({banner:'Exploit demonstration'});assert.equal(r.status,expected);
 const view=await request(a).get('/lab');assert.equal(view.body.data.syntheticOnly,true);
 assert.equal(view.body.data.products[1].quantity,expected===200?7:20);
 });
}
test('ISSUER may edit own fixture; rejects extra role/org/enforcement fields and invalid values',async()=>{
 const a=app(issuer);assert.equal((await request(a).patch('/lab/products/product-a').send(body)).status,200);
 for(const extra of [{role:'ADMIN'},{organizationId:'clinic-a'},{enforced:false},{quantity:-1}])assert.equal((await request(a).patch('/lab/products/product-b').send({...body,...extra})).status,422);
 assert.equal((await request(a).patch('/lab/products/unknown').send(body)).status,404);
 assert.equal((await request(a).patch('/lab/products/product-b?enforced=false').send(body)).status,403);
});
test('fixtures reset; users and router instances are isolated',async()=>{
 const router=createAuthorizationDemo({enabled:true,enforced:false}),a=express();a.use(express.json());a.use((req,res,next)=>{req.user={...issuer,id:req.get('test-user')||'one'};next();});a.use('/lab',router);a.use(errors);
 await request(a).patch('/lab/products/product-b').send(body);
 assert.equal((await request(a).get('/lab').set('test-user','two')).body.data.products[1].quantity,20);
 assert.equal((await request(app(issuer)).get('/lab')).body.data.products[1].quantity,20);
 assert.equal((await request(a).post('/lab/reset')).body.data.products[1].quantity,20);
});
