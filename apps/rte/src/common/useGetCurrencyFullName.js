import { useEffect, useMemo, useState } from "react";
import { shouldPolyfill } from "@formatjs/intl-displaynames/should-polyfill";

const useGetCurrencyFullName = () => {
  const locale = (navigator.userLanguage || navigator.language).slice(0, 2);
  // forcing re-render of currencies list after async effect
  const [, setPolyfilled] = useState(false);
  useEffect(() => {
    if (shouldPolyfill(locale)) {
      const polyfill = async () => {
        require(`@formatjs/intl-displaynames/locale-data/${locale}`);
        setPolyfilled(true);
      };
      polyfill();
    }
  }, [locale]);

  return useMemo(() => {
    const currencies = new Intl.DisplayNames([locale], { type: "currency" });

    return (currencyCode) => currencies.of(currencyCode);
  }, [locale]);
};

export default useGetCurrencyFullName;
