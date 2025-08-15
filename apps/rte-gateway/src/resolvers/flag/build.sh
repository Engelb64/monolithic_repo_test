#!/bin/bash

echo "🔨 Construyendo Flag Resolvers..."

# Verificar que estamos en el directorio correcto
if [ ! -f "package.json" ]; then
    echo "❌ Error: No se encontró package.json. Ejecuta este script desde el directorio flag/"
    exit 1
fi

# Instalar dependencias
echo "📦 Instalando dependencias..."
npm install

# Compilar TypeScript
echo "⚡ Compilando TypeScript..."
npm run build

# Verificar que la compilación fue exitosa
if [ $? -eq 0 ]; then
    echo "✅ Compilación exitosa!"
    echo "📁 Archivos generados en dist/"
    ls -la dist/
else
    echo "❌ Error en la compilación"
    exit 1
fi

echo "🎯 Build completado. Listo para deploy."

