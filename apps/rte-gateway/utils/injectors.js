import metadataMapper from "../metadataMapper.json";

export const injectCardProps = (card) => {
  if (!card) return null;

  const titleCase = (str) => {
    if (!str || typeof str !== "string") return "";
    return str
      .toLowerCase()
      .split(" ")
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(" ");
  };

  const { type, last4, reissued } = card;
  let { statusCode } = card;
  const typeLabel = titleCase(type);
  if (
    statusCode === "Open" &&
    reissued &&
    (reissued.reasonCode === "lost" || reissued.reasonCode === "stolen")
  ) {
    statusCode = "Closed";
  }
  const enrichedCard = {
    ...card,
    statusCode,
    displayLabel: `${typeLabel} (…${last4})`,
    typeLabel: titleCase(type),
    statusLabel: metadataMapper.cardStatusCodes[statusCode],
  };
  return enrichedCard;
};

export const injectCardInfo = (card) => {
  if (!card) return null;

  const {
    IssuedInactive,
    Lost,
    Stolen,
    Closed,
    LostCardNotCaptured,
    StolenCardNotCaptured,
    Inactive,
    FraudBlocked,
  } = metadataMapper.cardStatusCodesEnums;

  const { statusCode, isActive } = card;
  let isLocked = false;
  let canUnlock = true;
  let isRequested = false;
  let isClosed = false;
  switch (statusCode) {
    case Inactive:
      isLocked = true;
      break;
    case IssuedInactive:
      isRequested = true;
      break;
    case Lost:
    case Stolen:
    case LostCardNotCaptured:
    case StolenCardNotCaptured:
    case FraudBlocked:
      isLocked = true;
      canUnlock = false;
      break;
    case Closed:
      isClosed = true;
      break;
    default:
      break;
  }
  const enrichedCard = {
    ...card,
    isLocked,
    canUnlock,
    isRequested,
    isClosed,
    activeState:
      statusCode === Inactive && !isActive
        ? false
        : (metadataMapper.activeState[statusCode] ?? false),
  };
  return enrichedCard;
};
