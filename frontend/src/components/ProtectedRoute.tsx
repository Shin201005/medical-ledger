import { Navigate, Outlet } from "react-router-dom";
import { useSession } from "../features/auth/Session";
export function ProtectedRoute({ roles }: { roles?: string[] }) {
  const { user, loading } = useSession();
  if (loading) return <p>Đang kiểm tra phiên…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role))
    return <p role="alert">Bạn không có quyền truy cập.</p>;
  return <Outlet />;
}
