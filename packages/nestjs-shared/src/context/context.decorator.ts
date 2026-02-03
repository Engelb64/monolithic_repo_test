import { createParamDecorator } from "@nestjs/common";

import { ContextDto } from "./context.dto";
import { createContext } from "./utils";

export const ContextDecorator = createParamDecorator((): ContextDto => {
  return createContext();
});
