"""Introductory image processing: real intermediate images, no clinical/identity writes."""
import base64
from pathlib import Path
import cv2
import numpy as np

MECHANISMS = [
    ('grayscale', 'Ảnh xám và tách kênh màu', 'Quan sát B, G, R và cách kết hợp thành mức xám.', 'Cả nhãn thuốc và chân dung'),
    ('brightness', 'Điều chỉnh độ sáng', 'Cộng một mức sáng và quan sát vùng bị bão hòa.', 'Cả nhãn thuốc và chân dung'),
    ('contrast', 'Điều chỉnh tương phản', 'Giãn mức sáng quanh giá trị trung tâm 128.', 'Cả nhãn thuốc và chân dung'),
    ('negative', 'Ảnh âm bản', 'Đảo mức sáng để minh họa phép biến đổi điểm ảnh.', 'Cả nhãn thuốc và chân dung'),
    ('histogram', 'Histogram và cân bằng toàn cục', 'Xem phân bố sáng trước/sau cân bằng histogram.', 'Nhãn thuốc; thử nghiệm trên chân dung'),
    ('clahe', 'Cân bằng tương phản CLAHE', 'Cân bằng cục bộ, có giới hạn tăng tương phản.', 'Cả nhãn thuốc và chân dung'),
    ('gaussian', 'Làm mờ Gaussian', 'Lọc theo chiều ngang rồi chiều dọc để hiểu làm mượt.', 'Cả nhãn thuốc và chân dung'),
    ('median', 'Lọc trung vị', 'Thay điểm ảnh bằng trung vị vùng lân cận.', 'Cả nhãn thuốc và chân dung'),
    ('bilateral', 'Lọc bilateral giữ biên', 'Làm mượt nhưng hạn chế trộn điểm ảnh khác độ sáng.', 'Cả nhãn thuốc và chân dung'),
    ('sharpen', 'Làm sắc nét / giảm cảm giác mờ nhẹ', 'Tăng chi tiết bằng ảnh gốc trừ phần làm mượt.', 'Cả nhãn thuốc và chân dung'),
    ('restore', 'Khôi phục ảnh nhiễu mô phỏng', 'Tạo nhiễu muối tiêu rồi lọc để so với ảnh chuẩn ban đầu.', 'Cả nhãn thuốc và chân dung'),
    ('threshold', 'Nhị phân hóa Otsu và thích nghi', 'Biến ảnh xám thành chữ đen/nền trắng bằng hai cách đặt ngưỡng.', 'Nhãn thuốc; chân dung để minh họa'),
    ('morphology', 'Hình thái học: co, giãn, mở, đóng', 'Quan sát tác động của kernel lên nét chữ nhị phân.', 'Ưu tiên nhãn thuốc'),
    ('edges', 'Phát hiện biên Sobel và Canny', 'Xem đạo hàm ngang/dọc, độ lớn gradient và biên mảnh.', 'Cả nhãn thuốc và chân dung'),
    ('face', 'Phát hiện và đối chiếu khuôn mặt', 'Phát hiện, cắt/chuẩn hóa; thêm ảnh thứ hai để đối chiếu đặc trưng.', 'Chân dung'),
]


def catalog():
    return [{'id':key,'number':i,'title':title,'purpose':purpose,'application':app}
            for i,(key,title,purpose,app) in enumerate(MECHANISMS,1)]


def fit(image, maximum=640):
    height,width=image.shape[:2]
    if min(height,width)<32:
        raise ValueError('IMAGE_LAB_IMAGE_TOO_SMALL')
    scale=min(1.0,maximum/max(height,width))
    if scale==1:
        return image.copy()
    return cv2.resize(image,(max(1,round(width*scale)),max(1,round(height*scale))),interpolation=cv2.INTER_AREA)


def histogram_image(gray):
    hist=cv2.calcHist([gray],[0],None,[256],[0,256]).flatten()
    canvas=np.full((260,560,3),255,np.uint8)
    maximum=max(float(hist.max()),1)
    points=np.array([[30+i*2,220-round(float(n)/maximum*180)] for i,n in enumerate(hist)],np.int32)
    cv2.line(canvas,(30,220),(545,220),(70,70,70),1)
    cv2.polylines(canvas,[points],False,(120,100,10),2)
    for x,label in [(30,'0'),(280,'128'),(520,'255')]:cv2.putText(canvas,label,(x,245),cv2.FONT_HERSHEY_SIMPLEX,.45,(50,50,50),1)
    cv2.putText(canvas,'Pixel count (relative)',(30,22),cv2.FONT_HERSHEY_SIMPLEX,.5,(50,50,50),1)
    return canvas


