export type MyExpensesTabsProps = {
  activeTab: string;
  onTabChange: (filter: string, key: string) => void;
  delegateOf?: string | null;
};
