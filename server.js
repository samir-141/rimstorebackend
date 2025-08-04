// backend/server.js
const app = require('./src/app');
const { checkConnection } = require('./src/config/database');

const PORT = process.env.PORT || 3000;

// Función para iniciar el servidor
const startServer = async () => {
    try {
        // Verificar conexión a la base de datos
        console.log('🔄 Verificando conexión a la base de datos...');
        const dbConnected = await checkConnection();
        
        if (!dbConnected) {
            console.error('❌ No se pudo conectar a la base de datos');
            process.exit(1);
        }
        
        // Iniciar el servidor
        app.listen(PORT, () => {
            console.log(`\n🚀 Servidor iniciado exitosamente`);
            console.log(`📍 URL: http://localhost:${PORT}`);
            console.log(`🔗 API Health Check: http://localhost:${PORT}/api/health`);
            console.log(`🗄️  Base de datos: Conectada`);
            console.log(`⏰ Timestamp: ${new Date().toISOString()}`);
            console.log(`\n📋 Endpoints disponibles:`);
            console.log(`   GET    /api/health`);
            console.log(`   GET    /api/products`);
            console.log(`   POST   /api/products`);
            console.log(`   PUT    /api/products/:id`);
            console.log(`   DELETE /api/products/:id`);
            console.log(`   GET    /api/clients`);
            console.log(`   POST   /api/clients`);
            console.log(`   PUT    /api/clients/:id`);
            console.log(`   DELETE /api/clients/:id`);
            console.log(`   GET    /api/rentals`);
            console.log(`   POST   /api/rentals`);
            console.log(`   PUT    /api/rentals/:id`);
            console.log(`   DELETE /api/rentals/:id`);
            console.log(`\n🛑 Para detener el servidor: Ctrl + C`);
        });
        
    } catch (error) {
        console.error('❌ Error al iniciar el servidor:', error);
        process.exit(1);
    }
};

// Manejo de señales para cierre graceful
process.on('SIGTERM', () => {
    console.log('\n🛑 Recibida señal SIGTERM, cerrando servidor...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('\n🛑 Recibida señal SIGINT, cerrando servidor...');
    process.exit(0);
});

// Manejo de errores no capturados
process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Unhandled Rejection en:', promise, 'razón:', reason);
    process.exit(1);
});

process.on('uncaughtException', (error) => {
    console.error('❌ Uncaught Exception:', error);
    process.exit(1);
});

// Iniciar el servidor
startServer();