def visible_float(array):
    return cv2.normalize(array,None,0,255,cv2.NORM_MINMAX).astype(np.uint8)


class Steps:
    def __init__(self):
        self.items=[]
        self.total_bytes=0

    def add(self,title,image,explanation,operation,parameters=None,parents=None,metrics=None):
        # Explanatory PNGs are bounded, and never written to disk or storage services.
        height,width=image.shape[:2]
        if max(height,width)>640:
            image=cv2.resize(image,(round(width*640/max(height,width)),round(height*640/max(height,width))))
        success,encoded=cv2.imencode('.png',image,[cv2.IMWRITE_PNG_COMPRESSION,6])
        if not success:raise ValueError('IMAGE_LAB_ENCODE_FAILED')
        self.total_bytes+=len(encoded)
        if self.total_bytes>8*1024*1024:raise ValueError('IMAGE_LAB_OUTPUT_TOO_LARGE')
        number=len(self.items)+1
        self.items.append({'number':number,'title':title,'explanation':explanation,'operation':operation,
                           'parameters':parameters or {},'fromSteps':parents if parents is not None else ([number-1] if number>1 else []),
                           'width':image.shape[1],'height':image.shape[0],
                           'image':'data:image/png;base64,'+base64.b64encode(encoded).decode('ascii'),
                           'metrics':metrics or {}})
        return number


def psnr(reference,image):
    mse=float(np.mean((reference.astype(np.float32)-image.astype(np.float32))**2))
    return '∞ (trùng ảnh tham chiếu)' if mse==0 else round(10*np.log10(255*255/mse),2)


def normalize_face(crop):
    h,w=crop.shape[:2];scale=160/max(h,w)
    result=np.zeros((160,160,3),np.uint8)
    small=cv2.resize(crop,(max(1,round(w*scale)),max(1,round(h*scale))))
    y=(160-small.shape[0])//2;x=(160-small.shape[1])//2
    result[y:y+small.shape[0],x:x+small.shape[1]]=small
    return result


def face_stages(image,steps,prefix='',original_step=1):
    gray=cv2.cvtColor(image,cv2.COLOR_BGR2GRAY)
    g=steps.add(prefix+'Ảnh xám',gray,'Một kênh mức sáng làm đầu vào bộ phát hiện khuôn mặt.',
                'cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)',parents=[original_step])
    equal=cv2.equalizeHist(gray)
    e=steps.add(prefix+'Cân bằng sáng',equal,'Cân bằng histogram để thử giảm ảnh hưởng chênh sáng; có thể tăng nhiễu.',
                'cv2.equalizeHist(gray)',parents=[g])
    cascade=cv2.CascadeClassifier(str(Path(cv2.data.haarcascades)/'haarcascade_frontalface_default.xml'))
    if cascade.empty():raise RuntimeError('IMAGE_LAB_FACE_UNAVAILABLE')
    faces=cascade.detectMultiScale(equal,scaleFactor=1.1,minNeighbors=5,minSize=(30,30))
    marked=image.copy()
    for index,(x,y,w,h) in enumerate(faces,1):
        cv2.rectangle(marked,(int(x),int(y)),(int(x+w),int(y+h)),(0,170,70),2)
        cv2.putText(marked,str(index),(int(x),max(15,int(y)-4)),cv2.FONT_HERSHEY_SIMPLEX,.6,(0,170,70),2)
    box=steps.add(prefix+'Khoanh vùng khuôn mặt',marked,'Haar Cascade tìm mẫu vùng mặt, không xác định người đó là ai. Không có khung nghĩa là chưa phát hiện được mặt.',
                  'cascade.detectMultiScale(equal, scaleFactor=1.1, minNeighbors=5, minSize=(30,30))',
                  {'scaleFactor':1.1,'minNeighbors':5,'minSize':[30,30]},parents=[e],metrics={'faces':len(faces)})
    if len(faces)!=1:return None,None,None
    x,y,w,h=[int(v) for v in faces[0]]
    crop=normalize_face(image[y:y+h,x:x+w])
    steps.add(prefix+'Cắt và chuẩn hóa vùng mặt',crop,'Cắt theo khung tìm được, thu/phóng giữ tỷ lệ vào nền 160 × 160. Đây là ảnh minh họa chuẩn hóa, chưa phải xác minh danh tính.',
              'crop = normalize_face(image[y:y+h, x:x+w])',{'size':[160,160]},parents=[box])
    return (y,x+w,y+h,x),crop,marked


