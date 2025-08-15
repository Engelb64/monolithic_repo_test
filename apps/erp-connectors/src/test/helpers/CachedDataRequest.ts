export class CachedDataRequest {
  private readonly cache: Map<string, any> = new Map<string, any>();

  private static instance: CachedDataRequest;

  private constructor() {}

  public static getInstance(): CachedDataRequest {
    if (!CachedDataRequest.instance) {
      CachedDataRequest.instance = new CachedDataRequest();
    }
    return CachedDataRequest.instance;
  }

  setDataByKey(key: string, data: any) {
    this.cache.set(key, data);
  }

  getDataByKey(key: string): any {
    return this.cache.get(key);
  }
}
