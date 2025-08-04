// backend/src/routes/rentals.js
const express = require('express');
const router = express.Router();
const db = require('../config/database');

// Obtener todos los alquileres
router.get('/', async (req, res) => {
    try {
        console.log('🤝 Obteniendo todos los alquileres...');
        
        const result = await db.query(`
            SELECT 
                a.id,
                a.fecha_inicio,
                a.fecha_fin,
                a.estado,
                a.precio_pagado,
                p.nombre as producto_nombre,
                p.email_producto,
                p.password_producto,
                c.nombre as cliente_nombre,
                c.telefono as cliente_telefono,
                CASE 
                    WHEN a.fecha_fin < CURRENT_DATE AND a.estado = 'activo' THEN true
                    ELSE false
                END as vencido_pendiente
            FROM alquileres a
            JOIN productos p ON a.producto_id = p.id
            JOIN clientes c ON a.cliente_id = c.id
            ORDER BY a.fecha_inicio DESC
        `);
        
        console.log(`✅ ${result.rows.length} alquileres encontrados`);
        
        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length
        });
    } catch (error) {
        console.error('❌ Error obteniendo alquileres:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo alquileres',
            error: error.message
        });
    }
});

// Obtener estadísticas de alquileres
router.get('/stats', async (req, res) => {
    try {
        console.log('📊 Obteniendo estadísticas de alquileres...');
        
        const stats = await db.query(`
            SELECT 
                COUNT(*) as total_alquileres,
                COUNT(CASE WHEN estado = 'activo' THEN 1 END) as activos,
                COUNT(CASE WHEN estado = 'vencido' THEN 1 END) as vencidos,
                COUNT(CASE WHEN estado = 'cancelado' THEN 1 END) as cancelados,
                COALESCE(SUM(precio_pagado), 0) as ingresos_totales,
                COALESCE(AVG(precio_pagado), 0) as precio_promedio
            FROM alquileres
        `);
        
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

// Obtener alquileres vencidos
router.get('/expired', async (req, res) => {
    try {
        console.log('⏰ Obteniendo alquileres vencidos...');
        
        const result = await db.query(`
            SELECT 
                a.id,
                a.fecha_inicio,
                a.fecha_fin,
                a.estado,
                a.precio_pagado,
                p.nombre as producto_nombre,
                c.nombre as cliente_nombre,
                c.telefono as cliente_telefono,
                CURRENT_DATE - a.fecha_fin as dias_vencido
            FROM alquileres a
            JOIN productos p ON a.producto_id = p.id
            JOIN clientes c ON a.cliente_id = c.id
            WHERE a.fecha_fin < CURRENT_DATE 
            AND a.estado IN ('activo', 'vencido')
            ORDER BY a.fecha_fin ASC
        `);
        
        console.log(`✅ ${result.rows.length} alquileres vencidos encontrados`);
        
        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length
        });
    } catch (error) {
        console.error('❌ Error obteniendo alquileres vencidos:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo alquileres vencidos',
            error: error.message
        });
    }
});

// Obtener alquiler por ID
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        console.log(`🔍 Buscando alquiler ID: ${id}`);
        
        const result = await db.query(`
            SELECT 
                a.*,
                p.nombre as producto_nombre,
                p.email_producto,
                p.password_producto,
                c.nombre as cliente_nombre,
                c.telefono as cliente_telefono
            FROM alquileres a
            JOIN productos p ON a.producto_id = p.id
            JOIN clientes c ON a.cliente_id = c.id
            WHERE a.id = $1
        `, [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Alquiler no encontrado'
            });
        }
        
        console.log(`✅ Alquiler encontrado para producto: ${result.rows[0].producto_nombre}`);
        
        res.json({
            success: true,
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error obteniendo alquiler:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo alquiler',
            error: error.message
        });
    }
});

// Crear nuevo alquiler
router.post('/', async (req, res) => {
    const client = await db.getClient();
    
    try {
        await client.query('BEGIN');
        
        const {
            producto_id,
            cliente_id,
            fecha_inicio,
            fecha_fin,
            precio_pagado
        } = req.body;
        
        console.log('➕ Creando nuevo alquiler:', { producto_id, cliente_id, fecha_inicio, fecha_fin });
        
        // Validaciones
        if (!producto_id || !cliente_id || !fecha_inicio || !fecha_fin || !precio_pagado) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: 'Todos los campos son requeridos'
            });
        }
        
        // Verificar que el producto existe y tiene espacio disponible
        const productCheck = await client.query(`
            SELECT id, nombre, max_usuarios, usuarios_actuales, estado
            FROM productos 
            WHERE id = $1
        `, [producto_id]);
        
        if (productCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                success: false,
                message: 'Producto no encontrado'
            });
        }
        
        const product = productCheck.rows[0];
        
        if (product.usuarios_actuales >= product.max_usuarios) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: `El producto ${product.nombre} no tiene espacios disponibles`
            });
        }
        
        // Verificar que el cliente existe y está activo
        const clientCheck = await client.query(`
            SELECT id, nombre, estado 
            FROM clientes 
            WHERE id = $1
        `, [cliente_id]);
        
        if (clientCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                success: false,
                message: 'Cliente no encontrado'
            });
        }
        
        if (clientCheck.rows[0].estado !== 'activo') {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: 'El cliente no está activo'
            });
        }
        
        // Validar fechas
        const startDate = new Date(fecha_inicio);
        const endDate = new Date(fecha_fin);
        
        if (endDate <= startDate) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: 'La fecha de fin debe ser posterior a la fecha de inicio'
            });
        }
        
        // Crear el alquiler
        const result = await client.query(`
            INSERT INTO alquileres (
                producto_id, 
                cliente_id, 
                fecha_inicio, 
                fecha_fin, 
                precio_pagado
            ) VALUES ($1, $2, $3, $4, $5)
            RETURNING *
        `, [producto_id, cliente_id, fecha_inicio, fecha_fin, precio_pagado]);
        
        // Actualizar usuarios_actuales del producto
        await client.query(`
            UPDATE productos 
            SET usuarios_actuales = usuarios_actuales + 1,
                estado = CASE 
                    WHEN usuarios_actuales + 1 >= max_usuarios THEN 'lleno'
                    ELSE 'disponible'
                END
            WHERE id = $1
        `, [producto_id]);
        
        await client.query('COMMIT');
        
        console.log(`✅ Alquiler creado exitosamente para producto: ${product.nombre}`);
        
        res.status(201).json({
            success: true,
            message: 'Alquiler creado exitosamente',
            data: result.rows[0]
        });
        
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('❌ Error creando alquiler:', error);
        res.status(500).json({
            success: false,
            message: 'Error creando alquiler',
            error: error.message
        });
    } finally {
        client.release();
    }
});

