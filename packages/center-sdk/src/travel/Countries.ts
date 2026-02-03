import countries from "./countries.json";

export type ICountry = {
  ID: string;
  code: string;
  isoCode: string;
  name: string;
};

export class Countries {
  private static countries: ICountry[];

  public static getAll(): ICountry[] {
    // Lazy load countries.json to save memory in services that don't need this.
    if (!Countries.countries) {
      Countries.countries = countries;
      // TODO: actually lazy load. Figure out how to prevent esbuild from excluding this file if we don't use `import`
      // Countries.countries = JSON.parse(
      //   readFileSync(path.resolve(__dirname, "countries.json"), "utf8"),
      // ) as ICountry[];
    }
    return Countries.countries;
  }

  public static getByIsoCode(isoCode: string | null | undefined): ICountry | null {
    if (!isoCode) {
      return null;
    }
    const code = isoCode.toUpperCase();
    return (
      Countries.getAll().find((c) => {
        return c.isoCode == code;
      }) || null
    );
  }

  public static getAllNamesByIsoCode(): Record<string, string> {
    const namesByCode: Record<string, string> = {};
    for (const country of Countries.getAll()) {
      namesByCode[country.isoCode] = country.name;
    }
    return namesByCode;
  }
}
