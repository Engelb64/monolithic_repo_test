import NodeCache from "node-cache";

import type { MapLike } from "../types";

// This is just an example of how we might wrap caching libraries to be usable
export class NodeCacheWrapper<V> extends NodeCache implements MapLike<string, V> {
  constructor(options?: NodeCache.Options) {
    super(options);
  }

  public clear() {
    this.flushAll();
  }
}
