import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";

import { AccessChecker, type Permission, type RoleCode } from "@core/access-checker";

import { getCallerUser } from "../context/utils";

export const RequiredRoles = Reflector.createDecorator<RoleCode[]>();
export const RequiredPermissions = Reflector.createDecorator<Permission[]>();

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.get(RequiredRoles, context.getHandler()) || [];
    const permissions = this.reflector.get(RequiredPermissions, context.getHandler()) || [];

    // if there are no requirements - allow call before extracting user from lambdaContext
    if (roles.length + permissions.length === 0) {
      return true;
    }

    const user = getCallerUser();
    const callerAccessData = {
      roles: user.roles as RoleCode[],
      permissions: user.permissions as Permission[],
    };

    return AccessChecker.callerHasAccess(callerAccessData, { roles, permissions });
  }
}

export const LambdaAppGuard = {
  provide: APP_GUARD,
  useClass: AccessGuard,
};
