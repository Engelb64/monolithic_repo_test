export type IEventBase = {
  data: any;
  entityType: string;
  eventType: any;
  key: string;
  changes?: string[];
  immediate?: "expense" | boolean;
  meta?: any;
  skip?: boolean | null;
};
