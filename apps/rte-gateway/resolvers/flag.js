import _get from "lodash/get";

/**
 * Resolver para el campo title del tipo Flag
 * Proporciona un fallback cuando el título es null o undefined
 */
export const getFlagTitle = (flag) => {
  // Si el flag tiene un título válido, usarlo
  if (flag.title && flag.title.trim()) {
    return flag.title;
  }
  
  // Si no hay título, usar la descripción como fallback
  if (flag.description && flag.description.trim()) {
    return flag.description;
  }
  
  // Si no hay ni título ni descripción, usar un mensaje genérico
  return "Flag sin título";
};

/**
 * Resolver para el campo description del tipo Flag
 * Asegura que siempre haya una descripción
 */
export const getFlagDescription = (flag) => {
  if (flag.description && flag.description.trim()) {
    return flag.description;
  }
  
  // Fallback para descripciones vacías
  return "Descripción no disponible";
};

/**
 * Resolver principal para el tipo Flag
 */
export const flagResolvers = {
  title: getFlagTitle,
  description: getFlagDescription,
};

export default {
  getFlagTitle,
  getFlagDescription,
  flagResolvers,
};

