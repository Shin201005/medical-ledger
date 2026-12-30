import { Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { BrowserProvider } from "ethers";
import { api, setCsrf, bootCsrf } from "../../services/api";
import { friendlyError } from "../../services/messages";
import { useSession } from "./Session";
import {
  PageHeading,
  Card,
  Field,
  ErrorBox,
  Action,
} from "../../components/UI";
import { notify } from "../../components/Notifications";
export function LinkWallet() {
  const { user, endSession } = useSession();
  const [config, setConfig] = useState<any>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api("/blockchain/config")
      .then(setConfig)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <PageHeading icon={Wallet} title="Liên kết ví thử nghiệm" />
      <ErrorBox error={error} />
      <Card title="Mạng blockchain đang sử dụng">
        <p>
          {config?.network || "Đang tải"} • Chain ID: {config?.chainId}
        </p>
        <p>Contract: {config?.address}</p>
        <p>Ví tài khoản hiện tại: {user?.wallet || "Chưa gắn ví"}</p>
        <p>
          Trên Sepolia hãy dùng ví thử nghiệm riêng, không nhập mnemonic Hardhat
          công khai. Tài khoản ADMIN phải liên kết đúng ví đã deploy contract.
          Liên kết trước khi tạo hồ sơ/cấp quyền; mọi phiên sẽ đăng xuất sau
          thành công.
        </p>
        {config?.chainId === 11155111 && (
          <Action
            onClick={async () => {
              if (!window.ethereum) throw new Error("Vui lòng cài MetaMask");
              await window.ethereum.request({
                method: "wallet_switchEthereumChain",
                params: [{ chainId: "0xaa36a7" }],
              });
            }}
          >
            Chuyển MetaMask sang Sepolia
          </Action>
        )}
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !config) return;
            const form = event.currentTarget;
            const password = String(
              new FormData(form).get("currentPassword") || "",
            );
            setBusy(true);
            setError("");
            try {
              if (!window.ethereum) throw new Error("Vui lòng cài MetaMask");
              const provider = new BrowserProvider(window.ethereum);
              await provider.send("eth_requestAccounts", []);
              if (
                Number((await provider.getNetwork()).chainId) !== config.chainId
              )
                throw new Error(
                  `Hãy chuyển MetaMask sang chain ${config.chainId}`,
                );
              const signer = await provider.getSigner(),
                wallet = await signer.getAddress();
              const challenge = await api("/auth/wallet/challenge", {
                method: "POST",
                body: JSON.stringify({ wallet }),
              });
              const signature = await signer.signMessage(challenge.message);
              await api("/auth/wallet/confirm", {
                method: "POST",
                body: JSON.stringify({
                  id: challenge.id,
                  signature,
                  currentPassword: password,
                }),
              });
              form.reset();
              setCsrf("");
              endSession();
              notify("Đã liên kết ví. Vui lòng đăng nhập lại.");
              await bootCsrf().catch(() => {});
            } catch (failure) {
              setError(friendlyError(failure));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field
            name="currentPassword"
            label="Mật khẩu hiện tại"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
          <button disabled={busy || !config}>
            {busy ? "Đang xác nhận…" : "Liên kết ví MetaMask đang chọn"}
          </button>
        </form>
      </Card>
    </>
  );
}
