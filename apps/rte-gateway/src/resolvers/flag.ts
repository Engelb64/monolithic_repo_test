import { AppSyncResolverHandler } from 'aws-lambda';

interface Flag {
  ID: string;
  title?: string | null;
  description?: string | null;
  group: {
    name: string;
    type: string;
  };
  type: string;
}

interface ResolverEvent {
  arguments: any;
  source: Flag;
  identity: any;
  request: any;
  prev: any;
}

/**
 * Resolver para el campo title del tipo Flag
 * Proporciona un fallback cuando el título es null o undefined
 */
export const flagTitleResolver: AppSyncResolverHandler<ResolverEvent, string> = async (event) => {
  const flag = event.source;
  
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
export const flagDescriptionResolver: AppSyncResolverHandler<ResolverEvent, string> = async (event) => {
  const flag = event.source;
  
  if (flag.description && flag.description.trim()) {
    return flag.description;
  }
  
  // Fallback para descripciones vacías
  return "Descripción no disponible";
};

/**
 * Handler principal que determina qué resolver usar basado en el campo solicitado
 */
export const handler: AppSyncResolverHandler<ResolverEvent, string> = async (event) => {
  // Determinar qué campo se está resolviendo basado en el contexto
  // Esto se puede hacer revisando el campo en el request o usando un parámetro
  const fieldName = event.request?.fieldName;
  
  switch (fieldName) {
    case 'title':
      return flagTitleResolver(event);
    case 'description':
      return flagDescriptionResolver(event);
    default:
      // Por defecto, resolver el título
      return flagTitleResolver(event);
  }
};

