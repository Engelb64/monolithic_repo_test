import type { events } from "./useChannel";

declare module "pusher-js" {
  type Channel = {
    bind(
      eventName: keyof typeof events,
      callback: (data) => void,
      context?: unknown,
    ): this;
  };
}
