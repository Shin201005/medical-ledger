import {test,expect} from '@playwright/test';
const id='11111111-1111-4111-8111-111111111111';
test('Create with image; failed image upload retries as edit without duplicate product; editing can retain or replace image',async({page})=>{
 let creates=0,patches=0,uploads=0;let row:any=null;let image:any=null;
 await page.route('**/api/v1/**',async route=>{
  const req=route.request(),endpoint=new URL(req.url()).pathname.replace('/api/v1','');const data=(x:any)=>route.fulfill({json:{data:x}});
  if(endpoint==='/auth/csrf')return data({csrfToken:'test'});
  if(endpoint==='/auth/refresh')return data({csrfToken:'test',user:{id:'issuer',role:'ISSUER',name:'Issuer',organizationId:'22222222-2222-4222-8222-222222222222'}});
  if(endpoint==='/products'&&req.method()==='GET')return data({items:row?[row]:[],total:row?1:0,page:1,pageSize:10});
  if(endpoint==='/products'&&req.method()==='POST'){creates++;row={...req.postDataJSON(),id,createdAt:'2026-11-16',updatedAt:'2026-11-16'};return data(row);}
  if(endpoint==='/products/'+id&&req.method()==='PATCH'){patches++;row={...row,...req.postDataJSON()};return data(row);}
  if(endpoint==='/products/'+id+'/package-image'){
   if(req.method()==='PUT'){uploads++;if(uploads===1)return route.fulfill({status:503,json:{error:{code:'PACKAGE_SERVICE_UNAVAILABLE'}}});image={preview:'data:image/jpeg;base64,/9j/2Q=='};return data(image);}
   return data(image);
  }
  if(endpoint==='/hospitals')return data([]);return data({});
 });
 await page.goto('/products');await page.getByRole('button',{name:'Thêm sản phẩm',exact:true}).click();
 let dialog=page.getByRole('dialog');
 await dialog.getByLabel('Mã sản phẩm',{exact:true}).fill('TH-FORM');await dialog.getByLabel('Tên sản phẩm',{exact:true}).fill('Paracetamol 500 mg');
 await dialog.getByLabel('Ảnh bao bì khi thêm/sửa sản phẩm').setInputFiles({name:'wrong.txt',mimeType:'text/plain',buffer:Buffer.from('wrong')});
 await dialog.getByRole('button',{name:'Lưu sản phẩm',exact:true}).click();
 await expect(dialog.getByRole('alert')).toContainText('PNG/JPEG tối đa 5 MB');expect(creates).toBe(0);
 await dialog.getByLabel('Ảnh bao bì khi thêm/sửa sản phẩm').setInputFiles('docs/package-search/bao-bi-mau-red.png');
 await expect(dialog.getByRole('img',{name:'Ảnh bao bì chờ lưu'})).toBeVisible();
 await dialog.getByRole('button',{name:'Lưu sản phẩm',exact:true}).click();
 await expect(dialog.getByRole('alert')).toContainText('Đã lưu thông tin sản phẩm, nhưng ảnh bao bì chưa lưu được');
 await expect(dialog.getByRole('heading',{name:'Sửa sản phẩm',exact:true})).toBeVisible();
 await dialog.getByRole('button',{name:'Lưu sản phẩm',exact:true}).click();await expect(dialog).toBeHidden();
 expect(creates).toBe(1);expect(patches).toBe(1);expect(uploads).toBe(2);
 await page.locator('.product-table').getByRole('button',{name:'Sửa',exact:true}).click();
 await dialog.getByLabel('Tên sản phẩm',{exact:true}).fill('Paracetamol 500 mg cập nhật');await dialog.getByRole('button',{name:'Lưu sản phẩm',exact:true}).click();await expect(dialog).toBeHidden();expect(uploads).toBe(2);
 await page.locator('.product-table').getByRole('button',{name:'Sửa',exact:true}).click();
 await dialog.getByLabel('Ảnh bao bì khi thêm/sửa sản phẩm').setInputFiles('docs/package-search/bao-bi-mau-blue.png');
 await dialog.getByRole('button',{name:'Lưu sản phẩm',exact:true}).click();await expect(dialog).toBeHidden();expect(uploads).toBe(3);expect(creates).toBe(1);
});
