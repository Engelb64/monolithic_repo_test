import { Injectable } from "@nestjs/common";

@Injectable()
export class StatusService {
  getStatus(): string {
    return "Service is up and running";
  }
}
