// backend/src/routes/dashboard.js
const express = require('express');
const router = express.Router();
const db = require('../config/database');

// Obtener estadísticas generales del dashboard
router.get('/', async (req, res) => {
    try {
        console.log('📊 Obteniendo estadísticas del dashboard...');
        
        // Estadísticas de productos
        const productStats = await db.query(`
            SELECT 
                COUNT(*) as total_productos,
                COUNT(CASE WHEN estado = 'disponible' THEN 1 END) as productos_disponibles,
                COUNT(CASE WHEN estado = 'lleno' THEN 1 END) as productos_llenos,
                COALESCE(SUM(max_usuarios), 0) as capacidad_total,
                COALESCE(SUM(usuarios_actuales), 0) as ocupacion_actual
            FROM productos
        `);
        
        // Estadísticas de clientes
        const clientStats = await db.query(`
            SELECT 
                COUNT(*) as total_clientes,
                COUNT(CASE WHEN estado = 'activo' THEN 1 END) as clientes_activos,
                COUNT(CASE WHEN estado = 'inactivo' THEN 1 END) as clientes_inactivos
            FROM clientes
        `);
        
        // Estadísticas de alquileres
        const rentalStats = await db.query(`
            SELECT 
                COUNT(*) as total_alquileres,
                COUNT(CASE WHEN estado = 'activo' THEN 1 END) as alquileres_activos,
                COUNT(CASE WHEN estado = 'vencido' THEN 1 END) as alquileres_vencidos,
                COUNT(CASE WHEN estado = 'cancelado' THEN 1 END) as alquileres_cancelados,
                COALESCE(SUM(precio_pagado), 0) as ingresos_totales,
                COALESCE(AVG(precio_pagado), 0) as precio_promedio
            FROM alquileres
        `);
        
        // Alquileres vencidos pendientes
        const expiredRentals = await db.query(`
            SELECT COUNT(*) as alquileres_vencidos_pendientes
            FROM alquileres 
            WHERE fecha_fin < CURRENT_DATE 
            AND estado = 'activo'
        `);
        
        // Productos más rentables
        const topProducts = await db.query(`
            SELECT 
                p.id,
                p.nombre,
                p.usuarios_actuales,
                p.max_usuarios,
                p.estado,
                COALESCE(SUM(a.precio_pagado), 0) as ingresos_totales,
                COUNT(a.id) as total_alquileres
            FROM productos p
            LEFT JOIN alquileres a ON p.id = a.producto_id
            GROUP BY p.id, p.nombre, p.usuarios_actuales, p.max_usuarios, p.estado
            ORDER BY ingresos_totales DESC
            LIMIT 5
        `);
        
        // Clientes más activos
        const topClients = await db.query(`
            SELECT 
                c.id,
                c.nombre,
                c.telefono,
                c.estado,
                COUNT(a.id) as total_alquileres,
                COALESCE(SUM(a.precio_pagado), 0) as total_pagado
            FROM clientes c
            LEFT JOIN alquileres a ON c.id = a.cliente_id
            GROUP BY c.id, c.nombre, c.telefono, c.estado
            ORDER BY total_alquileres DESC
            LIMIT 5
        `);
        
        // Ingresos por mes (últimos 12 meses)
        const monthlyRevenue = await db.query(`
            SELECT 
                DATE_TRUNC('month', fecha_inicio) as mes,
                COUNT(*) as total_alquileres,
                COALESCE(SUM(precio_pagado), 0) as ingresos
            FROM alquileres
            WHERE fecha_inicio >= CURRENT_DATE - INTERVAL '12 months'
            GROUP BY DATE_TRUNC('month', fecha_inicio)
            ORDER BY mes DESC
        `);
        
        // Alertas importantes
        const alerts = [];
        
        // Productos llenos
        const fullProducts = await db.query(`
            SELECT nombre FROM productos WHERE estado = 'lleno'
        `);
        
        if (fullProducts.rows.length > 0) {
            alerts.push({
                type: 'warning',
                message: `${fullProducts.rows.length} producto(s) lleno(s): ${fullProducts.rows.map(p => p.nombre).join(', ')}`
            });
        }
        
        // Alquileres vencidos
        if (parseInt(expiredRentals.rows[0].alquileres_vencidos_pendientes) > 0) {
            alerts.push({
                type: 'danger',
                message: `${expiredRentals.rows[0].alquileres_vencidos_pendientes} alquiler(es) vencido(s) pendiente(s) de gestión`
            });
        }
        
        // Calcular ocupación promedio
        const capacidadTotal = parseInt(productStats.rows[0].capacidad_total);
        const ocupacionActual = parseInt(productStats.rows[0].ocupacion_actual);
        const ocupacionPromedio = capacidadTotal > 0 
            ? ((ocupacionActual / capacidadTotal) * 100).toFixed(1)
            : 0;
        
        // Compilar respuesta
        const dashboardData = {
            productos: productStats.rows[0],
            clientes: clientStats.rows[0],
            alquileres: rentalStats.rows[0],
            productos_top: topProducts.rows,
            clientes_top: topClients.rows,
            ingresos_mensuales: monthlyRevenue.rows,
            alertas: alerts,
            ocupacion_promedio: ocupacionPromedio
        };
        
        console.log('✅ Estadísticas del dashboard obtenidas exitosamente');
        
        res.json({
            success: true,
            data: dashboardData
        });
        
    } catch (error) {
        console.error('❌ Error obteniendo estadísticas del dashboard:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo estadísticas del dashboard',
            error: error.message
        });
    }
});

