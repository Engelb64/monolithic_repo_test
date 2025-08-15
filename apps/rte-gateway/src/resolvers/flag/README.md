# Flag Resolvers - Solución para R-925

## Problema
Al intentar visualizar gastos antiguos en Center, se muestra una pantalla de error con el mensaje:
"Sorry, the page couldn't load"

Además, se lanza un error GraphQL:
```
Cannot return null for non-nullable type: 'String' within parent 'Flag' (/expense/flags[1]/title)
```

Este error ocurre porque uno de los objetos flag asociados al gasto no contiene el campo obligatorio "title".

## Solución Implementada

### 1. Resolvers Personalizados
Se han creado resolvers personalizados para el tipo `Flag` que manejan el caso cuando el campo `title` es `null` o `undefined`:

- **Flag.title**: Proporciona un fallback usando la descripción o un mensaje genérico
- **Flag.description**: Asegura que siempre haya una descripción válida

### 2. Lógica de Fallback
```typescript
export const flagTitleResolver = async (event) => {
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
```

### 3. Configuración AppSync
Los resolvers están configurados para usar el data source `gqlLambda` y apuntan a esta función Lambda personalizada.

## Archivos Creados/Modificados

### Nuevos Archivos
- `apps/rte-gateway/resolvers/flag.js` - Resolvers del lado del servidor
- `apps/rte-gateway/src/resolvers/flag/flag.ts` - Función Lambda principal
- `apps/rte-gateway/src/resolvers/flag/index.ts` - Exportaciones
- `apps/rte-gateway/src/resolvers/flag/package.json` - Dependencias
- `apps/rte-gateway/src/resolvers/flag/tsconfig.json` - Configuración TypeScript
- `apps/rte-gateway/mapping-templates/Flag.title.request.vtl` - Template VTL para title
- `apps/rte-gateway/mapping-templates/Flag.title.response.vtl` - Template VTL para title
- `apps/rte-gateway/mapping-templates/Flag.description.request.vtl` - Template VTL para description
- `apps/rte-gateway/mapping-templates/Flag.description.response.vtl` - Template VTL para description

### Archivos Modificados
- `apps/rte-gateway/resolvers/index.js` - Agregado import de Flag
- `stacks/rte-gateway/resolvers.ts` - Agregados resolvers para Flag.title y Flag.description

## Beneficios de la Solución

1. **Compatibilidad hacia atrás**: Los gastos antiguos con flags sin título ahora se pueden visualizar
2. **Experiencia del usuario mejorada**: No más pantallas de error, se muestran títulos por defecto
3. **Mantenimiento del esquema**: El esquema GraphQL sigue siendo válido
4. **Flexibilidad**: Se puede personalizar fácilmente el comportamiento de fallback

## Despliegue

Para desplegar esta solución:

1. Compilar la función Lambda:
   ```bash
   cd apps/rte-gateway/src/resolvers/flag
   npm install
   npm run build
   ```

2. Desplegar la infraestructura:
   ```bash
   cd stacks/rte-gateway
   npm run deploy
   ```

## Testing

Para probar la solución:

1. Verificar que los gastos antiguos con flags sin título se puedan visualizar
2. Confirmar que se muestren títulos por defecto apropiados
3. Verificar que los gastos con flags válidos sigan funcionando normalmente

## Notas Técnicas

- Los resolvers usan el data source `gqlLambda` para mayor flexibilidad
- La lógica de fallback es robusta y maneja casos edge
- Los mensajes de fallback están en español para consistencia con la UI
- La solución es escalable y se puede extender fácilmente

