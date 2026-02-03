import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { ProjectName, requireOutput, type TSharedResourcesOutputs } from "@core/pulumi";

export type TLambdaResources = {
  ghostscriptLayer: pulumi.Output<string>;
  imageMagickLayer: pulumi.Output<string>;
};

export const createLambdaLayerResources = (config: pulumi.Config): TLambdaResources => {
  const env = config.require("env");

  /**
   * The production env owns all of the lambda resources.
   * Just mirror these to all other env outputs.
   */
  if (env !== "prod") {
    return requireOutput<TSharedResourcesOutputs["lambdaLayers"]>(
      ProjectName.shared,
      "lambdaLayers",
      {
        stackEnv: "prod",
      },
    );
  }

  const imageMagickLayer = new aws.lambda.LayerVersion(
    "image-magick-layer",
    {
      compatibleRuntimes: ["nodejs10.x"],
      description: "Static build of ImageMagick for AWS Linux 2,",
      layerName: "image-magick",
      licenseInfo: "https://imagemagick.org/script/license.php",
      code: new pulumi.asset.FileArchive("./src/layers/image-magick.zip"),
    },
    {
      protect: true,
      ignoreChanges: ["code"],
    },
  );
  const ghostscriptLayer = new aws.lambda.LayerVersion(
    "ghostscript-layer",
    {
      compatibleRuntimes: ["nodejs10.x"],
      description:
        "Ghostscript AWS Lambda layer adding PDF files conversion support using ImageMagick",
      layerName: "ghostscript",
      licenseInfo: "https://www.ghostscript.com/license.html",
      code: new pulumi.asset.FileArchive("./src/layers/ghostscript.zip"),
    },
    {
      protect: true,
      ignoreChanges: ["code"],
    },
  );

  return {
    imageMagickLayer: imageMagickLayer.arn,
    ghostscriptLayer: ghostscriptLayer.arn,
  };
};
