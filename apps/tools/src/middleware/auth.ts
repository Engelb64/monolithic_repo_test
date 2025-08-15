import type { NextFunction, Request, Response } from "express";
import * as JWT from "jsonwebtoken";
import jwkToPem from "jwk-to-pem";

import { getCtx, RoleCode, type IUser } from "@core/common";

import { Invoker } from "../utils/Invoker";

let jsonJWKS;

export const auth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ctx = getCtx();
    const header = req.headers.authorization;
    if (!header) throw "No authorization header passed to authorizer.";

    const parts: string[] = header.split(" ");
    if (parts.length !== 2) throw "Authorization header is not in the format 'Bearer {JWT}'.";

    const [scheme, token] = parts;
    if (scheme?.toUpperCase() !== "BEARER") throw "Invalid scheme. Must be 'Bearer'.";
    if (!token) throw "JWT missing from authorization header.";

    if (!jsonJWKS && ctx.queryConfig) {
      jsonJWKS = await ctx.queryConfig("cognito.json");
    }
    if (!jsonJWKS) {
      throw "JWT missing from authorization header.";
    }

    const decodedJWT = JWT.decode(token, { complete: true });
    const key = jsonJWKS.keys.find((k: any) => k.kid === decodedJWT.header.kid);
    const pemCert = jwkToPem(key);
    const jwt = JWT.verify(token, pemCert);

    const userID = jwt["custom:userid"];
    const env = process.env.TSID_ENVIRONMENT;
    const userInvoker = new Invoker("users", "stable", env);
    const user: IUser = await userInvoker.send("GET", "/v3.0/{userID}/authorizer", {
      path: { userID },
    });
    const { orgID, roles } = user;

    // Allow FMs to call
    // test-org/${orgID}/expenses
    // erp/${orgID}/sync
    if (
      req.path.startsWith(`/test-org/${orgID}/expenses`) ||
      req.path.startsWith(`/erp/${orgID}/sync`)
    ) {
      if (!roles.includes(RoleCode.CR) && !roles.includes(RoleCode.FM)) {
        throw "CR or FM role is required";
      }
    } else {
      if (!roles.includes(RoleCode.CR)) {
        throw "CR role is required";
      }
    }

    res.locals.user = user;
    res.locals.ctx = ctx;

    next();
  } catch (error) {
    res.status(403).json(error);
  }
};
