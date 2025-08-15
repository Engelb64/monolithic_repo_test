export type IAPBillLine = {
  classId: string | null;
  customerId: string | null;
  departmentNumber: string | null;
  employeeId: string | null;
  glAccountNumber: string;
  locationId: string | null;
  memo: string;
  projectId: string | null;
  transactionAmount: number;
  vendorId: string;
};
