// backend/src/controllers/clientController.js
const db = require('../config/database');

// Obtener todos los clientes
const getAllClients = async (req, res, next) => {
    try {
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
        
        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length
        });
    } catch (error) {
        next(error);
    }
};

// Obtener cliente por ID
const getClientById = async (req, res, next) => {
    try {
        const { id } = req.params;
        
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
        
        res.json({
            success: true,
            data: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
};

// Crear nuevo cliente
const createClient = async (req, res, next) => {
    try {
        const { nombre, telefono } = req.body;
        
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
        
        res.status(201).json({
            success: true,
            message: 'Cliente creado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
};

// Actualizar cliente
const updateClient = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { nombre, telefono, estado } = req.body;
        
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
        
        res.json({
            success: true,
            message: 'Cliente actualizado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
};

// Eliminar cliente
const deleteClient = async (req, res, next) => {
    try {
        const { id } = req.params;
        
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
        
        res.json({
            success: true,
            message: 'Cliente eliminado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
};

// Obtener historial de alquileres del cliente
const getClientRentals = async (req, res, next) => {
    try {
        const { id } = req.params;
        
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
        
        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length
        });
    } catch (error) {
        next(error);
    }
};

// Cambiar estado del cliente
const toggleClientStatus = async (req, res, next) => {
    try {
        const { id } = req.params;
        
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
        
        res.json({
            success: true,
            message: `Cliente ${result.rows[0].estado === 'activo' ? 'activado' : 'desactivado'} exitosamente`,
            data: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getAllClients,
    getClientById,
    createClient,
    updateClient,
    deleteClient,
    getClientRentals,
    toggleClientStatus
};