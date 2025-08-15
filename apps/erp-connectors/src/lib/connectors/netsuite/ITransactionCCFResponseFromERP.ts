export type ITransactionCCFResponseFromERP = {
  attributes: {
    custom_value_list: {
      list: [
        {
          attributes: {
            abbreviation: string;
            is_inactive: false;
            value: string;
            value_id: string;
          };
        },
      ];
    };
    is_inactive: boolean;
    is_ordered: boolean;
    name: string;
    script_id: string;
  };
  external_id: null;
  internal_id: string;
};
