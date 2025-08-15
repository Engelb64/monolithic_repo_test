export const getInitials = (fullName?: string) => {
  const allNames = fullName?.trim().split(" ") ?? [];

  return allNames.reduce((acc, name, index) => {
    if (index === 0 || index === allNames.length - 1) {
      return `${acc}${name.charAt(0).toUpperCase()}`;
    }

    return acc;
  }, "");
};
