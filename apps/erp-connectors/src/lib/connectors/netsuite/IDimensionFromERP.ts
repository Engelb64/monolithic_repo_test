export type IDimensionFromERP = {
  attributes: {
    entity_id?: string;
    is_inactive?: boolean;
    item_id?: string;
    name?: string;
    title?: string;
  };
  external_id?: string | null;
  internal_id?: string;
};
