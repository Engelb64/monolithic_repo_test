export type ICustomSegmentResponseFromERP = {
  attributes: {
    is_inactive: false;
    name: string;
    rec_type: {
      attributes: {
        name: string;
      };
      external_id: null;
      internal_id: string;
      type: null;
    };
  };
  external_id: string;
  internal_id: string;
};