// Actualizar alquiler
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { fecha_inicio, fecha_fin, precio_pagado } = req.body;
        
        console.log(`📝 Actualizando alquiler ID: ${id}`);
        
        // Verificar que el alquiler existe
        const existingRental = await db.query('SELECT * FROM alquileres WHERE id = $1', [id]);
        if (existingRental.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Alquiler no encontrado'
            });
        }
        
        // Validar fechas si se proporcionan
        if (fecha_inicio && fecha_fin) {
            const startDate = new Date(fecha_inicio);
            const endDate = new Date(fecha_fin);
            
            if (endDate <= startDate) {
                return res.status(400).json({
                    success: false,
                    message: 'La fecha de fin debe ser posterior a la fecha de inicio'
                });
            }
        }
        
        const result = await db.query(`
            UPDATE alquileres 
            SET 
                fecha_inicio = COALESCE($1, fecha_inicio),
                fecha_fin = COALESCE($2, fecha_fin),
                precio_pagado = COALESCE($3, precio_pagado)
            WHERE id = $4
            RETURNING *
        `, [fecha_inicio, fecha_fin, precio_pagado, id]);
        
        console.log(`✅ Alquiler actualizado exitosamente`);
        
        res.json({
            success: true,
            message: 'Alquiler actualizado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error actualizando alquiler:', error);
        res.status(500).json({
            success: false,
            message: 'Error actualizando alquiler',
            error: error.message
        });
    }
});

// Cancelar alquiler
router.patch('/:id/cancel', async (req, res) => {
    const client = await db.getClient();
    
    try {
        await client.query('BEGIN');
        
        const { id } = req.params;
        
        console.log(`❌ Cancelando alquiler ID: ${id}`);
        
        // Verificar que el alquiler existe y está activo
        const rentalCheck = await client.query(`
            SELECT a.*, p.nombre as producto_nombre 
            FROM alquileres a
            JOIN productos p ON a.producto_id = p.id
            WHERE a.id = $1
        `, [id]);
        
        if (rentalCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                success: false,
                message: 'Alquiler no encontrado'
            });
        }
        
        const rental = rentalCheck.rows[0];
        
        if (rental.estado === 'cancelado') {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: 'El alquiler ya está cancelado'
            });
        }
        
        // Cancelar el alquiler
        const result = await client.query(`
            UPDATE alquileres 
            SET estado = 'cancelado'
            WHERE id = $1
            RETURNING *
        `, [id]);
        
        // Decrementar usuarios_actuales del producto
        await client.query(`
            UPDATE productos 
            SET usuarios_actuales = usuarios_actuales - 1,
                estado = CASE 
                    WHEN usuarios_actuales - 1 < max_usuarios THEN 'disponible'
                    ELSE estado
                END
            WHERE id = $1
        `, [rental.producto_id]);
        
        await client.query('COMMIT');
        
        console.log(`✅ Alquiler cancelado para producto: ${rental.producto_nombre}`);
        
        res.json({
            success: true,
            message: 'Alquiler cancelado exitosamente',
            data: result.rows[0]
        });
        
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('❌ Error cancelando alquiler:', error);
        res.status(500).json({
            success: false,
            message: 'Error cancelando alquiler',
            error: error.message
        });
    } finally {
        client.release();
    }
});

// Marcar alquileres vencidos
router.patch('/mark-expired', async (req, res) => {
    try {
        console.log('⏰ Marcando alquileres vencidos...');
        
        const result = await db.query(`
            UPDATE alquileres 
            SET estado = 'vencido'
            WHERE fecha_fin < CURRENT_DATE 
            AND estado = 'activo'
            RETURNING *
        `);
        
        console.log(`✅ ${result.rows.length} alquileres marcados como vencidos`);
        
        res.json({
            success: true,
            message: `${result.rows.length} alquileres marcados como vencidos`,
            data: result.rows
        });
    } catch (error) {
        console.error('❌ Error marcando alquileres vencidos:', error);
        res.status(500).json({
            success: false,
            message: 'Error marcando alquileres vencidos',
            error: error.message
        });
    }
});

module.exports = router;