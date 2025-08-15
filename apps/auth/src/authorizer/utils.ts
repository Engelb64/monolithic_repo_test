import { UAParser } from "@amplitude/ua-parser-js"; // cannot find types for this package

import type { PermissionData, PermissionPathMapping } from "@core/center-sdk";
import type { ICallingClientType, IContext } from "@core/common";
import type { Authorizer } from "@core/service";

import type { UAParserFunction } from "./types";

export const injectParsedUserAgent = (ctx: IContext, userAgent: string) => {
  const data: {
    browser?: ICallingClientType;
    engine?: ICallingClientType;
    loginID?: string;
    orgID?: string;
    os?: ICallingClientType;
    userID?: string;
  } = {};
  if (!userAgent) {
    return;
  }

  if (ctx.user) {
    if (ctx.user.orgID) {
      data.orgID = ctx.user.orgID;
    }

    if (ctx.user.ID) {
      data.userID = ctx.user.ID;
    }

    if (ctx.user.loginID) {
      data.loginID = ctx.user.loginID;
    }
  }

  let isNative = false;

  const ios = userAgent.match(
    /^(CIDSpendEureka(STAG|PROD)?){1}\/([\d.?]+(.[\S]*)?){1} iOS\/([\d.]+){1}/,
  );

  const android = userAgent.match(/^CenterCard\/([0-9.]+) Android\/([0-9.]+)/);
  if (ios) {
    isNative = true;
    const browser = {
      name: "CenterCard",
      version: ios[3],
    };

    const os = {
      name: "iOS",
      version: ios[5],
    };

    data.os = os as ICallingClientType;
    data.browser = browser as ICallingClientType;
  } else if (android) {
    isNative = true;
    const browser = {
      name: "CenterCard",
      version: android[1],
    };

    const os = {
      name: "Android",
      version: android[2],
    };

    data.os = os as ICallingClientType;
    data.browser = browser as ICallingClientType;
  }
  if ((userAgent && !data.os) || !data.browser) {
    const parsedUserAgent = (UAParser as UAParserFunction)(userAgent);

    if (parsedUserAgent) {
      if (parsedUserAgent.os) {
        data.os = parsedUserAgent.os;
      }

      if (parsedUserAgent.engine) {
        data.engine = parsedUserAgent.engine;
      }

      if (parsedUserAgent.browser) {
        data.browser = parsedUserAgent.browser;
      }
    }
  }

  ctx.client = {
    userAgent: {
      os: data.os,
      engine: data.engine,
      browser: data.browser,
      isNative,
    },
  };
};

export const authorizerApply = (
  authorizer: Authorizer,
  permission: PermissionData,
  allowedRoutes: Set<string>,
) => {
  if (permission?.mappings?.length) {
    permission.mappings.forEach((mapping) => {
      applyMapping(authorizer, mapping, allowedRoutes);
    });
  } else {
    applyMapping(authorizer, permission, allowedRoutes);
  }
};

const applyMapping = (
  authorizer: Authorizer,
  mappingData: PermissionData | PermissionPathMapping,
  allowedRoutes: Set<string>,
) => {
  const { method, paths, apiId, deny } = mappingData;
  const action = deny ? "deny" : "allow";

  paths.forEach((path) => {
    const regexTrailingSlash = /^\/|\/$/g;
    const pathWithoutTrailingSlash = path.replace(regexTrailingSlash, "");
    const routeIdentifier = `${method} ${pathWithoutTrailingSlash}`;

    if (action === "allow") {
      allowedRoutes.add(routeIdentifier);
    }

    if (action === "deny" && allowedRoutes.has(routeIdentifier)) {
      return;
    }

    authorizer[action](method, pathWithoutTrailingSlash, apiId);
    authorizer[action](method, pathWithoutTrailingSlash + "/", apiId);
  });
};
