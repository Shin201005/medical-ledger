import { useState } from "react";
import { api, authenticatedFetch, downloadResponse } from "../../services/api";
import { Card, Field, ErrorBox } from "../../components/UI";
export function Laboratories() {
  const [result, setResult] = useState<any>(),
    [error, setError] = useState("");
  return (
    <>
      <h1>Đồng bộ xét nghiệm</h1>
      <Card title="Kiểm tra CSV">
        <p>
          Cột bắt buộc: owner_id, title, icd10, file_name, insurance_id. Dùng
          script batch_lab_sync.py để mã hóa và tải các tệp PDF qua cùng API.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              setResult(
                await api("/laboratories/clean-csv", {
                  method: "POST",
                  body: new FormData(e.currentTarget),
                }),
              );
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <Field
            label="Tệp CSV"
            type="file"
            accept=".csv"
            name="file"
            required
          />
          <button>Làm sạch và kiểm tra</button>
        </form>
        <ErrorBox error={error} />
        {result && (
          <>
            <p>
              Tổng {result.total} dòng • Chấp nhận {result.accepted.length} •
              Loại {result.rejected.length}
            </p>
            {result.rejected.map((r: any) => (
              <p key={r.line}>
                Dòng {r.line}: {r.reason}
              </p>
            ))}
          </>
        )}
      </Card>
      <Card title="Tăng cường ảnh X-quang">
        <p>
          Gaussian và CLAHE chỉ cải thiện hiển thị, không tạo kết luận chẩn
          đoán.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            setError("");
            try {
              await downloadResponse(
                await authenticatedFetch("/images/enhance-xray", {
                  method: "POST",
                  body: new FormData(form),
                }),
                "xray-enhanced.png",
              );
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <Field
            label="Ảnh X-quang"
            type="file"
            accept="image/*"
            name="file"
            required
          />
          <button>Xử lý và tải ảnh</button>
        </form>
      </Card>
    </>
  );
}
