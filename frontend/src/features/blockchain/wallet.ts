import { friendlyError } from "../../services/messages";
import { BrowserProvider } from "ethers";
import { api } from "../../services/api";
import type { User } from "../auth/Session";
declare global {
  interface Window {
    ethereum?: any;
  }
}
export type Operation = {
  id: string;
  kind: string;
  recordId: string;
  to: string;
  data: string;
  chainId: number;
  status: string;
  txHash: string | null;
};
export async function signOperation(user: User, operation: Operation) {
  const pendingKey = `pending-tx:${user.id}:${operation.id}`;
  const pending = localStorage.getItem(pendingKey);
  if (pending) {
    // Đối soát giao dịch đã phát lên mạng trước khi yêu cầu người dùng ký giao dịch mới.
    try {
      const result = await api(
        `/blockchain/operations/${operation.id}/confirm`,
        {
          method: "POST",
          body: JSON.stringify({ txHash: pending }),
        },
      );
      localStorage.removeItem(pendingKey);
      return result;
    } catch (failure) {
      if ((failure as { code?: string }).code === "TRANSACTION_REVERTED")
        localStorage.removeItem(pendingKey);
      throw failure;
    }
  }
  const config = await api("/blockchain/config");
  if (config.chainId !== operation.chainId)
    throw new Error("RECORD_NETWORK_MISMATCH");
  if (!window.ethereum) throw new Error("Vui lòng cài MetaMask");
  const provider = new BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  const signer = await provider.getSigner();
  const account = await signer.getAddress();
  if (account.toLowerCase() !== user.wallet?.toLowerCase())
    throw new Error(
      "Ví MetaMask không trùng ví tài khoản. Hãy đổi ví trước khi ký.",
    );
  if (Number((await provider.getNetwork()).chainId) !== operation.chainId)
    throw new Error(`Hãy chuyển MetaMask sang chain ${operation.chainId}`);
  if (config.address.toLowerCase() !== operation.to.toLowerCase())
    throw new Error("Địa chỉ contract đã thay đổi");
  let hash: string | undefined;
  try {
    const tx = await signer.sendTransaction({
      to: operation.to,
      data: operation.data,
      value: 0,
    });
    hash = tx.hash;
    // Chỉ lưu mã nhận diện giao dịch trong localStorage; không lưu token hay nội dung y tế.
    localStorage.setItem(`pending-tx:${user.id}:${operation.id}`, hash);
    await tx.wait();
    const confirmed = await api(
      `/blockchain/operations/${operation.id}/confirm`,
      { method: "POST", body: JSON.stringify({ txHash: hash }) },
    );
    localStorage.removeItem(`pending-tx:${user.id}:${operation.id}`);
    return confirmed;
  } catch (e) {
    if (
      hash &&
      (e as { receipt?: { status?: number } }).receipt?.status === 0
    ) {
      await api(`/blockchain/operations/${operation.id}/confirm`, {
        method: "POST",
        body: JSON.stringify({ txHash: hash }),
      }).catch(() => {});
      localStorage.removeItem(pendingKey);
    }
    if (!hash)
      await api(`/blockchain/operations/${operation.id}/fail`, {
        method: "POST",
      }).catch(() => {});
    throw new Error(friendlyError(e));
  }
}
export async function prepareAndSign(user: User, payload: unknown) {
  const op = await api<Operation>("/blockchain/operations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return signOperation(user, op);
}
