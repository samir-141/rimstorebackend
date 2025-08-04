// backend/test-connection.js
require('dotenv').config();
const { Pool } = require('pg');

console.log('🔄 Probando conexión a Supabase...\n');

// Mostrar configuración (sin mostrar password completo)
console.log('📋 Configuración de conexión:');
console.log(`   Host: ${process.env.DB_HOST}`);
console.log(`   Port: ${process.env.DB_PORT}`);
console.log(`   Database: ${process.env.DB_NAME}`);
console.log(`   User: ${process.env.DB_USER}`);
console.log(`   Password: ${process.env.DB_PASSWORD ? process.env.DB_PASSWORD.substring(0, 3) + '***' : 'NO DEFINIDO'}`);
console.log();

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT || 5432,
    ssl: {
        rejectUnauthorized: false
    }
});

async function testConnection() {
    try {
        console.log('🔌 Intentando conectar...');
        const client = await pool.connect();
        
        console.log('✅ Conexión exitosa!');
        
        // Probar una consulta simple
        console.log('🧪 Ejecutando consulta de prueba...');
        const result = await client.query('SELECT NOW() as current_time, version() as db_version');
        
        console.log('✅ Consulta exitosa!');
        console.log(`   Tiempo actual: ${result.rows[0].current_time}`);
        console.log(`   Versión DB: ${result.rows[0].db_version.split(' ')[0]}`);
        
        // Verificar si existen nuestras tablas
        console.log('\n🗄️  Verificando tablas...');
        const tablesResult = await client.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name IN ('productos', 'clientes', 'alquileres')
        `);
        
        const existingTables = tablesResult.rows.map(row => row.table_name);
        
        ['productos', 'clientes', 'alquileres'].forEach(tableName => {
            const exists = existingTables.includes(tableName);
            console.log(`   ${exists ? '✅' : '❌'} Tabla "${tableName}"`);
        });
        
        if (existingTables.length === 0) {
            console.log('\n⚠️  No se encontraron las tablas del proyecto.');
            console.log('💡 Ejecuta el schema SQL en el editor SQL de Supabase.');
        }
        
        client.release();
        console.log('\n🎉 ¡Conexión completamente funcional!');
        
    } catch (error) {
        console.error('\n❌ Error de conexión:');
        console.error(`   Tipo: ${error.code || 'UNKNOWN'}`);
        console.error(`   Mensaje: ${error.message}`);
        
        if (error.code === 'ENOTFOUND') {
            console.log('\n💡 Soluciones posibles:');
            console.log('   1. Verifica que DB_HOST sea correcto (sin https://)');
            console.log('   2. Ejemplo: db.ywlivvvtjjunypucjpjr.supabase.co');
        } else if (error.code === '28P01') {
            console.log('\n💡 Error de autenticación:');
            console.log('   1. Verifica DB_USER y DB_PASSWORD');
            console.log('   2. Asegúrate de que la contraseña sea correcta');
        }
    } finally {
        await pool.end();
        process.exit();
    }
}

testConnection();