def feature_plot(vector):
    frame=np.full((240,640,3),255,np.uint8)
    low,high=float(vector.min()),float(vector.max())
    scale=max(high-low,1e-8)
    points=np.array([[20+round(i*600/127),195-round((float(v)-low)/scale*150)] for i,v in enumerate(vector)],np.int32)
    cv2.polylines(frame,[points],False,(140,110,10),1)
    cv2.putText(frame,'128-D face feature (display scaled)',(20,23),cv2.FONT_HERSHEY_SIMPLEX,.55,(30,30,30),1)
    cv2.putText(frame,'1',(20,222),cv2.FONT_HERSHEY_SIMPLEX,.45,(30,30,30),1)
    cv2.putText(frame,'128',(585,222),cv2.FONT_HERSHEY_SIMPLEX,.45,(30,30,30),1)
    return frame


def suppress_nonmax(magnitude, sx, sy):
    """Four-direction teaching version of nonmaximum suppression."""
    angle=(np.degrees(np.arctan2(sy,sx))+180)%180
    padded=np.pad(magnitude,1)
    result=np.zeros_like(magnitude)
    candidates=[
        ((angle<22.5)|(angle>=157.5),padded[1:-1,:-2],padded[1:-1,2:]),
        ((angle>=22.5)&(angle<67.5),padded[:-2,:-2],padded[2:,2:]),
        ((angle>=67.5)&(angle<112.5),padded[:-2,1:-1],padded[2:,1:-1]),
        ((angle>=112.5)&(angle<157.5),padded[:-2,2:],padded[2:,:-2]),
    ]
    for direction,first,second in candidates:
        keep=direction&(magnitude>=first)&(magnitude>=second)&(magnitude>0)
        result[keep]=magnitude[keep]
    result[[0,-1],:]=0;result[:,[0,-1]]=0
    return result


def classify_edges(thin, low=50, high=150):
    classified=np.zeros(thin.shape,np.uint8)
    classified[(thin>=low)&(thin<high)]=128
    classified[thin>=high]=255
    return classified


def connect_edges(classified):
    strong=classified==255
    possible=(classified>0).astype(np.uint8)
    _,labels=cv2.connectedComponents(possible,connectivity=8)
    seeded=np.unique(labels[strong]);seeded=seeded[seeded!=0]
    return np.isin(labels,seeded).astype(np.uint8)*255


def link_edges(thin, low=50, high=150):
    classified=classify_edges(thin,low,high)
    return classified,connect_edges(classified)


