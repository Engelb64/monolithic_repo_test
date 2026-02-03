export class OrganizationMap {
  private readonly organizationMap = new Map<string, Map<string, boolean>>();

  public getMapForOrgID(orgID: string): Map<string, boolean> {
    let map = this.organizationMap.get(orgID);
    if (!map) {
      map = new Map<string, boolean>();
      this.organizationMap.set(orgID, map);
    }
    return map;
  }

  public getOrgIDs(): string[] {
    return [...this.organizationMap.keys()];
  }
}
