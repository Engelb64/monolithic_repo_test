/**
 * Función de utilidad para manejar el fallback del título del flag
 * Proporciona un título por defecto cuando el campo title es null o undefined
 * 
 * @param {Object} flag - Objeto flag con campos title y description
 * @returns {string} - Título del flag o fallback apropiado
 */
export const getFlagDisplayTitle = (flag) => {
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
 * Función de utilidad para obtener la descripción del flag con fallback
 * 
 * @param {Object} flag - Objeto flag con campo description
 * @returns {string} - Descripción del flag o mensaje por defecto
 */
export const getFlagDisplayDescription = (flag) => {
  if (flag.description && flag.description.trim()) {
    return flag.description;
  }
  
  // Fallback para descripciones vacías
  return "Descripción no disponible";
};

/**
 * Función de utilidad para verificar si un flag tiene un título válido
 * 
 * @param {Object} flag - Objeto flag con campo title
 * @returns {boolean} - true si el flag tiene un título válido
 */
export const hasValidTitle = (flag) => {
  return !!(flag.title && flag.title.trim());
};

/**
 * Función de utilidad para verificar si un flag necesita fallback
 * 
 * @param {Object} flag - Objeto flag con campos title y description
 * @returns {boolean} - true si el flag necesita usar fallback
 */
export const needsTitleFallback = (flag) => {
  return !hasValidTitle(flag);
};