// Obtener resumen rápido para widgets
router.get('/quick-stats', async (req, res) => {
    try {
        console.log('⚡ Obteniendo estadísticas rápidas...');
        
        const quickStats = await db.query(`
            SELECT 
                (SELECT COUNT(*) FROM productos) as total_productos,
                (SELECT COUNT(*) FROM productos WHERE estado = 'disponible') as productos_disponibles,
                (SELECT COUNT(*) FROM clientes WHERE estado = 'activo') as clientes_activos,
                (SELECT COUNT(*) FROM alquileres WHERE estado = 'activo') as alquileres_activos,
                (SELECT COALESCE(SUM(precio_pagado), 0) FROM alquileres) as ingresos_totales,
                (SELECT COUNT(*) FROM alquileres WHERE fecha_fin < CURRENT_DATE AND estado = 'activo') as vencidos_pendientes
        `);
        
        console.log('✅ Estadísticas rápidas obtenidas');
        
        res.json({
            success: true,
            data: quickStats.rows[0]
        });
        
    } catch (error) {
        console.error('❌ Error obteniendo estadísticas rápidas:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo estadísticas rápidas',
            error: error.message
        });
    }
});

// Obtener actividad reciente
router.get('/recent-activity', async (req, res) => {
    try {
        const limit = req.query.limit || 10;
        
        console.log(`📋 Obteniendo actividad reciente (últimos ${limit})...`);
        
        const recentActivity = await db.query(`
            SELECT 
                'alquiler' as tipo,
                a.id,
                'Nuevo alquiler creado para ' || p.nombre || ' - Cliente: ' || c.nombre as descripcion,
                a.fecha_inicio as fecha
            FROM alquileres a
            JOIN productos p ON a.producto_id = p.id
            JOIN clientes c ON a.cliente_id = c.id
            WHERE a.fecha_inicio >= CURRENT_DATE - INTERVAL '30 days'
            
            UNION ALL
            
            SELECT 
                'cliente' as tipo,
                c.id,
                'Nuevo cliente registrado: ' || c.nombre as descripcion,
                c.fecha_registro as fecha
            FROM clientes c
            WHERE c.fecha_registro >= CURRENT_DATE - INTERVAL '30 days'
            
            UNION ALL
            
            SELECT 
                'producto' as tipo,
                p.id,
                'Nuevo producto creado: ' || p.nombre as descripcion,
                p.fecha_creacion as fecha
            FROM productos p
            WHERE p.fecha_creacion >= CURRENT_DATE - INTERVAL '30 days'
            
            ORDER BY fecha DESC
            LIMIT $1
        `, [limit]);
        
        console.log(`✅ ${recentActivity.rows.length} actividades recientes encontradas`);
        
        res.json({
            success: true,
            data: recentActivity.rows,
            count: recentActivity.rows.length
        });
        
    } catch (error) {
        console.error('❌ Error obteniendo actividad reciente:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo actividad reciente',
            error: error.message
        });
    }
});

module.exports = router;