// Synthetic SQL fixtures only: no wallet generation, approval, storage upload or chain writes.
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {PRODUCTS} from './seed-products.mjs';
export const ORGANIZATIONS=[{code:'TESTDATA_A',name:'Cơ sở kiểm thử A — dữ liệu giả'},{code:'TESTDATA_B',name:'Cơ sở kiểm thử B — dữ liệu giả'}];
export const ACCOUNTS=[
 ['issuer.a@test.invalid','Cơ sở kiểm thử A','ISSUER','A',null,null,null,true],
 ['issuer.b@test.invalid','Cơ sở kiểm thử B','ISSUER','B',null,null,null,true],
 ['manager.a@test.invalid','Thanh tra kiểm thử A','MANAGER','A',null,null,null,true],
 ['manager.b@test.invalid','Thanh tra kiểm thử B','MANAGER','B',null,null,null,true],
 ['patient.a@test.invalid','Nguyễn Minh Khoa','HOLDER',null,'PATIENT','DN4010123456789','2002-08-15',true],
 ['patient.b@test.invalid','Trần Thị Demo','HOLDER',null,'PATIENT','DN4010123456790','2001-05-20',true],
 ['doctor@test.invalid','Bác sĩ kiểm thử','HOLDER',null,'DOCTOR',null,null,true],
 ['locked@test.invalid','Tài khoản khóa kiểm thử','HOLDER',null,'PATIENT','DN4010123456791','2000-01-01',false],
].map(([email,name,role,org,profile,insuranceId,birthDate,active])=>({email,name,role,org,profile,insuranceId,birthDate,active}));

export async function seedFixtures(models, passwordHash, fixtures, writeAudit){
 const {db,Organization,User,Profile,MedicalProduct,ProductPackageImage}=models;
 return db.transaction(async transaction=>{
  const admin=await User.findOne({where:{role:'ADMIN',active:true},transaction});
  if(!admin)throw new Error('Cần ADMIN hiện có. Script không tạo hoặc thay ADMIN.');
  const orgs={},accounts=[];let productsCreated=0,imagesCreated=0,usersCreated=0;
  for(const [index,input] of ORGANIZATIONS.entries()){
   const [row]=await Organization.findOrCreate({where:{code:input.code},defaults:input,transaction});orgs[index?'B':'A']=row;
  }
  for(const input of ACCOUNTS){
   const organizationId=input.org?orgs[input.org].id:null;
   const [row,created]=await User.findOrCreate({where:{email:input.email},defaults:{name:input.name,role:input.role,organizationId,active:input.active,passwordHash,wallet:null,ekycStatus:'UNVERIFIED'},transaction});
   if(row.role!==input.role || (row.organizationId||null)!==organizationId)throw new Error('Tài khoản seed trùng email nhưng khác role/cơ sở: '+input.email+'; đã rollback.');
   if(created){
    usersCreated++;
    if(input.profile)await Profile.create({userId:row.id,kind:input.profile,data:{...(input.insuranceId?{insuranceId:input.insuranceId}:{}),...(input.birthDate?{birthDate:input.birthDate}:{}),...(input.profile==='DOCTOR'?{license:'TEST-DOCTOR-001'}:{})}},{transaction});
   }
   accounts.push({id:row.id,email:row.email,name:row.name,role:row.role,organizationId:row.organizationId,created,wallet:row.wallet||null,ekycStatus:row.ekycStatus,active:row.active});
  }
  for(const org of Object.values(orgs))for(const input of PRODUCTS){
   const code=input.code.replace('YT50-','TEST50-');
   const [row,created]=await MedicalProduct.findOrCreate({where:{organizationId:org.id,code},paranoid:false,defaults:{...input,code,organizationId:org.id},transaction});
   if(created)productsCreated++;
   // Images only on newly created rows: rerun never replaces a user's edits/deleted records.
   const fixture=fixtures.find(f=>f.code===input.code);
   if(created && fixture){await ProductPackageImage.create({productId:row.id,preview:fixture.preview,descriptor:fixture.descriptor},{transaction});imagesCreated++;}
  }
  if(usersCreated||productsCreated)await writeAudit(admin.id,'SYNTHETIC_TEST_DATA_SEEDED',null,'OK',transaction);
  return {organizations:Object.values(orgs).map(o=>({id:o.id,code:o.code,name:o.name})),accounts,usersCreated,productsCreated,imagesCreated};
 });
}

