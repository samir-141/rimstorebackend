// backend/src/config/database.js
const { Pool } = require('pg');
require('dotenv').config();

console.log('🔧 Configurando conexión a la base de datos...');

// Configuración de la conexión a PostgreSQL (Supabase)
const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT || 5432,
    ssl: {
        rejectUnauthorized: false // Necesario para Supabase
    }
});

// Función para ejecutar consultas
const query = async (text, params) => {
    const start = Date.now();
    try {
        console.log('📊 Ejecutando consulta:', text.substring(0, 50) + '...');
        const res = await pool.query(text, params);
        const duration = Date.now() - start;
        console.log('✅ Consulta exitosa:', { duration: `${duration}ms`, rows: res.rowCount });
        return res;
    } catch (error) {
        console.error('❌ Error en consulta:', error.message);
        throw {
            type: 'database',
            message: error.message,
            detail: error.detail,
            code: error.code
        };
    }
};

// Función para obtener un cliente de la pool
const getClient = async () => {
    try {
        const client = await pool.connect();
        console.log('🔌 Cliente de base de datos obtenido');
        return client;
    } catch (error) {
        console.error('❌ Error al obtener cliente de la pool:', error);
        throw {
            type: 'database',
            message: 'No se pudo conectar a la base de datos'
        };
    }
};

// Función para verificar la conexión
const checkConnection = async () => {
    try {
        console.log('🔍 Verificando conexión a la base de datos...');
        const result = await query('SELECT NOW() as current_time');
        console.log('✅ Conexión a la base de datos exitosa:', result.rows[0].current_time);
        
        // Verificar que las tablas existen
        const tablesResult = await query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name IN ('productos', 'clientes', 'alquileres')
        `);
        
        const existingTables = tablesResult.rows.map(row => row.table_name);
        console.log('📋 Tablas encontradas:', existingTables);
        
        if (existingTables.length < 3) {
            console.warn('⚠️  Faltan algunas tablas. Asegúrate de ejecutar el schema SQL.');
        }
        
        return true;
    } catch (error) {
        console.error('❌ Error de conexión a la base de datos:', error);
        return false;
    }
};

// Función para cerrar la pool (útil para testing)
const closePool = async () => {
    try {
        await pool.end();
        console.log('🔒 Pool de conexiones cerrada');
    } catch (error) {
        console.error('❌ Error al cerrar pool:', error);
    }
};

module.exports = {
    query,
    getClient,
    checkConnection,
    closePool,
    pool
};