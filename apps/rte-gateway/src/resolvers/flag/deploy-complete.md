# 🚀 Guía Completa de Despliegue - Flag Resolvers

## Resumen de la Solución

Esta solución resuelve el problema R-925 implementando resolvers personalizados para el tipo `Flag` en GraphQL que manejan el caso cuando el campo `title` es `null` o `undefined`, proporcionando fallbacks apropiados.

## 📋 Prerrequisitos

- Node.js 16+ instalado
- AWS CLI configurado
- Acceso al proyecto y permisos de deploy
- SST configurado en el proyecto

## 🔨 Paso 1: Build de la Función Lambda

```bash
cd apps/rte-gateway/src/resolvers/flag
chmod +x build.sh
./build.sh
```

Este comando:
- Instala las dependencias
- Compila el código TypeScript
- Genera el directorio `dist/` con el código compilado

## 🚀 Paso 2: Deploy de la Función Lambda

### Opción A: Deploy Manual (AWS Lambda)
```bash
chmod +x deploy.sh
./deploy.sh
```

Luego sube el archivo `flag-resolvers.zip` a AWS Lambda.

### Opción B: Deploy Completo con SST (Recomendado)
```bash
cd ../../../stacks/rte-gateway
npm run deploy
```

## 🔧 Paso 3: Verificación del Despliegue

### Verificar en AWS Console
1. **Lambda**: Verificar que la función `flag-resolvers` esté desplegada
2. **AppSync**: Verificar que los resolvers `Flag.title` y `Flag.description` estén configurados
3. **CloudWatch**: Verificar logs de la función Lambda

### Verificar Funcionamiento
1. **Probar con gastos antiguos**: Verificar que se puedan visualizar gastos con flags sin título
2. **Verificar fallbacks**: Confirmar que se muestren títulos por defecto apropiados
3. **Probar gastos normales**: Verificar que los gastos con flags válidos sigan funcionando

## 🧪 Paso 4: Testing

```bash
cd apps/rte-gateway/src/resolvers/flag
npm run test
```

O ejecutar manualmente:
```bash
npx ts-node test.ts
```

## 📊 Monitoreo Post-Deploy

### Métricas a Monitorear
- **Error Rate**: Verificar que no haya más errores GraphQL por flags sin título
- **Latencia**: Verificar que la función Lambda no agregue latencia significativa
- **Logs**: Revisar logs de CloudWatch para casos edge

### Alertas Recomendadas
- Error rate > 1% en resolvers de Flag
- Latencia > 100ms en resolvers de Flag
- Errores de timeout en la función Lambda

## 🔍 Troubleshooting

### Problema: Resolvers no se ejecutan
**Síntoma**: Los gastos siguen fallando con el mismo error
**Solución**: Verificar que los resolvers estén configurados correctamente en AppSync

### Problema: Función Lambda falla
**Síntoma**: Errores en CloudWatch logs
**Solución**: Verificar que el código esté compilado correctamente y las dependencias estén incluidas

### Problema: Fallbacks no funcionan
**Síntoma**: Se muestran mensajes genéricos en lugar de descripciones
**Solución**: Verificar que la lógica de fallback esté implementada correctamente

## 📈 Mejoras Futuras

### Opcionales
1. **Internacionalización**: Soporte para múltiples idiomas en los mensajes de fallback
2. **Configuración**: Hacer los mensajes de fallback configurables por organización
3. **Métricas**: Agregar métricas personalizadas para casos de fallback
4. **Cache**: Implementar cache para mejorar performance

### Críticas
1. **Logging**: Mejorar logging para debugging
2. **Error Handling**: Manejo más robusto de errores
3. **Testing**: Agregar tests de integración

## 📞 Soporte

Si encuentras problemas durante el despliegue:

1. Revisar logs de CloudWatch
2. Verificar configuración de AppSync
3. Confirmar que la función Lambda esté desplegada correctamente
4. Contactar al equipo de DevOps si es necesario

## ✅ Checklist de Despliegue

- [ ] Build exitoso de la función Lambda
- [ ] Función Lambda desplegada en AWS
- [ ] Resolvers configurados en AppSync
- [ ] Templates VTL configurados
- [ ] Testing local exitoso
- [ ] Verificación en ambiente de staging
- [ ] Monitoreo post-deploy configurado
- [ ] Documentación actualizada
- [ ] Equipo notificado del cambio

---

**Nota**: Esta solución es compatible hacia atrás y no debería afectar el funcionamiento de gastos existentes con flags válidos.