async function main(){
 if(!process.argv.includes('--apply')){console.log(JSON.stringify({dryRun:true,organizations:ORGANIZATIONS,accounts:ACCOUNTS,products:100,packageImages:6,wallets:'NULL for all NEW users; existing users unchanged',notice:'Run --apply to insert. No eKYC approval, records, fake txHash or chain actions.'},null,2));return;}
 const models=await import('../backend/src/config/db.js');
 try{
  const bcrypt=(await import('bcryptjs')).default;
  const {audit}=await import('../backend/src/services/audit.js');
  const password=process.env.DEMO_TEST_PASSWORD||('Test-'+crypto.randomBytes(16).toString('hex')+'!');
  if(password.length<12 || password.length>72 || Buffer.byteLength(password)>72)throw new Error('DEMO_TEST_PASSWORD phải12–72ký tự và tối đa72byte.');
  const fixtures=JSON.parse(fs.readFileSync(new URL('../docs/seed-test-data/package-fixtures.json',import.meta.url),'utf8'));
  const destination=pathToFileURL(path.join(os.tmpdir(),'medical-ledger-seed-output')+path.sep);
  fs.mkdirSync(destination,{recursive:true,mode:0o700});
  const name='seed-test-data-'+Date.now()+'-'+crypto.randomBytes(3).toString('hex')+'.json';
  const reportFile=new URL(name,destination);
  // Preserve the generated credential before commit, even if writing the final report later fails.
  fs.writeFileSync(reportFile,JSON.stringify({state:'prepared',notice:'Chưa chứng minh seed đã commit. Mật khẩu chỉ dùng cho tài khoản mới nếu commit thành công.',newAccountPassword:password},null,2),{mode:0o600,flag:'wx'});
  const result=await seedFixtures(models,await bcrypt.hash(password,12),fixtures,audit);
  const report={...result,state:'committed',notice:'Mật khẩu dưới chỉ áp dụng tài khoản created=true. Tài khoản cũ không bị đổi mật khẩu/ví/eKYC. Báo cáo có bí mật, không đưa lên Git.',newAccountPassword:result.usersCreated?password:null};
  fs.writeFileSync(reportFile,JSON.stringify(report,null,2),{mode:0o600});
  fs.copyFileSync(new URL('../docs/seed-test-data/input/batch-template.csv',import.meta.url),new URL('batch-template.csv',destination));
  const patient=result.accounts.find(a=>a.email==='patient.a@test.invalid');
  const csv=`owner_id,title,icd10,file_name,insurance_id\n${patient.id},KET QUA DEMO,J00,ket-qua-demo.pdf,DN4010123456789\n`;
  fs.writeFileSync(new URL('batch-patient-a.csv',destination),csv,{mode:0o600});
  console.log(JSON.stringify({usersCreated:result.usersCreated,productsCreated:result.productsCreated,imagesCreated:result.imagesCreated,report:new URL(name,destination).pathname},null,2));
  console.log('Không in mật khẩu ra log. Sao chép thư mục báo cáo tạm ra demo-output trên máy để xem. Container recreate có thể xóa báo cáo tạm, nên chép ngay. Không tạo ví, không gán ví, không tự duyệt eKYC hoặc gọi blockchain.');
 }finally{await models.db.close();}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('Seed không hoàn tất: kiểm tra ADMIN, migration, cấu hình khóa/audit và log DB. Không reset dữ liệu. Tài khoản đã có giữ nguyên; có thể chạy lại để kiểm tra.');process.exitCode=1;});