def face_pipeline(image,reference,steps,warnings):
    location,crop,_=face_stages(image,steps)
    if location is None:
        warnings.append('Cần đúng một khuôn mặt rõ, nhìn thẳng để cắt và đối chiếu. Không tự chọn một người khi ảnh có nhiều mặt.')
    if reference is None:
        warnings.append('Đã chạy phát hiện mặt. Chọn thêm ảnh đối chiếu nếu muốn xem đặc trưng và khoảng cách giữa hai khuôn mặt.')
        return {'referenceProvided':False,'faceDetected':location is not None}
    r=steps.add('Ảnh đối chiếu gốc',reference,'Ảnh thứ hai do bạn chọn; dùng để đối chiếu riêng trong bài thực hành.',
                'reference = fit(decode(reference_bytes), maximum=640)',parents=[])
    ref_location,ref_crop,_=face_stages(reference,steps,'Đối chiếu — ',r)
    if location is None or ref_location is None:
        warnings.append('Chưa đối chiếu đặc trưng vì chưa có đúng một khuôn mặt trong mỗi ảnh.')
        return {'referenceProvided':True,'comparisonPerformed':False}
    try:
        import face_recognition as recognition
    except ImportError as error:
        raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE') from error
    rgb=cv2.cvtColor(image,cv2.COLOR_BGR2RGB)
    ref_rgb=cv2.cvtColor(reference,cv2.COLOR_BGR2RGB)
    vectors=[]
    try:
        locations=[location,ref_location];images=[rgb,ref_rgb]
        annotated=[]
        for im,loc in zip(images,locations):
            landmarks=recognition.face_landmarks(im,[loc],model='small')
            picture=cv2.cvtColor(im,cv2.COLOR_RGB2BGR)
            for group in landmarks:
                for points in group.values():
                    for x,y in points:cv2.circle(picture,(int(x),int(y)),2,(0,0,255),-1)
            annotated.append(normalize_face(picture[loc[0]:loc[2],loc[3]:loc[1]]))
            encoded=recognition.face_encodings(im,known_face_locations=[loc],model='small')
            if len(encoded)!=1 or len(encoded[0])!=128 or not np.isfinite(encoded[0]).all():
                raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE')
            vectors.append(encoded[0])
        steps.add('Mốc khuôn mặt của hai ảnh',np.hstack(annotated),'Đánh dấu các mốc mắt/mũi do thư viện tìm được để giải thích căn chỉnh hình học bên trong mô hình.',
                  'face_recognition.face_landmarks(rgb, [location], model="small")',parents=[1,r])
        left=steps.add('Đặc trưng ảnh thứ nhất',feature_plot(vectors[0]),'Mô hình có sẵn tạo 128 số. Đường vẽ được co giãn để nhìn; phép so sánh dùng vector gốc, không dùng pixel biểu đồ.',
                       'face_recognition.face_encodings(rgb, known_face_locations=[location])',{'dimensions':128},parents=[1])
        right=steps.add('Đặc trưng ảnh đối chiếu',feature_plot(vectors[1]),'Dùng cùng mô hình cho ảnh thứ hai; không huấn luyện lại hoặc tìm người trong database.',
                        'face_recognition.face_encodings(reference_rgb, known_face_locations=[reference_location])',{'dimensions':128},parents=[r])
        distance=float(np.linalg.norm(vectors[0]-vectors[1]))
        if not np.isfinite(distance):raise RuntimeError('IMAGE_LAB_FACE_MODEL_UNAVAILABLE')
        similar=distance<.45
        pair=np.hstack([crop,ref_crop]);color=(0,160,0) if similar else (0,0,220)
        cv2.rectangle(pair,(0,0),(pair.shape[1]-1,pair.shape[0]-1),color,3)
        steps.add('Khoảng cách và kết quả thử nghiệm',pair,'Khoảng cách Euclidean nhỏ gợi ý đặc trưng gần nhau. Ngưỡng 0,45 là ngưỡng nghiên cứu; không phải kết luận pháp lý, không có kiểm tra sống (liveness).',
                  'distance = np.linalg.norm(v1-v2); similar = distance < 0.45',{'threshold':.45},parents=[left,right],
                  metrics={'distance':round(distance,4),'similar':bool(similar)})
        warnings.append('Đối chiếu này chỉ để học thuật, không cập nhật eKYC, không lưu vector và không xác minh danh tính thật. Hai lần chọn cùng ảnh không chứng minh khả năng nhận diện thực tế.')
        return {'referenceProvided':True,'comparisonPerformed':True,'distance':round(distance,4),'threshold':.45,'similar':bool(similar)}
    finally:
        rgb.fill(0);ref_rgb.fill(0)
        for vector in vectors:vector.fill(0)


