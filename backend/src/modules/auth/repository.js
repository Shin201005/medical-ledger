import { User, Session } from "../../config/db.js";
export const findUser = (email) => User.findOne({ where: { email } });
export const sessions = Session;
