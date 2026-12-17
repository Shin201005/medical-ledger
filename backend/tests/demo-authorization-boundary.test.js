import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
Object.assign(process.env,{JWT_SECRET:'demo-boundary-test-'.repeat(3),DATABASE_URL:'postgres://unused:unused@127.0.0.1:1/unused',ENCRYPTION_KEYS:JSON.stringify({test:'11'.repeat(32)}),ACTIVE_KEY_ID:'test',AI_SERVICE_TOKEN:'synthetic',AUDIT_SIGNING_KEY:'22'.repeat(32),CHAIN_ID:'31337',SEPOLIA_RPC_URL:'',RPC_URL:'http://127.0.0.1:1',CONTRACT_ADDRESS:'0x'+'12'.repeat(20),DEMO_AUTHZ_ENABLED:'true',DEMO_AUTHZ_ENFORCED:'false',NODE_ENV:'test',APP_ORIGIN:'http://localhost:5173'});
// Only DB/queue infrastructure mocked. Real JWT, auth, CSRF and business role middleware.
test('Full app boundary: vulnerable lab does not bypass login, CSRF or business roles',async()=>{
 const {db,User,Session,Audit,MedicalProduct}=await import('../src/config/db.js');
 const {redis,ekycQueue}=await import('../src/services/queue.js');
 const {cass}=await import('../src/services/audit.js');
 const {provider}=await import('../src/services/blockchain.js');
 const originals=[User.findByPk,Session.findByPk,Audit.create,MedicalProduct.findByPk,db.transaction];
 try {
 const user={id:'synthetic-user',role:'HOLDER',active:true,organizationId:null};
 const session={id:'synthetic-session',userId:user.id,expiresAt:new Date(Date.now()+60000),csrf:'test-csrf'};
 User.findByPk=async()=>user;Session.findByPk=async()=>session;Audit.create=async()=>({});
 let writes=0;
 const productId='00000000-0000-4000-8000-000000000001';
 const product={id:productId,organizationId:'foreign-clinic',code:'MED-001',name:'Before',quantity:20,unit:'box',toJSON(){return {id:this.id,organizationId:this.organizationId,code:this.code,name:this.name,quantity:this.quantity,unit:this.unit};},async update(data){writes++;Object.assign(this,data);}};
 MedicalProduct.findByPk=async()=>product;
 db.transaction=async(fn)=>fn({LOCK:{UPDATE:'UPDATE'}});
 const {createApp}=await import('../src/app.js');const a=createApp();
 const token=jwt.sign({sid:session.id},process.env.JWT_SECRET,{subject:user.id,issuer:'medical-ledger',algorithm:'HS256',expiresIn:'5m'});
 const cookie=`accessToken=${token}; csrfToken=test-csrf`;
 const call=(path)=>request(a).patch(path).set('Cookie',cookie).set('Origin',process.env.APP_ORIGIN).set('X-CSRF-Token','test-csrf');
 assert.equal((await request(a).get('/api/v1/demo/authorization')).status,401);
 assert.equal((await request(a).patch('/api/v1/demo/authorization/admin-settings').set('Cookie',cookie).set('Origin',process.env.APP_ORIGIN).send({banner:'test'})).status,403);
 assert.equal((await request(a).patch('/api/v1/demo/authorization/admin-settings').set('Cookie',cookie).set('Origin','http://evil.invalid').set('X-CSRF-Token','test-csrf').send({banner:'test'})).status,403);
 assert.equal((await call('/api/v1/demo/authorization/admin-settings').send({banner:'Synthetic exploit'})).status,200);
 assert.equal((await request(a).get('/api/v1/products').set('Cookie',cookie)).status,403);
 assert.equal((await request(a).post('/api/v1/users').set('Cookie',cookie).set('Origin',process.env.APP_ORIGIN).set('X-CSRF-Token','test-csrf').send({})).status,403);
 const target='/api/v1/demo/authorization/business-products/'+productId;
 assert.equal((await request(a).patch(target).send({name:'No login',quantity:99})).status,401);
 assert.equal((await request(a).patch(target).set('Cookie',cookie).set('Origin',process.env.APP_ORIGIN).send({name:'No CSRF',quantity:99})).status,403);
 assert.equal((await request(a).patch(target).set('Cookie',cookie).set('Origin','http://evil.invalid').set('X-CSRF-Token','test-csrf').send({name:'Wrong origin',quantity:99})).status,403);
 assert.equal(writes,0);
 assert.equal((await call(target).send({name:'Unauthorized DB write demo',quantity:99})).status,200);
 assert.equal(writes,1);assert.equal(product.quantity,99);
 process.env.DEMO_AUTHZ_ENFORCED='true';
 const protectedApp=createApp();
 assert.equal((await request(protectedApp).patch(target).set('Cookie',cookie).set('Origin',process.env.APP_ORIGIN).set('X-CSRF-Token','test-csrf').send({name:'Blocked',quantity:11})).status,403);
 assert.equal(writes,1);assert.equal(product.quantity,99);
 }finally{[User.findByPk,Session.findByPk,Audit.create,MedicalProduct.findByPk,db.transaction]=originals;await ekycQueue.close();await redis.quit();await cass.shutdown();provider.destroy();await db.close();}
});
