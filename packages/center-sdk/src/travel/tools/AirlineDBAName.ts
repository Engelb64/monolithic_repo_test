import { type IAirline } from "../Airlines";

export class AirlineDBAName {
  public static addAirlineDBAName(airlines: IAirline[]) {
    airlines.forEach((airline, index) => {
      const airlineNames = airline.airlineName.split("dba");
      if (airlineNames.length > 1) {
        // airlines[index].airlineName = airlineNames[0];
        // @ts-expect-error TS2532
        airlines[index].dba = airlineNames[1].trim();
      } else if (airlineNames.length > 2) {
        //for  "Tatonduk Outfitters Limited dba Eve Air Alaska dba Everts Air Cargo"
        console.log(airlineNames.length, airlineNames);
        // @ts-expect-error TS2532
        airlines[index].dba = `${airlineNames[1].trim()} / ${airlineNames[2].trim()}`;
      }
    });
  }
}
