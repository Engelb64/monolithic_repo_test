import * as pulumi from "@pulumi/pulumi";

import { createEksResources } from "./eks";

export = () => {
  const config = new pulumi.Config();

  const eksResources = createEksResources({ config });

  return eksResources;
};
