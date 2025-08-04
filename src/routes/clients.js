// backend/src/routes/clients.js
const express = require('express');
const router = express.Router();
const db = require('../config/database');

// Obtener todos los clientes
router.get('/', async (req, res) => {
    try {
        console.log('👥 Obteniendo todos los clientes...');
        
        const result = await db.query(`
            SELECT 
                c.*,
                COUNT(a.id) as total_alquileres,
                COUNT(CASE WHEN a.estado = 'activo' THEN 1 END) as alquileres_activos,
                COALESCE(SUM(a.precio_pagado), 0) as total_pagado
            FROM clientes c
            LEFT JOIN alquileres a ON c.id = a.cliente_id
            GROUP BY c.id, c.nombre, c.telefono, c.fecha_registro, c.estado
            ORDER BY c.fecha_registro DESC
        `);
        
        console.log(`✅ ${result.rows.length} clientes encontrados`);
        
        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length
        });
    } catch (error) {
        console.error('❌ Error obteniendo clientes:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo clientes',
            error: error.message
        });
    }
});

// Obtener cliente por ID
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        console.log(`🔍 Buscando cliente ID: ${id}`);
        
        const result = await db.query(`
            SELECT 
                c.*,
                COUNT(a.id) as total_alquileres,
                COUNT(CASE WHEN a.estado = 'activo' THEN 1 END) as alquileres_activos,
                COALESCE(SUM(a.precio_pagado), 0) as total_pagado
            FROM clientes c
            LEFT JOIN alquileres a ON c.id = a.cliente_id
            WHERE c.id = $1
            GROUP BY c.id, c.nombre, c.telefono, c.fecha_registro, c.estado
        `, [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Cliente no encontrado'
            });
        }
        
        console.log(`✅ Cliente encontrado: ${result.rows[0].nombre}`);
        
        res.json({
            success: true,
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error obteniendo cliente:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo cliente',
            error: error.message
        });
    }
});

// Obtener historial de alquileres del cliente
router.get('/:id/rentals', async (req, res) => {
    try {
        const { id } = req.params;
        console.log(`📋 Obteniendo alquileres del cliente ID: ${id}`);
        
        const result = await db.query(`
            SELECT 
                a.*,
                p.nombre as producto_nombre,
                p.email_producto,
                p.password_producto,
                CASE 
                    WHEN a.fecha_fin < CURRENT_DATE AND a.estado = 'activo' THEN true
                    ELSE false
                END as vencido_pendiente
            FROM alquileres a
            JOIN productos p ON a.producto_id = p.id
            WHERE a.cliente_id = $1
            ORDER BY a.fecha_inicio DESC
        `, [id]);
        
        console.log(`✅ ${result.rows.length} alquileres encontrados para el cliente`);
        
        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length
        });
    } catch (error) {
        console.error('❌ Error obteniendo alquileres del cliente:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo alquileres del cliente',
            error: error.message
        });
    }
});

// Crear nuevo cliente
router.post('/', async (req, res) => {
    try {
        const { nombre, telefono } = req.body;
        
        console.log('➕ Creando nuevo cliente:', { nombre, telefono });
        
        // Validaciones
        if (!nombre || !telefono) {
            return res.status(400).json({
                success: false,
                message: 'Nombre y teléfono son requeridos'
            });
        }
        
        // Verificar que el teléfono no exista
        const existingClient = await db.query(
            'SELECT id FROM clientes WHERE telefono = $1',
            [telefono]
        );
        
        if (existingClient.rows.length > 0) {
            return res.status(400).json({
                success: false,
                message: 'Ya existe un cliente con este teléfono'
            });
        }
        
        const result = await db.query(`
            INSERT INTO clientes (nombre, telefono)
            VALUES ($1, $2)
            RETURNING *
        `, [nombre, telefono]);
        
        console.log(`✅ Cliente creado exitosamente: ${result.rows[0].nombre}`);
        
        res.status(201).json({
            success: true,
            message: 'Cliente creado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error creando cliente:', error);
        res.status(500).json({
            success: false,
            message: 'Error creando cliente',
            error: error.message
        });
    }
});

// Actualizar cliente
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { nombre, telefono, estado } = req.body;
        
        console.log(`📝 Actualizando cliente ID: ${id}`);
        
        // Verificar que el cliente existe
        const existingClient = await db.query('SELECT * FROM clientes WHERE id = $1', [id]);
        if (existingClient.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Cliente no encontrado'
            });
        }
        
        // Verificar que el teléfono no exista en otro cliente
        if (telefono) {
            const duplicatePhone = await db.query(
                'SELECT id FROM clientes WHERE telefono = $1 AND id != $2',
                [telefono, id]
            );
            
            if (duplicatePhone.rows.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Ya existe otro cliente con este teléfono'
                });
            }
        }
        
        const result = await db.query(`
            UPDATE clientes 
            SET 
                nombre = $1,
                telefono = $2,
                estado = $3
            WHERE id = $4
            RETURNING *
        `, [nombre, telefono, estado || existingClient.rows[0].estado, id]);
        
        console.log(`✅ Cliente actualizado: ${result.rows[0].nombre}`);
        
        res.json({
            success: true,
            message: 'Cliente actualizado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error actualizando cliente:', error);
        res.status(500).json({
            success: false,
            message: 'Error actualizando cliente',
            error: error.message
        });
    }
});

// Cambiar estado del cliente
router.patch('/:id/toggle-status', async (req, res) => {
    try {
        const { id } = req.params;
        console.log(`🔄 Cambiando estado del cliente ID: ${id}`);
        
        const result = await db.query(`
            UPDATE clientes 
            SET estado = CASE 
                WHEN estado = 'activo' THEN 'inactivo'
                ELSE 'activo'
            END
            WHERE id = $1
            RETURNING *
        `, [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Cliente no encontrado'
            });
        }
        
        console.log(`✅ Estado cambiado: ${result.rows[0].estado}`);
        
        res.json({
            success: true,
            message: `Cliente ${result.rows[0].estado === 'activo' ? 'activado' : 'desactivado'} exitosamente`,
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error cambiando estado:', error);
        res.status(500).json({
            success: false,
            message: 'Error cambiando estado del cliente',
            error: error.message
        });
    }
});

// Eliminar cliente
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        
        console.log(`🗑️ Eliminando cliente ID: ${id}`);
        
        // Verificar que no tenga alquileres activos
        const activeRentals = await db.query(`
            SELECT COUNT(*) as count 
            FROM alquileres 
            WHERE cliente_id = $1 AND estado = 'activo'
        `, [id]);
        
        if (parseInt(activeRentals.rows[0].count) > 0) {
            return res.status(400).json({
                success: false,
                message: 'No se puede eliminar un cliente con alquileres activos'
            });
        }
        
        const result = await db.query('DELETE FROM clientes WHERE id = $1 RETURNING *', [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Cliente no encontrado'
            });
        }
        
        console.log(`✅ Cliente eliminado: ${result.rows[0].nombre}`);
        
        res.json({
            success: true,
            message: 'Cliente eliminado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        console.error('❌ Error eliminando cliente:', error);
        res.status(500).json({
            success: false,
            message: 'Error eliminando cliente',
            error: error.message
        });
    }
});

module.exports = router;