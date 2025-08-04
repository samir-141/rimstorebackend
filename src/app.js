// backend/src/app.js
const express = require('express');

const cors = require('cors');
const dotenv = require('dotenv');
// Configurar variables de entorno primero
dotenv.config();

const app = express();

// Middlewares básicos primero
app.use(cors({
  origin: '*'
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Middleware de logging
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
});

// Ruta de prueba (debe ir antes que las otras rutas)
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'Gestor de Productos API funcionando correctamente',
        timestamp: new Date().toISOString()
    });
});

// Importar y usar rutas después de configurar middlewares
try {
    const productRoutes = require('./routes/products');
    const clientRoutes = require('./routes/clients');
    const rentalRoutes = require('./routes/rentals');
    const dashboardRoutes = require('./routes/dashboard');

    // Rutas principales
    app.use('/api/products', productRoutes);
    app.use('/api/clients', clientRoutes);
    app.use('/api/rentals', rentalRoutes);
    app.use('/api/dashboard', dashboardRoutes);
    
} catch (error) {
    console.error('Error cargando rutas:', error.message);
    console.log('Continuando sin algunas rutas...');
}

// Middleware de manejo de errores
app.use((err, req, res, next) => {
    console.error('Error:', err);
    
    if (err.type === 'validation') {
        return res.status(400).json({
            error: 'Error de validación',
            details: err.message
        });
    }
    
    if (err.type === 'database') {
        return res.status(500).json({
            error: 'Error de base de datos',
            details: process.env.NODE_ENV === 'development' ? err.message : 'Error interno'
        });
    }
    
    res.status(500).json({
        error: 'Error interno del servidor',
        details: process.env.NODE_ENV === 'development' ? err.message : 'Error interno'
    });
});

// Middleware para rutas no encontradas
app.use((req, res) => {
    res.status(404).json({
        error: 'Ruta no encontrada',
        message: `La ruta ${req.originalUrl} no existe`
    });
});

module.exports = app;