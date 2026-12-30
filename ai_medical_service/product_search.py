"""Chuẩn bị OCR nhãn tìm sản phẩm: ảnh gốc + tăng cường nhẹ, không ghi sản phẩm hay định danh."""
import cv2
from image_steps import Steps, fit
from product_ocr import format_lines


def analyze_label(image, engine=None):
    if engine is None:
        from identity import reader
        engine=reader()
    source=fit(image,maximum=1280)
    arrays=[source]
    steps=Steps()
    try:
        steps.add('Ảnh màu gốc',source,
                  'Đọc ảnh bạn gửi. Giữ bản gốc để OCR đối chiếu; không bắt buộc ảnh đã xử lý sẽ đọc tốt hơn.',
                  'source = fit(image, maximum=1280)',{'OCR maximumSide':1280},parents=[])
        gray=cv2.cvtColor(source,cv2.COLOR_BGR2GRAY);arrays.append(gray)
        steps.add('Chuyển ảnh xám',gray,'Chuyển từ màu sang mức sáng để xử lý chữ và nền.',
                  'gray = cv2.cvtColor(source,cv2.COLOR_BGR2GRAY)')
        smooth=cv2.GaussianBlur(gray,(3,3),.5);arrays.append(smooth)
        steps.add('Giảm nhiễu Gaussian nhẹ',smooth,'Lọc nhẹ 3 × 3, sigma 0,5. Lọc mạnh có thể làm chữ nhòe thêm; OCR ảnh gốc vẫn được giữ để đối chiếu.',
                  'smooth = cv2.GaussianBlur(gray,(3,3),0.5)',{'kernel':[3,3],'sigma':.5})
        clahe=cv2.createCLAHE(clipLimit=2,tileGridSize=(8,8)).apply(smooth);arrays.append(clahe)
        steps.add('Tăng tương phản CLAHE',clahe,'Tăng tương phản theo vùng để chữ thiếu tương phản dễ nhìn hơn. Đây là ảnh kế tiếp trực tiếp từ Gaussian.',
                  'clahe = cv2.createCLAHE(clipLimit=2,tileGridSize=(8,8)).apply(smooth)',{'clipLimit':2,'tileGridSize':[8,8]})
        blur=cv2.GaussianBlur(clahe,(3,3),.8);arrays.append(blur)
        steps.add('Bản làm mượt để tách chi tiết',blur,'Nhánh hỗ trợ làm nét: làm mượt bản CLAHE, sau đó dùng chênh lệch với CLAHE để tăng chi tiết.',
                  'blur = cv2.GaussianBlur(clahe,(3,3),0.8)',{'kernel':[3,3],'sigma':.8},parents=[4])
        sharp=cv2.addWeighted(clahe,1.5,blur,-.5,0);arrays.append(sharp)
        steps.add('Làm sắc nét nhẹ',sharp,'CLAHE + 0,5 × (CLAHE − bản mượt). Chỉ hỗ trợ mờ nhẹ; không đoán chữ bị che hoặc mất chi tiết.',
                  'sharp = cv2.addWeighted(clahe,1.5,blur,-0.5,0)',{'amount':.5},parents=[4,5])
        binary=cv2.adaptiveThreshold(sharp,255,cv2.ADAPTIVE_THRESH_GAUSSIAN_C,cv2.THRESH_BINARY,21,3);arrays.append(binary)
        steps.add('Nhị phân hóa tham khảo',binary,'Chữ/nền thành đen trắng. Chỉ thử OCR nhánh này nếu cả ba lần đọc trước chưa có chữ, vì nhị phân hóa cũng có thể làm mất nét.',
                  'cv2.adaptiveThreshold(sharp,255,cv2.ADAPTIVE_THRESH_GAUSSIAN_C,cv2.THRESH_BINARY,21,3)',{'blockSize':21,'C':3},parents=[6])
        variants=[]
        for name,frame,number in [('Ảnh gốc',source,1),('CLAHE',clahe,4),('Làm nét',sharp,6)]:
            result=format_lines(engine.readtext(frame,detail=1))
            variants.append({'name':name,'step':number,'text':result['text']})
        if not any(v['text'] for v in variants):
            result=format_lines(engine.readtext(binary,detail=1))
            variants.append({'name':'Nhị phân dự phòng','step':7,'text':result['text']})
        return {'steps':steps.items,'variants':variants,'processingWidth':source.shape[1],'processingHeight':source.shape[0],
                'notice':'Ảnh minh họa tối đa 640 pixel; OCR xử lý trên ảnh tối đa 1280 pixel. Chỉ gợi ý tên/mã, không tự chọn thuốc hoặc lưu sản phẩm.'}
    finally:
        for array in arrays:array.fill(0)
