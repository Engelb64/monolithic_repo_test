export type INetSuiteVendorBill = {
  custom_field_list: {
    customField: any[];
  };
  entity: string;
  expense_list: any[];
  external_id: string | number;
  memo: string;
  subsidiary: string | number | null;
  tran_date: string;
  custom_form?: string | number;
  internal_id?: string;
};
