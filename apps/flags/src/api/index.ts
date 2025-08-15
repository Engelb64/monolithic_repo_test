import { LambdaApi } from "@core/service";

import packageJSON from "../../package.json";
import { apiBaseURI } from "../consts";
import DELETE from "./delete";
import GET from "./get";
import PATCH from "./patch";
import POST from "./post";

export class API extends LambdaApi {
  constructor(dependencies?: any) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", apiBaseURI, GET.getFlags);
    this.on("GET", `${apiBaseURI}/{flagID}`, GET.getFlag);
    this.on("POST", apiBaseURI, POST.postFlag);
    this.on("PATCH", `${apiBaseURI}/{flagID}`, PATCH.patchFlag);
    this.on("DELETE", `${apiBaseURI}/{flagID}`, DELETE.deleteFlag);
  }
}
