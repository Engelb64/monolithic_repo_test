import type { Pnr } from "@core/tmcs";

import sample from "./multi-ticket-single-traveler-pnr.json";

export const getMultiAirlilneTicketsSinglePassengerPNR = (): Pnr => {
  // TODO: file ticket to add this scenario to faker, for now just use sanitized clone
  return sample as unknown as Pnr;
};
