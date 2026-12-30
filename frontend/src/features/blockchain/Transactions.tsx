import { Blocks } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { signOperation, Operation } from "./wallet";
import { useSession } from "../auth/Session";
import {
  PageHeading,
  Card,
  Action,
  Field,
  Status,
  ErrorBox,
} from "../../components/UI";
export function Transactions() {
  const { user } = useSession();
  const [config, setConfig] = useState<any>();
  const [rows, setRows] = useState<Operation[]>([]),
    [error, setError] = useState("");
  const load = () => api<Operation[]>("/blockchain/operations").then(setRows);
  useEffect(() => {
    api("/blockchain/config")
      .then(setConfig)
      .catch(() => {});
    load().catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <PageHeading
        icon={Blocks}
        title="Giao dịch Blockchain"
        description="Theo dõi các yêu cầu ký và trạng thái xác nhận."
      />
      <p className="muted">
        Giao dịch đã gửi nhưng chưa đồng bộ có thể xác nhận lại bằng txHash,
        không cần phát hành lại.
      </p>
      <ErrorBox error={error} />
      <Action onClick={load}>Làm mới</Action>
      {rows.map((op) => (
        <Card key={op.id} title={op.kind}>
          <div className="row">
            <small>{op.id}</small>
            <Status value={op.status} />
          </div>
          {config && op.chainId !== config.chainId && (
            <p className="notice">
              Giao dịch thuộc mạng cũ; chỉ lưu đối chiếu, không gửi lại trên
              mạng hiện tại.
            </p>
          )}
          {op.status !== "CONFIRMED" &&
            (!config || op.chainId === config.chainId) && (
              <>
                <Action
                  onClick={async () => {
                    await signOperation(user!, op);
                    await load();
                  }}
                >
                  Ký / thử lại
                </Action>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      const hash = new FormData(e.currentTarget).get("txHash");
                      await api(`/blockchain/operations/${op.id}/confirm`, {
                        method: "POST",
                        body: JSON.stringify({ txHash: hash }),
                      });
                      localStorage.removeItem(
                        `pending-tx:${user!.id}:${op.id}`,
                      );
                      await load();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  <Field
                    label="TxHash đã gửi"
                    name="txHash"
                    defaultValue={
                      localStorage.getItem(`pending-tx:${user!.id}:${op.id}`) ||
                      ""
                    }
                    required
                  />
                  <button>Đối soát giao dịch</button>
                </form>
              </>
            )}
          <small className="break">
            Chain ID: {op.chainId} • {op.txHash}
          </small>
          {op.txHash && op.chainId === 11155111 && (
            <a
              href={"https://sepolia.etherscan.io/tx/" + op.txHash}
              target="_blank"
              rel="noreferrer"
            >
              Xem giao dịch trên Sepolia Etherscan
            </a>
          )}
        </Card>
      ))}
    </>
  );
}
