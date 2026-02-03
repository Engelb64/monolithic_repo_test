import _ from "lodash";

export class FeatureFlags {
  static injectFeatureFlags(flags: string[], user: any) {
    user.toggles = _.isEmpty(user.toggles) ? [...flags] : [...user.toggles, ...flags];
  }

  static withdrawFeatureFlags(flags: string[], user: any) {
    if (!_.isEmpty(user.toggles)) {
      user.toggles = user.toggles.filter((toggle: string) => !flags.includes(toggle));
    }
  }
}
