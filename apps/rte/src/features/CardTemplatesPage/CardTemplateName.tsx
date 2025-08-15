import { Text } from "@core/ui";

import VirtualCardImageV2 from "../../assets/imgs/credit-card-icon-virtual.svg?react";

const CardTemplateName = ({ cardTemplate }) => (
  <div className="flex items-center">
    <div className="flex size-8 items-center justify-center rounded-3xl border border-solid border-neutrals-300 bg-neutrals-100 opacity-100">
      <VirtualCardImageV2 />
    </div>

    <Text variant="body" weight="bold" className="ml-2">
      {cardTemplate.name}
    </Text>
  </div>
);

export default CardTemplateName;
