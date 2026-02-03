import intersection from "lodash/intersection";
import isEmpty from "lodash/isEmpty";

import { RoleCode, type AccessData, type Permission } from "..";

export class AccessChecker {
  static callerHasAccess(userAccessData: AccessData, accessRequirements?: AccessData): boolean {
    // CR user has full access
    if (userAccessData.roles?.includes(RoleCode.CR) || isEmpty(accessRequirements)) {
      return true;
    }

    this.checkRequirements(accessRequirements);
    const rolesIntersection = intersection(userAccessData.roles, accessRequirements?.roles);
    const permissionsIntersection = intersection(
      userAccessData.permissions,
      accessRequirements?.permissions,
    );

    return rolesIntersection.length > 0 || permissionsIntersection.length > 0;
  }

  private static checkRequirements(accessRequirements: AccessData): void {
    if (isEmpty(accessRequirements.permissions)) {
      return;
    }

    accessRequirements.permissions!.forEach((permission) => {
      const [service, action] = permission.split(".");
      const serviceAdmin = `${service}.admin` as Permission;
      if (action !== "admin" && !accessRequirements.permissions!.includes(serviceAdmin)) {
        accessRequirements.permissions!.push(serviceAdmin);
      }
    });
  }
}
