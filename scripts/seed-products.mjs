// Maintenance seed: inventory only. No account seed, wallet, AI model or blockchain writes.
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
export const PRODUCTS = [
  {
    "code": "YT50-001",
    "name": "Paracetamol 500 mg",
    "quantity": 21,
    "unit": "Hộp",
    "price": "6000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-002",
    "name": "Ibuprofen 200 mg",
    "quantity": 22,
    "unit": "Hộp",
    "price": "7000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-003",
    "name": "Cetirizin 10 mg",
    "quantity": 23,
    "unit": "Hộp",
    "price": "8000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-004",
    "name": "Loratadin 10 mg",
    "quantity": 24,
    "unit": "Hộp",
    "price": "9000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-005",
    "name": "Vitamin C 500 mg",
    "quantity": 25,
    "unit": "Hộp",
    "price": "10000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-006",
    "name": "Natri clorid 0,9% 500 ml",
    "quantity": 26,
    "unit": "Chai",
    "price": "11000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-007",
    "name": "Natri clorid 0,9% 10 ml",
    "quantity": 27,
    "unit": "Hộp",
    "price": "12000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-008",
    "name": "Dung dịch Povidon iod 10%",
    "quantity": 28,
    "unit": "Chai",
    "price": "13000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-009",
    "name": "Cồn y tế 70 độ",
    "quantity": 29,
    "unit": "Chai",
    "price": "14000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-010",
    "name": "Oxy già 3%",
    "quantity": 30,
    "unit": "Chai",
    "price": "15000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-011",
    "name": "Gạc vô trùng 10 x 10 cm",
    "quantity": 31,
    "unit": "Gói",
    "price": "16000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-012",
    "name": "Gạc vô trùng 5 x 5 cm",
    "quantity": 32,
    "unit": "Gói",
    "price": "17000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-013",
    "name": "Băng cuộn y tế 5 cm",
    "quantity": 33,
    "unit": "Cuộn",
    "price": "18000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-014",
    "name": "Băng cuộn y tế 10 cm",
    "quantity": 34,
    "unit": "Cuộn",
    "price": "19000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-015",
    "name": "Băng thun y tế 10 cm",
    "quantity": 35,
    "unit": "Cuộn",
    "price": "20000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-016",
    "name": "Băng dính y tế lụa 2,5 cm",
    "quantity": 36,
    "unit": "Cuộn",
    "price": "21000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-017",
    "name": "Băng dính y tế giấy 1,25 cm",
    "quantity": 37,
    "unit": "Cuộn",
    "price": "22000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-018",
    "name": "Bông y tế thấm nước 100 g",
    "quantity": 38,
    "unit": "Gói",
    "price": "23000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-019",
    "name": "Băng cá nhân",
    "quantity": 39,
    "unit": "Hộp",
    "price": "24000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-020",
    "name": "Tăm bông y tế",
    "quantity": 40,
    "unit": "Hộp",
    "price": "25000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-021",
    "name": "Khẩu trang y tế 4 lớp",
    "quantity": 41,
    "unit": "Hộp",
    "price": "26000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-022",
    "name": "Khẩu trang N95",
    "quantity": 42,
    "unit": "Cái",
    "price": "27000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-023",
    "name": "Găng tay nitrile không bột cỡ M",
    "quantity": 43,
    "unit": "Hộp",
    "price": "28000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-024",
    "name": "Găng tay latex có bột cỡ L",
    "quantity": 44,
    "unit": "Hộp",
    "price": "29000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-025",
    "name": "Găng tay phẫu thuật vô trùng số 7",
    "quantity": 45,
    "unit": "Đôi",
    "price": "30000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-026",
    "name": "Bơm tiêm vô trùng 1 ml",
    "quantity": 46,
    "unit": "Cái",
    "price": "31000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-027",
    "name": "Bơm tiêm vô trùng 3 ml",
    "quantity": 47,
    "unit": "Cái",
    "price": "32000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-028",
    "name": "Bơm tiêm vô trùng 5 ml",
    "quantity": 48,
    "unit": "Cái",
    "price": "33000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-029",
    "name": "Bơm tiêm vô trùng 10 ml",
    "quantity": 49,
    "unit": "Cái",
    "price": "34000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-030",
    "name": "Bơm tiêm vô trùng 20 ml",
    "quantity": 50,
    "unit": "Cái",
    "price": "35000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-031",
    "name": "Kim luồn tĩnh mạch 22G",
    "quantity": 51,
    "unit": "Cái",
    "price": "36000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-032",
    "name": "Kim luồn tĩnh mạch 24G",
    "quantity": 52,
    "unit": "Cái",
    "price": "37000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-033",
    "name": "Dây truyền dịch",
    "quantity": 53,
    "unit": "Bộ",
    "price": "38000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-034",
    "name": "Dây truyền máu",
    "quantity": 54,
    "unit": "Bộ",
    "price": "39000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-035",
    "name": "Dây oxy gọng mũi người lớn",
    "quantity": 55,
    "unit": "Cái",
    "price": "40000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-036",
    "name": "Mặt nạ oxy người lớn",
    "quantity": 56,
    "unit": "Cái",
    "price": "41000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-037",
    "name": "Ống thông tiểu Foley 2 nhánh số 16",
    "quantity": 57,
    "unit": "Cái",
    "price": "42000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-038",
    "name": "Túi đựng nước tiểu 2000 ml",
    "quantity": 58,
    "unit": "Cái",
    "price": "43000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-039",
    "name": "Ống nghiệm EDTA 2 ml",
    "quantity": 59,
    "unit": "Ống",
    "price": "44000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-040",
    "name": "Ống nghiệm lấy máu nắp đỏ 5 ml",
    "quantity": 60,
    "unit": "Ống",
    "price": "45000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-041",
    "name": "Que đè lưỡi gỗ",
    "quantity": 61,
    "unit": "Hộp",
    "price": "46000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-042",
    "name": "Nhiệt kế điện tử",
    "quantity": 62,
    "unit": "Cái",
    "price": "47000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-043",
    "name": "Máy đo huyết áp bắp tay",
    "quantity": 63,
    "unit": "Cái",
    "price": "48000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-044",
    "name": "Ống nghe y tế",
    "quantity": 64,
    "unit": "Cái",
    "price": "49000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-045",
    "name": "Máy đo SpO2 đầu ngón tay",
    "quantity": 65,
    "unit": "Cái",
    "price": "50000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-046",
    "name": "Kính bảo hộ y tế",
    "quantity": 66,
    "unit": "Cái",
    "price": "51000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-047",
    "name": "Mũ trùm đầu y tế",
    "quantity": 67,
    "unit": "Gói",
    "price": "52000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-048",
    "name": "Áo choàng phẫu thuật dùng một lần",
    "quantity": 68,
    "unit": "Cái",
    "price": "53000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-049",
    "name": "Túi chườm nóng lạnh",
    "quantity": 69,
    "unit": "Cái",
    "price": "54000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  },
  {
    "code": "YT50-050",
    "name": "Hộp đựng vật sắc nhọn 5 lít",
    "quantity": 70,
    "unit": "Cái",
    "price": "55000.00",
    "description": "Tên thuốc/vật tư có thực; số lượng và đơn giá giả lập để demo quản lý sản phẩm và OCR."
  }
];

export async function main(args = process.argv.slice(2)) {
 const {values}=parseArgs({args,options:{"issuer-email":{type:"string",default:"issuer@demo.local"},help:{type:"boolean"}},strict:true,allowPositionals:false});
 if(values.help){console.log("node scripts/seed-products.mjs --issuer-email issuer@demo.local");return;}
 const {db,User,Organization,MedicalProduct,Audit}=await import("../backend/src/config/db.js");
 try {
  const email=values["issuer-email"].trim().toLowerCase();
  const issuer=await User.findOne({where:{email,role:"ISSUER",active:true}});
  if(!issuer?.organizationId)throw new Error("Khong tim thay ISSUER dang hoat dong da gan co so. Kiem tra --issuer-email.");
  const result=await db.transaction(async transaction=>{
   const organization=await Organization.findByPk(issuer.organizationId,{transaction,lock:transaction.LOCK.UPDATE});
   if(!organization)throw new Error("Co so cua ISSUER khong ton tai.");
   let created=0,retained=0,deleted=0;
   for(const product of PRODUCTS){
    const existing=await MedicalProduct.findOne({where:{organizationId:organization.id,code:product.code},paranoid:false,transaction});
    if(existing){if(existing.deletedAt)deleted++;else retained++;continue;}
    await MedicalProduct.create({...product,organizationId:organization.id},{transaction});created++;
   }
   if(created)await Audit.create({actorId:null,action:"PRODUCTS_SEEDED",outcome:"OK",context:{source:"seed-products.mjs",organizationId:organization.id,selectedIssuerId:issuer.id,created}},{transaction});
   return {organization:organization.name,created,retained,deleted};
  });
  console.log(JSON.stringify(result,null,2));
  console.log("Hoan tat. Khong ghi de san pham cu; khong khoi phuc san pham da xoa mem.");
 } finally {await db.close();}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 main().catch(error=>{
  console.error(error.original?.code==="42P01"?"Chua co bang san pham. Chay migration 005 truoc.":error.message?.startsWith("Khong tim thay")||error.message?.startsWith("Co so")?error.message:"Seed that bai. Kiem tra migration, tham so va ket noi DB; khong can seed tai khoan/deploy lai.");
  process.exitCode=1;
 });
}
