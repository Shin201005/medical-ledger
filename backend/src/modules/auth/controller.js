import crypto from "node:crypto";
import { Session } from "../../config/db.js";
import { hash } from "./service.js";
import { env } from "../../config/env.js";
import {
  login,
  refreshSession,
  publicUser,
  changePassword,
} from "./service.js";
import { ok } from "../../utils/errors.js";
const options = {
  httpOnly: true,
  secure: env.secure,
  sameSite: "strict",
  path: "/api/v1",
};
function set(res, t) {
  res.cookie("accessToken", t.access, { ...options, maxAge: 900000 });
  res.cookie("refreshToken", t.refresh, { ...options, maxAge: 7 * 86400000 });
  res.cookie("csrfToken", t.csrf, {
    ...options,
    httpOnly: false,
    path: "/",
    maxAge: 7 * 86400000,
  });
  return ok(res, { user: t.user, csrfToken: t.csrf });
}
export const controller = {
  async csrf(req, res) {
    const session = req.cookies.refreshToken
      ? await Session.findOne({
          where: { refreshHash: hash(req.cookies.refreshToken) },
        })
      : null;
    const token =
      session && session.expiresAt > new Date()
        ? session.csrf
        : crypto.randomBytes(32).toString("hex");
    res.cookie("csrfToken", token, { ...options, httpOnly: false, path: "/" });
    ok(res, { csrfToken: token });
  },
  async login(req, res) {
    set(res, await login(req.input));
  },
  async refresh(req, res) {
    set(
      res,
      await refreshSession(req.cookies.refreshToken, req.get("x-csrf-token")),
    );
  },
  me(req, res) {
    ok(res, publicUser(req.user));
  },
  async password(req, res) {
    const result = await changePassword(req.user.id, req.input);
    clear(res);
    ok(res, result);
  },
  async logout(req, res) {
    await req.session.destroy();
    clear(res);
    ok(res, { loggedOut: true });
  },
};

function clear(res) {
  for (const name of ["accessToken", "refreshToken", "csrfToken"])
    res.clearCookie(
      name,
      name === "csrfToken" ? { ...options, path: "/" } : options,
    );
}
