import { ApiProperty } from "@nestjs/swagger";
import { IsObject, IsOptional, IsString, Matches } from "class-validator";

export class CreateScheduledEventDto {
  @ApiProperty({
    description: "The name of the entity for which the event is scheduled",
    example: "Card",
  })
  @IsString()
  entityName!: string;

  @ApiProperty({
    description:
      "The type of event being scheduled, allowing for filtering and multiple events for the same record",
    example: "card-lock",
  })
  @IsString()
  eventType!: string;

  @ApiProperty({
    description: "The date when the event becomes effective",
    example: "YYYY-MM-DD",
  })
  @Matches(new RegExp("20\\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])"), {
    message: "Invalid date format, must be YYYY-MM-DD",
  })
  @IsString()
  effectiveDate!: string;

  @ApiProperty({
    description: "The unique ID of the record associated with this event",
    example: "123e4567-e89b-12d3-a456-426614174000",
  })
  @IsString()
  entityId!: string;

  @ApiProperty({
    description:
      "The unique ID of the scheduled event, which may be passed in from the consumer, if none is provided one will be generated",
    example: "123e4567-e89b-12d3-a456-426614174000",
  })
  @IsString()
  eventId!: string;

  @ApiProperty({
    description:
      "For use when an org is not present, such as when the endpoint is called by a CR, primarily for internal use",
    example: "123e4567-e89b-12d3-a456-426614174000",
  })
  @IsString()
  @IsOptional()
  orgID?: string;

  @ApiProperty({
    description: "The name of the target service lambda to be invoked",
    example: "cards",
  })
  @IsString()
  targetService!: string;

  @ApiProperty({
    description: "The target service lambda resource path to be invoked",
    example: "/v3.0/add-scheduled-event",
  })
  @IsString()
  targetResourcePath!: string;

  @ApiProperty({
    description: "The HTTP method with which to invoke the target lambda",
    example: "/v3.0/add-scheduled-event",
  })
  @IsString()
  targetHttpMethod!: string;

  @ApiProperty({
    description: "The payload that will be passed to the event",
    example: { key1: "value1", key2: "value2" },
  })
  @IsObject()
  payload!: Record<string, unknown>;
}