def process_image(image,mechanism,reference=None):
    selected=next((m for m in catalog() if m['id']==mechanism),None)
    if selected is None:raise ValueError('IMAGE_LAB_MECHANISM_INVALID')
    if reference is not None and mechanism!='face':raise ValueError('IMAGE_LAB_REFERENCE_NOT_ALLOWED')
    original_shape=list(image.shape[:2]);source=fit(image);ref=fit(reference) if reference is not None else None
    steps=Steps();warnings=[];summary={}
    try:
        steps.add('Ảnh gốc dùng thực hành',source,'File ảnh được đọc thành ma trận pixel. Ảnh lớn được thu nhỏ giữ tỷ lệ để xem từng bước nhanh; không thay đổi file gốc trên máy.',
                  'image = decode(file_bytes); source = fit(image, maximum=640)',{'maximumSide':640})
        gray=cv2.cvtColor(source,cv2.COLOR_BGR2GRAY)
        def grayscale():
            return steps.add('Chuyển sang ảnh xám',gray,'Chuyển BGR thành một kênh mức sáng để các phép xử lý phía sau dễ quan sát.',
                             'gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)',parents=[1])
        if mechanism=='grayscale':
            ids=[]
            for index,(name,meaning) in enumerate([('B','xanh dương'),('G','xanh lá'),('R','đỏ')]):
                ids.append(steps.add('Kênh '+name,source[:,:,index],f'Độ sáng của riêng kênh {meaning}, hiển thị bằng mức xám. Các kênh tách độc lập từ ảnh gốc, không xử lý nối tiếp.',
                                     f'image[:, :, {index}]',{'channel':name},parents=[1]))
            steps.add('Kết hợp thành ảnh xám',gray,'Cộng có trọng số: Gray ≈ 0,114B + 0,587G + 0,299R. Xanh lá đóng góp nhiều hơn theo độ nhạy thị giác.',
                      'cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)',{'weightsBGR':[.114,.587,.299]},parents=ids)
        elif mechanism=='brightness':
            g=grayscale();result=np.clip(gray.astype(np.int16)+40,0,255).astype(np.uint8)
            steps.add('Tăng sáng +40',result,'Cộng 40 vào từng pixel rồi giới hạn trong 0–255. Vùng đã quá sáng có thể mất chi tiết, không thể khôi phục bằng phép cộng này.',
                      'np.clip(gray.astype(np.int16)+40, 0, 255).astype(np.uint8)',{'delta':40},parents=[g])
        elif mechanism=='contrast':
            g=grayscale();result=np.clip((gray.astype(np.float32)-128)*1.5+128,0,255).astype(np.uint8)
            steps.add('Tăng tương phản quanh 128',result,'Nhân khoảng cách với mức xám 128 lên 1,5 lần: vùng tối tối hơn, vùng sáng sáng hơn. Có thể bị bão hòa ở hai đầu.',
                      'np.clip((gray.astype(float)-128)*1.5+128,0,255)',{'alpha':1.5,'center':128},parents=[g])
        elif mechanism=='negative':
            g=grayscale();steps.add('Đảo mức sáng',255-gray,'Mỗi pixel p thành 255−p. Trắng thành đen, đen thành trắng; đây là phép minh họa, không thêm thông tin mới.',
                                    'negative = 255-gray',{'maximum':255},parents=[g])
        elif mechanism=='histogram':
            g=grayscale();steps.add('Histogram trước cân bằng',histogram_image(gray),'Trục ngang: mức sáng 0–255; trục dọc: số pixel tương đối. Đồ thị này không phải ảnh bệnh lý.',
                                   'cv2.calcHist([gray], [0], None, [256], [0,256])',{'bins':256},parents=[g])
            equal=cv2.equalizeHist(gray);e=steps.add('Cân bằng histogram toàn ảnh',equal,'Ánh xạ mức xám theo phân phối tích lũy (CDF) để sử dụng dải sáng rộng hơn. Có thể làm nhiễu rõ hơn.',
                                                    'equal = cv2.equalizeHist(gray)',parents=[g])
            steps.add('Histogram sau cân bằng',histogram_image(equal),'So sánh phân bố với biểu đồ trước. Phân bố sau không bắt buộc phẳng hoàn toàn vì mức sáng là rời rạc.',
                      'cv2.calcHist([equal], [0], None, [256], [0,256])',{'bins':256},parents=[e])
        elif mechanism=='clahe':
            g=grayscale();result=cv2.createCLAHE(clipLimit=2.5,tileGridSize=(8,8)).apply(gray)
            c=steps.add('CLAHE theo vùng',result,'Chia lưới 8 × 8 vùng, giới hạn khuếch đại tương phản và nội suy giữa các vùng. 8 × 8 là số vùng, không phải kích thước pixel mỗi vùng.',
                        'cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8,8)).apply(gray)',{'clipLimit':2.5,'tileGridSize':[8,8]},parents=[g])
            steps.add('Vị trí mức sáng thay đổi',cv2.absdiff(gray,result),'Ảnh chênh lệch tuyệt đối: vùng sáng là vùng mức xám thay đổi nhiều; không phải phép đánh giá ảnh tốt hơn.',
                      'cv2.absdiff(gray, result)',parents=[g,c])
        elif mechanism=='gaussian':
            g=grayscale();horizontal=cv2.GaussianBlur(gray,(5,1),1.1)
            b=steps.add('Làm mượt theo chiều ngang',horizontal,'Trung bình có trọng số Gaussian trong hàng 5 pixel. Điểm gần tâm có trọng số lớn hơn.',
                        'horizontal = cv2.GaussianBlur(gray, (5,1), 1.1)',{'kernel':[5,1],'sigma':1.1},parents=[g])
            result=cv2.GaussianBlur(horizontal,(1,5),1.1)
            steps.add('Làm mượt tiếp theo chiều dọc',result,'Lọc dọc 5 pixel tạo hiệu ứng Gaussian 2 chiều; làm mượt nhiễu nhưng có thể mất nét chữ/chi tiết nhỏ.',
                      'cv2.GaussianBlur(horizontal, (1,5), 1.1)',{'kernel':[1,5],'sigma':1.1},parents=[b])
        elif mechanism in ['median','bilateral']:
            g=grayscale()
            if mechanism=='median':
                result=cv2.medianBlur(gray,5);op='cv2.medianBlur(gray, 5)';params={'kernel':5};title='Lọc trung vị 5 × 5';explain='Lấy trung vị vùng 5 × 5 thay pixel tâm. Thường hữu ích với nhiễu muối tiêu; kernel lớn có thể làm mất chi tiết nhỏ.'
            else:
                result=cv2.bilateralFilter(gray,9,75,75);op='cv2.bilateralFilter(gray, 9, 75, 75)';params={'diameter':9,'sigmaColor':75,'sigmaSpace':75};title='Bilateral giữ biên';explain='Trọng số phụ thuộc cả khoảng cách vị trí và chênh lệch độ sáng, giúp hạn chế làm nhòe qua biên so với lọc trung bình.'
            b=steps.add(title,result,explain,op,params,parents=[g])
            steps.add('Ảnh khác biệt trước/sau',cv2.absdiff(gray,result),'Chỉ ra pixel đã thay đổi. Chênh lệch nhỏ không tự chứng minh chất lượng cao; cần quan sát chữ/biên cụ thể.',
                      'cv2.absdiff(gray, result)',parents=[g,b])
        elif mechanism=='sharpen':
            g=grayscale();blurred=cv2.GaussianBlur(gray,(5,5),1.1)
            b=steps.add('Tạo bản làm mượt',blurred,'Bản làm mượt dùng để tách thành phần chi tiết khỏi ảnh gốc.',
                        'blurred = cv2.GaussianBlur(gray, (5,5), 1.1)',{'kernel':[5,5],'sigma':1.1},parents=[g])
            steps.add('Quan sát độ chênh chi tiết',cv2.absdiff(gray,blurred),'Hiển thị trị tuyệt đối phần chênh để thấy biên. Phép làm nét phía sau dùng hiệu có dấu, không dùng ảnh trị tuyệt đối này.',
                      'cv2.absdiff(gray, blurred)',parents=[g,b])
            steps.add('Làm sắc nét',cv2.addWeighted(gray,1.8,blurred,-.8,0),'Gốc + 0,8 × (gốc − mượt). Tăng cảm giác nét nhưng có thể tăng nhiễu/viền, không khôi phục thông tin đã mất.',
                      'cv2.addWeighted(gray, 1.8, blurred, -0.8, 0)',{'amount':.8},parents=[g,b])
        elif mechanism=='restore':
            g=grayscale();rng=np.random.default_rng(42);random=rng.random(gray.shape);noisy=gray.copy();noisy[random<.025]=0;noisy[random>.975]=255
            n=steps.add('Thêm nhiễu muối tiêu có kiểm soát',noisy,'Tạo tổng khoảng 5% điểm đen/trắng để có ví dụ khôi phục biết ảnh tham chiếu. Đây là nhiễu do bài học tạo ra, không phải nhiễu thật được tự phát hiện.',
                        'rng=np.random.default_rng(42); r=rng.random(gray.shape); noisy=gray.copy(); noisy[r<0.025]=0; noisy[r>0.975]=255',{'seed':42,'probability':.05},parents=[g],metrics={'PSNR dB':psnr(gray,noisy)})
            restored=cv2.medianBlur(noisy,3)
            r=steps.add('Khử nhiễu bằng trung vị',restored,'Lọc 3 × 3 để loại điểm muối tiêu. Đánh giá trên cùng ảnh tham chiếu trước khi thêm nhiễu; PSNR cao hơn nghĩa là gần ảnh tham chiếu hơn trong ví dụ này, không kết luận phục hồi hoàn hảo.',
                        'restored = cv2.medianBlur(noisy, 3)',{'kernel':3},parents=[n],metrics={'PSNR dB':psnr(gray,restored)})
            steps.add('Sai khác còn lại với ảnh tham chiếu',cv2.absdiff(gray,restored),'Vùng sáng là sai khác vẫn còn. PSNR chỉ có ý nghĩa ở đây vì ảnh sạch trước khi thêm nhiễu đã biết.',
                      'cv2.absdiff(gray, restored)',parents=[g,r])
        elif mechanism in ['threshold','morphology']:
            g=grayscale();blurred=cv2.GaussianBlur(gray,(3,3),0)
            b=steps.add('Làm mượt trước đặt ngưỡng',blurred,'Giảm dao động nhỏ trước khi phân tách nền/chữ.',
                        'cv2.GaussianBlur(gray, (3,3), 0)',{'kernel':[3,3]},parents=[g])
            threshold,binary=cv2.threshold(blurred,0,255,cv2.THRESH_BINARY+(cv2.THRESH_OTSU))
            if mechanism=='threshold':
                steps.add('Ngưỡng toàn cục Otsu',binary,'Otsu tìm ngưỡng tách hai nhóm mức xám từ histogram. Một ngưỡng cho toàn ảnh có thể kém khi ảnh có bóng đổ.',
                          't, binary = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY+cv2.THRESH_OTSU)',{'thresholdFound':round(threshold,2)},parents=[b])
                adaptive=cv2.adaptiveThreshold(blurred,255,cv2.ADAPTIVE_THRESH_GAUSSIAN_C,cv2.THRESH_BINARY,11,2)
                steps.add('Ngưỡng thích nghi theo vùng',adaptive,'Nhánh khác từ cùng ảnh mượt: mỗi vùng 11 × 11 có ngưỡng riêng, trừ C=2. Không lấy ảnh Otsu làm đầu vào.',
                          'cv2.adaptiveThreshold(blurred,255,cv2.ADAPTIVE_THRESH_GAUSSIAN_C,cv2.THRESH_BINARY,11,2)',{'blockSize':11,'C':2},parents=[b])
            else:
                inverse=255-binary;binary_step=steps.add('Nét chữ là vùng trắng',inverse,'Đảo ảnh nhị phân để chữ tối trở thành foreground trắng; co/giãn sẽ tác động lên vùng trắng.',
                                                       'foreground = 255-binary',{'thresholdFound':round(threshold,2)},parents=[b])
                kernel=np.ones((3,3),np.uint8)
                eroded=cv2.erode(inverse,kernel);dilated=cv2.dilate(inverse,kernel)
                erosion=steps.add('Co (erosion)',eroded,'Co làm vùng trắng mảnh hơn; chấm trắng nhỏ có thể biến mất.',
                                  'eroded = cv2.erode(foreground, kernel)',{'kernel':[3,3]},parents=[binary_step])
                dilation=steps.add('Giãn (dilation)',dilated,'Giãn làm vùng trắng dày lên, có thể nối các nét gần nhau. Nhánh này lấy từ foreground, không lấy từ ảnh co.',
                                   'dilated = cv2.dilate(foreground, kernel)',{'kernel':[3,3]},parents=[binary_step])
                steps.add('Mở — giãn kết quả co',cv2.dilate(eroded,kernel),'Phép mở = co rồi giãn. Có thể loại đốm trắng nhỏ nhưng cũng xóa nét quá mảnh.',
                          'opened = cv2.dilate(eroded, kernel)',{'kernel':[3,3]},parents=[erosion])
                steps.add('Đóng — co kết quả giãn',cv2.erode(dilated,kernel),'Phép đóng = giãn rồi co. Có thể lấp khe đen nhỏ trong vùng chữ trắng.',
                          'closed = cv2.erode(dilated, kernel)',{'kernel':[3,3]},parents=[dilation])
        elif mechanism=='edges':
            g=grayscale();blurred=cv2.GaussianBlur(gray,(3,3),0)
            b=steps.add('Làm mượt trước tìm biên',blurred,'Giảm nhiễu trước đạo hàm để hạn chế biên giả.',
                        'blurred = cv2.GaussianBlur(gray, (3,3), 0)',{'kernel':[3,3]},parents=[g])
            sx=cv2.Sobel(blurred,cv2.CV_32F,1,0,ksize=3);sy=cv2.Sobel(blurred,cv2.CV_32F,0,1,ksize=3)
            x=steps.add('Sobel theo x',cv2.convertScaleAbs(sx),'Đạo hàm ngang làm nổi các biên dọc. Ảnh hiển thị là trị tuyệt đối của đạo hàm có dấu.',
                        'sx=cv2.Sobel(blurred,cv2.CV_32F,1,0,ksize=3); cv2.convertScaleAbs(sx)',{'dx':1,'dy':0},parents=[b])
            y=steps.add('Sobel theo y',cv2.convertScaleAbs(sy),'Đạo hàm dọc làm nổi các biên ngang. Hai nhánh cùng lấy từ ảnh làm mượt.',
                        'sy=cv2.Sobel(blurred,cv2.CV_32F,0,1,ksize=3); cv2.convertScaleAbs(sy)',{'dx':0,'dy':1},parents=[b])
            magnitude=cv2.magnitude(sx,sy)
            mag=steps.add('Độ lớn gradient',visible_float(magnitude),'Kết hợp √(sx²+sy²); chuẩn hóa về 0–255 chỉ để hiển thị. Các phép tính sau dùng gradient gốc.',
                          'magnitude = cv2.magnitude(sx,sy)',parents=[x,y])
            thin=suppress_nonmax(magnitude,sx,sy)
            n=steps.add('Làm mảnh biên (NMS)',visible_float(thin),'So sánh với hai pixel theo hướng gradient; giữ cực đại để biên mảnh hơn. Đây là phiên bản bốn hướng đơn giản cho nhập môn.',
                        'thin = suppress_nonmax(magnitude, sx, sy)',{'directions':4},parents=[mag])
            classified=classify_edges(thin,50,150)
            t=steps.add('Hai ngưỡng: biên mạnh và yếu',classified,'Trắng=biên mạnh (gradient ≥150); xám=biên yếu (50–150); đen=loại. Ngưỡng áp dụng trên gradient gốc, không phải ảnh đã chuẩn hóa để xem.',
                        'classified = classify_edges(thin, low=50, high=150)',{'low':50,'high':150},parents=[n])
            linked=connect_edges(classified)
            steps.add('Nối biên yếu với biên mạnh',linked,'Giữ các chuỗi biên yếu có kết nối 8-lân-cận tới biên mạnh. Loại chuỗi chỉ có biên yếu, tạo kết quả tìm biên mô phỏng Canny.',
                      'linked = connect_edges(classified)',{'connectivity':8},parents=[t])
            steps.add('Canny OpenCV để đối chiếu',cv2.Canny(blurred,50,150,L2gradient=True),'Kết quả thư viện để tham khảo bên cạnh các bước minh họa tự tách. Có thể khác một ít vì cách xử lý NMS/biên ảnh, không yêu cầu giống từng pixel.',
                      'cv2.Canny(blurred,50,150,L2gradient=True)',{'lowThreshold':50,'highThreshold':150,'L2gradient':True},parents=[b])
        elif mechanism=='face':
            summary=face_pipeline(source,ref,steps,warnings)
        return {'mechanism':selected,'input':{'originalHeight':original_shape[0],'originalWidth':original_shape[1],
                                             'width':source.shape[1],'height':source.shape[0],'resized':original_shape!=list(source.shape[:2])},
                'steps':steps.items,'warnings':warnings,'summary':summary,
                'notice':'Bài thực hành xử lý ảnh; không ghi DB/IPFS/blockchain và không cập nhật trạng thái eKYC.'}
    finally:
        source.fill(0)
        if ref is not None:ref.fill(0)
