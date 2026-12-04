import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {seedFixtures,ACCOUNTS} from '../../scripts/seed-test-data.mjs';
import {descriptorSchema} from '../src/modules/products/package-match.js';
function fixture(){
 let state={Organization:[],User:[{id:'admin-existing',role:'ADMIN',active:true,wallet:'EXISTING_ADMIN_WALLET',passwordHash:'unchanged-admin'}],Profile:[],MedicalProduct:[],ProductPackageImage:[],audit:[]};
 const match=(row,where)=>Object.entries(where).every(([k,v])=>row[k]===v);
 const models={};for(const key of Object.keys(state).filter(x=>x!=='audit'))models[key]={
  findOne:async({where})=>state[key].find(x=>match(x,where)),
  create:async(row)=>{const created={id:crypto.randomUUID(),...row};state[key].push(created);return created;},
  findOrCreate:async({where,defaults})=>{const row=state[key].find(x=>match(x,where));return row?[row,false]:[await models[key].create({...defaults,...where}),true];}
 };
 models.db={transaction:async fn=>{const snapshot=structuredClone(state);try{return await fn({});}catch(e){state=snapshot;throw e;}}};
 return {models,get state(){return state;},audit:async()=>state.audit.push('seed')};
}
const images=JSON.parse(fs.readFileSync(new URL('../../docs/seed-test-data/package-fixtures.json',import.meta.url)));
test('8 accounts,100 products,6 images; all new wallets empty and eKYC unverified; no ADMIN replacement',async()=>{
 const f=fixture(),r=await seedFixtures(f.models,'hash-test',images,f.audit);
 assert.equal(r.usersCreated,8);assert.equal(r.productsCreated,100);assert.equal(r.imagesCreated,6);
 assert(r.accounts.every(x=>x.wallet===null&&x.ekycStatus==='UNVERIFIED'));
 assert.equal(f.state.User[0].wallet,'EXISTING_ADMIN_WALLET');assert.equal(f.state.User[0].passwordHash,'unchanged-admin');
 assert.equal(f.state.User.filter(x=>x.role==='ADMIN').length,1);
 assert.equal(f.state.Profile.length,4);
 assert.equal(f.state.User.find(x=>x.email==='locked@test.invalid').active,false);
 assert.equal(f.state.audit.length,1);
});
test('repeat retains password, manually linked wallet, eKYC, stock and deleted product',async()=>{
 const f=fixture();await seedFixtures(f.models,'first-password',images,f.audit);
 const user=f.state.User.find(x=>x.email===ACCOUNTS[0].email);user.wallet='MANUALLY_LINKED';user.ekycStatus='APPROVED';
 f.state.MedicalProduct[0].quantity=999;f.state.MedicalProduct[1].deletedAt='deleted';
 const r=await seedFixtures(f.models,'another-password',images,f.audit);
 assert.equal(r.usersCreated,0);assert.equal(r.productsCreated,0);assert.equal(r.imagesCreated,0);
 assert.equal(user.passwordHash,'first-password');assert.equal(user.wallet,'MANUALLY_LINKED');assert.equal(user.ekycStatus,'APPROVED');
 assert.equal(f.state.MedicalProduct[0].quantity,999);assert.equal(f.state.MedicalProduct[1].deletedAt,'deleted');assert.equal(f.state.audit.length,1);
});
test('missing admin or email role conflict aborts atomically',async()=>{
 const f=fixture();f.state.User.push({id:'collision',email:ACCOUNTS[0].email,role:'HOLDER',organizationId:null});
 await assert.rejects(seedFixtures(f.models,'pw',images,f.audit));assert.equal(f.state.Organization.length,0);assert.equal(f.state.MedicalProduct.length,0);
 f.state.User.splice(0);await assert.rejects(seedFixtures(f.models,'pw',images,f.audit));assert.equal(f.state.Organization.length,0);
});
test('audit failure rolls back all inserts',async()=>{
 const f=fixture();await assert.rejects(seedFixtures(f.models,'pw',images,async()=>{throw Error('audit failure');}));
 assert.equal(f.state.User.length,1);assert.equal(f.state.Organization.length,0);assert.equal(f.state.MedicalProduct.length,0);
});
test('package reference descriptors satisfy live schema and contain bounded JPEG previews',()=>{
 for(const image of images){assert(descriptorSchema.safeParse(image.descriptor).success);assert(image.preview.startsWith('data:image/jpeg;base64,'));assert(image.preview.length<=300000);}
});
