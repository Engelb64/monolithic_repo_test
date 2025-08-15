import { useCallback, useEffect, useState } from "react";
import moment from "moment-timezone";

import { CARD_DETAILS_CARD_REPLACE_COOLDOWN } from "../../../../common/usePersistentStorage";
import Storage from "../../../../utils/storage";

const getDiff = (enableOn: string) => moment(enableOn).diff(moment(), "seconds");

const useReplaceCooldown = (cardID?: string) => {
  const key = `${CARD_DETAILS_CARD_REPLACE_COOLDOWN}:${cardID}`;

  const getEnableOn = useCallback(() => {
    try {
      return Storage.getItem(key);
    } catch (err) {
      console.error(err);

      return null;
    }
  }, [key]);

  const [replaceCooldown, setReplaceCooldown] = useState<number | null>(() => {
    const enableOn = getEnableOn();
    if (!enableOn) {
      return null;
    }

    const diff = getDiff(enableOn);
    if (diff <= 0) {
      return null;
    }

    return diff;
  });

  const clearCooldown = useCallback(() => {
    setReplaceCooldown(null);

    try {
      Storage.removeItem(key);
    } catch (err) {
      console.error(err);
    }
  }, [key]);

  useEffect(() => {
    const interval = setInterval(() => {
      const enableOn = getEnableOn();

      if (!enableOn) {
        clearCooldown();

        return;
      }

      const diff = getDiff(enableOn);
      if (diff <= 0) {
        clearCooldown();

        return;
      }

      setReplaceCooldown(diff);
    }, 1000);

    return () => clearInterval(interval);
  }, [clearCooldown, getEnableOn, key]);

  const startCooldown = useCallback(
    (cooldownCardID?: string) => {
      const inOneMinute = moment().add(1, "minute").toISOString();

      if (!cooldownCardID && !cardID) {
        return;
      }

      try {
        Storage.setItem(
          cooldownCardID ? `${CARD_DETAILS_CARD_REPLACE_COOLDOWN}:${cooldownCardID}` : key,
          inOneMinute,
        );

        setReplaceCooldown(getDiff(inOneMinute));
      } catch (err) {
        console.error(err);
      }
    },
    [cardID, key],
  );

  return [replaceCooldown, startCooldown] as const;
};

export default useReplaceCooldown;
