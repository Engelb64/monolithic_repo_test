import { useParams } from "react-router-dom";

export type TabKeys = "overview" | "airfare" | "hotel" | "car";
export const DEFAULT_TAB: TabKeys = "overview";

export const useActiveTab = () => {
  const { tab = DEFAULT_TAB } = useParams<{ tab?: TabKeys }>();
  return tab;
};
