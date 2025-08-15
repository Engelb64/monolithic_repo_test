#!/bin/bash

echo "🚀 Desplegando Flag Resolvers..."

# Verificar que estamos en el directorio correcto
if [ ! -f "package.json" ]; then
    echo "❌ Error: No se encontró package.json. Ejecuta este script desde el directorio flag/"
    exit 1
fi

# Verificar que el build existe
if [ ! -d "dist" ]; then
    echo "❌ Error: No se encontró el directorio dist/. Ejecuta build.sh primero."
    exit 1
fi

# Crear archivo ZIP para Lambda
echo "📦 Creando archivo ZIP para Lambda..."
cd dist
zip -r ../flag-resolvers.zip .
cd ..

# Verificar que el ZIP se creó correctamente
if [ -f "flag-resolvers.zip" ]; then
    echo "✅ Archivo ZIP creado: flag-resolvers.zip"
    echo "📊 Tamaño: $(du -h flag-resolvers.zip | cut -f1)"
else
    echo "❌ Error al crear el archivo ZIP"
    exit 1
fi

echo "🎯 Deploy preparado. Sube flag-resolvers.zip a AWS Lambda."
echo "💡 También puedes usar el comando de SST para deploy completo:"
echo "   cd ../../../stacks/rte-gateway && npm run deploy"

