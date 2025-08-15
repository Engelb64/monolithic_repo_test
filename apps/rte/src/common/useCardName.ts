type Card = {
  firstName?: string;
  lastName?: string;
};

type Cardholder = {
  firstName: string;
  lastName: string;
};

const useCardName = (card?: Card, cardholder?: Cardholder) => {
  if (card?.firstName && card.lastName) {
    return `${card.firstName} ${card.lastName}`;
  }

  if (cardholder?.firstName && cardholder.lastName) {
    return `${cardholder.firstName} ${cardholder.lastName}`;
  }

  return "";
};

export default useCardName;
