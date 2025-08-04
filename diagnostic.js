// backend/debug-connection.js
require('dotenv').config();
const { Pool } = require('pg');

console.log('🐛 DEBUG: Verificando conexión y datos...\n');

// Mostrar configuración (sin password completo)
console.log('📋 Configuración actual:');
console.log(`   HOST: ${process.env.DB_HOST}`);
console.log(`   PORT: ${process.env.DB_PORT}`);
console.log(`   DATABASE: ${process.env.DB_NAME}`);
console.log(`   USER: ${process.env.DB_USER}`);
console.log(`   PASSWORD: ${process.env.DB_PASSWORD ? process.env.DB_PASSWORD.substring(0, 3) + '***' : 'NO DEFINIDO'}`);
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

async function debugConnection() {
    try {
        console.log('🔌 PASO 1: Probando conexión básica...');
        const client = await pool.connect();
        console.log('✅ Conexión exitosa!');

        console.log('\n🧪 PASO 2: Verificando versión de la base de datos...');
        const versionResult = await client.query('SELECT version()');
        console.log(`✅ PostgreSQL: ${versionResult.rows[0].version.split(' ')[1]}`);

        console.log('\n📋 PASO 3: Verificando que las tablas existen...');
        const tablesResult = await client.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name IN ('productos', 'clientes', 'alquileres')
            ORDER BY table_name
        `);
        
        const existingTables = tablesResult.rows.map(row => row.table_name);
        console.log(`✅ Tablas encontradas: ${existingTables.join(', ')}`);
        
        if (existingTables.length === 0) {
            console.log('❌ NO SE ENCONTRARON TABLAS!');
            console.log('💡 Debes ejecutar el schema SQL en Supabase.');
            client.release();
            return;
        }

        console.log('\n📊 PASO 4: Contando registros en cada tabla...');
        
        // Contar productos
        const productCount = await client.query('SELECT COUNT(*) FROM productos');
        console.log(`   productos: ${productCount.rows[0].count} registros`);
        
        // Contar clientes
        const clientCount = await client.query('SELECT COUNT(*) FROM clientes');
        console.log(`   clientes: ${clientCount.rows[0].count} registros`);
        
        // Contar alquileres
        const rentalCount = await client.query('SELECT COUNT(*) FROM alquileres');
        console.log(`   alquileres: ${rentalCount.rows[0].count} registros`);

        console.log('\n📦 PASO 5: Mostrando datos de productos...');
        const productData = await client.query('SELECT * FROM productos LIMIT 5');
        
        if (productData.rows.length === 0) {
            console.log('❌ NO HAY PRODUCTOS EN LA BASE DE DATOS');
            console.log('💡 Necesitas crear productos primero.');
        } else {
            console.log('✅ Productos encontrados:');
            productData.rows.forEach((product, index) => {
                console.log(`   ${index + 1}. ${product.nombre} (ID: ${product.id})`);
                console.log(`      Email: ${product.email_producto}`);
                console.log(`      Usuarios: ${product.usuarios_actuales}/${product.max_usuarios}`);
                console.log(`      Precio: $${product.precio_alquiler}`);
                console.log();
            });
        }

        console.log('\n🔍 PASO 6: Probando la consulta exacta de la API...');
        const apiQuery = `
            SELECT 
                p.*,
                COALESCE(ingresos.total_ingresos, 0) as total_ingresos,
                COALESCE(alquileres_activos.total_activos, 0) as alquileres_activos
            FROM productos p
            LEFT JOIN (
                SELECT 
                    producto_id, 
                    SUM(precio_pagado) as total_ingresos
                FROM alquileres 
                GROUP BY producto_id
            ) ingresos ON p.id = ingresos.producto_id
            LEFT JOIN (
                SELECT 
                    producto_id, 
                    COUNT(*) as total_activos
                FROM alquileres 
                WHERE estado = 'activo'
                GROUP BY producto_id
            ) alquileres_activos ON p.id = alquileres_activos.producto_id
            ORDER BY p.fecha_creacion DESC
        `;
        
        const apiResult = await client.query(apiQuery);
        console.log(`✅ Consulta API devuelve: ${apiResult.rows.length} productos`);
        
        if (apiResult.rows.length > 0) {
            console.log('📊 Primer producto con estadísticas:');
            const firstProduct = apiResult.rows[0];
            console.log(`   Nombre: ${firstProduct.nombre}`);
            console.log(`   Ingresos totales: $${firstProduct.total_ingresos}`);
            console.log(`   Alquileres activos: ${firstProduct.alquileres_activos}`);
        }

        client.release();
        console.log('\n🎉 ¡Debug completado exitosamente!');
        
    } catch (error) {
        console.error('\n❌ ERROR durante el debug:');
        console.error(`   Código: ${error.code}`);
        console.error(`   Mensaje: ${error.message}`);
        
        if (error.code === 'ENOTFOUND') {
            console.log('\n💡 El host de la base de datos no es correcto.');
            console.log('   Verifica DB_HOST en tu .env');
        } else if (error.code === '28P01') {
            console.log('\n💡 Error de autenticación.');
            console.log('   Verifica DB_USER y DB_PASSWORD en tu .env');
        }
    } finally {
        await pool.end();
        process.exit();
    }
}

debugConnection();