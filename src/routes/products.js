// backend/src/routes/products.js
const express = require('express');
const router = express.Router();
const db = require('../config/database');

// Obtener todos los productos
router.get('/', async (req, res) => {
    try {
        console.log('📦 Obteniendo todos los productos...');
        
        const result = await db.query(`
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
        `);
        
        console.log(`✅ ${result.rows.length} productos encontrados`);
        
        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length
        });
    } catch (error) {
        console.error('❌ Error obteniendo productos:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo productos',
            error: error.message
        });
    }
});

// Obtener producto por ID
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        console.log(`🔍 Buscando producto ID: ${id}`);
        
        const result = await db.query(`
            SELECT * FROM productos WHERE id = $1
        `, [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Producto no encontrado'
            });
        }
        
        console.log(`✅ Producto encontrado: ${result.rows[0].nombre}`);
        
        res.json({
            success: true,
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error obteniendo producto:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo producto',
            error: error.message
        });
    }
});

// Obtener estadísticas del producto
router.get('/:id/stats', async (req, res) => {
    try {
        const { id } = req.params;
        console.log(`📊 Obteniendo estadísticas del producto ID: ${id}`);
        
        const stats = await db.query(`
            SELECT 
                p.nombre,
                p.max_usuarios,
                p.usuarios_actuales,
                p.estado,
                p.precio_alquiler,
                COALESCE(SUM(a.precio_pagado), 0) as ingresos_totales,
                COUNT(CASE WHEN a.estado = 'activo' THEN 1 END) as alquileres_activos,
                COUNT(CASE WHEN a.estado = 'vencido' THEN 1 END) as alquileres_vencidos,
                COUNT(CASE WHEN a.estado = 'cancelado' THEN 1 END) as alquileres_cancelados
            FROM productos p
            LEFT JOIN alquileres a ON p.id = a.producto_id
            WHERE p.id = $1
            GROUP BY p.id, p.nombre, p.max_usuarios, p.usuarios_actuales, p.estado, p.precio_alquiler
        `, [id]);
        
        if (stats.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Producto no encontrado'
            });
        }
        
        res.json({
            success: true,
            data: stats.rows[0]
        });
    } catch (error) {
        console.error('❌ Error obteniendo estadísticas:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo estadísticas',
            error: error.message
        });
    }
});

// Crear nuevo producto
router.post('/', async (req, res) => {
    try {
        const {
            nombre,
            email_producto,
            password_producto,
            max_usuarios,
            precio_alquiler
        } = req.body;
        
        console.log('➕ Creando nuevo producto:', { nombre, max_usuarios, precio_alquiler });
        
        // Validaciones
        if (!nombre || !email_producto || !password_producto || !max_usuarios || !precio_alquiler) {
            return res.status(400).json({
                success: false,
                message: 'Todos los campos son requeridos'
            });
        }
        
        if (max_usuarios <= 0) {
            return res.status(400).json({
                success: false,
                message: 'El máximo de usuarios debe ser mayor a 0'
            });
        }
        
        if (precio_alquiler <= 0) {
            return res.status(400).json({
                success: false,
                message: 'El precio de alquiler debe ser mayor a 0'
            });
        }
        
        const result = await db.query(`
            INSERT INTO productos (
                nombre, 
                email_producto, 
                password_producto, 
                max_usuarios, 
                precio_alquiler
            ) VALUES ($1, $2, $3, $4, $5)
            RETURNING *
        `, [nombre, email_producto, password_producto, max_usuarios, precio_alquiler]);
        
        console.log(`✅ Producto creado exitosamente: ${result.rows[0].nombre}`);
        
        res.status(201).json({
            success: true,
            message: 'Producto creado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error creando producto:', error);
        res.status(500).json({
            success: false,
            message: 'Error creando producto',
            error: error.message
        });
    }
});

// Actualizar producto
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const {
            nombre,
            email_producto,
            password_producto,
            max_usuarios,
            precio_alquiler
        } = req.body;
        
        console.log(`📝 Actualizando producto ID: ${id}`);
        
        // Verificar que el producto existe
        const existingProduct = await db.query('SELECT * FROM productos WHERE id = $1', [id]);
        if (existingProduct.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Producto no encontrado'
            });
        }
        
        // Validar que max_usuarios no sea menor a usuarios_actuales
        if (max_usuarios < existingProduct.rows[0].usuarios_actuales) {
            return res.status(400).json({
                success: false,
                message: `No se puede reducir el máximo de usuarios por debajo de los usuarios actuales (${existingProduct.rows[0].usuarios_actuales})`
            });
        }
        
        const result = await db.query(`
            UPDATE productos 
            SET 
                nombre = $1,
                email_producto = $2,
                password_producto = $3,
                max_usuarios = $4,
                precio_alquiler = $5
            WHERE id = $6
            RETURNING *
        `, [nombre, email_producto, password_producto, max_usuarios, precio_alquiler, id]);
        
        console.log(`✅ Producto actualizado: ${result.rows[0].nombre}`);
        
        res.json({
            success: true,
            message: 'Producto actualizado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error actualizando producto:', error);
        res.status(500).json({
            success: false,
            message: 'Error actualizando producto',
            error: error.message
        });
    }
});

// Eliminar producto
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        
        console.log(`🗑️ Eliminando producto ID: ${id}`);
        
        // Verificar que no tenga alquileres activos
        const activeRentals = await db.query(`
            SELECT COUNT(*) as count 
            FROM alquileres 
            WHERE producto_id = $1 AND estado = 'activo'
        `, [id]);
        
        if (parseInt(activeRentals.rows[0].count) > 0) {
            return res.status(400).json({
                success: false,
                message: 'No se puede eliminar un producto con alquileres activos'
            });
        }
        
        const result = await db.query('DELETE FROM productos WHERE id = $1 RETURNING *', [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Producto no encontrado'
            });
        }
        
        console.log(`✅ Producto eliminado: ${result.rows[0].nombre}`);
        
        res.json({
            success: true,
            message: 'Producto eliminado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error eliminando producto:', error);
        res.status(500).json({
            success: false,
            message: 'Error eliminando producto',
            error: error.message
        });
    }
});

module.exports = router;